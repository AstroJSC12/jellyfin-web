// =====BEGIN HOMELAB TAGS=====
// The tags dropdown opened by the tag button (emby-tagbutton) beside the
// favorite heart. Lets you search existing tags, tick/untick them on the
// item, and create a new one. Every tick saves to the Jellyfin server
// right away (see tagApi.ts). By default only tags starting with
// MY_TAG_MARKER are listed; "Show all tags" reveals the full server list.
import type { Api } from '@jellyfin/sdk';
import escapeHtml from 'escape-html';

import confirm from 'components/confirm/confirm';
import dialogHelper from 'components/dialogHelper/dialogHelper';
import layoutManager from 'components/layoutManager';
import toast from 'components/toast/toast';
import globalize from 'lib/globalize';
import dom from 'utils/dom';

import { fetchAllTags, fetchItemTags, setItemTag } from './tagApi';
import { MAX_VISIBLE_TAGS, MY_TAG_MARKER, canCreateTag, filterTags, findTag, hasTag, isMyTag, mergeTags, newTagName, removeTag } from './tagUtils';

import 'elements/emby-button/emby-button';
import 'elements/emby-checkbox/emby-checkbox';
import 'elements/emby-input/emby-input';
import 'components/listview/listview.scss';
import 'material-design-icons-iconfont';
import './tagPicker.scss';

// English-only on purpose: adding keys to src/strings/*.json would put
// fork changes in upstream files that cannot carry marker comments.
const STRINGS = {
    search: 'Search or create a tag',
    create: (name: string) => `Create tag “${name}”`,
    empty: 'No tags yet. Type a name to create one.',
    emptyMine: `No “${MY_TAG_MARKER}” tags yet. Type a name to create one.`,
    showAll: 'Show all tags',
    noMatch: 'No matching tags.',
    more: (count: number) => `${count} more — keep typing to narrow the list.`,
    loading: 'Loading tags…',
    saveFailed: 'Could not save the tag. Please try again.',
    loadFailed: 'Could not load the tag list.',
    confirmTitle: (add: boolean, isSeries: boolean) => `${add ? 'Add tag to' : 'Remove tag from'} this ${isSeries ? 'show' : 'season'}?`,
    confirmTags: (tag: string, add: boolean, isSeries: boolean) => `Jellyfin will ${add ? 'copy' : 'remove'} the tag “${tag}” ${add ? 'to' : 'from'} ${isSeries ? 'all seasons and episodes' : 'all episodes'} of this ${isSeries ? 'show' : 'season'} whose Tags field is not locked.`,
    confirmRatings: (isSeries: boolean) => `Saving also makes Jellyfin copy this ${isSeries ? 'show' : 'season'}’s Official Rating onto every ${isSeries ? 'season and episode' : 'episode'} that does not have Official Rating locked, and always copy its Custom Rating onto every ${isSeries ? 'season and episode' : 'episode'}. This can overwrite episode-level parental ratings.`,
    confirmAdd: 'Add tag',
    confirmRemove: 'Remove tag'
};

// Saving a Series or Season (POST /Items/{id}) makes the server's
// ItemUpdateController push tag and rating changes down to its children.
// There is no tags-only API, so ask first.
const INHERITING_TYPES = new Set(['Series', 'Season']);

export interface TagPickerOptions {
    api: Api;
    userId: string;
    itemId: string;
    itemName?: string | null;
    itemType?: string | null;
    itemTags?: string[] | null;
    positionTo?: Element | null;
    onChange?: (tags: string[]) => void;
}

function positionDialog(dlg: HTMLElement, anchor: Element | null | undefined) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 10;
    const width = Math.min(360, vw - margin * 2);

    dlg.style.position = 'fixed';
    dlg.style.margin = '0';
    dlg.style.width = `${width}px`;

    // Phones (and the iOS PWA): a centered sheet near the top, so the
    // on-screen keyboard does not cover the list.
    if (!anchor || layoutManager.tv || vw < 600) {
        const top = Math.max(margin, Math.round(vh * 0.08));
        dlg.style.left = `${Math.round((vw - width) / 2)}px`;
        dlg.style.top = `${top}px`;
        dlg.style.maxHeight = `${vh - top - margin}px`;
        return;
    }

    // Wider screens: a dropdown under the button (or above it when the
    // button is near the bottom of the window).
    const box = anchor.getBoundingClientRect();
    const left = Math.min(Math.max(margin, box.left + box.width / 2 - width / 2), vw - width - margin);
    const spaceBelow = vh - box.bottom - margin;
    const spaceAbove = box.top - margin;
    dlg.style.left = `${Math.round(left)}px`;

    if (spaceBelow >= 320 || spaceBelow >= spaceAbove) {
        dlg.style.top = `${Math.round(box.bottom + 6)}px`;
        dlg.style.maxHeight = `${Math.round(Math.min(spaceBelow - 6, 520))}px`;
    } else {
        dlg.style.top = 'auto';
        dlg.style.bottom = `${Math.round(vh - box.top + 6)}px`;
        dlg.style.maxHeight = `${Math.round(Math.min(spaceAbove - 6, 520))}px`;
    }
}

function getRowHtml(tag: string, selected: boolean) {
    const icon = selected ? 'check_box' : 'check_box_outline_blank';
    return `<button is="emby-button" type="button" class="listItem listItem-button homelabTagRow${selected ? ' homelabTagRow-selected' : ''}" data-tag="${escapeHtml(tag)}" aria-pressed="${selected}">`
        + `<span class="material-icons listItemIcon listItemIcon-transparent homelabTagRowIcon ${icon}" aria-hidden="true"></span>`
        + `<div class="listItemBody"><div class="listItemBodyText homelabTagRowText">${escapeHtml(tag)}</div></div>`
        + '</button>';
}

function getCreateRowHtml(name: string) {
    return `<button is="emby-button" type="button" class="listItem listItem-button homelabTagRow homelabTagCreate" data-create="${escapeHtml(name)}">`
        + '<span class="material-icons listItemIcon listItemIcon-transparent homelabTagRowIcon add" aria-hidden="true"></span>'
        + `<div class="listItemBody"><div class="listItemBodyText homelabTagRowText">${escapeHtml(STRINGS.create(name))}</div></div>`
        + '</button>';
}

export function show(options: TagPickerOptions): Promise<string[]> {
    const { api, userId, itemId } = options;

    let itemTags: string[] = [];
    // Tags the item has had while the picker is open. They stay listed
    // after an untick even without the marker, so a mis-tap can be undone.
    let keepTags: string[] = [];
    let allTags: string[] = [];
    // allTags filtered to the marker once, so typing only searches these.
    let myTags: string[] = [];
    let showAll = false;
    let loaded = false;
    let pendingSaves = 0;

    function setItemTags(tags: string[]) {
        itemTags = tags;
        keepTags = mergeTags(keepTags, tags);
    }

    function setAllTags(tags: string[]) {
        allTags = tags;
        myTags = tags.filter(isMyTag);
    }

    setItemTags([...(options.itemTags || [])]);

    const dlg = dialogHelper.createDialog({
        removeOnClose: true,
        modal: false,
        autoFocus: false,
        scrollY: false,
        entryAnimationDuration: 140,
        exitAnimationDuration: 100
    });
    dlg.classList.add('homelabTagPicker');

    dlg.innerHTML = '<div class="homelabTagPicker-header">'
        + `<h3 class="homelabTagPicker-title"><span class="material-icons local_offer" aria-hidden="true"></span>${escapeHtml(globalize.translate('Tags'))}</h3>`
        + (options.itemName ? `<div class="homelabTagPicker-subtitle secondary">${escapeHtml(options.itemName)}</div>` : '')
        + '</div>'
        + '<div class="homelabTagPicker-search">'
        + `<input is="emby-input" type="text" class="homelabTagPicker-input" label="" placeholder="${escapeHtml(STRINGS.search)}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" aria-label="${escapeHtml(STRINGS.search)}" />`
        + '</div>'
        + '<div class="homelabTagPicker-toggle">'
        + `<label><input type="checkbox" is="emby-checkbox" class="homelabTagPicker-showAll" /><span>${escapeHtml(STRINGS.showAll)}</span></label>`
        + '</div>'
        + '<div class="homelabTagPicker-list scrollY"></div>'
        + '<div class="homelabTagPicker-footer">'
        + `<button is="emby-button" type="button" class="raised button-submit homelabTagPicker-done"><span>${escapeHtml(globalize.translate('ButtonOk'))}</span></button>`
        + '</div>';

    const input = dlg.querySelector('.homelabTagPicker-input') as HTMLInputElement;
    const list = dlg.querySelector('.homelabTagPicker-list') as HTMLElement;
    const showAllToggle = dlg.querySelector('.homelabTagPicker-showAll') as HTMLInputElement;

    function render() {
        const query = input.value;
        let html = '';

        const createName = newTagName(query, showAll);
        if (createName && canCreateTag(allTags, itemTags, createName)) {
            html += getCreateRowHtml(createName);
        }

        const rows = filterTags(showAll ? allTags : myTags, itemTags, query, { mineOnly: !showAll, keep: keepTags });
        for (const tag of rows.slice(0, MAX_VISIBLE_TAGS)) {
            html += getRowHtml(tag, hasTag(itemTags, tag));
        }

        if (rows.length > MAX_VISIBLE_TAGS) {
            html += `<div class="homelabTagPicker-note secondary">${escapeHtml(STRINGS.more(rows.length - MAX_VISIBLE_TAGS))}</div>`;
        } else if (!html) {
            let note = STRINGS.noMatch;
            if (!loaded) {
                note = STRINGS.loading;
            } else if (!allTags.length) {
                note = STRINGS.empty;
            } else if (!showAll && !myTags.length) {
                note = STRINGS.emptyMine;
            }
            html = `<div class="homelabTagPicker-note secondary">${escapeHtml(note)}</div>`;
        }

        list.innerHTML = html;
    }

    function save(tag: string, add: boolean) {
        setItemTags(add ? mergeTags(itemTags, [tag]) : removeTag(itemTags, tag));
        if (add) {
            setAllTags(mergeTags(allTags, [tag]));
        }
        render();
        pendingSaves++;

        setItemTag(api, userId, itemId, tag, add)
            .then(tags => {
                pendingSaves--;
                // Later taps may still be in flight; keep the optimistic
                // list until the last save lands.
                if (!pendingSaves) {
                    setItemTags(tags);
                    render();
                }
                options.onChange?.(tags);
            })
            .catch(err => {
                pendingSaves--;
                console.error('[HomelabTags] failed to save tag', err);
                toast(STRINGS.saveFailed);
                return fetchItemTags(api, userId, itemId).then(tags => {
                    setItemTags(tags);
                    render();
                    options.onChange?.(tags);
                });
            })
            .catch(err => console.error('[HomelabTags] failed to reload item tags', err));
    }

    function confirmInheritance(tag: string, add: boolean): Promise<void> {
        if (!options.itemType || !INHERITING_TYPES.has(options.itemType)) {
            return Promise.resolve();
        }
        const isSeries = options.itemType === 'Series';
        return confirm({
            title: STRINGS.confirmTitle(add, isSeries),
            text: `<p>${escapeHtml(STRINGS.confirmTags(tag, add, isSeries))}</p>`
                + `<p>${escapeHtml(STRINGS.confirmRatings(isSeries))}</p>`,
            confirmText: add ? STRINGS.confirmAdd : STRINGS.confirmRemove,
            primary: add ? undefined : 'delete'
        });
    }

    // Cancel sends nothing to the server.
    function changeTag(tag: string, add: boolean, onConfirmed?: () => void) {
        confirmInheritance(tag, add)
            .then(() => {
                onConfirmed?.();
                save(tag, add);
            }, () => {
                render();
            });
    }

    function createFromQuery() {
        // With "Show all tags" off, "Christmas" becomes "my:Christmas".
        const name = newTagName(input.value, showAll);
        if (!name) {
            return;
        }
        // Reuse an existing tag's spelling ("christmas" → "Christmas").
        const existing = findTag(allTags, name) || findTag(itemTags, name);
        const clearInput = () => {
            input.value = '';
        };
        if (existing && hasTag(itemTags, existing)) {
            clearInput();
            render();
        } else {
            changeTag(existing || name, true, clearInput);
        }
    }

    list.addEventListener('click', e => {
        const row = dom.parentWithClass(e.target as HTMLElement, 'homelabTagRow');
        if (!row) {
            return;
        }
        const createName = row.getAttribute('data-create');
        if (createName != null) {
            createFromQuery();
            return;
        }
        const tag = row.getAttribute('data-tag');
        if (tag != null) {
            changeTag(tag, !hasTag(itemTags, tag));
        }
    });

    input.addEventListener('input', render);
    showAllToggle.addEventListener('change', () => {
        showAll = showAllToggle.checked;
        render();
    });
    input.addEventListener('keydown', e => {
        // isComposing: Enter that confirms an IME candidate is not a submit.
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            createFromQuery();
        }
    });

    dlg.querySelector('.homelabTagPicker-done')?.addEventListener('click', () => {
        dialogHelper.close(dlg);
    });

    render();

    // The button's copy of the item's tags can be stale (or missing, on
    // episode rows), so always ask the server what the item has now.
    const itemTagsLoad = fetchItemTags(api, userId, itemId)
        .then(tags => {
            if (!pendingSaves) {
                setItemTags(tags);
            }
        });

    Promise.all([fetchAllTags(api, userId), itemTagsLoad])
        .then(([tags]) => {
            setAllTags(tags);
        })
        .catch(err => {
            console.error('[HomelabTags] failed to load tags', err);
            toast(STRINGS.loadFailed);
        })
        .finally(() => {
            loaded = true;
            render();
        });

    return new Promise(resolve => {
        dlg.addEventListener('close', () => resolve(itemTags));

        dialogHelper.open(dlg).catch(e => {
            console.warn('[HomelabTags] dialog open error', e);
        });

        positionDialog(dlg, options.positionTo);

        if (!layoutManager.mobile && !layoutManager.tv) {
            input.focus();
        }
    });
}

export default {
    show
};
// =====END HOMELAB TAGS=====
