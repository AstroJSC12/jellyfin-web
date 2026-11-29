// =====BEGIN HOMELAB TAGS=====
// Server calls for the homelab tag picker. Tags are saved on the Jellyfin
// server as the item's own "Tags" metadata (the same field the metadata
// editor edits), so every device sees the same tags. Nothing is kept in
// localStorage.
import type { Api } from '@jellyfin/sdk';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import type { MetadataField } from '@jellyfin/sdk/lib/generated-client/models/metadata-field';
import { getFilterApi } from '@jellyfin/sdk/lib/utils/api/filter-api';
import { getItemUpdateApi } from '@jellyfin/sdk/lib/utils/api/item-update-api';
import { getUserLibraryApi } from '@jellyfin/sdk/lib/utils/api/user-library-api';

import { addTag, removeTag, withTagsLocked } from './tagUtils';

/** Every tag used anywhere in the user's libraries. */
export async function fetchAllTags(api: Api, userId: string): Promise<string[]> {
    const { data } = await getFilterApi(api).getQueryFiltersLegacy({ userId });
    return data.Tags || [];
}

export async function fetchItemTags(api: Api, userId: string, itemId: string): Promise<string[]> {
    const { data } = await getUserLibraryApi(api).getItem({ userId, itemId });
    return data.Tags || [];
}

// One save at a time, so quick taps on several tags can't overwrite each
// other (each save re-reads the item first).
let saveQueue: Promise<unknown> = Promise.resolve();

async function saveTagChange(api: Api, userId: string, itemId: string, tag: string, add: boolean): Promise<string[]> {
    const { data: item } = await getUserLibraryApi(api).getItem({ userId, itemId });
    const tags = add ? addTag(item.Tags || [], tag) : removeTag(item.Tags || [], tag);

    // The update endpoint replaces the whole item, so send back the item
    // exactly as the server gave it, changing only Tags/LockedFields.
    // People is left out on purpose: the server keeps the existing cast
    // when it is missing, but re-saves (and re-orders) it when present.
    const update: BaseItemDto = {
        ...item,
        Tags: tags,
        LockedFields: add ? withTagsLocked(item.LockedFields) as MetadataField[] : item.LockedFields
    };
    delete update.People;

    await getItemUpdateApi(api).updateItem({ itemId, baseItemDto: update });
    return tags;
}

/** Add or remove one tag on one item. Resolves with the item's new tags. */
export function setItemTag(api: Api, userId: string, itemId: string, tag: string, add: boolean): Promise<string[]> {
    const result = saveQueue.then(() => saveTagChange(api, userId, itemId, tag, add));
    saveQueue = result.catch(() => undefined);
    return result;
}
// =====END HOMELAB TAGS=====
