import React, { useState } from 'react';
import {
  Box,
  Typography,
} from '@material-ui/core';
import {
  FolderOpen as FolderOpenIcon,
  Folder as FolderIcon,
  InsertDriveFile as FileIcon,
  Code as PythonIcon,
  Description as JsonIcon,
  Settings as ConfIcon,
} from '@material-ui/icons';
import type { FileNode } from '@splunk-backstage/plugin-splunk-addon-dev-common';

interface FileTreeProps {
  node: FileNode;
  onFileSelect: (path: string) => void;
  selectedPath?: string;
  depth?: number;
}

/**
 * Recursive file tree component for the editor sidebar.
 * Shows a VS Code-like file explorer with icons based on file type.
 */
export const FileTree = ({
  node,
  onFileSelect,
  selectedPath,
  depth = 0,
}: FileTreeProps) => {
  const [expanded, setExpanded] = useState(depth < 2);

  const getFileIcon = (name: string) => {
    if (name.endsWith('.py')) return <PythonIcon style={{ fontSize: 14, color: '#3572A5' }} />;
    if (name.endsWith('.json')) return <JsonIcon style={{ fontSize: 14, color: '#cbcb41' }} />;
    if (name.endsWith('.conf') || name.endsWith('.meta') || name.endsWith('.spec'))
      return <ConfIcon style={{ fontSize: 14, color: '#6d8086' }} />;
    return <FileIcon style={{ fontSize: 14, color: '#8c8c8c' }} />;
  };

  if (node.type === 'file') {
    const isSelected = node.path === selectedPath;
    return (
      <Box
        display="flex"
        alignItems="center"
        px={1}
        py={0.25}
        style={{
          paddingLeft: depth * 16 + 8,
          cursor: 'pointer',
          backgroundColor: isSelected ? '#37373d' : 'transparent',
          borderLeft: isSelected ? '2px solid #007acc' : '2px solid transparent',
        }}
        onClick={() => onFileSelect(node.path)}
        onMouseEnter={e => {
          if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = '#2a2d2e';
        }}
        onMouseLeave={e => {
          if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
        }}
      >
        <Box mr={0.5}>{getFileIcon(node.name)}</Box>
        <Typography
          variant="body2"
          style={{
            color: isSelected ? '#fff' : '#ccc',
            fontSize: '0.8rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {node.name}
        </Typography>
      </Box>
    );
  }

  // Directory
  return (
    <Box>
      <Box
        display="flex"
        alignItems="center"
        px={1}
        py={0.25}
        style={{
          paddingLeft: depth * 16 + 4,
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
        onMouseEnter={e => {
          (e.currentTarget as HTMLElement).style.backgroundColor = '#2a2d2e';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
        }}
      >
        <Box mr={0.5}>
          {expanded ? (
            <FolderOpenIcon style={{ fontSize: 14, color: '#dcb67a' }} />
          ) : (
            <FolderIcon style={{ fontSize: 14, color: '#dcb67a' }} />
          )}
        </Box>
        <Typography
          variant="body2"
          style={{
            color: '#ccc',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          {node.name}
        </Typography>
      </Box>
      {expanded && node.children?.map((child) => (
        <FileTree
          key={child.path || child.name}
          node={child}
          onFileSelect={onFileSelect}
          selectedPath={selectedPath}
          depth={depth + 1}
        />
      ))}
    </Box>
  );
};
