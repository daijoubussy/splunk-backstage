import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi } from '@backstage/core-plugin-api';
import { Content, InfoCard } from '@backstage/core-components';
import {
  Grid,
  Typography,
  Button,
  Chip,
  Box,
  Tabs,
  Tab,
  Paper,
  LinearProgress,
  Divider,
  CircularProgress,
} from '@material-ui/core';
import {
  PlayArrow as StartIcon,
  Stop as StopIcon,
  Refresh as RestartIcon,
  Build as BuildIcon,
  Code as EditorIcon,
  BugReport as DebugIcon,
  OpenInNew as OpenIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type {
  SplunkAddonApp,
  ContainerStatusResponse,
  GitStatus,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';
import { ContainerLogs } from '../ContainerLogs/ContainerLogs';

/**
 * App-specific dashboard showing container status, build controls,
 * git status, and quick access to the editor and debugger.
 */
export const AppDashboard = () => {
  const { appId } = useParams<{ appId: string }>();
  const navigate = useNavigate();
  const api = useApi(splunkAddonDevApiRef);

  const [app, setApp] = useState<SplunkAddonApp>();
  const [containerStatus, setContainerStatus] = useState<ContainerStatusResponse>();
  const [gitStatus, setGitStatus] = useState<GitStatus>();
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [buildOutput, setBuildOutput] = useState<string>();
  const [error, setError] = useState<string>();

  const loadData = async () => {
    if (!appId) return;
    try {
      const [appData, status] = await Promise.all([
        api.getApp(appId),
        api.getContainerStatus(appId),
      ]);
      setApp(appData);
      setContainerStatus(status);

      // Load git status if repo is configured
      if (appData.repoUrl) {
        try {
          const git = await api.getGitStatus(appId);
          setGitStatus(git);
        } catch {
          // Git may not be initialized
        }
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, [appId]);

  const handleContainerAction = async (action: 'start' | 'stop' | 'restart' | 'rebuild') => {
    if (!appId) return;
    setActionLoading(true);
    try {
      await api.containerAction({ appId, action });
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleBuild = async () => {
    if (!appId) return;
    setActionLoading(true);
    setBuildOutput(undefined);
    try {
      const result = await api.buildAddon({
        appId,
        uccBuild: true,
        installAfterBuild: true,
      });
      setBuildOutput(result.output);
      if (!result.success) {
        setError(`Build failed: ${result.errors?.join(', ')}`);
      }
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Content>
        <Box display="flex" justifyContent="center" p={4}>
          <CircularProgress />
        </Box>
      </Content>
    );
  }

  if (!app) {
    return (
      <Content>
        <Typography color="error">App not found</Typography>
      </Content>
    );
  }

  const isRunning = containerStatus?.status === 'running';

  return (
    <Content>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4">{app.displayName}</Typography>
          <Typography variant="body1" color="textSecondary">
            {app.appName} v{app.version} &mdash; {app.description}
          </Typography>
        </Box>
        <Box>
          <Button
            variant="outlined"
            startIcon={<EditorIcon />}
            onClick={() => navigate('editor')}
            style={{ marginRight: 8 }}
          >
            Open Editor
          </Button>
          {isRunning && (
            <Button
              variant="outlined"
              startIcon={<OpenIcon />}
              onClick={() =>
                window.open(`http://localhost:${app.containerConfig.webPort}`, '_blank')
              }
            >
              Splunk Web
            </Button>
          )}
        </Box>
      </Box>

      {error && (
        <Box mb={2}>
          <Typography color="error">{error}</Typography>
        </Box>
      )}

      {actionLoading && <LinearProgress style={{ marginBottom: 16 }} />}

      <Grid container spacing={3}>
        {/* Container Status Card */}
        <Grid item xs={12} md={6}>
          <InfoCard title="Container">
            <Box p={2}>
              <Box display="flex" alignItems="center" mb={2}>
                <Chip
                  label={containerStatus?.status || 'unknown'}
                  color={isRunning ? 'primary' : 'default'}
                  style={{ marginRight: 8 }}
                />
                {containerStatus?.webUrl && (
                  <Typography variant="body2" color="textSecondary">
                    {containerStatus.webUrl}
                  </Typography>
                )}
              </Box>

              {containerStatus?.resources && (
                <Box mb={2}>
                  <Typography variant="body2">
                    CPU: {containerStatus.resources.cpuPercent}%
                  </Typography>
                  <Typography variant="body2">
                    Memory: {containerStatus.resources.memoryUsageMb}MB / {containerStatus.resources.memoryLimitMb}MB
                  </Typography>
                </Box>
              )}

              <Divider style={{ margin: '16px 0' }} />

              <Box display="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
                {isRunning ? (
                  <>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<StopIcon />}
                      onClick={() => handleContainerAction('stop')}
                      disabled={actionLoading}
                    >
                      Stop
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<RestartIcon />}
                      onClick={() => handleContainerAction('restart')}
                      disabled={actionLoading}
                      style={{ marginLeft: 8 }}
                    >
                      Restart
                    </Button>
                  </>
                ) : (
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    startIcon={<StartIcon />}
                    onClick={() => handleContainerAction('start')}
                    disabled={actionLoading}
                  >
                    Start
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<BuildIcon />}
                  onClick={() => handleContainerAction('rebuild')}
                  disabled={actionLoading}
                  style={{ marginLeft: 8 }}
                >
                  Rebuild
                </Button>
              </Box>
            </Box>
          </InfoCard>
        </Grid>

        {/* Build Card */}
        <Grid item xs={12} md={6}>
          <InfoCard title="Build & Deploy">
            <Box p={2}>
              <Typography variant="body2" paragraph>
                Build the add-on using the UCC framework and install it into the running
                Splunk instance. The build output is mounted at{' '}
                <code>/opt/splunk/etc/apps/{app.appName}</code>.
              </Typography>

              <Button
                variant="contained"
                color="primary"
                startIcon={<BuildIcon />}
                onClick={handleBuild}
                disabled={actionLoading}
              >
                Build & Install
              </Button>

              {buildOutput && (
                <Paper
                  variant="outlined"
                  style={{
                    marginTop: 16,
                    padding: 12,
                    maxHeight: 200,
                    overflow: 'auto',
                    backgroundColor: '#1e1e1e',
                    color: '#d4d4d4',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {buildOutput}
                </Paper>
              )}
            </Box>
          </InfoCard>
        </Grid>

        {/* Git Status Card */}
        {app.repoUrl && (
          <Grid item xs={12} md={6}>
            <InfoCard title="Git Status">
              <Box p={2}>
                {gitStatus ? (
                  <>
                    <Typography variant="body2">
                      <strong>Branch:</strong> {gitStatus.branch}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Ahead:</strong> {gitStatus.ahead} / <strong>Behind:</strong>{' '}
                      {gitStatus.behind}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Modified:</strong> {gitStatus.modified.length} files
                    </Typography>
                    <Typography variant="body2">
                      <strong>Untracked:</strong> {gitStatus.untracked.length} files
                    </Typography>
                    <Typography variant="body2" style={{ marginTop: 8 }}>
                      <strong>Repo:</strong>{' '}
                      <a href={app.repoUrl} target="_blank" rel="noopener noreferrer">
                        {app.repoUrl}
                      </a>
                    </Typography>
                  </>
                ) : (
                  <Typography variant="body2" color="textSecondary">
                    Loading git status...
                  </Typography>
                )}
              </Box>
            </InfoCard>
          </Grid>
        )}

        {/* Configuration Summary */}
        <Grid item xs={12} md={6}>
          <InfoCard title="Configuration">
            <Box p={2}>
              <Typography variant="body2">
                <strong>Image:</strong> {app.containerConfig.splunkImage}
              </Typography>
              <Typography variant="body2">
                <strong>Ports:</strong> Web={app.containerConfig.webPort}, Mgmt=
                {app.containerConfig.mgmtPort}, HEC={app.containerConfig.hecPort}
              </Typography>
              <Typography variant="body2">
                <strong>Resources:</strong> {app.containerConfig.memoryLimit} RAM,{' '}
                {app.containerConfig.cpuLimit} CPUs
              </Typography>
              <Typography variant="body2">
                <strong>Index:</strong> idx_{app.appName.replace(/-/g, '_')}
              </Typography>
              <Divider style={{ margin: '12px 0' }} />
              <Typography variant="body2">
                <strong>Modular Inputs:</strong> {app.components.modularInputs.length}
              </Typography>
              <Typography variant="body2">
                <strong>Alert Actions:</strong> {app.components.alertActions.length}
              </Typography>
              <Typography variant="body2">
                <strong>Search Commands:</strong> {app.components.searchCommands.length}
              </Typography>
              <Typography variant="body2">
                <strong>Pre-installed Add-ons:</strong>{' '}
                {app.containerConfig.preInstalledAddons.length}
              </Typography>
            </Box>
          </InfoCard>
        </Grid>

        {/* Container Logs */}
        <Grid item xs={12}>
          <InfoCard title="Container Logs">
            <ContainerLogs appId={appId!} />
          </InfoCard>
        </Grid>
      </Grid>
    </Content>
  );
};
