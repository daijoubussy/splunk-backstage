#!/usr/bin/env python3
"""
UCC CLI wrapper for Splunk Add-on Dev Studio.

This module provides a direct Python interface to the splunk-add-on-ucc-framework
(ucc-gen) toolchain, invoked by the Backstage backend via child_process.

It supports three operations:
  - init:     Scaffold a new UCC add-on project from scratch
  - build:    Run ucc-gen build to compile the add-on package
  - package:  Create a distributable .tar.gz / .spl from build output

Usage:
  python3 ucc_wrapper.py init    --config <json>
  python3 ucc_wrapper.py build   --source <dir> [--output <dir>] [--ta-version <ver>]
  python3 ucc_wrapper.py package --build-dir <dir> --output <path>

All output is JSON on stdout for the Node.js backend to parse.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tarfile
import traceback
from pathlib import Path


def emit(result: dict) -> None:
    """Write a JSON result to stdout and exit."""
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


def emit_error(message: str, details: str = "") -> None:
    emit({"success": False, "error": message, "details": details})


# ─── Init ─────────────────────────────────────────────────────────────────────

def cmd_init(args: argparse.Namespace) -> None:
    """
    Initialize a new UCC add-on project.

    Accepts a JSON config blob (from --config or --config-file) describing the
    add-on metadata and components, and creates the full project structure
    including globalConfig.json, app.manifest, Python source stubs, and
    requirements.txt.

    This replaces the TypeScript-side scaffolding — the single source of truth
    for project structure is now this Python code, which can import and use the
    UCC framework's own utilities directly.
    """
    if args.config_file:
        with open(args.config_file) as f:
            config = json.load(f)
    elif args.config:
        config = json.loads(args.config)
    else:
        emit_error("Either --config or --config-file is required")
        return

    addon_name = config["appName"]
    display_name = config.get("displayName", addon_name)
    version = config.get("version", "1.0.0")
    author = config.get("author", "")
    description = config.get("description", "")
    output_dir = args.output or os.getcwd()
    addon_dir = os.path.join(output_dir, addon_name)

    if os.path.exists(addon_dir) and not args.force:
        emit_error(f"Directory already exists: {addon_dir}", "Use --force to overwrite")
        return

    try:
        _scaffold_project(
            addon_dir=addon_dir,
            addon_name=addon_name,
            display_name=display_name,
            version=version,
            author=author,
            description=description,
            components=config.get("components", {}),
        )

        emit({
            "success": True,
            "addonDir": addon_dir,
            "message": f"Initialized UCC add-on project: {addon_name}",
            "files": _list_files(addon_dir),
        })
    except Exception as e:
        emit_error(f"Init failed: {e}", traceback.format_exc())


def _scaffold_project(
    addon_dir: str,
    addon_name: str,
    display_name: str,
    version: str,
    author: str,
    description: str,
    components: dict,
) -> None:
    """Create the full UCC project directory structure and files."""

    rest_root = addon_name.replace("-", "_")

    # ── Directory layout ────────────────────────────────────────────
    dirs = [
        "package/bin",
        "package/lib",
        "package/default",
        "package/default/data/ui/views",
        "package/default/data/ui/nav",
        "package/metadata",
        "package/static",
        "package/appserver/static",
        "package/README",
        "output",
        "tests",
        "lib",
    ]
    for d in dirs:
        os.makedirs(os.path.join(addon_dir, d), exist_ok=True)

    # ── globalConfig.json ───────────────────────────────────────────
    global_config = _build_global_config(
        addon_name, display_name, version, rest_root, components
    )
    _write_json(os.path.join(addon_dir, "globalConfig.json"), global_config)

    # ── app.manifest ────────────────────────────────────────────────
    manifest = _build_manifest(addon_name, display_name, version, author, description)
    _write_json(os.path.join(addon_dir, "app.manifest"), manifest)

    # ── package/default/app.conf ────────────────────────────────────
    _write_file(
        os.path.join(addon_dir, "package/default/app.conf"),
        _build_app_conf(addon_name, display_name, version, author, description),
    )

    # ── package/metadata/default.meta ───────────────────────────────
    _write_file(
        os.path.join(addon_dir, "package/metadata/default.meta"),
        "[]\nexport = system\n",
    )

    # ── package/default/data/ui/nav/default.xml ─────────────────────
    _write_file(
        os.path.join(addon_dir, "package/default/data/ui/nav/default.xml"),
        '<nav search_view="search">\n'
        '  <view name="inputs" default="true" label="Inputs" />\n'
        '  <view name="configuration" label="Configuration" />\n'
        '  <view name="search" />\n'
        "</nav>\n",
    )

    # ── import_declare_test.py ──────────────────────────────────────
    _write_file(
        os.path.join(addon_dir, "package/bin/import_declare_test.py"),
        _build_import_declare(rest_root),
    )

    # ── Python source files per component ───────────────────────────
    modular_inputs = components.get("modularInputs", [])
    alert_actions = components.get("alertActions", [])
    search_commands = components.get("searchCommands", [])

    for mi in modular_inputs:
        _write_file(
            os.path.join(addon_dir, f"package/bin/{mi['name']}.py"),
            _build_modular_input_source(addon_name, rest_root, mi),
        )

    for aa in alert_actions:
        _write_file(
            os.path.join(addon_dir, f"package/bin/{aa['name']}.py"),
            _build_alert_action_source(addon_name, rest_root, aa),
        )

    for sc in search_commands:
        _write_file(
            os.path.join(addon_dir, f"package/bin/{sc['name']}.py"),
            _build_search_command_source(addon_name, rest_root, sc),
        )

    # ── .conf.spec files ────────────────────────────────────────────
    if modular_inputs:
        spec = ""
        for mi in modular_inputs:
            spec += f"[{mi['name']}://<name>]\n"
            for p in mi.get("parameters", []):
                spec += f"{p['name']} = <{p.get('type', 'string')}>\n"
            spec += "\n"
        _write_file(os.path.join(addon_dir, "package/README/inputs.conf.spec"), spec)

    if alert_actions:
        spec = ""
        for aa in alert_actions:
            spec += f"[{aa['name']}]\n"
            for p in aa.get("parameters", []):
                spec += f"param.{p['name']} = <{p.get('type', 'string')}>\n"
            spec += "\n"
        _write_file(
            os.path.join(addon_dir, "package/README/alert_actions.conf.spec"), spec
        )

    # ── requirements.txt ────────────────────────────────────────────
    _write_file(
        os.path.join(addon_dir, "requirements.txt"),
        "# Python dependencies bundled into package/lib during UCC build\n"
        "splunk-sdk>=1.7.0\n"
        "solnlib>=4.0.0\n"
        "sortedcontainers>=2.4.0\n",
    )

    # ── .gitignore ──────────────────────────────────────────────────
    _write_file(
        os.path.join(addon_dir, ".gitignore"),
        "output/\n"
        "__pycache__/\n"
        "*.pyc\n"
        ".eggs/\n"
        "*.egg-info/\n"
        "dist/\n"
        "build/\n"
        ".venv/\n"
        "venv/\n"
        "node_modules/\n"
        "package/lib/\n"
        ".DS_Store\n",
    )


# ─── Build ────────────────────────────────────────────────────────────────────

def cmd_build(args: argparse.Namespace) -> None:
    """
    Run `ucc-gen build` against the add-on project.

    This calls into the actual splunk-add-on-ucc-framework Python package.
    It will:
    1. Validate globalConfig.json
    2. Generate UCC boilerplate (REST handlers, .conf files, UI views)
    3. Bundle Python dependencies from requirements.txt into package/lib
    4. Produce a ready-to-install Splunk app in the output directory
    """
    source_dir = args.source
    output_dir = args.output or os.path.join(os.path.dirname(source_dir), "output")
    ta_version = args.ta_version
    python_binary = args.python_binary or _find_python()

    if not os.path.isdir(source_dir):
        emit_error(f"Source directory not found: {source_dir}")
        return

    # Check for globalConfig.json in parent of source
    parent_dir = os.path.dirname(source_dir)
    global_config_path = os.path.join(parent_dir, "globalConfig.json")
    if not os.path.isfile(global_config_path):
        emit_error(
            f"globalConfig.json not found at {global_config_path}",
            "Ensure globalConfig.json is in the project root (parent of package/)",
        )
        return

    # First, try the native Python import approach
    build_result = _run_ucc_build_native(
        source_dir=source_dir,
        output_dir=output_dir,
        ta_version=ta_version,
        config_path=global_config_path,
        python_binary=python_binary,
    )

    if build_result["success"]:
        emit(build_result)
    else:
        # Fallback: try invoking ucc-gen as a CLI subprocess
        fallback_result = _run_ucc_build_cli(
            source_dir=source_dir,
            output_dir=output_dir,
            ta_version=ta_version,
        )
        emit(fallback_result)


def _run_ucc_build_native(
    source_dir: str,
    output_dir: str,
    ta_version: str | None,
    config_path: str,
    python_binary: str,
) -> dict:
    """
    Run UCC build by importing the framework directly in a subprocess.

    We spawn a Python subprocess that imports and calls
    `splunk_add_on_ucc_framework.main` programmatically, giving us full
    control over arguments and capturing structured output.
    """
    # Build the inline Python script that invokes UCC
    build_script = _generate_ucc_build_script(
        source_dir=source_dir,
        output_dir=output_dir,
        ta_version=ta_version,
        config_path=config_path,
    )

    try:
        result = subprocess.run(
            [python_binary, "-c", build_script],
            capture_output=True,
            text=True,
            timeout=300,
            cwd=os.path.dirname(source_dir),  # Run from project root
        )

        stdout = result.stdout.strip()
        stderr = result.stderr.strip()

        # Try to parse structured JSON output from our build script
        try:
            parsed = json.loads(stdout)
            return parsed
        except json.JSONDecodeError:
            pass

        if result.returncode == 0:
            return {
                "success": True,
                "output": stdout or "Build completed successfully",
                "stderr": stderr,
                "packagePath": output_dir,
                "method": "native",
                "warnings": _extract_warnings(stderr),
                "errors": [],
            }
        else:
            return {
                "success": False,
                "error": f"UCC build failed (exit code {result.returncode})",
                "output": stdout,
                "stderr": stderr,
                "method": "native",
            }

    except FileNotFoundError:
        return {
            "success": False,
            "error": f"Python binary not found: {python_binary}",
            "details": "Ensure Python 3.9+ is installed and accessible",
        }
    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "error": "UCC build timed out after 300 seconds",
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Native build failed: {e}",
            "details": traceback.format_exc(),
        }


def _generate_ucc_build_script(
    source_dir: str,
    output_dir: str,
    ta_version: str | None,
    config_path: str,
) -> str:
    """
    Generate the inline Python code that imports and runs ucc-gen build.

    This script is executed as `python -c <script>` by the subprocess.
    It tries multiple approaches to invoke the UCC build:
    1. Import splunk_add_on_ucc_framework and call its build() function
    2. Use the ucc_gen.main module directly
    3. Fall back to sys.argv simulation of the CLI entry point
    """
    # Escape paths for embedding in Python string
    src = source_dir.replace("\\", "\\\\").replace("'", "\\'")
    out = output_dir.replace("\\", "\\\\").replace("'", "\\'")
    cfg = config_path.replace("\\", "\\\\").replace("'", "\\'")
    ver = ta_version or ""

    return f"""
import json
import sys
import os
import shutil
import warnings

result = {{"success": False, "method": "unknown"}}

# Clean output directory
if os.path.exists('{out}'):
    shutil.rmtree('{out}')
os.makedirs('{out}', exist_ok=True)

# ── Approach 1: Import the framework's build module directly ──
try:
    from splunk_add_on_ucc_framework import build as ucc_build

    build_args = {{
        "source": '{src}',
        "config_path": '{cfg}',
        "output_directory": '{out}',
    }}
    if '{ver}':
        build_args["addon_version"] = '{ver}'

    ucc_build.generate(**build_args)

    result = {{
        "success": True,
        "method": "framework_import",
        "output": "UCC build completed via framework import",
        "packagePath": '{out}',
        "warnings": [],
        "errors": [],
    }}
except ImportError:
    # Framework not installed — try approach 2
    pass
except TypeError:
    # API signature may differ across versions — try calling with sys.argv
    try:
        sys.argv = [
            "ucc-gen", "build",
            "--source", '{src}',
            "--config", '{cfg}',
            "--output", '{out}',
        ]
        if '{ver}':
            sys.argv.extend(["--ta-version", '{ver}'])

        from splunk_add_on_ucc_framework.main import main as ucc_main
        ucc_main()

        result = {{
            "success": True,
            "method": "framework_main",
            "output": "UCC build completed via framework main()",
            "packagePath": '{out}',
            "warnings": [],
            "errors": [],
        }}
    except Exception as e2:
        result = {{
            "success": False,
            "method": "framework_main",
            "error": str(e2),
        }}
except Exception as e:
    result = {{
        "success": False,
        "method": "framework_import",
        "error": str(e),
    }}

# ── Approach 2: If framework not installed, do a manual build ──
if not result.get("success"):
    try:
        # Manual build: replicate what ucc-gen does at minimum
        # 1. Copy package/ to output/<addon_name>/
        import configparser

        # Read addon name from globalConfig.json
        with open('{cfg}') as f:
            gc = json.load(f)
        addon_name = gc.get("meta", {{}}).get("name", os.path.basename('{src}'))

        dest = os.path.join('{out}', addon_name)
        if os.path.exists(dest):
            shutil.rmtree(dest)
        shutil.copytree('{src}', dest)

        # 2. Install Python requirements into lib/
        req_file = os.path.join(os.path.dirname('{src}'), 'requirements.txt')
        lib_dir = os.path.join(dest, 'lib')
        os.makedirs(lib_dir, exist_ok=True)

        if os.path.isfile(req_file):
            import subprocess as sp
            pip_result = sp.run(
                [sys.executable, '-m', 'pip', 'install',
                 '-r', req_file,
                 '--target', lib_dir,
                 '--no-deps',
                 '--quiet'],
                capture_output=True, text=True,
            )
            pip_output = pip_result.stderr.strip()
        else:
            pip_output = "No requirements.txt found"

        # 3. Generate inputs.conf from globalConfig
        inputs_services = gc.get("pages", {{}}).get("inputs", {{}}).get("services", [])
        if inputs_services:
            inputs_conf_lines = []
            for svc in inputs_services:
                svc_name = svc.get("name", "unknown")
                inputs_conf_lines.append(f"[{svc_name}]")
                inputs_conf_lines.append(f"python.version = python3")
                inputs_conf_lines.append("")
            inputs_conf = "\\n".join(inputs_conf_lines)
            with open(os.path.join(dest, "default", "inputs.conf"), "w") as f:
                f.write(inputs_conf)

        # 4. Generate alert_actions.conf from globalConfig
        alerts = gc.get("alerts", [])
        if alerts:
            alert_lines = []
            for alert in alerts:
                alert_name = alert.get("name", "unknown")
                alert_label = alert.get("label", alert_name)
                alert_lines.append(f"[{alert_name}]")
                alert_lines.append(f"label = {alert_label}")
                alert_lines.append(f"description = {alert.get('description', '')}")
                alert_lines.append(f"is_custom = 1")
                alert_lines.append(f"python.version = python3")
                for ent in alert.get("entity", []):
                    field = ent.get("field", "")
                    default = ent.get("defaultValue", "")
                    alert_lines.append(f"param.{field} = {default}")
                alert_lines.append("")
            with open(os.path.join(dest, "default", "alert_actions.conf"), "w") as f:
                f.write("\\n".join(alert_lines))

        # 5. Generate commands.conf for search commands
        commands = gc.get("commands", [])
        if commands:
            cmd_lines = []
            for cmd in commands:
                cmd_name = cmd.get("name", "unknown")
                cmd_lines.append(f"[{cmd_name}]")
                cmd_lines.append(f"filename = {cmd_name}.py")
                cmd_lines.append(f"chunked = true")
                cmd_lines.append(f"python.version = python3")
                cmd_lines.append("")
            with open(os.path.join(dest, "default", "commands.conf"), "w") as f:
                f.write("\\n".join(cmd_lines))

        result = {{
            "success": True,
            "method": "manual_fallback",
            "output": f"Manual build completed. Pip: {{pip_output}}",
            "packagePath": dest,
            "warnings": ["UCC framework not installed — used manual build fallback"],
            "errors": [],
        }}
    except Exception as e3:
        result["error"] = f"All build methods failed. Last: {{e3}}"
        result["details"] = __import__('traceback').format_exc()

print(json.dumps(result))
"""


def _run_ucc_build_cli(
    source_dir: str,
    output_dir: str,
    ta_version: str | None,
) -> dict:
    """
    Fallback: invoke `ucc-gen build` as a CLI command.
    """
    cmd = [
        "ucc-gen", "build",
        "--source", source_dir,
        "--output", output_dir,
    ]
    if ta_version:
        cmd.extend(["--ta-version", ta_version])

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=300,
            cwd=os.path.dirname(source_dir),
        )

        if result.returncode == 0:
            return {
                "success": True,
                "output": result.stdout or "Build completed",
                "stderr": result.stderr,
                "packagePath": output_dir,
                "method": "cli",
                "warnings": _extract_warnings(result.stderr),
                "errors": [],
            }
        else:
            return {
                "success": False,
                "error": f"ucc-gen build failed (exit code {result.returncode})",
                "output": result.stdout,
                "stderr": result.stderr,
                "method": "cli",
            }
    except FileNotFoundError:
        return {
            "success": False,
            "error": "ucc-gen CLI not found in PATH",
            "details": "Install with: pip install splunk-add-on-ucc-framework",
            "method": "cli",
        }
    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "error": "ucc-gen build timed out after 300 seconds",
            "method": "cli",
        }


# ─── Package ──────────────────────────────────────────────────────────────────

def cmd_package(args: argparse.Namespace) -> None:
    """
    Create a distributable .tar.gz (.spl) from the build output directory.

    Splunk apps are distributed as .tar.gz files (often with a .spl extension).
    This command takes the output of a UCC build and packages it for distribution.
    """
    build_dir = args.build_dir
    output_path = args.output

    if not os.path.isdir(build_dir):
        emit_error(f"Build directory not found: {build_dir}")
        return

    # Find the app directory inside the build output
    entries = [e for e in os.listdir(build_dir) if os.path.isdir(os.path.join(build_dir, e))]
    if not entries:
        emit_error("No app directory found in build output")
        return

    app_dir_name = entries[0]
    app_dir = os.path.join(build_dir, app_dir_name)

    # Default output path
    if not output_path:
        output_path = os.path.join(
            os.path.dirname(build_dir), f"{app_dir_name}.tar.gz"
        )

    try:
        with tarfile.open(output_path, "w:gz") as tar:
            tar.add(app_dir, arcname=app_dir_name)

        size_mb = os.path.getsize(output_path) / (1024 * 1024)

        emit({
            "success": True,
            "packagePath": output_path,
            "appName": app_dir_name,
            "sizeMb": round(size_mb, 2),
            "message": f"Package created: {output_path} ({size_mb:.2f} MB)",
        })
    except Exception as e:
        emit_error(f"Packaging failed: {e}", traceback.format_exc())


# ─── Validate ─────────────────────────────────────────────────────────────────

def cmd_validate(args: argparse.Namespace) -> None:
    """
    Validate a globalConfig.json file against the UCC schema.

    Tries to import the UCC framework's schema validator. If the framework
    is not installed, does a basic structural validation.
    """
    config_path = args.config_path

    if not os.path.isfile(config_path):
        emit_error(f"Config file not found: {config_path}")
        return

    try:
        with open(config_path) as f:
            config = json.load(f)
    except json.JSONDecodeError as e:
        emit_error(f"Invalid JSON: {e}")
        return

    errors = []
    warnings = []

    # ── Try UCC framework's own validator ──────────────────────────
    try:
        from splunk_add_on_ucc_framework import global_config as gc_module
        gc = gc_module.GlobalConfig(config_path)
        # If we get here, the config parsed successfully
    except ImportError:
        warnings.append(
            "UCC framework not installed — using basic structural validation"
        )
    except Exception as e:
        errors.append(f"UCC schema validation error: {e}")

    # ── Basic structural validation ────────────────────────────────
    meta = config.get("meta")
    if not meta:
        errors.append("Missing 'meta' section")
    else:
        for field in ["name", "displayName", "version", "restRoot", "apiVersion"]:
            if field not in meta:
                errors.append(f"Missing meta.{field}")

    pages = config.get("pages")
    if not pages:
        errors.append("Missing 'pages' section")
    else:
        if "configuration" not in pages:
            warnings.append("No 'configuration' page defined")
        if "inputs" not in pages:
            warnings.append("No 'inputs' page defined — add-on will have no data inputs")
        else:
            services = pages.get("inputs", {}).get("services", [])
            if not services:
                warnings.append("Inputs page has no services defined")

    alerts = config.get("alerts", [])
    for i, alert in enumerate(alerts):
        if "name" not in alert:
            errors.append(f"Alert [{i}] missing 'name'")
        if "label" not in alert:
            warnings.append(f"Alert '{alert.get('name', i)}' missing 'label'")

    emit({
        "success": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "configPath": config_path,
        "meta": meta,
    })


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _build_global_config(
    addon_name: str,
    display_name: str,
    version: str,
    rest_root: str,
    components: dict,
) -> dict:
    """Build the globalConfig.json structure."""
    modular_inputs = components.get("modularInputs", [])
    alert_actions = components.get("alertActions", [])

    # Build input services
    if modular_inputs:
        services = []
        for mi in modular_inputs:
            entity = [
                {
                    "field": "name",
                    "label": "Name",
                    "type": "text",
                    "required": True,
                    "help": "Enter a unique name for this input.",
                },
                {
                    "field": "interval",
                    "label": "Interval",
                    "type": "text",
                    "required": True,
                    "defaultValue": "300",
                    "help": "Collection interval in seconds.",
                },
                {
                    "field": "index",
                    "label": "Index",
                    "type": "singleSelect",
                    "required": True,
                    "defaultValue": "default",
                    "options": {
                        "endpointUrl": "data/indexes",
                        "denyList": "^_.*$",
                        "createSearchChoice": True,
                    },
                },
                {
                    "field": "account",
                    "label": "Account",
                    "type": "singleSelect",
                    "required": True,
                    "options": {"referenceName": "account"},
                },
            ]
            # Add custom parameters
            for p in mi.get("parameters", []):
                entity.append({
                    "field": p["name"],
                    "label": p.get("title", p["name"]),
                    "type": _map_param_type(p.get("type", "text")),
                    "required": p.get("required", False),
                    "help": p.get("description", ""),
                    "defaultValue": p.get("defaultValue"),
                })
            services.append({
                "name": mi["name"],
                "title": mi.get("title", mi["name"]),
                "entity": entity,
            })
    else:
        services = [
            {
                "name": "example_input",
                "title": "Example Input",
                "entity": [
                    {"field": "name", "label": "Name", "type": "text", "required": True},
                    {"field": "interval", "label": "Interval", "type": "text", "required": True, "defaultValue": "300"},
                    {"field": "index", "label": "Index", "type": "singleSelect", "required": True, "defaultValue": "default", "options": {"endpointUrl": "data/indexes", "denyList": "^_.*$", "createSearchChoice": True}},
                    {"field": "account", "label": "Account", "type": "singleSelect", "required": True, "options": {"referenceName": "account"}},
                ],
            }
        ]

    global_config = {
        "meta": {
            "name": addon_name,
            "displayName": display_name,
            "version": version,
            "restRoot": rest_root,
            "apiVersion": "3.2.0",
            "schemaVersion": "0.0.3",
        },
        "pages": {
            "configuration": {
                "title": "Configuration",
                "description": f"Configure {display_name}",
                "tabs": [
                    {
                        "name": "account",
                        "title": "Account",
                        "table": {
                            "header": [
                                {"field": "name", "label": "Account Name"},
                                {"field": "username", "label": "Username"},
                            ],
                            "actions": ["edit", "delete", "clone"],
                        },
                        "entity": [
                            {
                                "field": "name",
                                "label": "Account Name",
                                "type": "text",
                                "required": True,
                                "validators": [
                                    {"type": "string", "minLength": 1, "maxLength": 50, "errorMsg": "1-50 characters."},
                                    {"type": "regex", "pattern": "^[a-zA-Z]\\w*$", "errorMsg": "Alphanumeric, starts with letter."},
                                ],
                            },
                            {"field": "username", "label": "Username", "type": "text", "required": True},
                            {"field": "password", "label": "Password", "type": "text", "encrypted": True, "required": True},
                        ],
                    },
                    {
                        "name": "logging",
                        "title": "Logging",
                        "entity": [
                            {
                                "field": "loglevel",
                                "label": "Log Level",
                                "type": "singleSelect",
                                "defaultValue": "INFO",
                                "options": {
                                    "disableSearch": True,
                                    "autoCompleteFields": [
                                        {"label": "DEBUG", "value": "DEBUG"},
                                        {"label": "INFO", "value": "INFO"},
                                        {"label": "WARNING", "value": "WARNING"},
                                        {"label": "ERROR", "value": "ERROR"},
                                        {"label": "CRITICAL", "value": "CRITICAL"},
                                    ],
                                },
                            }
                        ],
                    },
                ],
            },
            "inputs": {
                "title": "Inputs",
                "description": "Manage data inputs",
                "table": {
                    "header": [
                        {"field": "name", "label": "Name"},
                        {"field": "interval", "label": "Interval"},
                        {"field": "index", "label": "Index"},
                        {"field": "disabled", "label": "Status"},
                    ],
                    "moreInfo": [
                        {"field": "name", "label": "Name"},
                        {"field": "interval", "label": "Interval"},
                        {"field": "index", "label": "Index"},
                        {"field": "disabled", "label": "Status"},
                    ],
                    "actions": ["edit", "enable", "delete", "clone"],
                },
                "services": services,
            },
        },
    }

    # Alert actions
    if alert_actions:
        global_config["alerts"] = []
        for aa in alert_actions:
            alert_entity = []
            for p in aa.get("parameters", []):
                alert_entity.append({
                    "field": p["name"],
                    "label": p.get("title", p["name"]),
                    "type": _map_param_type(p.get("type", "text")),
                    "required": p.get("required", False),
                    "help": p.get("description", ""),
                    "defaultValue": p.get("defaultValue"),
                })
            global_config["alerts"].append({
                "name": aa["name"],
                "label": aa.get("label", aa["name"]),
                "description": aa.get("description", ""),
                "iconPath": aa.get("iconPath"),
                "entity": alert_entity,
            })

    return global_config


def _build_manifest(
    addon_name: str, display_name: str, version: str, author: str, description: str
) -> dict:
    return {
        "schemaVersion": "2.0.0",
        "info": {
            "title": display_name,
            "id": {"group": None, "name": addon_name, "version": version},
            "author": [{"name": author, "email": "", "company": ""}],
            "releaseDate": None,
            "description": description,
            "classification": {
                "intendedAudience": None,
                "categories": ["IT Operations"],
                "developmentStatus": "Alpha",
            },
            "commonInformationModels": None,
            "license": {"name": None, "text": None, "uri": None},
        },
        "dependencies": {},
        "tasks": [],
        "inputGroups": {},
        "incompatibleApps": {},
        "platformRequirements": {"splunk": {"Enterprise": "*"}},
    }


def _build_app_conf(
    addon_name: str, display_name: str, version: str, author: str, description: str
) -> str:
    return (
        f"#\n"
        f"# app.conf for {display_name}\n"
        f"#\n\n"
        f"[install]\n"
        f"is_configured = false\n"
        f"state = enabled\n"
        f"build = 1\n\n"
        f"[ui]\n"
        f"is_visible = true\n"
        f"label = {display_name}\n\n"
        f"[launcher]\n"
        f"author = {author}\n"
        f"description = {description}\n"
        f"version = {version}\n\n"
        f"[package]\n"
        f"id = {addon_name}\n"
        f"check_for_updates = true\n"
    )


def _build_import_declare(rest_root: str) -> str:
    return (
        f'"""\n'
        f"UCC import declaration helper.\n"
        f"Sets up sys.path to include the add-on's bundled library directory.\n"
        f'"""\n\n'
        f"import os\n"
        f"import sys\n"
        f"import re\n\n"
        f'ta_name = "{rest_root}"\n'
        f'ta_lib_name = "lib"\n'
        f'pattern = re.compile(r"[\\\\/]etc[\\\\/]apps[\\\\/][^\\\\/]+[\\\\/]bin[\\\\/]?$")\n\n'
        f"new_paths = [\n"
        f"    os.path.join(\n"
        f"        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),\n"
        f"        ta_lib_name,\n"
        f"    ),\n"
        f"]\n\n"
        f"for path in new_paths:\n"
        f"    if path not in sys.path:\n"
        f"        sys.path.insert(0, path)\n"
    )


def _build_modular_input_source(addon_name: str, rest_root: str, mi: dict) -> str:
    """Generate a modular input Python source file."""
    name = mi["name"]
    title = mi.get("title", name)
    description = mi.get("description", title)
    class_name = _to_pascal_case(name)
    params = mi.get("parameters", [])

    param_args = ""
    for p in params:
        param_args += f"""
        scheme.add_argument(
            smi.Argument(
                "{p['name']}",
                title="{p.get('title', p['name'])}",
                description="{p.get('description', '')}",
                required_on_create={'True' if p.get('required') else 'False'},
                data_type=smi.Argument.data_type_string,
            )
        )
"""

    return f'''import import_declare_test  # noqa: F401

import sys
import json
import time

from splunklib import modularinput as smi
from solnlib import conf_manager, log
from solnlib.modular_input import checkpointer

APP_NAME = "{addon_name}"
ADDON_NAME = "{rest_root}"


def logger_for_input(input_name: str) -> log.Logs:
    return log.Logs().get_logger(f"{{ADDON_NAME}}_{{input_name}}")


class {class_name}(smi.Script):
    """{description}"""

    def get_scheme(self) -> smi.Scheme:
        scheme = smi.Scheme("{title}")
        scheme.description = "{description}"
        scheme.use_external_validation = True
        scheme.streaming_mode_xml = True
        scheme.use_single_instance = False
{param_args}
        return scheme

    def validate_input(self, definition: smi.ValidationDefinition) -> None:
        pass

    def stream_events(
        self, inputs: smi.InputDefinition, event_writer: smi.EventWriter
    ) -> None:
        for input_name, input_item in inputs.inputs.items():
            normalized_input_name = input_name.split("/")[-1]
            logger = logger_for_input(normalized_input_name)
            logger.info(f"Starting input: {{normalized_input_name}}")

            try:
                session_key = inputs.metadata.get("session_key")
                index = input_item.get("index", "default")

                # ─── YOUR DATA COLLECTION LOGIC HERE ────────────
                #
                # event = smi.Event(
                #     data=json.dumps({{"message": "hello"}}),
                #     index=index,
                #     sourcetype="{rest_root}:{name}",
                #     source=normalized_input_name,
                # )
                # event_writer.write_event(event)

                logger.info(f"Completed input: {{normalized_input_name}}")

            except Exception:
                logger.exception(f"Exception in input: {{normalized_input_name}}")
                raise


if __name__ == "__main__":
    exit_code = {class_name}().run(sys.argv)
    sys.exit(exit_code)
'''


def _build_alert_action_source(addon_name: str, rest_root: str, aa: dict) -> str:
    """Generate an alert action Python source file."""
    name = aa["name"]
    label = aa.get("label", name)
    description = aa.get("description", label)
    params = aa.get("parameters", [])

    param_lines = ""
    for p in params:
        param_lines += f'    {p["name"]} = helper.get_param("{p["name"]}")\n'
        param_lines += f'    helper.log_debug(f"{p["name"]}={{{p["name"]}}}") \n'

    return f'''import import_declare_test  # noqa: F401

import sys
import json

from solnlib import log

APP_NAME = "{addon_name}"
ADDON_NAME = "{rest_root}"

logger = log.Logs().get_logger(f"{{ADDON_NAME}}_{name}")


def process_event(helper, *args, **kwargs):
    """
    {description}

    :param helper: Alert action helper with settings, logging, HTTP methods.
    """
    helper.log_info("Alert action {name} triggered")

    # Access parameters
{param_lines}
    # Process triggering events
    events = helper.get_events()
    for event in events:
        helper.log_info(f"Processing event: {{json.dumps(event)}}")

    # ─── YOUR ALERT ACTION LOGIC HERE ────────────────────────
    #
    # Example: send to webhook
    # response = helper.send_http_request(
    #     url=target_url,
    #     method="POST",
    #     headers={{"Content-Type": "application/json"}},
    #     payload=json.dumps({{"events": events}}),
    # )

    return 0
'''


def _build_search_command_source(addon_name: str, rest_root: str, sc: dict) -> str:
    """Generate a search command Python source file."""
    name = sc["name"]
    description = sc.get("description", name)
    cmd_type = sc.get("commandType", "streaming")
    class_name = _to_pascal_case(name) + "Command"
    args = sc.get("arguments", [])

    base_class_map = {
        "streaming": "StreamingCommand",
        "generating": "GeneratingCommand",
        "reporting": "ReportingCommand",
        "eventing": "EventingCommand",
        "dataset": "DatasetCommand",
    }
    method_map = {
        "streaming": "stream",
        "generating": "generate",
        "reporting": "reduce",
        "eventing": "transform",
        "dataset": "stream",
    }
    base_class = base_class_map.get(cmd_type, "StreamingCommand")
    method = method_map.get(cmd_type, "stream")
    method_args = "" if cmd_type == "generating" else "records"

    option_lines = ""
    for a in args:
        option_lines += f"""    {a['name']} = Option(
        doc="{a.get('description', '')}",
        require={'True' if a.get('required') else 'False'},"""
        if a.get("defaultValue"):
            option_lines += f"""
        default="{a['defaultValue']}","""
        option_lines += "\n    )\n\n"

    if cmd_type == "generating":
        body = '        yield {"_raw": "Generated event", "_time": __import__("time").time()}'
    else:
        body = "        for record in records:\n            yield record"

    return f'''import import_declare_test  # noqa: F401

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lib"))

from splunklib.searchcommands import (
    dispatch,
    {base_class},
    Configuration,
    Option,
    validators,
)


@Configuration()
class {class_name}({base_class}):
    """
    {description}

    ##Syntax

    | {name}{' '.join(f' {a["name"]}=<value>' for a in args)}

    ##Description

    {description}
    """

{option_lines}
    def {method}(self, {method_args}):
        # ─── YOUR SEARCH COMMAND LOGIC HERE ──────────────
{body}


dispatch({class_name}, sys.argv, sys.stdin, sys.stdout, __name__)
'''


def _to_pascal_case(s: str) -> str:
    return "".join(word.capitalize() for word in s.replace("-", "_").split("_"))


def _map_param_type(t: str) -> str:
    return {
        "text": "text",
        "password": "text",
        "checkbox": "checkbox",
        "dropdown": "singleSelect",
        "multi_dropdown": "multipleSelect",
        "radio": "radio",
    }.get(t, "text")


def _write_json(path: str, data: dict) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def _write_file(path: str, content: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(content)


def _list_files(directory: str) -> list[str]:
    files = []
    for root, _, filenames in os.walk(directory):
        for fn in filenames:
            files.append(os.path.relpath(os.path.join(root, fn), directory))
    return sorted(files)


def _find_python() -> str:
    """Find the best available Python 3 binary."""
    for candidate in ["python3", "python3.11", "python3.10", "python3.9", "python"]:
        if shutil.which(candidate):
            return candidate
    return "python3"


def _extract_warnings(text: str) -> list[str]:
    warnings = []
    for line in text.splitlines():
        lower = line.lower()
        if "warning" in lower or "deprecat" in lower:
            warnings.append(line.strip())
    return warnings


# ─── CLI Entry Point ──────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(
        description="UCC CLI wrapper for Splunk Add-on Dev Studio",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # ── init ──────────────────────────────────────────────────
    init_parser = subparsers.add_parser("init", help="Scaffold a new UCC add-on")
    init_parser.add_argument("--config", help="JSON config string")
    init_parser.add_argument("--config-file", help="Path to JSON config file")
    init_parser.add_argument("--output", help="Output directory (default: cwd)")
    init_parser.add_argument("--force", action="store_true", help="Overwrite existing")

    # ── build ─────────────────────────────────────────────────
    build_parser = subparsers.add_parser("build", help="Run UCC build")
    build_parser.add_argument("--source", required=True, help="Source (package/) directory")
    build_parser.add_argument("--output", help="Output directory")
    build_parser.add_argument("--ta-version", help="Add-on version override")
    build_parser.add_argument("--python-binary", help="Python binary to use")

    # ── package ───────────────────────────────────────────────
    pkg_parser = subparsers.add_parser("package", help="Create distributable .tar.gz")
    pkg_parser.add_argument("--build-dir", required=True, help="Build output directory")
    pkg_parser.add_argument("--output", help="Output .tar.gz path")

    # ── validate ──────────────────────────────────────────────
    val_parser = subparsers.add_parser("validate", help="Validate globalConfig.json")
    val_parser.add_argument("--config-path", required=True, help="Path to globalConfig.json")

    args = parser.parse_args()

    if args.command == "init":
        cmd_init(args)
    elif args.command == "build":
        cmd_build(args)
    elif args.command == "package":
        cmd_package(args)
    elif args.command == "validate":
        cmd_validate(args)


if __name__ == "__main__":
    main()
