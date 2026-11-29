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

export function normalizeTag(tag: string): string {
    return tag.trim().replace(/\s+/g, ' ');
}

function toKey(tag: string): string {
    return normalizeTag(tag).toLocaleLowerCase();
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

/** Merge two tag lists, keeping the first spelling seen for each tag. */
export function mergeTags(...lists: ReadonlyArray<readonly string[]>): string[] {
    let merged: string[] = [];
    for (const list of lists) {
        for (const tag of list) {
            merged = addTag(merged, tag);
        }
    }
    return merged;
}

/**
 * The rows to show in the picker: every known tag whose name contains
 * the query (case-insensitive), with the item's own tags first, then
 * alphabetical.
 */
export function filterTags(allTags: readonly string[], selected: readonly string[], query: string): string[] {
    const q = toKey(query);
    return mergeTags(selected, allTags)
        .filter(t => !q || toKey(t).includes(q))
        .sort((a, b) => {
            const aSel = hasTag(selected, a);
            const bSel = hasTag(selected, b);
            if (aSel !== bSel) {
                return aSel ? -1 : 1;
            }
            return a.localeCompare(b, undefined, { sensitivity: 'base' });
        });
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
