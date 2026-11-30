// =====BEGIN HOMELAB TAGS=====
// Pure helpers for the homelab tag picker. No DOM, no network, so they
// can be unit-tested in isolation (see tagUtils.test.ts).
//
// Tags are Jellyfin's own item metadata field (BaseItemDto.Tags), so
// they live in the server database and sync to every client.
// See HOMELAB_FORK_NOTES.md → "Feature: Tags dropdown".

/** Item types that get the tag button. */
export const TAGGABLE_ITEM_TYPES = new Set<string>([
    'Series',
    'Season',
    'Episode',
    'Movie',
    'BoxSet',
    'MusicVideo',
    'Video'
]);

/** Max tag rows rendered at once; typing narrows the rest. */
export const MAX_VISIBLE_TAGS = 100;

/**
 * Marks Jeff's own tags, as opposed to the thousands that come in from
 * TMDB keywords and NFO files. Change it here to use another prefix.
 * Matched case-insensitively ("My:Christmas" counts).
 */
export const MY_TAG_MARKER = 'my:';

export function normalizeTag(tag: string): string {
    return tag.trim().replace(/\s+/g, ' ');
}

function toKey(tag: string): string {
    return normalizeTag(tag).toLocaleLowerCase();
}

const MY_TAG_MARKER_KEY = toKey(MY_TAG_MARKER);

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

/** True when the tag starts with MY_TAG_MARKER. */
export function isMyTag(tag: string): boolean {
    return toKey(tag).startsWith(MY_TAG_MARKER_KEY);
}

/**
 * The name to save when creating a tag. Unless the full server list is
 * shown, a name without the marker gets it ("Christmas" → "my:Christmas").
 * Returns '' when there is nothing to create.
 */
export function newTagName(query: string, showAll: boolean): string {
    const name = normalizeTag(query);
    if (showAll || !name) {
        return name;
    }
    if (isMyTag(name)) {
        // The marker alone is not a tag name.
        return toKey(name) === MY_TAG_MARKER_KEY ? '' : name;
    }
    return normalizeTag(MY_TAG_MARKER + name);
}

/** Case-insensitive lookup, so "christmas" reuses an existing "Christmas". */
export function findTag(tags: readonly string[], tag: string): string | undefined {
    const key = toKey(tag);
    return tags.find(t => toKey(t) === key);
}

export function hasTag(tags: readonly string[], tag: string): boolean {
    return findTag(tags, tag) !== undefined;
}

export function addTag(tags: readonly string[], tag: string): string[] {
    // Only trim: an existing tag must be saved with its exact spelling,
    // or the server would see it as a different tag.
    const name = tag.trim();
    if (!name || hasTag(tags, name)) {
        return [...tags];
    }
    return [...tags, name];
}

export function removeTag(tags: readonly string[], tag: string): string[] {
    const key = toKey(tag);
    return tags.filter(t => toKey(t) !== key);
}

/** Merge tag lists, keeping the first spelling seen for each tag. */
export function mergeTags(...lists: ReadonlyArray<readonly string[]>): string[] {
    // A Set of keys keeps this linear; the server list can hold 2,000+ tags.
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const list of lists) {
        for (const tag of list) {
            const name = tag.trim();
            const key = toKey(name);
            if (name && !seen.has(key)) {
                seen.add(key);
                merged.push(name);
            }
        }
    }
    return merged;
}

export interface FilterTagsOptions {
    /** Only tags with MY_TAG_MARKER (plus `selected` and `keep`). */
    mineOnly?: boolean;
    /** Tags to show even without the marker, e.g. ones just unticked. */
    keep?: readonly string[];
}

/**
 * The rows to show in the picker: every known tag whose name contains
 * the query (case-insensitive), with the item's own tags first, then
 * alphabetical. With `mineOnly`, tags without the marker are left out
 * unless they are on the item (or in `keep`), so they can be unticked.
 */
export function filterTags(
    allTags: readonly string[],
    selected: readonly string[],
    query: string,
    { mineOnly = false, keep = [] }: FilterTagsOptions = {}
): string[] {
    const q = toKey(query);
    const selectedKeys = new Set(selected.map(toKey));
    const keepKeys = new Set(keep.map(toKey));
    const onItem: string[] = [];
    const rest: string[] = [];
    for (const tag of mergeTags(selected, keep, allTags)) {
        const key = toKey(tag);
        if (q && !key.includes(q)) {
            continue;
        }
        if (selectedKeys.has(key)) {
            onItem.push(tag);
        } else if (!mineOnly || key.startsWith(MY_TAG_MARKER_KEY) || keepKeys.has(key)) {
            rest.push(tag);
        }
    }
    return [...onItem.sort(collator.compare), ...rest.sort(collator.compare)];
}

/** True when the query is a new tag name that the picker should offer to create. */
export function canCreateTag(allTags: readonly string[], selected: readonly string[], query: string): boolean {
    const name = normalizeTag(query);
    return !!name && !hasTag(allTags, name) && !hasTag(selected, name);
}

/**
 * Locking the "Tags" field stops a "Replace all metadata" refresh from
 * wiping hand-added tags (verified against Jellyfin 10.11).
 */
export function withTagsLocked(lockedFields: readonly string[] | null | undefined): string[] {
    const fields = [...(lockedFields || [])];
    if (!fields.includes('Tags')) {
        fields.push('Tags');
    }
    return fields;
}
// =====END HOMELAB TAGS=====
