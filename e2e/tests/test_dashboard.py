import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from contextlib import contextmanager
from pathlib import Path

from conftest import isolated_global_env


def _write_file(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def _build_fixture_workspace(base: Path) -> Path:
    ws = base / "workspace"
    ws.mkdir(parents=True)

    # Incomplete archived project and ignored deprecated directory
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


@contextmanager
def _dashboard_server(cli, ws):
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

        yield base_url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)


def test_dashboard_http_server(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    with _dashboard_server(cli, ws) as base_url:
        index_html = ""
        for route in [
            "/",
            "/projects/proj-alpha/tasks/task-one",
            "/projects/proj-alpha/tasks/archived/old-task",
        ]:
            with urllib.request.urlopen(f"{base_url}{route}", timeout=5) as resp:
                assert resp.status == 200
                assert "text/html" in resp.headers.get("Content-Type", "")
                body = resp.read().decode("utf-8")
                assert len(body) > 50
                assert 'href="/favicon.svg"' in body
                assert not re.search(r'(?:src|href)=["\']https?://', body)
                if route == "/":
                    index_html = body

        with urllib.request.urlopen(f"{base_url}/favicon.svg", timeout=5) as resp:
            assert resp.status == 200
            assert "image/svg+xml" in resp.headers.get("Content-Type", "")
            assert b"<svg" in resp.read()

        asset_refs = re.findall(r'(?:src|href)="(/assets/[^"]+)"', index_html)
        assert asset_refs, f"No built /assets/ references found in index.html: {index_html}"
        for asset in asset_refs:
            with urllib.request.urlopen(f"{base_url}{asset}", timeout=5) as resp:
                assert resp.status == 200
                content_type = resp.headers.get("Content-Type", "")
                raw = resp.read()
                assert len(raw) > 50
                if asset.endswith(".js"):
                    assert "application/javascript" in content_type
                elif asset.endswith(".css"):
                    assert "text/css" in content_type
                    css_text = raw.decode("utf-8")
                    assert not re.search(r"url\(\s*['\"]?https?://", css_text)
                    assert "@import" not in css_text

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
            "/assets/../../package.json",
            "/assets/%2e%2e/%2e%2e/package.json",
        ]:
            try:
                urllib.request.urlopen(f"{base_url}{bad_path}", timeout=5)
                raise AssertionError(f"Expected 404 for {bad_path}")
            except urllib.error.HTTPError as exc:
                assert exc.code == 404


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


def _request(base, route, body=None, *, method=None, status=200):
    if body is not None and not isinstance(body, bytes):
        body = json.dumps(body).encode()
    req = urllib.request.Request(
        base + route, data=body, method=method, headers={"Content-Type": "application/json"}
    )
    try:
        response = urllib.request.urlopen(req, timeout=5)
    except urllib.error.HTTPError as exc:
        response = exc
    with response:
        raw = response.read()
        assert response.status == status, (route, response.status, raw)
        if raw and response.headers.get_content_type() == "application/json":
            return json.loads(raw)
        return raw


def test_dashboard_archived_projects_and_duplicate_slugs(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    archived = ws / "archived" / "proj-alpha"
    _write_file(archived / "AGENTS.md", "# Older Alpha\n")
    _write_file(archived / "tasks/task-one/progress.md", "---\nprogress: 0\n---\n# Older task\n")
    _write_file(archived / "tasks/archived/old-task/req.md", "# Archived task\n")
    _set_tree_mtime(ws / "proj-alpha", 1700000000)
    _set_tree_mtime(ws / "proj-beta", 1700000001)
    _set_tree_mtime(archived, 1700000002)

    overview = json.loads(cli.ok("dashboard", str(ws), "--json"))
    assert [(p["slug"], p["archived"], p["canArchive"]) for p in overview["projects"]] == [
        ("proj-beta", False, True), ("proj-alpha", False, True), ("proj-alpha", True, True)
    ]
    assert overview["summary"] == {
        "projectCount": 2, "archivedProjectCount": 1,
        "activeTaskCount": 3, "archivedTaskCount": 1,
        "activeRoutineCount": 0, "archivedRoutineCount": 0,
        "completedTaskCount": 1,
        "inProgressTaskCount": 1, "notStartedTaskCount": 1, "averageProgress": 75,
        "milestonesDone": 3, "milestonesTotal": 4,
    }
    single = json.loads(cli.ok("dashboard", str(archived), "--json"))
    assert single["projects"][0]["archived"] is True
    assert single["projects"][0]["canArchive"] is False
    assert single["summary"]["projectCount"] == 0
    assert single["summary"]["averageProgress"] is None

    with _dashboard_server(cli, ws) as base:
        project = "/api/project?project=proj-alpha"
        task = "/api/task?project=proj-alpha&task=task-one"
        assert _request(base, project)["project"]["name"] == "Project Alpha"
        assert _request(base, project + "&archived=1")["project"]["name"] == "Older Alpha"
        assert _request(base, task + "&projectArchived=false")["task"]["progress"] == 100
        detail = _request(base, task + "&projectArchived=1")
        assert detail["project"]["archived"] is True
        assert detail["task"]["progress"] == 0
        assert _request(base, "/projects/archived/proj-alpha/tasks/task-one")
        assert _request(base, "/projects/archived/proj-alpha/tasks/archived/old-task")
        _request(base, "/projects/archived/tasks/task-one", status=404)
        _request(base, "/projects/archived/proj-alpha/tasks/archived", status=404)

        body = {"type": "task", "project": "proj-alpha", "projectArchived": True, "task": "task-one"}
        _request(base, "/api/archive", body)
        assert (archived / "tasks/archived/task-one").is_dir()
        assert (ws / "proj-alpha/tasks/task-one").is_dir()
        _request(base, "/api/unarchive", body)
        assert (archived / "tasks/task-one").is_dir()


def test_archive_cli_paths_and_dry_run(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path).resolve()
    alpha = ws / "proj-alpha"
    archived = ws / "archived/proj-alpha"
    task = alpha / "tasks/task-one"
    archived_task = alpha / "tasks/archived/task-one"
    plan = json.loads(cli.ok("archive", str(alpha), "--dry-run", "--json"))
    assert plan == {
        "ok": True, "action": "archive", "type": "project", "slug": "proj-alpha",
        "project": "proj-alpha", "task": None, "from": str(alpha), "to": str(archived),
        "dryRun": True,
    }
    assert alpha.is_dir() and not archived.exists()
    assert "Archived project proj-alpha" in cli.ok("archive", str(alpha))
    assert not alpha.exists() and archived.is_dir()
    assert "already archived" in cli.fail("archive", str(archived))
    assert "Would unarchive" in cli.ok("unarchive", str(archived), "--dry-run")
    assert archived.is_dir() and not alpha.exists()
    cli.ok("unarchive", str(archived))
    assert alpha.is_dir() and not archived.exists()
    assert "not archived" in cli.fail("unarchive", str(alpha))

    result = json.loads(cli.ok("archive", "./tasks/task-one", "--json", cwd=alpha))
    assert result == {
        "ok": True, "action": "archive", "type": "task", "slug": "task-one",
        "project": "proj-alpha", "task": "task-one", "from": str(task), "to": str(archived_task),
        "dryRun": False,
    }
    assert not task.exists() and (archived_task / "evidence.json").is_file()
    cli.ok("unarchive", str(archived_task))
    assert (task / "evidence.json").is_file() and not archived_task.exists()
    archived_task.mkdir()
    for action, source in [("archive", task), ("unarchive", archived_task)]:
        assert "already exists" in cli.fail(action, str(source))
        assert task.is_dir() and archived_task.is_dir()
    cli.fail("archive", str(alpha / "tasks/archived"))
    cli.fail("archive", str(task), "--type", "project")
    cli.fail("archive", str(alpha / "AGENTS.md"))


def test_archive_cli_slug_resolution(cli, tmp_path):
    env = isolated_global_env(tmp_path)
    home = Path(env["HOME"])
    ws = _build_fixture_workspace(home)
    alpha = ws / "proj-alpha"
    _write_file(home / ".zest-dev/config.toml", '[dashboard]\nroots = ["~/workspace"]\n')
    cli.ok("archive", "project", "proj-beta", env=env)
    assert (ws / "archived/proj-beta").is_dir()
    assert "already archived" in cli.fail("archive", "proj-beta", env=env)
    cli.ok("unarchive", "proj-beta", env=env)
    assert (ws / "proj-beta").is_dir()
    cli.ok("archive", "proj-beta", "--root", str(ws), env=env)
    cli.ok("unarchive", "project", "proj-beta", "-r", str(ws), env=env)
    assert (ws / "proj-beta").is_dir()

    for args, cwd in [
        (["proj-alpha/task-one"], None),
        (["proj-alpha", "task-one"], None),
        (["task", "proj-alpha/task-one"], None),
        (["task-one", "-p", "proj-alpha"], None),
        (["task-one", "--project", str(alpha)], None),
        (["task-one"], alpha),
        (["task", "task-one"], alpha),
    ]:
        cli.ok("archive", *args, cwd=cwd, env=env)
        assert (alpha / "tasks/archived/task-one").is_dir()
        cli.ok("unarchive", *args, cwd=cwd, env=env)
        assert (alpha / "tasks/task-one").is_dir()

    (alpha / "tasks/proj-beta").mkdir()
    assert "Ambiguous" in cli.fail("archive", "proj-beta", cwd=alpha, env=env)
    cli.ok("archive", "proj-beta", "--type", "task", cwd=alpha, env=env)
    assert (alpha / "tasks/archived/proj-beta").is_dir()
    other = tmp_path / "other"
    (other / "proj-beta/tasks").mkdir(parents=True)
    assert "Ambiguous" in cli.fail("archive", "proj-beta", "-r", str(ws), str(other), env=env)
    assert "Ambiguous" in cli.fail("archive", "proj-beta", "-r", str(ws), str(other), cwd=ws, env=env)
    assert (ws / "proj-beta").is_dir() and (other / "proj-beta").is_dir()
    assert "not found" in cli.fail("archive", "missing", env=env)


def test_dashboard_archive_http_moves(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    alpha = ws / "proj-alpha"
    archived = ws / "archived/proj-alpha"
    project = {"type": "project", "project": "proj-alpha"}
    task = {**project, "type": "task", "task": "task-one"}
    with _dashboard_server(cli, ws) as base:
        moved = _request(base, "/api/archive", task)
        assert moved["action"] == "archive" and moved["task"] == "task-one"
        assert not (alpha / "tasks/task-one").exists()
        assert (alpha / "tasks/archived/task-one").is_dir()
        summary = _request(base, "/api/overview")["summary"]
        assert summary["activeTaskCount"] == 2 and summary["archivedTaskCount"] == 2
        assert _request(base, "/api/archive", task, status=400)["code"] == "ALREADY_ARCHIVED"
        _request(base, "/api/unarchive", task)
        assert (alpha / "tasks/task-one").is_dir()
        assert not (alpha / "tasks/archived/task-one").exists()
        assert _request(base, "/api/unarchive", task, status=400)["code"] == "NOT_ARCHIVED"

        _request(base, "/api/archive", project)
        assert archived.is_dir() and not alpha.exists()
        overview = _request(base, "/api/overview")
        assert overview["projects"][-1]["archived"] is True
        assert overview["summary"] == {
            "projectCount": 1, "archivedProjectCount": 1,
            "activeTaskCount": 1, "archivedTaskCount": 0,
            "activeRoutineCount": 0, "archivedRoutineCount": 0,
            "completedTaskCount": 0,
            "inProgressTaskCount": 0, "notStartedTaskCount": 1, "averageProgress": None,
            "milestonesDone": 0, "milestonesTotal": 0,
        }
        assert _request(base, "/api/archive", project, status=400)["code"] == "ALREADY_ARCHIVED"
        assert _request(base, "/api/project?project=proj-alpha")["project"]["archived"] is True
        _request(base, "/api/project?project=proj-alpha&archived=0", status=404)
        _request(base, "/api/task?project=proj-alpha&task=task-one&projectArchived=0", status=404)
        _request(base, "/api/unarchive", project)
        assert alpha.is_dir() and not archived.exists()
        assert _request(base, "/api/overview")["summary"]["projectCount"] == 2
        (archived / "tasks").mkdir(parents=True)
        for action in ["archive", "unarchive"]:
            assert _request(base, f"/api/{action}", project, status=409)["code"] == "CONFLICT"
        assert alpha.is_dir() and archived.is_dir()


def test_dashboard_archive_http_guards(cli, tmp_path):
    ws = _build_fixture_workspace(tmp_path)
    alpha = ws / "proj-alpha"
    project = {"type": "project", "project": "proj-alpha"}
    with _dashboard_server(cli, alpha) as base:
        assert _request(base, "/api/overview")["projects"][0]["canArchive"] is False
        assert _request(base, "/api/archive", project, status=400)["code"] == "ROOT_ARCHIVE_FORBIDDEN"
        for body in [
            b"{", b"null", [], {}, {"type": "project", "project": " "},
            {**project, "type": "task"}, {**project, "type": "other"},
            {**project, "projectArchived": "true"},
        ]:
            assert _request(base, "/api/archive", body, status=400)["code"] == "INVALID_INPUT"
        _request(base, "/api/archive", b" " * 65537, status=413)
        for body in [
            {**project, "project": "missing"}, {**project, "project": "../proj-beta"},
            {**project, "type": "task", "task": "../../proj-beta"},
        ]:
            assert _request(base, "/api/archive", body, status=404)["code"] == "NOT_FOUND"
        for method in ["GET", "HEAD", "PUT"]:
            for route in ["/api/archive", "/api/unarchive"]:
                _request(base, route, method=method, status=405)
        _request(base, "/api/overview", project, status=405)
        assert alpha.is_dir() and (ws / "proj-beta").is_dir()


def test_archive_cli_new_container_and_symlink_guard(cli, tmp_path):
    env = isolated_global_env(tmp_path)
    home = Path(env["HOME"])
    ws = home / "workspace"
    task = ws / "solo/tasks/first"
    task.mkdir(parents=True)
    cli.ok("archive", "~/workspace/solo", "--dry-run", env=env)
    assert not (ws / "archived").exists()
    cli.ok("archive", ".", cwd=ws / "solo", env=env)
    assert (ws / "archived/solo/tasks/first").is_dir()
    cli.ok("unarchive", "solo", cwd=ws, env=env)
    assert task.is_dir()
    cli.ok("archive", "task", "first", cwd=task.parent, env=env)
    cli.ok("unarchive", "first", cwd=task.parent / "archived", env=env)
    assert task.is_dir()
    outside = tmp_path / "outside"
    outside.mkdir()
    (task.parent / "archived").rmdir()
    (task.parent / "archived").symlink_to(outside, target_is_directory=True)
    with _dashboard_server(cli, ws) as base:
        body = {"type": "task", "project": "solo", "task": "first"}
        assert _request(base, "/api/archive", body, status=400)["code"] == "INVALID_INPUT"
        assert task.is_dir() and not (outside / "first").exists()


def test_dashboard_human_in_the_loop_frontmatter(cli, tmp_path):
    ws = tmp_path / "hitl-ws"
    proj = ws / "proj-hitl"
    _write_file(proj / "AGENTS.md", "# HITL Project\n")

    # Task with concise Markdown paragraph entries for decisions & actions
    t_full = proj / "tasks" / "full-hitl"
    _write_file(t_full / "req.md", "# Full HITL\n")
    _write_file(t_full / "plan.md", "# Full HITL\n")
    _write_file(
        t_full / "progress.md",
        """---
progress: 60
milestones:
  - name: Build
    done: true
  - name: Ship
    done: false
human_in_the_loop:
  decisions:
    - 确认合并 [core/amr#2094](https://example.com/pr/2094) 并进入 Phase 5 清理。
    - "旧 5 个 `amr-prod-*` App 是软归档观察 14 天还是立即永久删除。"
  actions:
    - "在 Forgejo 设置中移除 `core/amr` 13 项遗留 Variables / Secrets。"
    - 复核 [ORBIT-26](https://example.com/browse/ORBIT-26) 发布单基线状态。
---

# Full HITL — 实施进度
""",
    )

    # Task without human_in_the_loop -> empty lists, zero warnings
    t_empty = proj / "tasks" / "no-hitl"
    _write_file(t_empty / "req.md", "# No HITL\n")
    _write_file(t_empty / "plan.md", "# No HITL\n")
    _write_file(
        t_empty / "progress.md",
        "---\nprogress: 100\nmilestones:\n  - name: Done\n    done: true\n---\n# No HITL\n",
    )

    # Task with invalid human_in_the_loop shape -> warnings emitted cleanly
    t_bad_map = proj / "tasks" / "bad-map"
    _write_file(t_bad_map / "req.md", "# Bad Map\n")
    _write_file(t_bad_map / "plan.md", "# Bad Map\n")
    _write_file(
        t_bad_map / "progress.md",
        "---\nprogress: 10\nhuman_in_the_loop: not-a-mapping\n---\n# Bad Map\n",
    )

    # Task with invalid list entries -> valid string entries kept, warnings emitted
    t_bad_list = proj / "tasks" / "bad-list"
    _write_file(t_bad_list / "req.md", "# Bad List\n")
    _write_file(t_bad_list / "plan.md", "# Bad List\n")
    _write_file(
        t_bad_list / "progress.md",
        """---
progress: 20
human_in_the_loop:
  decisions: not-a-list
  actions:
    - Valid markdown action
    - 123
    - title: Object no longer accepted
---
# Bad List
""",
    )

    data = json.loads(cli.ok("dashboard", str(ws), "--json"))
    tasks = {t["slug"]: t for t in data["projects"][0]["tasks"]}

    full = tasks["full-hitl"]
    assert full["warnings"] == []
    assert full["humanInTheLoop"] == {
        "decisions": [
            "确认合并 [core/amr#2094](https://example.com/pr/2094) 并进入 Phase 5 清理。",
            "旧 5 个 `amr-prod-*` App 是软归档观察 14 天还是立即永久删除。",
        ],
        "actions": [
            "在 Forgejo 设置中移除 `core/amr` 13 项遗留 Variables / Secrets。",
            "复核 [ORBIT-26](https://example.com/browse/ORBIT-26) 发布单基线状态。",
        ],
    }

    empty = tasks["no-hitl"]
    assert empty["warnings"] == []
    assert empty["humanInTheLoop"] == {"decisions": [], "actions": []}

    bad_map = tasks["bad-map"]
    assert bad_map["humanInTheLoop"] == {"decisions": [], "actions": []}
    assert 'Frontmatter "human_in_the_loop" must be a mapping' in bad_map["warnings"]

    bad_list = tasks["bad-list"]
    assert bad_list["humanInTheLoop"] == {
        "decisions": [],
        "actions": ["Valid markdown action"],
    }
    assert 'Frontmatter "human_in_the_loop.decisions" must be a list' in bad_list["warnings"]
    assert "Some human_in_the_loop.actions entries are invalid" in bad_list["warnings"]

    with _dashboard_server(cli, ws) as base:
        detail = _request(base, "/api/task?project=proj-hitl&task=full-hitl&archived=0")
        assert detail["task"]["humanInTheLoop"] == full["humanInTheLoop"]


def test_dashboard_routines_scanning_api_artifact_and_archive(cli, tmp_path):
    ws = tmp_path / "routine-ws"
    # Routine-only project discovery
    proj = ws / "proj-ops"
    routine_dir = proj / "routines" / "feedback-triage"
    _write_file(routine_dir / "req.md", "# Feedback Triage\n\nOngoing scope.\n")
    _write_file(routine_dir / "sop.md", "# Feedback Triage — SOP\n\nCheck Loki first.\n")
    _write_file(
        routine_dir / "status.md",
        """---
status: active
schedule: "Daily 09:00 BJT"
last_run: 2026-12-21T09:00:00Z
human_in_the_loop:
  decisions:
    - |
      **H1** OPEND-8045 escalation
      - **Evidence**: Trace `66a2` confirmed early finish.
      - **Options**: A. Vendor ticket; B. Shift route.
  actions:
    - "**H2** Review PR #2356"
---

# Feedback Triage

## Open Items
- [ ] Follow up OPEND-8045

## Recently Resolved
- [x] Closed OPEND-8091
""",
    )
    _write_file(routine_dir / "pilot-run-2026-12-21.md", "# Pilot Ledger\n\n26 checked.\n")
    _write_file(routine_dir / "runs" / "2026-12-21.md", "# Run Log\n\nOK.\n")
    _write_file(routine_dir / "data.json", "{}\n")

    # Routine missing sop.md & with invalid metadata
    bad_dir = proj / "routines" / "bad-routine"
    _write_file(bad_dir / "req.md", "# Bad Routine\n")
    _write_file(
        bad_dir / "status.md",
        "---\nstatus: weird\nschedule: ''\nlast_run: 123\n---\n# Bad Routine\n",
    )

    # Routine with same slug as a task (disambiguation check)
    t_same = proj / "tasks" / "feedback-triage"
    _write_file(t_same / "req.md", "# Task Same\n")
    _write_file(t_same / "plan.md", "# Task Same\n")
    _write_file(
        t_same / "progress.md",
        "---\nprogress: 40\nmilestones:\n  - name: M1\n    done: false\n---\n# Task Same\n",
    )

    # Archived routine
    arch_dir = proj / "routines" / "archived" / "old-loop"
    _write_file(arch_dir / "req.md", "# Old Loop\n")
    _write_file(arch_dir / "sop.md", "# Old Loop\n")
    _write_file(arch_dir / "status.md", "---\nstatus: paused\n---\n# Old Loop\n")

    overview = json.loads(cli.ok("dashboard", str(ws), "--json"))
    assert overview["summary"]["projectCount"] == 1
    assert overview["summary"]["activeTaskCount"] == 1
    assert overview["summary"]["archivedTaskCount"] == 0
    assert overview["summary"]["activeRoutineCount"] == 2
    assert overview["summary"]["archivedRoutineCount"] == 1
    # Task-only metrics remain unaffected by routines
    assert overview["summary"]["averageProgress"] == 40
    assert overview["summary"]["milestonesTotal"] == 1

    proj_data = overview["projects"][0]
    assert proj_data["stats"]["activeRoutines"] == 2
    assert proj_data["stats"]["archivedRoutines"] == 1

    routines = {r["slug"]: r for r in proj_data["routines"]}
    r_main = routines["feedback-triage"]
    assert r_main["kind"] == "routine"
    assert r_main["status"] == "active"
    assert r_main["schedule"] == "Daily 09:00 BJT"
    assert r_main["lastRun"] == "2026-12-21T09:00:00.000Z"
    assert r_main["progress"] is None
    assert r_main["milestones"] == []
    assert r_main["checklist"] == {"done": 1, "total": 2}
    assert r_main["warnings"] == []
    assert "\n" in r_main["humanInTheLoop"]["decisions"][0]

    r_bad = routines["bad-routine"]
    assert "Missing sop.md" in r_bad["warnings"]
    assert not any("progress" in w.lower() for w in r_bad["warnings"])
    assert not any("milestones" in w.lower() for w in r_bad["warnings"])
    assert 'Invalid frontmatter "status" (expected "active" or "paused")' in r_bad["warnings"]
    assert 'Frontmatter "schedule" must be a non-empty string' in r_bad["warnings"]
    assert 'Frontmatter "last_run" must be a string or timestamp' in r_bad["warnings"]

    outside = tmp_path / "secret.md"
    _write_file(outside, "# Secret\n")
    (routine_dir / "escape.md").symlink_to(outside)

    with _dashboard_server(cli, ws) as base:
        assert _request(base, "/projects/proj-ops/routines/feedback-triage")
        assert _request(base, "/projects/proj-ops/routines/archived/old-loop")
        _request(base, "/projects/proj-ops/routines/archived", status=404)

        detail = _request(base, "/api/routine?project=proj-ops&routine=feedback-triage")
        assert detail["routine"]["slug"] == "feedback-triage"
        assert "sop" in detail["documents"] and "Check Loki first." in detail["documents"]["sop"]
        assert "status" in detail["documents"] and not detail["documents"]["status"].startswith("---")
        assert "progress" not in detail["documents"]
        artifact_names = [a["name"] for a in detail["artifacts"]]
        assert "sop.md" not in artifact_names
        assert "status.md" not in artifact_names
        assert "pilot-run-2026-12-21.md" in artifact_names
        assert "runs" in artifact_names

        # Valid artifact reads (top-level and nested)
        top = _request(
            base,
            "/api/artifact?kind=routine&project=proj-ops&slug=feedback-triage&path=pilot-run-2026-12-21.md",
        )
        assert "26 checked." in top["content"]
        nested = _request(
            base,
            "/api/artifact?kind=routine&project=proj-ops&slug=feedback-triage&path=runs/2026-12-21.md",
        )
        assert "# Run Log" in nested["content"]

        # Guardrails: traversal, symlink escape, non-md, core doc
        for bad in ["../req.md", "escape.md", "data.json", "sop.md", "status.md"]:
            _request(
                base,
                f"/api/artifact?kind=routine&project=proj-ops&slug=feedback-triage&path={bad}",
                status=400,
            )

        # HTTP archive / unarchive routine
        body = {"type": "routine", "project": "proj-ops", "routine": "feedback-triage"}
        moved = _request(base, "/api/archive", body)
        assert moved["type"] == "routine" and moved["routine"] == "feedback-triage"
        assert (proj / "routines/archived/feedback-triage").is_dir()
        assert (proj / "tasks/feedback-triage").is_dir()
        _request(base, "/api/unarchive", body)
        assert (proj / "routines/feedback-triage").is_dir()

    # CLI archive / unarchive routine with slug collision disambiguation
    env = isolated_global_env(tmp_path)
    _write_file(Path(env["HOME"]) / ".zest-dev/config.toml", f'[dashboard]\nroots = ["{ws}"]\n')
    assert "Ambiguous" in cli.fail("archive", "proj-ops", "feedback-triage", env=env)
    cli.ok("archive", "routine", "feedback-triage", "-p", "proj-ops", env=env)
    assert (proj / "routines/archived/feedback-triage").is_dir()
    cli.ok("unarchive", "feedback-triage", "--type", "routine", "-p", "proj-ops", env=env)
    assert (proj / "routines/feedback-triage").is_dir()
    cli.ok("archive", "routine", "bad-routine", cwd=proj, env=env)
    assert (proj / "routines/archived/bad-routine").is_dir()
    cli.ok("unarchive", "bad-routine", cwd=proj / "routines/archived", env=env)
    assert (proj / "routines/bad-routine").is_dir()
