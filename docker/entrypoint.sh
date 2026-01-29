#!/bin/bash
#
# Custom entrypoint for Splunk Add-on Dev Studio containers.
#
# This script runs BEFORE the standard Splunk entrypoint to:
# 1. Create the add-on's dedicated index
# 2. Apply any system configuration settings
# 3. Set up the Python path for debugging
# 4. Configure HEC (HTTP Event Collector) if needed
#

set -e

# ─── Pre-start Configuration ──────────────────────────────────────────────────

SPLUNK_HOME="${SPLUNK_HOME:-/opt/splunk}"
INDEX_NAME="${SPLUNK_ADD_INDEX:-}"

echo "[addon-dev] Starting pre-configuration..."

# Create the add-on's dedicated index configuration
if [ -n "$INDEX_NAME" ]; then
    echo "[addon-dev] Configuring dedicated index: $INDEX_NAME"

    INDEX_CONF="$SPLUNK_HOME/etc/system/local/indexes.conf"
    mkdir -p "$(dirname "$INDEX_CONF")"

    # Only add if not already present
    if ! grep -q "^\[$INDEX_NAME\]" "$INDEX_CONF" 2>/dev/null; then
        cat >> "$INDEX_CONF" << EOF

[$INDEX_NAME]
homePath = \$SPLUNK_DB/$INDEX_NAME/db
coldPath = \$SPLUNK_DB/$INDEX_NAME/colddb
thawedPath = \$SPLUNK_DB/$INDEX_NAME/thaweddb
maxTotalDataSizeMB = 1024
frozenTimePeriodInSecs = 604800
EOF
        echo "[addon-dev] Index $INDEX_NAME configured"
    fi
fi

# Apply system settings passed via ADDON_SETTINGS_* environment variables
# Format: ADDON_SETTINGS_<conffile>__<stanza>__<key>=<value>
# Example: ADDON_SETTINGS_server__general__serverName=dev-instance
for var in $(env | grep "^ADDON_SETTINGS_" | cut -d= -f1); do
    value="${!var}"
    setting="${var#ADDON_SETTINGS_}"

    # Parse the conf file, stanza, and key from the variable name
    conffile=$(echo "$setting" | cut -d'_' -f1-2 | sed 's/__.*$//')
    stanza=$(echo "$setting" | sed 's/^[^_]*__\([^_]*\)__.*/\1/')
    key=$(echo "$setting" | sed 's/^[^_]*__[^_]*__//')

    if [ -n "$conffile" ] && [ -n "$stanza" ] && [ -n "$key" ]; then
        conf_path="$SPLUNK_HOME/etc/system/local/${conffile}.conf"
        mkdir -p "$(dirname "$conf_path")"

        echo "[addon-dev] Setting ${conffile}.conf [$stanza] $key = $value"

        # Use crudini if available, otherwise manual append
        if command -v crudini &>/dev/null; then
            crudini --set "$conf_path" "$stanza" "$key" "$value"
        else
            # Ensure stanza exists
            if ! grep -q "^\[$stanza\]" "$conf_path" 2>/dev/null; then
                echo -e "\n[$stanza]" >> "$conf_path"
            fi
            echo "$key = $value" >> "$conf_path"
        fi
    fi
done

# Configure Python path to include debugpy and addon libraries
export PYTHONPATH="${SPLUNK_HOME}/addon-workspace/package/lib:${PYTHONPATH:-}"

# Verify UCC framework availability for in-container builds
if command -v ucc-gen &>/dev/null; then
    UCC_VERSION=$(ucc-gen --version 2>/dev/null || echo "unknown")
    echo "[addon-dev] UCC framework available: ${UCC_VERSION}"
else
    echo "[addon-dev] WARNING: ucc-gen not found in PATH — in-container builds will use fallback"
fi

# Enable HEC if requested
if [ "${SPLUNK_HEC_ENABLE:-false}" = "true" ]; then
    echo "[addon-dev] Enabling HTTP Event Collector"
    HEC_CONF="$SPLUNK_HOME/etc/system/local/inputs.conf"
    mkdir -p "$(dirname "$HEC_CONF")"

    if ! grep -q "\[http\]" "$HEC_CONF" 2>/dev/null; then
        cat >> "$HEC_CONF" << EOF

[http]
disabled = 0
port = 8088

[http://addon-dev-token]
disabled = 0
token = ${SPLUNK_HEC_TOKEN:-addon-dev-default-token}
index = ${INDEX_NAME:-main}
sourcetype = _json
EOF
    fi
fi

echo "[addon-dev] Pre-configuration complete. Starting Splunk..."

# ─── Hand off to the standard Splunk entrypoint ───────────────────────────────
exec /sbin/entrypoint.sh "$@"
