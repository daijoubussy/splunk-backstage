import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '@backstage/core-plugin-api';
import { Content } from '@backstage/core-components';
import {
  Stepper,
  Step,
  StepLabel,
  Button,
  Typography,
  TextField,
  Grid,
  Card,
  CardContent,
  FormControlLabel,
  Checkbox,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Box,
  IconButton,
  Divider,
  CircularProgress,
} from '@material-ui/core';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type {
  CreateAppRequest,
  ModularInputConfig,
  AlertActionConfig,
  SearchCommandConfig,
  PreInstalledAddon,
  SplunkSystemSetting,
  InputParameter,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

const STEPS = [
  'Basic Information',
  'Components',
  'Container Settings',
  'GitHub & Review',
];

/**
 * Multi-step wizard for creating a new Splunk add-on app.
 * Walks users through:
 * 1. App identity (name, version, author)
 * 2. Component selection (modular inputs, alert actions, search commands)
 * 3. Container configuration (add-ons to install, system settings, resources)
 * 4. GitHub integration and final review
 */
export const AppCreationWizard = () => {
  const api = useApi(splunkAddonDevApiRef);
  const navigate = useNavigate();
  const [activeStep, setActiveStep] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();

  // ─── Step 1: Basic Information ──────────────────────────────────
  const [displayName, setDisplayName] = useState('');
  const [appName, setAppName] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [author, setAuthor] = useState('');

  // ─── Step 2: Components ─────────────────────────────────────────
  const [modularInputs, setModularInputs] = useState<ModularInputConfig[]>([]);
  const [alertActions, setAlertActions] = useState<AlertActionConfig[]>([]);
  const [searchCommands, setSearchCommands] = useState<SearchCommandConfig[]>([]);

  // ─── Step 3: Container Settings ─────────────────────────────────
  const [splunkImage, setSplunkImage] = useState('splunk/splunk:latest');
  const [adminPassword, setAdminPassword] = useState('changeme123');
  const [memoryLimit, setMemoryLimit] = useState('2g');
  const [cpuLimit, setCpuLimit] = useState('2.0');
  const [preInstalledAddons, setPreInstalledAddons] = useState<PreInstalledAddon[]>([]);
  const [systemSettings, setSystemSettings] = useState<SplunkSystemSetting[]>([]);

  // ─── Step 4: GitHub ─────────────────────────────────────────────
  const [createRepo, setCreateRepo] = useState(true);
  const [repoOwner, setRepoOwner] = useState('');

  // Auto-generate appName from displayName
  const handleDisplayNameChange = (value: string) => {
    setDisplayName(value);
    if (!appName || appName === autoAppName(displayName)) {
      setAppName(autoAppName(value));
    }
  };

  const autoAppName = (name: string) =>
    `TA-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  // ─── Component Builders ─────────────────────────────────────────

  const addModularInput = () => {
    setModularInputs([
      ...modularInputs,
      {
        name: '',
        title: '',
        description: '',
        inputType: 'modular',
        parameters: [],
      },
    ]);
  };

  const updateModularInput = (index: number, updates: Partial<ModularInputConfig>) => {
    const updated = [...modularInputs];
    updated[index] = { ...updated[index], ...updates };
    setModularInputs(updated);
  };

  const removeModularInput = (index: number) => {
    setModularInputs(modularInputs.filter((_, i) => i !== index));
  };

  const addAlertAction = () => {
    setAlertActions([
      ...alertActions,
      { name: '', label: '', description: '', parameters: [] },
    ]);
  };

  const updateAlertAction = (index: number, updates: Partial<AlertActionConfig>) => {
    const updated = [...alertActions];
    updated[index] = { ...updated[index], ...updates };
    setAlertActions(updated);
  };

  const removeAlertAction = (index: number) => {
    setAlertActions(alertActions.filter((_, i) => i !== index));
  };

  const addSearchCommand = () => {
    setSearchCommands([
      ...searchCommands,
      {
        name: '',
        description: '',
        commandType: 'streaming',
        arguments: [],
      },
    ]);
  };

  const updateSearchCommand = (index: number, updates: Partial<SearchCommandConfig>) => {
    const updated = [...searchCommands];
    updated[index] = { ...updated[index], ...updates };
    setSearchCommands(updated);
  };

  const removeSearchCommand = (index: number) => {
    setSearchCommands(searchCommands.filter((_, i) => i !== index));
  };

  const addPreInstalledAddon = () => {
    setPreInstalledAddons([
      ...preInstalledAddons,
      { name: '', source: '', sourceType: 'url' },
    ]);
  };

  const addSystemSetting = () => {
    setSystemSettings([
      ...systemSettings,
      { confFile: '', stanza: 'default', key: '', value: '' },
    ]);
  };

  // ─── Submit ─────────────────────────────────────────────────────

  const handleCreate = async () => {
    setCreating(true);
    setError(undefined);

    try {
      const request: CreateAppRequest = {
        displayName,
        appName,
        description,
        version,
        author,
        createRepo,
        repoOwner: repoOwner || undefined,
        containerConfig: {
          splunkImage,
          adminPassword,
          memoryLimit,
          cpuLimit,
          preInstalledAddons,
          systemSettings,
          webPort: 0,   // Auto-assigned by backend
          mgmtPort: 0,
          hecPort: 0,
          environment: {},
          extraMounts: [],
        },
        components: {
          modularInputs,
          alertActions,
          searchCommands,
          restEndpoints: [],
        },
      };

      const result = await api.createApp(request);
      navigate(`../app/${result.app.id}`);
    } catch (err: any) {
      setError(err.message);
      setCreating(false);
    }
  };

  const canProceed = (): boolean => {
    switch (activeStep) {
      case 0:
        return !!(displayName && appName && version && author);
      case 1:
        return true; // Components are optional
      case 2:
        return !!(splunkImage && adminPassword);
      case 3:
        return true;
      default:
        return false;
    }
  };

  // ─── Step Content Renderers ─────────────────────────────────────

  const renderBasicInfo = () => (
    <Grid container spacing={3}>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          required
          label="Display Name"
          value={displayName}
          onChange={e => handleDisplayNameChange(e.target.value)}
          helperText="Human-readable name (e.g., 'My Cloud Connector')"
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          required
          label="App Name"
          value={appName}
          onChange={e => setAppName(e.target.value)}
          helperText="Technical name used for namespacing (e.g., 'TA-my-cloud-connector')"
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          fullWidth
          multiline
          rows={3}
          label="Description"
          value={description}
          onChange={e => setDescription(e.target.value)}
          helperText="Describe what this add-on does"
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          required
          label="Version"
          value={version}
          onChange={e => setVersion(e.target.value)}
          helperText="Semantic version (e.g., 1.0.0)"
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          required
          label="Author"
          value={author}
          onChange={e => setAuthor(e.target.value)}
        />
      </Grid>
    </Grid>
  );

  const renderComponents = () => (
    <Grid container spacing={3}>
      {/* Modular Inputs */}
      <Grid item xs={12}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography variant="h6">Modular Inputs</Typography>
          <Button startIcon={<AddIcon />} onClick={addModularInput} size="small">
            Add Input
          </Button>
        </Box>
        {modularInputs.map((input, idx) => (
          <Card key={idx} variant="outlined" style={{ marginBottom: 16 }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2">Input #{idx + 1}</Typography>
                <IconButton size="small" onClick={() => removeModularInput(idx)}>
                  <DeleteIcon />
                </IconButton>
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Input Name"
                    value={input.name}
                    onChange={e => updateModularInput(idx, { name: e.target.value })}
                    helperText="e.g., my_api_input"
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Title"
                    value={input.title}
                    onChange={e => updateModularInput(idx, { title: e.target.value })}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Description"
                    value={input.description}
                    onChange={e => updateModularInput(idx, { description: e.target.value })}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        ))}
      </Grid>

      <Grid item xs={12}>
        <Divider />
      </Grid>

      {/* Alert Actions */}
      <Grid item xs={12}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography variant="h6">Alert Actions</Typography>
          <Button startIcon={<AddIcon />} onClick={addAlertAction} size="small">
            Add Action
          </Button>
        </Box>
        {alertActions.map((action, idx) => (
          <Card key={idx} variant="outlined" style={{ marginBottom: 16 }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2">Action #{idx + 1}</Typography>
                <IconButton size="small" onClick={() => removeAlertAction(idx)}>
                  <DeleteIcon />
                </IconButton>
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Action Name"
                    value={action.name}
                    onChange={e => updateAlertAction(idx, { name: e.target.value })}
                  />
                </Grid>
                <Grid item xs={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Label"
                    value={action.label}
                    onChange={e => updateAlertAction(idx, { label: e.target.value })}
                  />
                </Grid>
                <Grid item xs={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Description"
                    value={action.description}
                    onChange={e => updateAlertAction(idx, { description: e.target.value })}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        ))}
      </Grid>

      <Grid item xs={12}>
        <Divider />
      </Grid>

      {/* Search Commands */}
      <Grid item xs={12}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography variant="h6">Search Commands</Typography>
          <Button startIcon={<AddIcon />} onClick={addSearchCommand} size="small">
            Add Command
          </Button>
        </Box>
        {searchCommands.map((cmd, idx) => (
          <Card key={idx} variant="outlined" style={{ marginBottom: 16 }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2">Command #{idx + 1}</Typography>
                <IconButton size="small" onClick={() => removeSearchCommand(idx)}>
                  <DeleteIcon />
                </IconButton>
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Command Name"
                    value={cmd.name}
                    onChange={e => updateSearchCommand(idx, { name: e.target.value })}
                  />
                </Grid>
                <Grid item xs={4}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Type</InputLabel>
                    <Select
                      value={cmd.commandType}
                      onChange={e =>
                        updateSearchCommand(idx, {
                          commandType: e.target.value as SearchCommandConfig['commandType'],
                        })
                      }
                    >
                      <MenuItem value="streaming">Streaming</MenuItem>
                      <MenuItem value="generating">Generating</MenuItem>
                      <MenuItem value="reporting">Reporting</MenuItem>
                      <MenuItem value="eventing">Eventing</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Description"
                    value={cmd.description}
                    onChange={e => updateSearchCommand(idx, { description: e.target.value })}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        ))}
      </Grid>
    </Grid>
  );

  const renderContainerSettings = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Typography variant="h6" gutterBottom>
          Splunk Instance
        </Typography>
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Splunk Docker Image"
          value={splunkImage}
          onChange={e => setSplunkImage(e.target.value)}
          helperText="Docker image tag for Splunk Enterprise"
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Admin Password"
          type="password"
          value={adminPassword}
          onChange={e => setAdminPassword(e.target.value)}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Memory Limit"
          value={memoryLimit}
          onChange={e => setMemoryLimit(e.target.value)}
          helperText="e.g., 2g, 512m"
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="CPU Limit"
          value={cpuLimit}
          onChange={e => setCpuLimit(e.target.value)}
          helperText="Number of CPU cores (e.g., 2.0)"
        />
      </Grid>

      {/* Pre-installed Add-ons */}
      <Grid item xs={12}>
        <Divider />
        <Box display="flex" justifyContent="space-between" alignItems="center" mt={2} mb={1}>
          <Typography variant="h6">Pre-installed Add-ons</Typography>
          <Button startIcon={<AddIcon />} onClick={addPreInstalledAddon} size="small">
            Add Add-on
          </Button>
        </Box>
        <Typography variant="body2" color="textSecondary" gutterBottom>
          Add-ons to install when the container is first started.
        </Typography>
        {preInstalledAddons.map((addon, idx) => (
          <Card key={idx} variant="outlined" style={{ marginBottom: 8 }}>
            <CardContent>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Name"
                    value={addon.name}
                    onChange={e => {
                      const updated = [...preInstalledAddons];
                      updated[idx] = { ...updated[idx], name: e.target.value };
                      setPreInstalledAddons(updated);
                    }}
                  />
                </Grid>
                <Grid item xs={5}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Source URL / Path"
                    value={addon.source}
                    onChange={e => {
                      const updated = [...preInstalledAddons];
                      updated[idx] = { ...updated[idx], source: e.target.value };
                      setPreInstalledAddons(updated);
                    }}
                  />
                </Grid>
                <Grid item xs={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Source Type</InputLabel>
                    <Select
                      value={addon.sourceType}
                      onChange={e => {
                        const updated = [...preInstalledAddons];
                        updated[idx] = {
                          ...updated[idx],
                          sourceType: e.target.value as PreInstalledAddon['sourceType'],
                        };
                        setPreInstalledAddons(updated);
                      }}
                    >
                      <MenuItem value="url">URL</MenuItem>
                      <MenuItem value="splunkbase">Splunkbase</MenuItem>
                      <MenuItem value="local">Local</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={1}>
                  <IconButton
                    size="small"
                    onClick={() =>
                      setPreInstalledAddons(preInstalledAddons.filter((_, i) => i !== idx))
                    }
                  >
                    <DeleteIcon />
                  </IconButton>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        ))}
      </Grid>

      {/* System Settings */}
      <Grid item xs={12}>
        <Divider />
        <Box display="flex" justifyContent="space-between" alignItems="center" mt={2} mb={1}>
          <Typography variant="h6">System Settings</Typography>
          <Button startIcon={<AddIcon />} onClick={addSystemSetting} size="small">
            Add Setting
          </Button>
        </Box>
        <Typography variant="body2" color="textSecondary" gutterBottom>
          Splunk conf file settings to apply before the container starts.
        </Typography>
        {systemSettings.map((setting, idx) => (
          <Card key={idx} variant="outlined" style={{ marginBottom: 8 }}>
            <CardContent>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={2}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Conf File"
                    value={setting.confFile}
                    onChange={e => {
                      const updated = [...systemSettings];
                      updated[idx] = { ...updated[idx], confFile: e.target.value };
                      setSystemSettings(updated);
                    }}
                    helperText="e.g., server"
                  />
                </Grid>
                <Grid item xs={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Stanza"
                    value={setting.stanza}
                    onChange={e => {
                      const updated = [...systemSettings];
                      updated[idx] = { ...updated[idx], stanza: e.target.value };
                      setSystemSettings(updated);
                    }}
                    helperText="e.g., general"
                  />
                </Grid>
                <Grid item xs={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Key"
                    value={setting.key}
                    onChange={e => {
                      const updated = [...systemSettings];
                      updated[idx] = { ...updated[idx], key: e.target.value };
                      setSystemSettings(updated);
                    }}
                  />
                </Grid>
                <Grid item xs={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Value"
                    value={setting.value}
                    onChange={e => {
                      const updated = [...systemSettings];
                      updated[idx] = { ...updated[idx], value: e.target.value };
                      setSystemSettings(updated);
                    }}
                  />
                </Grid>
                <Grid item xs={1}>
                  <IconButton
                    size="small"
                    onClick={() =>
                      setSystemSettings(systemSettings.filter((_, i) => i !== idx))
                    }
                  >
                    <DeleteIcon />
                  </IconButton>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        ))}
      </Grid>
    </Grid>
  );

  const renderReview = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Typography variant="h6" gutterBottom>GitHub Integration</Typography>
      </Grid>
      <Grid item xs={12}>
        <FormControlLabel
          control={
            <Checkbox
              checked={createRepo}
              onChange={e => setCreateRepo(e.target.checked)}
            />
          }
          label="Create a GitHub repository for this add-on"
        />
      </Grid>
      {createRepo && (
        <Grid item xs={12} sm={6}>
          <TextField
            fullWidth
            label="Repository Owner (org/user)"
            value={repoOwner}
            onChange={e => setRepoOwner(e.target.value)}
            helperText="Leave blank to use default configured owner"
          />
        </Grid>
      )}

      <Grid item xs={12}>
        <Divider />
        <Typography variant="h6" style={{ marginTop: 16 }} gutterBottom>
          Review
        </Typography>
      </Grid>
      <Grid item xs={12}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" gutterBottom>
              {displayName} ({appName})
            </Typography>
            <Typography variant="body2" color="textSecondary" paragraph>
              {description || 'No description'}
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="body2">
                  <strong>Version:</strong> {version}
                </Typography>
                <Typography variant="body2">
                  <strong>Author:</strong> {author}
                </Typography>
                <Typography variant="body2">
                  <strong>Image:</strong> {splunkImage}
                </Typography>
                <Typography variant="body2">
                  <strong>Resources:</strong> {memoryLimit} RAM, {cpuLimit} CPUs
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="body2">
                  <strong>Modular Inputs:</strong> {modularInputs.length}
                </Typography>
                <Typography variant="body2">
                  <strong>Alert Actions:</strong> {alertActions.length}
                </Typography>
                <Typography variant="body2">
                  <strong>Search Commands:</strong> {searchCommands.length}
                </Typography>
                <Typography variant="body2">
                  <strong>Pre-installed Add-ons:</strong> {preInstalledAddons.length}
                </Typography>
                <Typography variant="body2">
                  <strong>System Settings:</strong> {systemSettings.length}
                </Typography>
                <Typography variant="body2">
                  <strong>GitHub Repo:</strong> {createRepo ? 'Yes' : 'No'}
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );

  const renderStepContent = () => {
    switch (activeStep) {
      case 0: return renderBasicInfo();
      case 1: return renderComponents();
      case 2: return renderContainerSettings();
      case 3: return renderReview();
      default: return null;
    }
  };

  return (
    <Content>
      <Box maxWidth={900} mx="auto" py={2}>
        <Typography variant="h4" gutterBottom>
          Create New Splunk Add-on
        </Typography>

        <Stepper activeStep={activeStep} alternativeLabel style={{ marginBottom: 24 }}>
          {STEPS.map(label => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {error && (
          <Box mb={2}>
            <Typography color="error">{error}</Typography>
          </Box>
        )}

        {renderStepContent()}

        <Box display="flex" justifyContent="space-between" mt={4}>
          <Button
            disabled={activeStep === 0}
            onClick={() => setActiveStep(prev => prev - 1)}
          >
            Back
          </Button>
          <Box>
            <Button
              onClick={() => navigate('..')}
              style={{ marginRight: 8 }}
            >
              Cancel
            </Button>
            {activeStep < STEPS.length - 1 ? (
              <Button
                variant="contained"
                color="primary"
                disabled={!canProceed()}
                onClick={() => setActiveStep(prev => prev + 1)}
              >
                Next
              </Button>
            ) : (
              <Button
                variant="contained"
                color="primary"
                disabled={creating || !canProceed()}
                onClick={handleCreate}
                startIcon={creating ? <CircularProgress size={20} /> : undefined}
              >
                {creating ? 'Creating...' : 'Create Add-on'}
              </Button>
            )}
          </Box>
        </Box>
      </Box>
    </Content>
  );
};
