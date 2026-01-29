import React, { useState, useEffect, useRef } from 'react';
import { useApi } from '@backstage/core-plugin-api';
import {
  Box,
  Button,
  Typography,
  FormControlLabel,
  Switch,
} from '@material-ui/core';
import { Refresh as RefreshIcon } from '@material-ui/icons';
import { splunkAddonDevApiRef } from '@splunk-backstage/plugin-splunk-addon-dev-common';

interface ContainerLogsProps {
  appId: string;
}

/**
 * Displays container logs with auto-refresh and auto-scroll.
 */
export const ContainerLogs = ({ appId }: ContainerLogsProps) => {
  const api = useApi(splunkAddonDevApiRef);
  const [logs, setLogs] = useState<string[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState<string>();
  const logsEndRef = useRef<HTMLDivElement>(null);

  const loadLogs = async () => {
    try {
      const result = await api.getContainerLogs(appId, 200);
      setLogs(result);
      setError(undefined);
    } catch (err: any) {
      if (!err.message.includes('not found')) {
        setError(err.message);
      }
    }
  };

  useEffect(() => {
    loadLogs();
    if (autoRefresh) {
      const interval = setInterval(loadLogs, 5000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [appId, autoRefresh]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" p={1}>
        <FormControlLabel
          control={
            <Switch
              checked={autoRefresh}
              onChange={e => setAutoRefresh(e.target.checked)}
              size="small"
            />
          }
          label="Auto-refresh"
        />
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={loadLogs}
        >
          Refresh
        </Button>
      </Box>

      {error && (
        <Typography color="error" variant="body2" style={{ padding: 8 }}>
          {error}
        </Typography>
      )}

      <Box
        style={{
          backgroundColor: '#1e1e1e',
          color: '#cccccc',
          fontFamily: '"Cascadia Code", "Fira Code", "JetBrains Mono", monospace',
          fontSize: '0.8rem',
          lineHeight: 1.4,
          padding: 12,
          maxHeight: 400,
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {logs.length === 0 ? (
          <Typography
            variant="body2"
            style={{ color: '#666', fontStyle: 'italic' }}
          >
            No logs available. Container may not be running.
          </Typography>
        ) : (
          logs.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))
        )}
        <div ref={logsEndRef} />
      </Box>
    </Box>
  );
};
