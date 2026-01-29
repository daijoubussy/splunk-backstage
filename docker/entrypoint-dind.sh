#!/bin/bash
#
# Custom entrypoint for Splunk Add-on Dev Studio DinD containers.
#
# This script:
# 1. Performs pre-start configuration (index, HEC, system settings)
# 2. Starts supervisor which manages both Docker daemon and Splunk
# 3. Waits for both services to be ready
#

set -e

SPLUNK_HOME="${SPLUNK_HOME:-/opt/splunk}"
INDEX_NAME="${SPLUNK_ADD_INDEX:-}"

echo "[addon-dev-dind] Starting Splunk Add-on Dev Studio with DinD support..."

# ─── Pre-start Configuration ──────────────────────────────────────────────────

echo "[addon-dev-dind] Running pre-configuration..."

# Create the add-on's dedicated index configuration
if [ -n "$INDEX_NAME" ]; then
    echo "[addon-dev-dind] Configuring dedicated index: $INDEX_NAME"

    INDEX_CONF="$SPLUNK_HOME/etc/system/local/indexes.conf"
    mkdir -p "$(dirname "$INDEX_CONF")"

    if ! grep -q "^\[$INDEX_NAME\]" "$INDEX_CONF" 2>/dev/null; then
        cat >> "$INDEX_CONF" << EOF

[$INDEX_NAME]
homePath = \$SPLUNK_DB/$INDEX_NAME/db
coldPath = \$SPLUNK_DB/$INDEX_NAME/colddb
thawedPath = \$SPLUNK_DB/$INDEX_NAME/thaweddb
maxTotalDataSizeMB = 1024
frozenTimePeriodInSecs = 604800
EOF
        echo "[addon-dev-dind] Index $INDEX_NAME configured"
    fi
fi

# Apply system settings passed via ADDON_SETTINGS_* environment variables
for var in $(env | grep "^ADDON_SETTINGS_" | cut -d= -f1); do
    value="${!var}"
    setting="${var#ADDON_SETTINGS_}"

    conffile=$(echo "$setting" | cut -d'_' -f1-2 | sed 's/__.*$//')
    stanza=$(echo "$setting" | sed 's/^[^_]*__\([^_]*\)__.*/\1/')
    key=$(echo "$setting" | sed 's/^[^_]*__[^_]*__//')

    if [ -n "$conffile" ] && [ -n "$stanza" ] && [ -n "$key" ]; then
        conf_path="$SPLUNK_HOME/etc/system/local/${conffile}.conf"
        mkdir -p "$(dirname "$conf_path")"

        echo "[addon-dev-dind] Setting ${conffile}.conf [$stanza] $key = $value"

        if command -v crudini &>/dev/null; then
            crudini --set "$conf_path" "$stanza" "$key" "$value"
        else
            if ! grep -q "^\[$stanza\]" "$conf_path" 2>/dev/null; then
                echo -e "\n[$stanza]" >> "$conf_path"
            fi
            echo "$key = $value" >> "$conf_path"
        fi
    fi
done

# Configure Python path for debugging
export PYTHONPATH="${SPLUNK_HOME}/addon-workspace/package/lib:${PYTHONPATH:-}"

# Enable HEC if requested
if [ "${SPLUNK_HEC_ENABLE:-false}" = "true" ]; then
    echo "[addon-dev-dind] Enabling HTTP Event Collector"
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

# ─── Verify Docker requirements ───────────────────────────────────────────────

echo "[addon-dev-dind] Checking Docker prerequisites..."

# Ensure /var/run/docker exists
mkdir -p /var/run/docker

# Check if we're running in privileged mode (required for DinD)
if [ ! -w /sys/fs/cgroup ]; then
    echo "[addon-dev-dind] WARNING: Container may not be running in privileged mode."
    echo "[addon-dev-dind] Docker-in-Docker functionality may be limited."
fi

# ─── Start Supervisor ─────────────────────────────────────────────────────────

echo "[addon-dev-dind] Pre-configuration complete. Starting services via supervisor..."

# Start supervisor which manages both Docker daemon and Splunk
exec /usr/bin/supervisord -c /etc/supervisor/supervisord.conf
