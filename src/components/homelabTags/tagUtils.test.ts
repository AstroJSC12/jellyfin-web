// =====BEGIN HOMELAB TAGS=====
// Regression tests for the homelab tag picker's pure helpers.
import { describe, expect, it } from 'vitest';

import {
    MY_TAG_MARKER,
    TAGGABLE_ITEM_TYPES,
    addTag,
    canCreateTag,
    filterTags,
    findTag,
    isMyTag,
    mergeTags,
    newTagName,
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

describe('HOMELAB TAGS — my: marker', () => {
    const all = ['sitcom', 'my:Christmas', 'christmas', 'MY:Date Night', 'workplace comedy', 'my:Rewatch'];

    it('uses "my:" as the marker', () => {
        expect(MY_TAG_MARKER).toBe('my:');
    });

    it('matches the marker at the start only, case-insensitively', () => {
        expect(isMyTag('my:Christmas')).toBe(true);
        expect(isMyTag('My:Christmas')).toBe(true);
        expect(isMyTag(' MY:Date Night')).toBe(true);
        expect(isMyTag('christmas')).toBe(false);
        expect(isMyTag('army:navy')).toBe(false);
        expect(isMyTag('my Christmas')).toBe(false);
    });

    it('lists only marker tags with mineOnly', () => {
        expect(filterTags(all, [], '', { mineOnly: true })).toEqual(['my:Christmas', 'MY:Date Night', 'my:Rewatch']);
        expect(filterTags(all, [], 'christ', { mineOnly: true })).toEqual(['my:Christmas']);
    });

    it('keeps the item’s own tags visible without the marker', () => {
        expect(filterTags(all, ['sitcom'], '', { mineOnly: true })).toEqual([
            'sitcom', 'my:Christmas', 'MY:Date Night', 'my:Rewatch'
        ]);
    });

    it('keeps just-unticked tags visible via keep', () => {
        expect(filterTags(all, [], '', { mineOnly: true, keep: ['sitcom'] })).toEqual([
            'my:Christmas', 'MY:Date Night', 'my:Rewatch', 'sitcom'
        ]);
    });

    it('shows every tag without mineOnly', () => {
        expect(filterTags(all, [], 'christ')).toEqual(['christmas', 'my:Christmas']);
    });

    it('adds the marker to new tags unless showing all', () => {
        expect(newTagName('Christmas', false)).toBe('my:Christmas');
        expect(newTagName('  Christmas   Special ', false)).toBe('my:Christmas Special');
        expect(newTagName('My:Christmas', false)).toBe('My:Christmas');
        expect(newTagName('Christmas', true)).toBe('Christmas');
        expect(newTagName('my:Christmas', true)).toBe('my:Christmas');
    });

    it('creates nothing from a blank name or the marker alone', () => {
        expect(newTagName('   ', false)).toBe('');
        expect(newTagName('my:', false)).toBe('');
        expect(newTagName(' MY: ', false)).toBe('');
    });

    it('offers create for the prefixed name, not when it already exists', () => {
        expect(canCreateTag(all, [], newTagName('christmas', false))).toBe(false);
        expect(canCreateTag(all, [], newTagName('Halloween', false))).toBe(true);
        expect(canCreateTag(all, [], newTagName('christmas', true))).toBe(false);
    });
});

describe('HOMELAB TAGS — large tag lists', () => {
    it('filters 2,000+ tags without duplicates', () => {
        const big = Array.from({ length: 2500 }, (_, i) => `keyword ${i}`);
        big.push('my:Christmas', 'KEYWORD 1');
        expect(mergeTags(big)).toHaveLength(2501);
        expect(filterTags(big, [], '', { mineOnly: true })).toEqual(['my:Christmas']);
        expect(filterTags(big, [], 'keyword 249')).toHaveLength(11);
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
