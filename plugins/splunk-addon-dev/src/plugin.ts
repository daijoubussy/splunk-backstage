import {
  createPlugin,
  createApiFactory,
  discoveryApiRef,
  fetchApiRef,
  createRoutableExtension,
} from '@backstage/core-plugin-api';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import { SplunkAddonClient } from './api/SplunkAddonClient';
import { rootRouteRef } from './routes';

/**
 * Frontend plugin for the Splunk Add-on Dev Studio.
 *
 * Provides a full-featured IDE-like experience for developing Splunk add-ons:
 * - App creation wizard with UCC scaffolding
 * - Docker container management (start/stop/restart)
 * - Built-in Monaco code editor with Python support
 * - Step-through Python debugging via DAP
 * - GitHub integration (commit, push, pull)
 * - Container logs and Splunk Web access
 */
export const splunkAddonDevPlugin = createPlugin({
  id: 'splunk-addon-dev',
  apis: [
    createApiFactory({
      api: splunkAddonDevApiRef,
      deps: {
        discoveryApi: discoveryApiRef,
        fetchApi: fetchApiRef,
      },
      factory: ({ discoveryApi, fetchApi }) =>
        new SplunkAddonClient({ discoveryApi, fetchApi }),
    }),
  ],
  routes: {
    root: rootRouteRef,
  },
});

/**
 * Routable extension for the main Splunk Add-on Dev Studio page.
 * Mount this in your Backstage app's routes.
 *
 * @example
 * ```tsx
 * <Route path="/splunk-addon-dev" element={<SplunkAddonDevPage />} />
 * ```
 */
export const SplunkAddonDevPage = splunkAddonDevPlugin.provide(
  createRoutableExtension({
    name: 'SplunkAddonDevPage',
    component: () =>
      import('./components/SplunkAddonPage/SplunkAddonPage').then(
        m => m.SplunkAddonPage,
      ),
    mountPoint: rootRouteRef,
  }),
);
