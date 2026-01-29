import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '@backstage/core-plugin-api';
import {
  Content,
  ContentHeader,
  SupportButton,
} from '@backstage/core-components';
import {
  Grid,
  Card,
  CardContent,
  CardActions,
  Typography,
  Button,
  Chip,
  Box,
  TextField,
  MenuItem,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Switch,
} from '@material-ui/core';
import {
  Add as AddIcon,
  Storage as DataIcon,
  Notifications as AlertIcon,
  Build as EnrichmentIcon,
  Dashboard as VisIcon,
  Cloud as InfraIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type {
  AppTemplate,
  TemplateCategory,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

const categoryIcons: Record<TemplateCategory, React.ReactElement> = {
  'data-collection': <DataIcon />,
  'alerting': <AlertIcon />,
  'enrichment': <EnrichmentIcon />,
  'visualization': <VisIcon />,
  'infrastructure': <InfraIcon />,
};

const categoryColors: Record<TemplateCategory, string> = {
  'data-collection': '#2196f3',
  'alerting': '#ff9800',
  'enrichment': '#9c27b0',
  'visualization': '#4caf50',
  'infrastructure': '#607d8b',
};

const categoryLabels: Record<TemplateCategory, string> = {
  'data-collection': 'Data Collection',
  'alerting': 'Alerting',
  'enrichment': 'Enrichment',
  'visualization': 'Visualization',
  'infrastructure': 'Infrastructure',
};

interface CreateDialogState {
  open: boolean;
  template?: AppTemplate;
  appName: string;
  displayName: string;
  author: string;
  enableDinD: boolean;
  loading: boolean;
}

/**
 * Template Gallery for quickly creating add-ons from predefined patterns.
 */
export const TemplateGallery = () => {
  const api = useApi(splunkAddonDevApiRef);
  const navigate = useNavigate();

  const [templates, setTemplates] = useState<AppTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [filterCategory, setFilterCategory] = useState<TemplateCategory | 'all'>('all');

  const [dialog, setDialog] = useState<CreateDialogState>({
    open: false,
    appName: '',
    displayName: '',
    author: '',
    enableDinD: false,
    loading: false,
  });

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      const result = await api.listTemplates();
      setTemplates(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredTemplates = filterCategory === 'all'
    ? templates
    : templates.filter(t => t.category === filterCategory);

  const openCreateDialog = (template: AppTemplate) => {
    setDialog({
      open: true,
      template,
      appName: `TA-${template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      displayName: template.name,
      author: '',
      enableDinD: template.defaults.containerConfig?.enableDinD ?? false,
      loading: false,
    });
  };

  const closeDialog = () => {
    setDialog({
      open: false,
      appName: '',
      displayName: '',
      author: '',
      enableDinD: false,
      loading: false,
    });
  };

  const handleCreate = async () => {
    if (!dialog.template) return;

    setDialog(prev => ({ ...prev, loading: true }));

    try {
      const result = await api.createFromTemplate(dialog.template.id, {
        appName: dialog.appName,
        displayName: dialog.displayName,
        author: dialog.author,
        containerConfig: {
          enableDinD: dialog.enableDinD,
        },
      });

      closeDialog();
      navigate(`/splunk-addon-dev/app/${result.app.id}`);
    } catch (err: any) {
      setError(err.message);
      setDialog(prev => ({ ...prev, loading: false }));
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

  return (
    <Content>
      <ContentHeader title="Template Gallery">
        <SupportButton>
          Choose from pre-built templates to quickly scaffold common Splunk add-on patterns.
          Each template includes boilerplate code, configuration, and recommended dependencies.
        </SupportButton>
      </ContentHeader>

      {error && (
        <Box mb={2}>
          <Typography color="error">{error}</Typography>
        </Box>
      )}

      {/* Category Filter */}
      <Box mb={3}>
        <TextField
          select
          label="Filter by Category"
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value as TemplateCategory | 'all')}
          variant="outlined"
          size="small"
          style={{ minWidth: 200 }}
        >
          <MenuItem value="all">All Categories</MenuItem>
          {Object.entries(categoryLabels).map(([key, label]) => (
            <MenuItem key={key} value={key}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {/* Template Grid */}
      <Grid container spacing={3}>
        {filteredTemplates.map((template) => (
          <Grid item xs={12} sm={6} md={4} key={template.id}>
            <Card
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                borderTop: `4px solid ${categoryColors[template.category]}`,
              }}
            >
              <CardContent style={{ flexGrow: 1 }}>
                <Box display="flex" alignItems="center" mb={1}>
                  <Box
                    style={{
                      color: categoryColors[template.category],
                      marginRight: 8,
                    }}
                  >
                    {categoryIcons[template.category]}
                  </Box>
                  <Typography variant="h6">{template.name}</Typography>
                </Box>

                <Chip
                  label={categoryLabels[template.category]}
                  size="small"
                  style={{
                    backgroundColor: categoryColors[template.category],
                    color: '#fff',
                    marginBottom: 8,
                  }}
                />

                <Typography variant="body2" color="textSecondary" paragraph>
                  {template.description}
                </Typography>

                {/* Component Summary */}
                <Box>
                  {template.defaults.components.modularInputs.length > 0 && (
                    <Typography variant="caption" display="block">
                      {template.defaults.components.modularInputs.length} Modular Input(s)
                    </Typography>
                  )}
                  {template.defaults.components.alertActions.length > 0 && (
                    <Typography variant="caption" display="block">
                      {template.defaults.components.alertActions.length} Alert Action(s)
                    </Typography>
                  )}
                  {template.defaults.components.searchCommands.length > 0 && (
                    <Typography variant="caption" display="block">
                      {template.defaults.components.searchCommands.length} Search Command(s)
                    </Typography>
                  )}
                  {template.defaults.containerConfig?.enableDinD && (
                    <Chip
                      label="Docker-in-Docker"
                      size="small"
                      variant="outlined"
                      style={{ marginTop: 4 }}
                    />
                  )}
                </Box>
              </CardContent>

              <CardActions>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<AddIcon />}
                  onClick={() => openCreateDialog(template)}
                  fullWidth
                >
                  Use Template
                </Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Create from Template Dialog */}
      <Dialog open={dialog.open} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          Create from Template: {dialog.template?.name}
        </DialogTitle>
        <DialogContent>
          <Box display="flex" flexDirection="column" gap={2} pt={1}>
            <TextField
              label="App Name"
              value={dialog.appName}
              onChange={(e) => setDialog(prev => ({ ...prev, appName: e.target.value }))}
              helperText="Technical name (e.g., TA-my-addon)"
              fullWidth
              required
            />
            <TextField
              label="Display Name"
              value={dialog.displayName}
              onChange={(e) => setDialog(prev => ({ ...prev, displayName: e.target.value }))}
              helperText="Human-readable name"
              fullWidth
              required
              style={{ marginTop: 16 }}
            />
            <TextField
              label="Author"
              value={dialog.author}
              onChange={(e) => setDialog(prev => ({ ...prev, author: e.target.value }))}
              helperText="Your name or organization"
              fullWidth
              style={{ marginTop: 16 }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={dialog.enableDinD}
                  onChange={(e) => setDialog(prev => ({ ...prev, enableDinD: e.target.checked }))}
                />
              }
              label="Enable Docker-in-Docker (for testing containerized services)"
              style={{ marginTop: 8 }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog} disabled={dialog.loading}>
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            color="primary"
            variant="contained"
            disabled={dialog.loading || !dialog.appName || !dialog.displayName}
          >
            {dialog.loading ? <CircularProgress size={20} /> : 'Create Add-on'}
          </Button>
        </DialogActions>
      </Dialog>
    </Content>
  );
};
