import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

from conftest import isolated_global_env


def _write_file(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def _build_fixture_workspace(base: Path) -> Path:
    ws = base / "workspace"
    ws.mkdir(parents=True)

    # Ignored top-level directories
    _write_file(ws / "archived" / "old-proj" / "AGENTS.md", "# Old\n")
    _write_file(ws / "deprecated" / "dead-proj" / "AGENTS.md", "# Dead\n")

    # Project alpha with 1 active complete task, 1 active partial task missing req.md, 1 archived task
    alpha = ws / "proj-alpha"
    _write_file(alpha / "AGENTS.md", "# Project Alpha\n\nCross-repo project.\n")
    (alpha / "repos" / "api").mkdir(parents=True)
    _write_file(alpha / "docs" / "arch.md", "# Architecture\n")

    _write_file(
        alpha / "tasks" / "task-one" / "req.md",
        "# Task One — 需求范围\n\nIn scope.\n",
    )
    _write_file(
        alpha / "tasks" / "task-one" / "plan.md",
        "# Task One — 方案\n\nApproach.\n",
    )
    _write_file(
        alpha / "tasks" / "task-one" / "progress.md",
        "---\nprogress: 100\nmilestones:\n  - name: Design\n    done: true\n  - name: Ship\n    done: true\n---\n\n# Task One — 实施进度\n\n- [x] Done item\n",
    )
    _write_file(alpha / "tasks" / "task-one" / "evidence.json", "{}\n")

    _write_file(
        alpha / "tasks" / "task-two" / "plan.md",
        "# Task Two\n",
    )
    _write_file(
        alpha / "tasks" / "task-two" / "progress.md",
        "---\nprogress: 50\nmilestones:\n  - name: Step A\n    done: true\n  - name: Step B\n    done: false\n---\n\n# Task Two\n\n- [x] A\n- [ ] B\n",
    )

    _write_file(
        alpha / "tasks" / "archived" / "old-task" / "req.md",
        "# Old Task\n",
    )
    _write_file(
        alpha / "tasks" / "archived" / "old-task" / "plan.md",
        "# Old Task\n",
    )
    _write_file(
        alpha / "tasks" / "archived" / "old-task" / "progress.md",
        "---\nprogress: 100\nmilestones:\n  - name: Finish\n    done: true\n---\n\n# Old Task\n",
    )

    # Project beta with a task missing frontmatter
    beta = ws / "proj-beta"
    _write_file(beta / "AGENTS.md", "# Project Beta\n")
    _write_file(beta / "tasks" / "unaligned" / "progress.md", "# Unaligned Task\n\n- [ ] Pending\n")

    return ws


def test_dashboard_json_multi_project(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    raw = cli.ok("dashboard", str(ws), "--json")
    data = json.loads(raw)

    assert data["summary"]["projectCount"] == 2
    assert data["summary"]["activeTaskCount"] == 3
    assert data["summary"]["archivedTaskCount"] == 1
    assert data["summary"]["completedTaskCount"] == 1
    assert data["summary"]["inProgressTaskCount"] == 1
    assert data["summary"]["notStartedTaskCount"] == 1
    assert data["summary"]["averageProgress"] == 75
    assert data["summary"]["milestonesDone"] == 3
    assert data["summary"]["milestonesTotal"] == 4

    projects_by_slug = {p["slug"]: p for p in data["projects"]}
    assert set(projects_by_slug.keys()) == {"proj-alpha", "proj-beta"}

    alpha = projects_by_slug["proj-alpha"]
    assert alpha["name"] == "Project Alpha"
    assert alpha["repos"] == ["api"]
    assert alpha["docsCount"] == 1
    assert alpha["stats"]["activeTasks"] == 2
    assert alpha["stats"]["archivedTasks"] == 1

    task_map = {(t["slug"], t["archived"]): t for t in alpha["tasks"]}
    t1 = task_map[("task-one", False)]
    assert t1["progress"] == 100
    assert t1["warnings"] == []
    assert t1["checklist"] == {"done": 1, "total": 1}

    t2 = task_map[("task-two", False)]
    assert t2["progress"] == 50
    assert "Missing req.md" in t2["warnings"]
    assert t2["checklist"] == {"done": 1, "total": 2}

    t_arch = task_map[("old-task", True)]
    assert t_arch["archived"] is True

    beta = projects_by_slug["proj-beta"]
    unaligned = beta["tasks"][0]
    assert unaligned["progress"] is None
    assert "Missing YAML frontmatter in progress.md" in unaligned["warnings"]


def _set_tree_mtime(target: Path, ts: float) -> None:
    if target.is_dir():
        for child in target.iterdir():
            _set_tree_mtime(child, ts)
    os.utime(target, (ts, ts))


def test_dashboard_default_sorting(cli, tmp_path):
    ws = tmp_path / "sort-ws"
    ws.mkdir()

    # Older project with a single older task
    p_old = ws / "proj-old"
    _write_file(p_old / "AGENTS.md", "# Old Project\n")
    t_old = p_old / "tasks" / "old-item"
    _write_file(t_old / "progress.md", "---\nprogress: 10\nmilestones:\n  - name: M\n    done: false\n---\n# Old\n")
    _set_tree_mtime(p_old, 1700001000)

    # Newer project with incomplete (older & newer), completed (newest), and archived tasks
    p_new = ws / "proj-new"
    _write_file(p_new / "AGENTS.md", "# New Project\n")

    t_inc_old = p_new / "tasks" / "inc-old"
    _write_file(t_inc_old / "progress.md", "---\nprogress: 20\nmilestones:\n  - name: M\n    done: false\n---\n# Inc Old\n")
    t_inc_new = p_new / "tasks" / "inc-new"
    _write_file(t_inc_new / "progress.md", "---\nprogress: 40\nmilestones:\n  - name: M\n    done: false\n---\n# Inc New\n")
    t_done_new = p_new / "tasks" / "done-new"
    _write_file(t_done_new / "progress.md", "---\nprogress: 100\nmilestones:\n  - name: M\n    done: true\n---\n# Done New\n")
    t_done_old = p_new / "tasks" / "done-old"
    _write_file(t_done_old / "progress.md", "---\nprogress: 100\nmilestones:\n  - name: M\n    done: true\n---\n# Done Old\n")
    t_arch = p_new / "tasks" / "archived" / "arch-item"
    _write_file(t_arch / "progress.md", "---\nprogress: 100\nmilestones:\n  - name: M\n    done: true\n---\n# Arch\n")

    _set_tree_mtime(t_inc_old, 1700002000)
    _set_tree_mtime(t_inc_new, 1700003000)
    _set_tree_mtime(t_done_old, 1700004000)
    _set_tree_mtime(t_done_new, 1700005000)
    _set_tree_mtime(t_arch, 1700006000)
    os.utime(p_new / "AGENTS.md", (1700001000, 1700001000))

    data = json.loads(cli.ok("dashboard", str(ws), "--json"))
    assert [p["slug"] for p in data["projects"]] == ["proj-new", "proj-old"]
    assert [t["slug"] for t in data["projects"][0]["tasks"]] == [
        "inc-new",
        "inc-old",
        "done-new",
        "done-old",
        "arch-item",
    ]


def test_dashboard_json_single_project_root(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    alpha = ws / "proj-alpha"
    data = json.loads(cli.ok("dashboard", str(alpha), "--json"))

    assert data["summary"]["projectCount"] == 1
    assert data["projects"][0]["slug"] == "proj-alpha"
    assert data["summary"]["activeTaskCount"] == 2


def test_dashboard_http_server(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    proc = subprocess.Popen(
        [*cli.command, "dashboard", str(ws), "--port", "0"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        line = proc.stdout.readline().strip()
        match = re.search(r"http://127\.0\.0\.1:(\d+)", line)
        assert match, f"Unexpected startup output: {line}"
        base_url = f"http://127.0.0.1:{match.group(1)}"

        for route, expected_type in [
            ("/", "text/html"),
            ("/styles.css", "text/css"),
            ("/app.js", "application/javascript"),
            ("/task.js", "application/javascript"),
            ("/projects/proj-alpha/tasks/task-one", "text/html"),
            ("/projects/proj-alpha/tasks/archived/old-task", "text/html"),
        ]:
            with urllib.request.urlopen(f"{base_url}{route}", timeout=5) as resp:
                assert resp.status == 200
                assert expected_type in resp.headers.get("Content-Type", "")
                assert len(resp.read()) > 50

        with urllib.request.urlopen(f"{base_url}/api/overview", timeout=5) as resp:
            overview = json.loads(resp.read().decode("utf-8"))
            assert overview["summary"]["projectCount"] == 2

        with urllib.request.urlopen(
            f"{base_url}/api/task?project=proj-alpha&task=task-one&archived=0",
            timeout=5,
        ) as resp:
            detail = json.loads(resp.read().decode("utf-8"))
            assert detail["task"]["slug"] == "task-one"
            assert not detail["documents"]["progress"].startswith("---")
            assert detail["artifacts"] == [{"name": "evidence.json", "type": "file"}]

        with urllib.request.urlopen(
            f"{base_url}/api/project?project=proj-alpha",
            timeout=5,
        ) as resp:
            proj = json.loads(resp.read().decode("utf-8"))
            assert "# Project Alpha" in proj["agentsMd"]

        for bad_path in [
            "/api/task?project=proj-alpha&task=../../etc/passwd",
            "/api/task?project=missing&task=task-one",
            "/api/project?project=missing",
            "/projects/proj-alpha/tasks/archived",
        ]:
            try:
                urllib.request.urlopen(f"{base_url}{bad_path}", timeout=5)
                raise AssertionError(f"Expected 404 for {bad_path}")
            except urllib.error.HTTPError as exc:
                assert exc.code == 404
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)


def test_dashboard_reads_toml_config_and_allows_cli_override(cli, tmp_path):
    env = isolated_global_env(tmp_path)
    fake_home = Path(env["HOME"])
    ws = _build_fixture_workspace(fake_home)
    other_ws = tmp_path / "other"
    other_ws.mkdir()
    _write_file(other_ws / "solo" / "AGENTS.md", "# Solo\n")
    (other_ws / "solo" / "tasks").mkdir(parents=True)

    cfg_path = fake_home / ".zest-dev" / "config.toml"
    _write_file(
        cfg_path,
        """# Zest Dev config
[dashboard]
roots = [
  "~/workspace", # inline comment with trailing comma
]
host = "127.0.0.1"
port = 0
""",
    )

    # No positional args -> reads ~/workspace from config.toml
    data = json.loads(cli.ok("dashboard", "--json", env=env))
    assert data["summary"]["projectCount"] == 2
    assert data["roots"] == [str(ws.resolve())]

    # Server starts using config host/port (ephemeral 0) and logs config path
    proc = subprocess.Popen(
        [*cli.command, "dashboard"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env={**__import__("os").environ, **env},
    )
    try:
        startup_lines = [proc.stdout.readline().strip(), proc.stdout.readline().strip()]
        assert any("http://127.0.0.1:" in line for line in startup_lines), startup_lines
        assert any(f"Using config: {cfg_path}" in line for line in startup_lines), startup_lines
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)

    # Explicit CLI root overrides configured roots
    override_data = json.loads(cli.ok("dashboard", str(other_ws), "--json", env=env))
    assert override_data["summary"]["projectCount"] == 1
    assert override_data["projects"][0]["slug"] == "solo"


def test_dashboard_rejects_invalid_toml_config(cli, tmp_path):
    env = isolated_global_env(tmp_path)
    fake_home = Path(env["HOME"])
    cfg_path = fake_home / ".zest-dev" / "config.toml"

    _write_file(cfg_path, "[dashboard\nroots = []\n")
    err = cli.fail("dashboard", "--json", env=env)
    assert "Failed to parse config" in err

    _write_file(cfg_path, '[dashboard]\nroots = "not-an-array"\n')
    err = cli.fail("dashboard", "--json", env=env)
    assert "Invalid dashboard.roots" in err
