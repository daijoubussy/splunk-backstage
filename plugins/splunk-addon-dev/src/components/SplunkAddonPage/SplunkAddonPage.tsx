import React from 'react';
import { Routes, Route } from 'react-router-dom';
import {
  Header,
  Page,
  HeaderLabel,
} from '@backstage/core-components';
import { AppListPage } from '../AppListPage/AppListPage';
import { AppCreationWizard } from '../AppCreationWizard/AppCreationWizard';
import { AppDashboard } from '../AppDashboard/AppDashboard';
import { AppEditorPage } from '../AppEditorPage/AppEditorPage';

/**
 * Root page component for the Splunk Add-on Dev Studio.
 * Handles routing between the app list, creation wizard, dashboard, and editor.
 */
export const SplunkAddonPage = () => {
  return (
    <Page themeId="tool">
      <Header
        title="Splunk Add-on Dev Studio"
        subtitle="Build, test, and debug Splunk add-ons in isolated environments"
      >
        <HeaderLabel label="Platform" value="Splunk Enterprise" />
        <HeaderLabel label="Framework" value="UCC" />
      </Header>
      <Routes>
        <Route path="/" element={<AppListPage />} />
        <Route path="/create" element={<AppCreationWizard />} />
        <Route path="/app/:appId" element={<AppDashboard />} />
        <Route path="/app/:appId/editor" element={<AppEditorPage />} />
      </Routes>
    </Page>
  );
};
