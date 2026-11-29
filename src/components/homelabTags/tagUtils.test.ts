// =====BEGIN HOMELAB TAGS=====
// Regression tests for the homelab tag picker's pure helpers.
import { describe, expect, it } from 'vitest';

import {
    TAGGABLE_ITEM_TYPES,
    addTag,
    canCreateTag,
    filterTags,
    findTag,
    mergeTags,
    normalizeTag,
    removeTag,
    withTagsLocked
} from './tagUtils';

describe('HOMELAB TAGS — normalizeTag', () => {
    it('trims and collapses whitespace', () => {
        expect(normalizeTag('  Christmas   Special ')).toBe('Christmas Special');
    });
});

describe('HOMELAB TAGS — add/remove', () => {
    it('adds a new tag once, case-insensitively', () => {
        expect(addTag(['Christmas'], 'christmas')).toEqual(['Christmas']);
        expect(addTag(['sitcom'], ' Christmas ')).toEqual(['sitcom', 'Christmas']);
    });

    it('keeps an existing tag’s exact spelling', () => {
        expect(addTag([], 'Christmas  Special')).toEqual(['Christmas  Special']);
    });

    it('ignores blank names', () => {
        expect(addTag(['a'], '   ')).toEqual(['a']);
    });

    it('removes regardless of case and leaves the input untouched', () => {
        const tags = ['Christmas', 'sitcom'];
        expect(removeTag(tags, 'CHRISTMAS')).toEqual(['sitcom']);
        expect(tags).toEqual(['Christmas', 'sitcom']);
    });

    it('finds the existing spelling', () => {
        expect(findTag(['Christmas'], 'christmas ')).toBe('Christmas');
        expect(findTag(['Christmas'], 'Halloween')).toBeUndefined();
    });

    it('merges lists keeping the first spelling', () => {
        expect(mergeTags(['Christmas'], ['christmas', 'sitcom'])).toEqual(['Christmas', 'sitcom']);
    });
});

describe('HOMELAB TAGS — filterTags', () => {
    const all = ['sitcom', 'Christmas', 'workplace comedy', 'christmas special', 'bar'];

    it('puts the item’s tags first, then alphabetical', () => {
        expect(filterTags(all, ['sitcom'], '')).toEqual([
            'sitcom', 'bar', 'Christmas', 'christmas special', 'workplace comedy'
        ]);
    });

    it('filters by a case-insensitive substring', () => {
        expect(filterTags(all, [], 'CHRIST')).toEqual(['Christmas', 'christmas special']);
        expect(filterTags(all, [], 'com')).toEqual(['sitcom', 'workplace comedy']);
    });

    it('includes item tags missing from the library-wide list', () => {
        expect(filterTags(['bar'], ['Brand New'], '')).toEqual(['Brand New', 'bar']);
    });
});

describe('HOMELAB TAGS — canCreateTag', () => {
    it('offers create only for new, non-blank names', () => {
        expect(canCreateTag(['Christmas'], [], 'Halloween')).toBe(true);
        expect(canCreateTag(['Christmas'], [], 'christmas')).toBe(false);
        expect(canCreateTag([], ['Christmas'], 'Christmas')).toBe(false);
        expect(canCreateTag([], [], '  ')).toBe(false);
    });
});

describe('HOMELAB TAGS — withTagsLocked', () => {
    it('adds Tags to locked fields once', () => {
        expect(withTagsLocked(null)).toEqual(['Tags']);
        expect(withTagsLocked(['Name'])).toEqual(['Name', 'Tags']);
        expect(withTagsLocked(['Tags'])).toEqual(['Tags']);
    });
});

describe('HOMELAB TAGS — taggable types', () => {
    it('covers shows and episodes', () => {
        expect(TAGGABLE_ITEM_TYPES.has('Series')).toBe(true);
        expect(TAGGABLE_ITEM_TYPES.has('Episode')).toBe(true);
        expect(TAGGABLE_ITEM_TYPES.has('Person')).toBe(false);
    });
});
// =====END HOMELAB TAGS=====
