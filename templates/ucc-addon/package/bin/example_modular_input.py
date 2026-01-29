"""
Example Modular Input for Splunk Add-on Dev Studio.

This template demonstrates a UCC-compatible modular input that:
- Uses splunklib for the modular input framework
- Uses solnlib for configuration management and logging
- Implements checkpointing for reliable data collection
- Is fully compatible with debugpy for step-through debugging

To debug this script:
1. Open this file in the Add-on Dev Studio editor
2. Set breakpoints by clicking the line number gutter
3. Click the Debug button (bug icon) in the toolbar
4. The script will pause at your breakpoints
5. Use the debug panel to step through, inspect variables, etc.
"""

import import_declare_test  # noqa: F401

import sys
import json
import time

from splunklib import modularinput as smi
from solnlib import conf_manager, log
from solnlib.modular_input import checkpointer

# ─── Constants ─────────────────────────────────────────────────────────────────

APP_NAME = "__APP_NAME__"
ADDON_NAME = "__ADDON_NAME__"


def logger_for_input(input_name: str) -> log.Logs:
    """Create a logger instance namespaced to this input."""
    return log.Logs().get_logger(
        f"{ADDON_NAME}_{input_name}",
    )


class ExampleModularInput(smi.Script):
    """
    Example modular input that collects data from an API endpoint.

    This input supports:
    - Interval-based collection
    - Checkpoint-based incremental collection
    - Account-based authentication via UCC configuration
    - Configurable log levels
    """

    def get_scheme(self) -> smi.Scheme:
        """Define the input's scheme (parameters it accepts)."""
        scheme = smi.Scheme("Example Input")
        scheme.description = "Collects data from an example API endpoint."
        scheme.use_external_validation = True
        scheme.streaming_mode_xml = True
        scheme.use_single_instance = False

        scheme.add_argument(
            smi.Argument(
                "account",
                title="Account",
                description="Account to use for authentication.",
                required_on_create=True,
                data_type=smi.Argument.data_type_string,
            )
        )

        scheme.add_argument(
            smi.Argument(
                "api_endpoint",
                title="API Endpoint",
                description="The API endpoint URL to collect data from.",
                required_on_create=True,
                data_type=smi.Argument.data_type_string,
            )
        )

        return scheme

    def validate_input(self, definition: smi.ValidationDefinition) -> None:
        """Validate input parameters before saving."""
        api_endpoint = definition.parameters.get("api_endpoint", "")
        if not api_endpoint.startswith(("http://", "https://")):
            raise ValueError("API endpoint must start with http:// or https://")

    def stream_events(
        self, inputs: smi.InputDefinition, event_writer: smi.EventWriter
    ) -> None:
        """
        Main data collection loop. Called by splunkd on each interval.

        This is the method where you put your data collection logic.
        Set a breakpoint here to debug the collection process.
        """
        for input_name, input_item in inputs.inputs.items():
            normalized_input_name = input_name.split("/")[-1]
            logger = logger_for_input(normalized_input_name)

            logger.info(f"Starting collection for input: {normalized_input_name}")

            try:
                # Get configuration
                session_key = inputs.metadata.get("session_key")
                account_name = input_item.get("account")
                api_endpoint = input_item.get("api_endpoint")
                index = input_item.get("index", "default")

                # ─── Get account credentials from UCC configuration ────
                cfm = conf_manager.ConfManager(
                    session_key,
                    APP_NAME,
                    realm=f"__REST_REALM__",
                )
                account_conf = cfm.get_conf("account")
                account = account_conf.get(account_name)
                username = account.get("username")
                # password = account.get("password")  # Decrypted automatically

                # ─── Load checkpoint for incremental collection ────────
                ckpt = checkpointer.FileCheckpointer(
                    f"/opt/splunk/var/lib/splunk/modinputs/{ADDON_NAME}"
                )
                last_checkpoint = ckpt.get(normalized_input_name)
                since = last_checkpoint.get("last_id", 0) if last_checkpoint else 0

                logger.info(
                    f"Collecting from {api_endpoint} as {username}, since={since}"
                )

                # ─── YOUR DATA COLLECTION LOGIC HERE ───────────────────
                #
                # Replace this with actual API calls, data processing, etc.
                #
                # Example: Simulate collecting events
                collected_events = [
                    {
                        "id": since + i + 1,
                        "message": f"Event {since + i + 1} from {api_endpoint}",
                        "timestamp": time.time(),
                        "source": normalized_input_name,
                    }
                    for i in range(5)
                ]

                # ─── Write events to Splunk ────────────────────────────
                for event_data in collected_events:
                    event = smi.Event(
                        data=json.dumps(event_data),
                        index=index,
                        sourcetype=f"{ADDON_NAME}:example",
                        source=normalized_input_name,
                        time=event_data.get("timestamp"),
                    )
                    event_writer.write_event(event)

                # ─── Update checkpoint ─────────────────────────────────
                if collected_events:
                    last_id = collected_events[-1]["id"]
                    ckpt.update(normalized_input_name, {"last_id": last_id})
                    logger.info(
                        f"Collected {len(collected_events)} events, checkpoint={last_id}"
                    )

            except Exception:
                logger.exception(
                    f"Exception during collection for input: {normalized_input_name}"
                )
                raise


if __name__ == "__main__":
    exit_code = ExampleModularInput().run(sys.argv)
    sys.exit(exit_code)
