"""
Example Custom Search Command for Splunk Add-on Dev Studio.

This template demonstrates a UCC-compatible streaming search command that:
- Processes events one at a time (streaming)
- Accepts arguments via SPL syntax
- Can be debugged step-by-step with debugpy

Usage in Splunk SPL:
    | search index=main | exampletransform field=message uppercase=true

To debug this script:
1. Open this file in the Add-on Dev Studio editor
2. Set breakpoints in the stream method
3. Click the Debug button to launch with test data
4. Step through to see how each event is processed
"""

import import_declare_test  # noqa: F401

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lib"))

from splunklib.searchcommands import (
    dispatch,
    StreamingCommand,
    Configuration,
    Option,
    validators,
)


@Configuration()
class ExampleTransformCommand(StreamingCommand):
    """
    A streaming search command that transforms field values.

    ##Syntax

    | exampletransform field=<fieldname> uppercase=<bool>

    ##Description

    Transforms the specified field's value. If uppercase is true,
    converts the value to uppercase. Otherwise, converts to lowercase.

    ##Example

    Transform the 'message' field to uppercase:

    | search index=main | exampletransform field=message uppercase=true
    """

    field = Option(
        doc="The field to transform",
        require=True,
    )

    uppercase = Option(
        doc="If true, convert to uppercase; if false, lowercase",
        require=False,
        default="true",
        validate=validators.Boolean(),
    )

    def stream(self, records):
        """
        Process each event in the search results.

        This is the main processing method. Set breakpoints here
        to debug how events flow through the command.

        :param records: Iterator of event dictionaries
        :yields: Modified event dictionaries
        """
        field_name = self.field
        to_upper = self.uppercase

        self.logger.info(
            f"ExampleTransform: field={field_name}, uppercase={to_upper}"
        )

        for record in records:
            # ─── YOUR SEARCH COMMAND LOGIC HERE ────────────────────
            if field_name in record:
                value = str(record[field_name])
                if to_upper:
                    record[field_name] = value.upper()
                else:
                    record[field_name] = value.lower()

                # Add a metadata field showing the transformation
                record[f"{field_name}_transformed"] = True

            yield record


dispatch(ExampleTransformCommand, sys.argv, sys.stdin, sys.stdout, __name__)
