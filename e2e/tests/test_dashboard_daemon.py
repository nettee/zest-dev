import json
import os
import plistlib
import re
import select
import shutil
import socket
import subprocess
import sys
import urllib.request
from pathlib import Path

import pytest

from conftest import isolated_global_env
from helpers.paths import REPO_ROOT


@pytest.fixture
def env(tmp_path, cli):
    isolated = isolated_global_env(tmp_path)
    isolated.update(ZEST_DEV_HOME="", ZEST_DEV_CONFIG="", ZEST_DEV_DASHBOARD_MANAGED="")
    directory = Path(isolated["HOME"]) / ".zest-dev"
    directory.mkdir()
    (directory / "config.toml").write_text("[dashboard]\nport = 0\n")
    try:
        yield isolated
    finally:
        cli.ok("dashboard", "stop", env=isolated)


def status(cli, env):
    return json.loads(cli.ok("dashboard", "status", "--json", env=env))


def get(url, route="health"):
    with urllib.request.urlopen(f"{url}/api/{route}", timeout=3) as response:
        assert response.status == 200
        return json.load(response)


def terminate(proc):
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=5)


def test_daemon_lifecycle(cli, env):
    directory = Path(env["HOME"]) / ".zest-dev"
    state = directory / "dashboard.json"
    args = ("dashboard", "start", ".", "--port", "0")
    started = cli.ok(*args, env=env)
    info = status(cli, env)
    assert info["running"] and info["healthy"] and info["managedBy"] == "daemon"
    assert not info["serviceInstalled"] and not info["serviceLoaded"]
    assert info["port"] > 0 and info["host"] == "127.0.0.1"
    assert info["url"] == f"http://127.0.0.1:{info['port']}" and info["url"] in started
    assert info["pid"] == json.loads(state.read_text())["pid"]
    assert info["roots"] == [str(cli.project_dir.resolve())]
    assert info["logPath"] == str(directory / "dashboard.log")
    assert info["configPath"] == str(directory / "config.toml")
    health = get(info["url"])
    assert health["service"] == "zest-dev-dashboard" and health["status"] == "ok"
    assert health["uptimeSeconds"] >= 0
    for field in ("version", "pid", "host", "port", "roots", "startedAt"):
        assert health[field] == info[field]
    assert get(info["url"], "overview")["roots"] == info["roots"]
    human = cli.ok("dashboard", "status", env=env)
    assert info["url"] in human and str(info["pid"]) in human
    assert "Dashboard running" in cli.ok("dashboard", "logs", env=env)
    assert len(cli.ok("dashboard", "logs", "-n", "1", env=env).splitlines()) == 1
    assert "--lines" in cli.fail("dashboard", "logs", "-n", "-1", env=env)

    cli.ok(*args, env=env)
    cli.ok("serve", "start", env=env)
    assert status(cli, env)["pid"] == info["pid"]
    assert "restart" in cli.fail("dashboard", "start", "..", env=env)
    cli.ok("dashboard", "restart", "--port", "0", env=env)
    restarted = status(cli, env)
    assert restarted["pid"] != info["pid"] and restarted["healthy"]
    cli.ok("dashboard", "stop", env=env)
    assert not state.exists()
    cli.ok("dashboard", "stop", env=env)
    assert not status(cli, env)["running"]


def test_daemon_reloads_valid_roots_and_recovers_from_edits(cli, env):
    home = Path(env["HOME"])
    config = home / ".zest-dev/config.toml"
    for name in ("first", "second"):
        (home / name / name / "tasks").mkdir(parents=True)
        (home / name / name / "AGENTS.md").write_text("# Project\n")

    def configure(name):
        config.write_text(f'[dashboard]\nport = 0\nroots = ["~/{name}"]\n')

    configure("first")
    cli.ok("dashboard", "start", "--port", "0", env=env)
    before = status(cli, env)
    url = before["url"]
    assert get(url, "overview")["projects"][0]["slug"] == "first"
    config.write_text("[dashboard]\nroots = [")
    assert get(url)["roots"] == before["roots"]
    assert status(cli, env)["healthy"]
    assert "Warning:" in cli.ok("dashboard", "logs", env=env)
    configure("second")
    assert get(url, "overview")["projects"][0]["slug"] == "second"
    assert get(url)["roots"] == [str(home / "second")]
    assert get(url)["pid"] == before["pid"]
    config.unlink()
    assert get(url)["roots"] == [str(cli.project_dir.resolve())]
    configure("first")
    assert get(url)["roots"] == before["roots"]


def test_stale_state_rotation_and_follow(cli, env):
    env["ZEST_DEV_HOME"] = "~/runtime dir"
    directory = Path(env["HOME"]) / "runtime dir"
    directory.mkdir()
    state = directory / "dashboard.json"
    state.write_text(json.dumps({"pid": 2147483647}))
    assert not status(cli, env)["running"] and not state.exists()
    log = directory / "dashboard.log"
    with log.open("wb") as out:
        out.truncate(5 * 1024 * 1024 + 1)
    cli.ok("dashboard", "start", "--port", "0", env=env)
    assert log.with_suffix(".log.1").stat().st_size > 5 * 1024 * 1024
    assert state.exists()
    proc = subprocess.Popen(
        [*cli.command, "dashboard", "logs", "-n", "1", "-f"],
        env={**os.environ, **env}, stdout=subprocess.PIPE, text=True,
    )
    try:
        assert select.select([proc.stdout], [], [], 5)[0]
        assert "Scanned" in proc.stdout.readline()
        with log.open("a") as out:
            out.write("new entry\n")
        assert select.select([proc.stdout], [], [], 5)[0]
        assert proc.stdout.readline() == "new entry\n"
    finally:
        terminate(proc)


def test_foreground_compatibility_and_port_conflicts(cli, env):
    root = str(cli.project_dir.resolve())
    for args in [("dashboard", root), ("dashboard",), ("serve", root)]:
        assert json.loads(cli.ok(*args, "--json", env=env))["roots"] == [root]
    assert "start" in cli.ok("dashboard", "--help", env=env)
    assert "dashboard start" in cli.ok("dashboard", "start", "--help", env=env)

    state = Path(env["HOME"]) / ".zest-dev/dashboard.json"
    proc = subprocess.Popen(
        [*cli.command, "dashboard", root, "--port", "0"],
        stdout=subprocess.PIPE, text=True, env={**os.environ, **env},
    )
    try:
        assert select.select([proc.stdout], [], [], 5)[0]
        url = re.search(r"http://127\.0\.0\.1:\d+", proc.stdout.readline()).group()
        health = get(url)
        assert health["pid"] == proc.pid and not state.exists()
        port = str(health["port"])
        state.with_name("config.toml").write_text(f"[dashboard]\nport = {port}\n")
        assert status(cli, env)["managedBy"] == "external"
        error = cli.fail("dashboard", "start", "--port", port, env=env)
        assert str(proc.pid) in error and url in error
        cli.ok("dashboard", "stop", env=env)
        assert get(url)["pid"] == proc.pid and not state.exists()
        state.write_text(json.dumps({"pid": 2147483647}))
    finally:
        terminate(proc)
    assert state.exists()


def test_non_dashboard_port_conflict(cli, env):
    with socket.socket() as server:
        server.bind(("127.0.0.1", 0))
        server.listen()
        port = str(server.getsockname()[1])
        error = cli.fail("dashboard", "start", "--port", port, env=env)
        assert "EADDRINUSE" in error and port in error


@pytest.mark.parametrize("roots", [[], ['/my & <one> "project" %i $HOME']])
def test_service_manifests(cli, env, roots):
    module = (cli.packaged_cli_root or REPO_ROOT) / "lib/dashboard-daemon.js"
    opts = {
        "nodePath": "/nvm/my node", "binPath": "/cli's dir/zest-dev.js",
        "args": ["dashboard", *roots], "workingDir": "/path with spaces",
        "logPath": "/logs/dir & 50%/dashboard.log",
        "env": {
            "HOME": "/fake home", "PATH": "/bin:/my path", "ZEST_DEV_HOME": "/foo & bar",
            "ZEST_DEV_CONFIG": '/cfg/"file".toml', "SECRET": "do-not-copy",
        },
    }
    script = """
const {renderLaunchAgentPlist, renderSystemdUnit} = require(process.argv[1]);
const options = JSON.parse(process.argv[2]);
console.log(JSON.stringify([renderLaunchAgentPlist(options), renderSystemdUnit(options)]));
"""
    result = subprocess.run(
        ["node", "-e", script, str(module), json.dumps(opts)], check=True,
        text=True, capture_output=True, env={**os.environ, **env},
    )
    xml, unit = json.loads(result.stdout)
    plist = plistlib.loads(xml.encode())
    assert plist["Label"] == "com.zest-dev.dashboard" and plist["KeepAlive"] and plist["RunAtLoad"]
    assert plist["ThrottleInterval"] == 2
    assert plist["WorkingDirectory"] == opts["workingDir"]
    assert plist["StandardOutPath"] == plist["StandardErrorPath"] == opts["logPath"]
    argv = [opts["nodePath"], opts["binPath"], *opts["args"]]
    assert plist["ProgramArguments"] == argv
    assert "do-not-copy" not in xml + unit
    for key in ("HOME", "PATH", "ZEST_DEV_HOME", "ZEST_DEV_CONFIG"):
        assert plist["EnvironmentVariables"][key] == opts["env"][key]
        assert "Environment=" + json.dumps(key + "=" + opts["env"][key]) in unit
    assert plist["EnvironmentVariables"]["ZEST_DEV_DASHBOARD_MANAGED"] == "launchd"
    assert 'Environment="ZEST_DEV_DASHBOARD_MANAGED=systemd"' in unit
    escaped = [json.dumps(arg.replace("%", "%%").replace("$", "$$")) for arg in argv]
    assert "ExecStart=" + " ".join(escaped) in unit.splitlines()
    for line in [
        "Restart=on-failure", "RestartSec=2", "WantedBy=default.target",
        "WorkingDirectory=/path with spaces", "StandardOutput=append:/logs/dir & 50%%/dashboard.log",
        "StandardError=append:/logs/dir & 50%%/dashboard.log",
    ]:
        assert line in unit.splitlines()


@pytest.mark.skipif(sys.platform not in ("darwin", "linux"), reason="requires a supported service platform")
def test_service_lifecycle_with_isolated_manager(cli, env, tmp_path):
    # No host service executables on PATH. The fake manager runs the real
    # manifest command and records what the CLI asked the OS to do.
    tools = tmp_path / "bin"
    tools.mkdir()
    (tools / "node").symlink_to(shutil.which("node"))
    env["PATH"] = str(tools)
    mac = sys.platform == "darwin"
    fake = tools / ("launchctl" if mac else "systemctl")
    fake.write_text(f"#!{sys.executable}\n" + r'''
import os, plistlib, shlex, subprocess, sys
from pathlib import Path

home = Path(os.environ["HOME"])
loaded = home / "loaded"
args = sys.argv[1:]
with (home / "calls").open("a") as calls:
    print(*args, file=calls)
if sys.platform == "linux":
    assert args.pop(0) == "--user"
action = args[0]
if action in ("print", "is-active"):
    sys.exit(0 if loaded.exists() else (113 if action == "print" else 3))
if action in ("stop", "bootout"):
    loaded.unlink()
elif action == "bootstrap":
    loaded.write_text(args[-1])
elif action in ("start", "enable", "kickstart"):
    if action == "kickstart":
        plist = plistlib.loads(Path(loaded.read_text()).read_bytes())
        command = plist["ProgramArguments"]
        env = plist["EnvironmentVariables"]
        log = plist["StandardOutPath"]
    else:
        loaded.touch()
        manifest = Path(os.environ["XDG_CONFIG_HOME"]) / "systemd/user/zest-dev-dashboard.service"
        env = {}
        for line in manifest.read_text().splitlines():
            key, _, value = line.partition("=")
            if key == "ExecStart":
                command = shlex.split(value)
            if key == "Environment":
                name, item = shlex.split(value)[0].split("=", 1)
                env[name] = item
            if key == "StandardOutput":
                log = value.removeprefix("append:")
    with open(log, "a") as out:
        subprocess.Popen(command, env=env, stdout=out, stderr=out,
                         stdin=subprocess.DEVNULL, start_new_session=True)
else:
    assert action in ("daemon-reload", "disable")
''')
    fake.chmod(0o755)
    cli.ok("dashboard", "start", "--port", "0", env=env)
    old_pid = status(cli, env)["pid"]
    cli.ok("dashboard", "install", "..", "--port", "0", env=env)
    installed = status(cli, env)
    manager = "launchd" if mac else "systemd"
    assert installed["managedBy"] == manager and installed["serviceLoaded"]
    assert installed["pid"] != old_pid and installed["roots"] == [str(tmp_path.resolve())]
    path = Path(installed["servicePath"])
    assert path.is_file() and str(tmp_path.resolve()) in path.read_text()
    cli.ok("dashboard", "restart", env=env)
    restarted = status(cli, env)
    assert restarted["managedBy"] == manager and restarted["pid"] != installed["pid"]
    cli.ok("dashboard", "restart", "--port", "0", env=env)
    assert status(cli, env)["managedBy"] == "daemon"
    cli.ok("dashboard", "install", env=env)
    assert status(cli, env)["roots"] == [str(cli.project_dir.resolve())]
    cli.ok("dashboard", "uninstall", env=env)
    cli.ok("dashboard", "uninstall", env=env)
    assert not path.exists() and not status(cli, env)["running"]
    calls = (Path(env["HOME"]) / "calls").read_text()
    if mac:
        assert "bootstrap gui/" in calls and "kickstart gui/" in calls and "bootout gui/" in calls
    else:
        assert "--user daemon-reload" in calls and "--user enable --now" in calls
        assert "--user stop" in calls and "--user disable" in calls


@pytest.mark.skipif(sys.platform not in ("darwin", "linux"), reason="requires a supported service platform")
def test_install_without_manager_preserves_daemon(cli, env, tmp_path):
    tools = tmp_path / "no-manager"
    tools.mkdir()
    (tools / "node").symlink_to(shutil.which("node"))
    env["PATH"] = str(tools)
    cli.ok("dashboard", "start", "--port", "0", env=env)
    before = status(cli, env)
    error = cli.fail("dashboard", "install", "--port", "0", env=env)
    assert "zest-dev dashboard start" in error
    if sys.platform == "linux":
        assert "systemd user bus" in error
    assert not Path(before["servicePath"]).exists()
    assert status(cli, env)["pid"] == before["pid"]


@pytest.mark.parametrize("replace_pid", [False, True])
def test_managed_process_cleans_only_its_own_state(cli, env, replace_pid):
    state = Path(env["HOME"]) / ".zest-dev/dashboard.json"
    proc = subprocess.Popen(
        [*cli.command, "dashboard", ".", "--port", "0"],
        cwd=cli.project_dir, stdout=subprocess.PIPE, text=True,
        env={**os.environ, **env, "ZEST_DEV_DASHBOARD_MANAGED": "daemon"},
    )
    try:
        assert select.select([proc.stdout], [], [], 5)[0]
        assert "Dashboard running" in proc.stdout.readline()
        recorded = json.loads(state.read_text())
        assert recorded["pid"] == proc.pid and recorded["port"] > 0
        state.with_name("config.toml").write_text('[dashboard]\nport = 0\nroots = ["~/other"]\n')
        assert get(recorded["url"])["roots"] == [str(cli.project_dir.resolve())]
        if replace_pid:
            state.write_text(json.dumps({"pid": 2147483647}))
    finally:
        terminate(proc)
    assert proc.returncode == 0
    if replace_pid:
        assert json.loads(state.read_text()) == {"pid": 2147483647}
    else:
        assert not state.exists()
