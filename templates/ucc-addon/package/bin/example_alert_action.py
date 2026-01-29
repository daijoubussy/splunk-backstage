"""
Example Alert Action for Splunk Add-on Dev Studio.

This template demonstrates a UCC-compatible alert action that:
- Processes alert trigger data
- Accesses configuration from UCC global settings
- Sends notifications/data to an external system
- Is fully compatible with debugpy for step-through debugging

To debug this script:
1. Open this file in the Add-on Dev Studio editor
2. Set breakpoints in the process_event function
3. Click the Debug button - the script will run with test alert data
4. Step through to inspect how alert data flows through your logic
"""

import import_declare_test  # noqa: F401

import sys
import json
import os

from splunklib.modularinput import Script
from solnlib import log

APP_NAME = "__APP_NAME__"
ADDON_NAME = "__ADDON_NAME__"

logger = log.Logs().get_logger(f"{ADDON_NAME}_alert_action")


def process_event(helper, *args, **kwargs):
    """
    Main alert action handler. Called when a saved search triggers.

    :param helper: Alert action helper providing:
        - helper.settings: All alert action parameters
        - helper.log_info/debug/warning/error: Logging
        - helper.send_http_request: Make HTTP requests
        - helper.get_param: Get parameter by name
        - helper.get_global_setting: Get global UCC config value
        - helper.get_events: Get the events that triggered the alert
    """
    helper.log_info("Example alert action triggered")

    # ─── Access alert action parameters ────────────────────────────
    target_url = helper.get_param("target_url")
    severity = helper.get_param("severity")

    helper.log_debug(f"Target URL: {target_url}")
    helper.log_debug(f"Severity: {severity}")

    # ─── Access global UCC configuration ───────────────────────────
    # account_name = helper.get_param("account")
    # account = helper.get_global_setting("account", account_name)

    # ─── Process trigger events ────────────────────────────────────
    events = helper.get_events()
    event_count = 0

    for event in events:
        event_count += 1
        helper.log_debug(f"Processing event {event_count}: {json.dumps(event)}")

        # ─── YOUR ALERT ACTION LOGIC HERE ──────────────────────────
        #
        # Example: Send each event to an external webhook
        #
        # payload = {
        #     "severity": severity,
        #     "event": event,
        #     "search_name": helper.settings.get("search_name", ""),
        #     "trigger_time": helper.settings.get("trigger_time", ""),
        # }
        #
        # response = helper.send_http_request(
        #     url=target_url,
        #     method="POST",
        #     headers={"Content-Type": "application/json"},
        #     payload=json.dumps(payload),
        #     verify=True,
        # )
        #
        # if response.status_code != 200:
        #     helper.log_error(
        #         f"Failed to send event: {response.status_code} {response.text}"
        #     )
        #     return 1

    helper.log_info(f"Processed {event_count} events successfully")
    return 0
