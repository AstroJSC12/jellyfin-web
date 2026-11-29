// =====BEGIN HOMELAB TAGS=====
// Tag button shown beside the favorite heart (item detail page and
// season episode rows). Opens the tags dropdown in
// components/homelabTags/tagPicker.ts. Hidden for users who cannot edit
// item metadata, because Jellyfin only lets admins change tags.
import itemHelper from '../../components/itemHelper';
import { TAGGABLE_ITEM_TYPES } from '../../components/homelabTags/tagUtils';
import globalize from '../../lib/globalize';
import { ServerConnections } from '../../lib/jellyfin-apiclient';
import { toApi } from '../../utils/jellyfin-apiclient/compat';
import EmbyButtonPrototype from '../emby-button/emby-button';

import 'material-design-icons-iconfont';

function getApiClient(button) {
    const serverId = button.getAttribute('data-serverid');
    return serverId ? ServerConnections.getApiClient(serverId) : null;
}

function updateVisibility(button) {
    const itemId = button.getAttribute('data-id');
    const itemType = button.getAttribute('data-itemtype');
    const apiClient = getApiClient(button);

    if (!itemId || !apiClient || !TAGGABLE_ITEM_TYPES.has(itemType)) {
        button.classList.add('hide');
        return;
    }

    apiClient.getCurrentUser().then(user => {
        // Ignore stale answers if the button was reused for another item.
        if (button.getAttribute('data-id') !== itemId) {
            return;
        }
        button.classList.toggle('hide', !itemHelper.canEdit(user, { Id: itemId, Type: itemType }));
    }).catch(err => {
        console.error('[HomelabTags] failed to get current user', err);
        button.classList.add('hide');
    });
}

function onClick(e) {
    const button = this;
    // Don't let the row/card underneath treat this tap as "open item".
    e.preventDefault();
    e.stopPropagation();

    const itemId = button.getAttribute('data-id');
    const apiClient = getApiClient(button);
    if (!itemId || !apiClient) {
        return;
    }

    import('../../components/homelabTags/tagPicker').then(({ default: tagPicker }) => {
        return tagPicker.show({
            api: toApi(apiClient),
            userId: apiClient.getCurrentUserId(),
            itemId,
            itemName: button.getAttribute('data-itemname'),
            itemType: button.getAttribute('data-itemtype'),
            itemTags: button.homelabTags,
            positionTo: button,
            onChange: tags => {
                button.homelabTags = tags;
                button.dispatchEvent(new CustomEvent('homelabtagschanged', {
                    bubbles: true,
                    detail: { itemId, tags }
                }));
            }
        });
    }).catch(err => {
        console.error('[HomelabTags] tag picker failed', err);
    });
}

function bindEvents(button) {
    button.removeEventListener('click', onClick);
    button.addEventListener('click', onClick);
}

const EmbyTagButtonPrototype = Object.create(EmbyButtonPrototype);

EmbyTagButtonPrototype.createdCallback = function () {
    if (EmbyButtonPrototype.createdCallback) {
        EmbyButtonPrototype.createdCallback.call(this);
    }
};

EmbyTagButtonPrototype.attachedCallback = function () {
    if (EmbyButtonPrototype.attachedCallback) {
        EmbyButtonPrototype.attachedCallback.call(this);
    }

    const title = globalize.translate('Tags');
    this.title = title;
    this.setAttribute('aria-label', title);

    if (this.getAttribute('data-id')) {
        bindEvents(this);
        updateVisibility(this);
    }
};

EmbyTagButtonPrototype.detachedCallback = function () {
    if (EmbyButtonPrototype.detachedCallback) {
        EmbyButtonPrototype.detachedCallback.call(this);
    }

    this.removeEventListener('click', onClick);
};

EmbyTagButtonPrototype.setItem = function (item) {
    if (item) {
        this.setAttribute('data-id', item.Id);
        this.setAttribute('data-serverid', item.ServerId);
        this.setAttribute('data-itemtype', item.Type);
        this.setAttribute('data-itemname', item.Name || '');
        this.homelabTags = item.Tags || null;
        bindEvents(this);
        updateVisibility(this);
    } else {
        this.removeAttribute('data-id');
        this.removeAttribute('data-serverid');
        this.removeAttribute('data-itemtype');
        this.removeAttribute('data-itemname');
        this.homelabTags = null;
        this.removeEventListener('click', onClick);
        this.classList.add('hide');
    }
};

document.registerElement('emby-tagbutton', {
    prototype: EmbyTagButtonPrototype,
    extends: 'button'
});
// =====END HOMELAB TAGS=====
