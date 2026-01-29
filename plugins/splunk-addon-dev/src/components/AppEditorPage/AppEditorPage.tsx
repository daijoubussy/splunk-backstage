import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi } from '@backstage/core-plugin-api';
import {
  Box,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
  Button,
  Divider,
  CircularProgress,
  Snackbar,
} from '@material-ui/core';
import {
  ArrowBack as BackIcon,
  Save as SaveIcon,
  PlayArrow as RunIcon,
  BugReport as DebugIcon,
  Build as BuildIcon,
  Refresh as RefreshIcon,
  FolderOpen as FolderIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type {
  SplunkAddonApp,
  FileNode,
  FileContent,
  DebugSession,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';
import { FileTree } from '../FileTree/FileTree';
import { CodeEditor } from '../CodeEditor/CodeEditor';
import { DebugPanel } from '../DebugPanel/DebugPanel';

const FILE_TREE_WIDTH = 260;
const DEBUG_PANEL_HEIGHT = 300;

/**
 * Full IDE-like editor page with:
 * - File tree browser (left panel)
 * - Monaco code editor (center)
 * - Debug panel (bottom, shown during debug sessions)
 * - Toolbar (top: save, build, debug, run)
 */
export const AppEditorPage = () => {
  const { appId } = useParams<{ appId: string }>();
  const navigate = useNavigate();
  const api = useApi(splunkAddonDevApiRef);

  const [app, setApp] = useState<SplunkAddonApp>();
  const [fileTree, setFileTree] = useState<FileNode>();
  const [openFile, setOpenFile] = useState<FileContent>();
  const [editorContent, setEditorContent] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [building, setBuilding] = useState(false);
  const [debugSession, setDebugSession] = useState<DebugSession>();
  const [snackbarMsg, setSnackbarMsg] = useState<string>();
  const [error, setError] = useState<string>();

  // Load app and file tree
  useEffect(() => {
    if (!appId) return;
    (async () => {
      try {
        const [appData, tree] = await Promise.all([
          api.getApp(appId),
          api.getFileTree(appId),
        ]);
        setApp(appData);
        setFileTree(tree);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [appId]);

  const refreshFileTree = useCallback(async () => {
    if (!appId) return;
    try {
      const tree = await api.getFileTree(appId);
      setFileTree(tree);
    } catch {
      // Ignore
    }
  }, [appId, api]);

  const handleFileSelect = useCallback(async (filePath: string) => {
    if (!appId) return;
    if (isDirty) {
      if (!window.confirm('You have unsaved changes. Discard?')) return;
    }
    try {
      const content = await api.getFileContent(appId, filePath);
      setOpenFile(content);
      setEditorContent(content.content);
      setIsDirty(false);
    } catch (err: any) {
      setError(err.message);
    }
  }, [appId, api, isDirty]);

  const handleEditorChange = useCallback((value: string) => {
    setEditorContent(value);
    setIsDirty(true);
  }, []);

  const handleSave = useCallback(async () => {
    if (!appId || !openFile) return;
    setSaving(true);
    try {
      await api.saveFile({
        appId,
        path: openFile.path,
        content: editorContent,
      });
      setIsDirty(false);
      setSnackbarMsg('File saved');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }, [appId, openFile, editorContent, api]);

  const handleBuild = useCallback(async () => {
    if (!appId) return;
    setBuilding(true);
    try {
      const result = await api.buildAddon({
        appId,
        uccBuild: true,
        installAfterBuild: true,
      });
      setSnackbarMsg(result.success ? 'Build succeeded' : 'Build failed');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBuilding(false);
    }
  }, [appId, api]);

  const handleStartDebug = useCallback(async () => {
    if (!appId || !openFile) return;
    if (!openFile.path.endsWith('.py')) {
      setError('Debug is only supported for Python files');
      return;
    }

    try {
      // Determine script type from file path
      let scriptType: DebugSession['scriptType'] = 'custom_script';
      const filePath = openFile.path.toLowerCase();
      if (filePath.includes('input')) scriptType = 'modular_input';
      else if (filePath.includes('alert')) scriptType = 'alert_action';
      else if (filePath.includes('command') || filePath.includes('search'))
        scriptType = 'search_command';

      const session = await api.startDebugSession({
        appId,
        scriptPath: openFile.path,
        scriptType,
        breakpoints: [],
        environment: {},
        args: [],
      });
      setDebugSession(session);
      setSnackbarMsg(`Debug session started on port ${session.debugPort}`);
    } catch (err: any) {
      setError(err.message);
    }
  }, [appId, openFile, api]);

  const handleStopDebug = useCallback(async () => {
    if (!debugSession) return;
    try {
      await api.stopDebugSession(debugSession.id);
      setDebugSession(undefined);
      setSnackbarMsg('Debug session stopped');
    } catch (err: any) {
      setError(err.message);
    }
  }, [debugSession, api]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSave]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box display="flex" flexDirection="column" height="calc(100vh - 64px)">
      {/* Toolbar */}
      <Box
        display="flex"
        alignItems="center"
        px={1}
        py={0.5}
        style={{ backgroundColor: '#252526', borderBottom: '1px solid #3c3c3c' }}
      >
        <Tooltip title="Back to Dashboard">
          <IconButton size="small" onClick={() => navigate(`..`)} style={{ color: '#ccc' }}>
            <BackIcon />
          </IconButton>
        </Tooltip>
        <Typography
          variant="body2"
          style={{ color: '#ccc', marginLeft: 8, marginRight: 'auto' }}
        >
          {app?.displayName} &mdash;{' '}
          {openFile ? openFile.path : 'No file open'}
          {isDirty ? ' *' : ''}
        </Typography>

        <Tooltip title="Save (Ctrl+S)">
          <span>
            <IconButton
              size="small"
              onClick={handleSave}
              disabled={!isDirty || saving}
              style={{ color: isDirty ? '#fff' : '#666' }}
            >
              {saving ? <CircularProgress size={18} /> : <SaveIcon />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Refresh File Tree">
          <IconButton size="small" onClick={refreshFileTree} style={{ color: '#ccc' }}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Build & Install">
          <span>
            <IconButton
              size="small"
              onClick={handleBuild}
              disabled={building}
              style={{ color: '#ccc' }}
            >
              {building ? <CircularProgress size={18} /> : <BuildIcon />}
            </IconButton>
          </span>
        </Tooltip>
        <Divider orientation="vertical" flexItem style={{ margin: '4px 8px', backgroundColor: '#555' }} />
        {debugSession ? (
          <Button
            size="small"
            variant="outlined"
            onClick={handleStopDebug}
            style={{ color: '#f44', borderColor: '#f44' }}
          >
            Stop Debug
          </Button>
        ) : (
          <Tooltip title="Start Debug Session">
            <span>
              <IconButton
                size="small"
                onClick={handleStartDebug}
                disabled={!openFile || !openFile.path.endsWith('.py')}
                style={{ color: openFile?.path.endsWith('.py') ? '#4caf50' : '#666' }}
              >
                <DebugIcon />
              </IconButton>
            </span>
          </Tooltip>
        )}
      </Box>

      {/* Main Content */}
      <Box display="flex" flex={1} overflow="hidden">
        {/* File Tree */}
        <Box
          style={{
            width: FILE_TREE_WIDTH,
            minWidth: FILE_TREE_WIDTH,
            backgroundColor: '#252526',
            borderRight: '1px solid #3c3c3c',
            overflow: 'auto',
          }}
        >
          <Box p={1} display="flex" alignItems="center">
            <FolderIcon style={{ color: '#ccc', marginRight: 4, fontSize: 16 }} />
            <Typography variant="caption" style={{ color: '#ccc', textTransform: 'uppercase' }}>
              Explorer
            </Typography>
          </Box>
          {fileTree && (
            <FileTree
              node={fileTree}
              onFileSelect={handleFileSelect}
              selectedPath={openFile?.path}
            />
          )}
        </Box>

        {/* Editor + Debug Panel */}
        <Box display="flex" flexDirection="column" flex={1}>
          {/* Code Editor */}
          <Box flex={1} overflow="hidden">
            {openFile ? (
              <CodeEditor
                content={editorContent}
                language={openFile.language}
                filePath={openFile.path}
                onChange={handleEditorChange}
                debugSession={debugSession}
              />
            ) : (
              <Box
                display="flex"
                justifyContent="center"
                alignItems="center"
                height="100%"
                style={{ backgroundColor: '#1e1e1e' }}
              >
                <Typography style={{ color: '#555' }}>
                  Select a file from the explorer to start editing
                </Typography>
              </Box>
            )}
          </Box>

          {/* Debug Panel (shown during active debug session) */}
          {debugSession && (
            <Box
              style={{
                height: DEBUG_PANEL_HEIGHT,
                borderTop: '1px solid #3c3c3c',
                overflow: 'hidden',
              }}
            >
              <DebugPanel
                session={debugSession}
                onSessionUpdate={setDebugSession}
              />
            </Box>
          )}
        </Box>
      </Box>

      {/* Error/success snackbar */}
      <Snackbar
        open={!!snackbarMsg}
        autoHideDuration={3000}
        onClose={() => setSnackbarMsg(undefined)}
        message={snackbarMsg}
      />
      <Snackbar
        open={!!error}
        autoHideDuration={5000}
        onClose={() => setError(undefined)}
        message={error}
      />
    </Box>
  );
};
