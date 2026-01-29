import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '@backstage/core-plugin-api';
import {
  Content,
  ContentHeader,
  SupportButton,
  EmptyState,
} from '@backstage/core-components';
import {
  Button,
  Card,
  CardContent,
  CardActions,
  Grid,
  Typography,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Box,
} from '@material-ui/core';
import {
  Add as AddIcon,
  PlayArrow as StartIcon,
  Stop as StopIcon,
  Refresh as RestartIcon,
  Code as EditorIcon,
  OpenInNew as OpenIcon,
  Delete as DeleteIcon,
  ViewModule as TemplatesIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type { SplunkAddonApp, AppStatus } from '@splunk-backstage/plugin-splunk-addon-dev-common';

const statusColors: Record<AppStatus, 'default' | 'primary' | 'secondary'> = {
  creating: 'default',
  stopped: 'default',
  starting: 'primary',
  running: 'primary',
  error: 'secondary',
  building: 'primary',
  debugging: 'secondary',
};

const statusLabels: Record<AppStatus, string> = {
  creating: 'Creating...',
  stopped: 'Stopped',
  starting: 'Starting...',
  running: 'Running',
  error: 'Error',
  building: 'Building...',
  debugging: 'Debugging',
};

/**
 * Lists all managed Splunk add-on apps with status and quick actions.
 */
export const AppListPage = () => {
  const api = useApi(splunkAddonDevApiRef);
  const navigate = useNavigate();
  const [apps, setApps] = useState<SplunkAddonApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const loadApps = async () => {
    try {
      setLoading(true);
      const result = await api.listApps();
      setApps(result);
      setError(undefined);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
    // Poll for status updates every 10 seconds
    const interval = setInterval(loadApps, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleContainerAction = async (
    appId: string,
    action: 'start' | 'stop' | 'restart',
  ) => {
    try {
      await api.containerAction({ appId, action });
      await loadApps();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (appId: string, appName: string) => {
    if (!window.confirm(`Delete "${appName}" and its container? This cannot be undone.`)) {
      return;
    }
    try {
      await api.deleteApp(appId);
      await loadApps();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading && apps.length === 0) {
    return (
      <Content>
        <Box display="flex" justifyContent="center" p={4}>
          <CircularProgress />
        </Box>
      </Content>
    );
  }

  return (
    <Content>
      <ContentHeader title="Add-on Apps">
        <Button
          variant="outlined"
          color="default"
          startIcon={<TemplatesIcon />}
          onClick={() => navigate('templates')}
          style={{ marginRight: 8 }}
        >
          Templates
        </Button>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => navigate('create')}
        >
          New Add-on
        </Button>
        <SupportButton>
          Manage Splunk add-on development environments. Each add-on runs
          in its own isolated Splunk Enterprise Docker container with optional
          Docker-in-Docker support for testing containerized services.
        </SupportButton>
      </ContentHeader>

      {error && (
        <Box mb={2}>
          <Typography color="error">{error}</Typography>
        </Box>
      )}

      {apps.length === 0 ? (
        <EmptyState
          title="No Add-ons Yet"
          description="Create your first Splunk add-on to get started with development."
          missing="content"
          action={
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={() => navigate('create')}
            >
              Create Add-on
            </Button>
          }
        />
      ) : (
        <Grid container spacing={3}>
          {apps.map((app) => (
            <Grid item xs={12} sm={6} md={4} key={app.id}>
              <Card>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                    <Typography variant="h6" gutterBottom>
                      {app.displayName}
                    </Typography>
                    <Chip
                      label={statusLabels[app.status]}
                      color={statusColors[app.status]}
                      size="small"
                    />
                  </Box>
                  <Typography variant="body2" color="textSecondary" gutterBottom>
                    {app.appName} v{app.version}
                  </Typography>
                  <Typography variant="body2" paragraph>
                    {app.description}
                  </Typography>
                  <Typography variant="caption" color="textSecondary">
                    Port: {app.containerConfig.webPort} | Author: {app.author}
                  </Typography>
                  {app.repoUrl && (
                    <Box mt={1}>
                      <Typography variant="caption" color="textSecondary">
                        Repo: {app.repoUrl}
                      </Typography>
                    </Box>
                  )}
                </CardContent>
                <CardActions>
                  {app.status === 'running' ? (
                    <>
                      <Tooltip title="Stop Container">
                        <IconButton
                          size="small"
                          onClick={() => handleContainerAction(app.id, 'stop')}
                        >
                          <StopIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Restart Container">
                        <IconButton
                          size="small"
                          onClick={() => handleContainerAction(app.id, 'restart')}
                        >
                          <RestartIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Open Splunk Web">
                        <IconButton
                          size="small"
                          onClick={() =>
                            window.open(
                              `http://localhost:${app.containerConfig.webPort}`,
                              '_blank',
                            )
                          }
                        >
                          <OpenIcon />
                        </IconButton>
                      </Tooltip>
                    </>
                  ) : (
                    <Tooltip title="Start Container">
                      <IconButton
                        size="small"
                        onClick={() => handleContainerAction(app.id, 'start')}
                      >
                        <StartIcon />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Open Editor">
                    <IconButton
                      size="small"
                      onClick={() => navigate(`app/${app.id}/editor`)}
                    >
                      <EditorIcon />
                    </IconButton>
                  </Tooltip>
                  <Box flexGrow={1} />
                  <Tooltip title="App Dashboard">
                    <Button
                      size="small"
                      color="primary"
                      onClick={() => navigate(`app/${app.id}`)}
                    >
                      Dashboard
                    </Button>
                  </Tooltip>
                  <Tooltip title="Delete App">
                    <IconButton
                      size="small"
                      onClick={() => handleDelete(app.id, app.displayName)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Tooltip>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Content>
  );
};
