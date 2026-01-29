import React, { useState, useEffect, useRef } from 'react';
import { useApi } from '@backstage/core-plugin-api';
import {
  Box,
  Tabs,
  Tab,
  Typography,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Chip,
  Divider,
} from '@material-ui/core';
import {
  PlayArrow as ContinueIcon,
  SkipNext as StepOverIcon,
  ArrowDownward as StepIntoIcon,
  ArrowUpward as StepOutIcon,
  Pause as PauseIcon,
  Stop as StopIcon,
} from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type {
  DebugSession,
  DebugEvent,
  StackFrame,
  Variable,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

interface DebugPanelProps {
  session: DebugSession;
  onSessionUpdate: (session: DebugSession | undefined) => void;
}

/**
 * Debug panel shown at the bottom of the editor during active debug sessions.
 *
 * Provides:
 * - Debug controls (Continue, Step Over, Step Into, Step Out, Pause, Stop)
 * - Variables pane showing locals and their values
 * - Call stack showing the current execution context
 * - Debug console output (stdout, stderr, logs)
 * - Breakpoints list
 *
 * Communicates with the backend DebugService via SSE for real-time updates
 * and REST for control actions.
 */
export const DebugPanel = ({ session, onSessionUpdate }: DebugPanelProps) => {
  const api = useApi(splunkAddonDevApiRef);
  const [activeTab, setActiveTab] = useState(0);
  const [stackFrames, setStackFrames] = useState<StackFrame[]>([]);
  const [variables, setVariables] = useState<Variable[]>([]);
  const [consoleOutput, setConsoleOutput] = useState<string[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Subscribe to debug events via SSE
  useEffect(() => {
    const unsubscribe = api.onDebugEvent(session.id, (event: DebugEvent) => {
      switch (event.type) {
        case 'stopped':
          if (event.stackFrames) {
            setStackFrames(event.stackFrames);
            if (event.stackFrames.length > 0) {
              setVariables(event.stackFrames[0].locals);
            }
          }
          // Update session state
          api.getDebugSession(session.id).then(s => onSessionUpdate(s)).catch(() => {});
          break;

        case 'continued':
          setStackFrames([]);
          setVariables([]);
          break;

        case 'output':
          if (event.output) {
            setConsoleOutput(prev => [...prev, event.output!]);
          }
          break;

        case 'exited':
          onSessionUpdate(undefined);
          break;

        case 'breakpoint':
          // Breakpoint verified/changed
          api.getDebugSession(session.id).then(s => onSessionUpdate(s)).catch(() => {});
          break;
      }
    });

    return unsubscribe;
  }, [session.id, api, onSessionUpdate]);

  // Auto-scroll console output
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [consoleOutput]);

  const handleControl = async (action: 'continue' | 'step_over' | 'step_into' | 'step_out' | 'pause' | 'stop') => {
    try {
      if (action === 'stop') {
        await api.stopDebugSession(session.id);
        onSessionUpdate(undefined);
        return;
      }
      await api.controlDebugSession({
        sessionId: session.id,
        action,
      });
    } catch {
      // Handle error silently
    }
  };

  const isPaused = session.state === 'paused';
  const isRunning = session.state === 'running';

  return (
    <Box display="flex" flexDirection="column" height="100%" style={{ backgroundColor: '#1e1e1e' }}>
      {/* Debug Toolbar */}
      <Box
        display="flex"
        alignItems="center"
        px={1}
        py={0.25}
        style={{ backgroundColor: '#323233', borderBottom: '1px solid #3c3c3c' }}
      >
        <Chip
          label={session.state}
          size="small"
          color={isPaused ? 'secondary' : isRunning ? 'primary' : 'default'}
          style={{ marginRight: 8 }}
        />

        <Typography variant="caption" style={{ color: '#999', marginRight: 'auto' }}>
          {session.scriptPath} ({session.scriptType})
        </Typography>

        <Tooltip title="Continue (F5)">
          <span>
            <IconButton size="small" onClick={() => handleControl('continue')} disabled={!isPaused}>
              <ContinueIcon style={{ color: isPaused ? '#4caf50' : '#555', fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Step Over (F10)">
          <span>
            <IconButton size="small" onClick={() => handleControl('step_over')} disabled={!isPaused}>
              <StepOverIcon style={{ color: isPaused ? '#2196f3' : '#555', fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Step Into (F11)">
          <span>
            <IconButton size="small" onClick={() => handleControl('step_into')} disabled={!isPaused}>
              <StepIntoIcon style={{ color: isPaused ? '#2196f3' : '#555', fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Step Out (Shift+F11)">
          <span>
            <IconButton size="small" onClick={() => handleControl('step_out')} disabled={!isPaused}>
              <StepOutIcon style={{ color: isPaused ? '#2196f3' : '#555', fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Divider orientation="vertical" flexItem style={{ margin: '4px 8px', backgroundColor: '#555' }} />
        <Tooltip title="Pause">
          <span>
            <IconButton size="small" onClick={() => handleControl('pause')} disabled={!isRunning}>
              <PauseIcon style={{ color: isRunning ? '#ff9800' : '#555', fontSize: 18 }} />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Stop (Shift+F5)">
          <IconButton size="small" onClick={() => handleControl('stop')}>
            <StopIcon style={{ color: '#f44336', fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Tab Content */}
      <Box display="flex" flex={1} overflow="hidden">
        <Tabs
          orientation="vertical"
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          style={{ borderRight: '1px solid #3c3c3c', minWidth: 120 }}
          indicatorColor="primary"
        >
          <Tab
            label="Variables"
            style={{ color: '#ccc', fontSize: '0.7rem', minHeight: 36, textTransform: 'none' }}
          />
          <Tab
            label="Call Stack"
            style={{ color: '#ccc', fontSize: '0.7rem', minHeight: 36, textTransform: 'none' }}
          />
          <Tab
            label="Console"
            style={{ color: '#ccc', fontSize: '0.7rem', minHeight: 36, textTransform: 'none' }}
          />
          <Tab
            label="Breakpoints"
            style={{ color: '#ccc', fontSize: '0.7rem', minHeight: 36, textTransform: 'none' }}
          />
        </Tabs>

        <Box flex={1} overflow="auto" p={1}>
          {/* Variables Tab */}
          {activeTab === 0 && (
            <Box>
              {variables.length === 0 ? (
                <Typography variant="body2" style={{ color: '#888' }}>
                  {isPaused ? 'No variables in scope' : 'Paused state required to view variables'}
                </Typography>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell style={{ color: '#999', borderColor: '#3c3c3c', padding: '2px 8px' }}>Name</TableCell>
                      <TableCell style={{ color: '#999', borderColor: '#3c3c3c', padding: '2px 8px' }}>Value</TableCell>
                      <TableCell style={{ color: '#999', borderColor: '#3c3c3c', padding: '2px 8px' }}>Type</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {variables.map((v, idx) => (
                      <TableRow key={idx}>
                        <TableCell style={{ color: '#9cdcfe', borderColor: '#3c3c3c', padding: '2px 8px', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {v.name}
                        </TableCell>
                        <TableCell style={{ color: '#ce9178', borderColor: '#3c3c3c', padding: '2px 8px', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {v.value}
                        </TableCell>
                        <TableCell style={{ color: '#4ec9b0', borderColor: '#3c3c3c', padding: '2px 8px', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {v.type}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Box>
          )}

          {/* Call Stack Tab */}
          {activeTab === 1 && (
            <Box>
              {stackFrames.length === 0 ? (
                <Typography variant="body2" style={{ color: '#888' }}>
                  {isPaused ? 'No stack frames' : 'Paused state required to view call stack'}
                </Typography>
              ) : (
                stackFrames.map((frame, idx) => (
                  <Box
                    key={frame.id}
                    px={1}
                    py={0.5}
                    style={{
                      backgroundColor: idx === 0 ? '#37373d' : 'transparent',
                      cursor: 'pointer',
                      borderLeft: idx === 0 ? '2px solid #ffcc00' : '2px solid transparent',
                    }}
                  >
                    <Typography
                      variant="body2"
                      style={{ color: '#ccc', fontFamily: 'monospace', fontSize: '0.8rem' }}
                    >
                      {frame.name}
                    </Typography>
                    <Typography
                      variant="caption"
                      style={{ color: '#888', fontFamily: 'monospace' }}
                    >
                      {frame.filePath}:{frame.line}
                    </Typography>
                  </Box>
                ))
              )}
            </Box>
          )}

          {/* Console Tab */}
          {activeTab === 2 && (
            <Box
              style={{
                fontFamily: 'monospace',
                fontSize: '0.8rem',
                color: '#ccc',
                whiteSpace: 'pre-wrap',
              }}
            >
              {consoleOutput.length === 0 ? (
                <Typography variant="body2" style={{ color: '#888' }}>
                  Debug console output will appear here...
                </Typography>
              ) : (
                consoleOutput.map((line, idx) => (
                  <div key={idx} style={{ padding: '1px 0' }}>
                    {line}
                  </div>
                ))
              )}
              <div ref={consoleEndRef} />
            </Box>
          )}

          {/* Breakpoints Tab */}
          {activeTab === 3 && (
            <Box>
              {session.breakpoints.length === 0 ? (
                <Typography variant="body2" style={{ color: '#888' }}>
                  No breakpoints set. Click the line number gutter in the editor to add breakpoints.
                </Typography>
              ) : (
                session.breakpoints.map((bp) => (
                  <Box
                    key={bp.id}
                    display="flex"
                    alignItems="center"
                    px={1}
                    py={0.5}
                  >
                    <Box
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        backgroundColor: bp.enabled ? '#e51400' : '#666',
                        marginRight: 8,
                      }}
                    />
                    <Typography
                      variant="body2"
                      style={{
                        color: bp.enabled ? '#ccc' : '#888',
                        fontFamily: 'monospace',
                        fontSize: '0.8rem',
                      }}
                    >
                      {bp.filePath}:{bp.line}
                      {bp.condition && ` (${bp.condition})`}
                    </Typography>
                    {bp.verified && (
                      <Chip
                        label="verified"
                        size="small"
                        style={{ marginLeft: 8, height: 16, fontSize: '0.65rem' }}
                      />
                    )}
                  </Box>
                ))
              )}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
};
