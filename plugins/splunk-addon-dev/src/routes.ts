import { createRouteRef, createSubRouteRef } from '@backstage/core-plugin-api';

export const rootRouteRef = createRouteRef({
  id: 'splunk-addon-dev',
});

export const appDetailRouteRef = createSubRouteRef({
  id: 'splunk-addon-dev-app-detail',
  parent: rootRouteRef,
  path: '/app/:appId',
});

export const appEditorRouteRef = createSubRouteRef({
  id: 'splunk-addon-dev-app-editor',
  parent: rootRouteRef,
  path: '/app/:appId/editor',
});

export const appDebugRouteRef = createSubRouteRef({
  id: 'splunk-addon-dev-app-debug',
  parent: rootRouteRef,
  path: '/app/:appId/debug',
});

export const createAppRouteRef = createSubRouteRef({
  id: 'splunk-addon-dev-create',
  parent: rootRouteRef,
  path: '/create',
});

export const templateGalleryRouteRef = createSubRouteRef({
  id: 'splunk-addon-dev-templates',
  parent: rootRouteRef,
  path: '/templates',
});
