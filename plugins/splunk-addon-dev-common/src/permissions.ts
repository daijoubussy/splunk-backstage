import { createPermission } from '@backstage/plugin-permission-common';

export const SPLUNK_ADDON_DEV_RESOURCE_TYPE = 'splunk-addon-app';

/** Permission to create a new Splunk add-on app */
export const splunkAddonCreatePermission = createPermission({
  name: 'splunk.addon.create',
  attributes: { action: 'create' },
});

/** Permission to read/view Splunk add-on apps */
export const splunkAddonReadPermission = createPermission({
  name: 'splunk.addon.read',
  attributes: { action: 'read' },
});

/** Permission to update an existing Splunk add-on app */
export const splunkAddonUpdatePermission = createPermission({
  name: 'splunk.addon.update',
  attributes: { action: 'update' },
});

/** Permission to delete a Splunk add-on app */
export const splunkAddonDeletePermission = createPermission({
  name: 'splunk.addon.delete',
  attributes: { action: 'delete' },
});

/** Permission to start/stop containers */
export const splunkAddonContainerPermission = createPermission({
  name: 'splunk.addon.container',
  attributes: { action: 'update' },
});

/** Permission to start debug sessions */
export const splunkAddonDebugPermission = createPermission({
  name: 'splunk.addon.debug',
  attributes: { action: 'update' },
});

export const splunkAddonDevPermissions = [
  splunkAddonCreatePermission,
  splunkAddonReadPermission,
  splunkAddonUpdatePermission,
  splunkAddonDeletePermission,
  splunkAddonContainerPermission,
  splunkAddonDebugPermission,
];
