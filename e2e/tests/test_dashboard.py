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


def _request(base, route, body=None, *, method=None, status=200, headers=None):
    if body is not None and not isinstance(body, bytes):
        body = json.dumps(body).encode()
    req = urllib.request.Request(
        base + route, data=body, method=method, headers={"Content-Type": "application/json", **(headers or {})}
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


def test_dashboard_proxy_origins(cli, tmp_path):
    ws = tmp_path / "workspace"
    _write_file(ws / "alpha/tasks/item/req.md", "# Item")
    body = {"type": "task", "project": "alpha", "task": "item"}
    host = "dashboard.example:4177"
    with _dashboard_server(cli, ws) as base:
        for origin in ["https://other.example:4177", "https://dashboard.example", "null"]:
            _request(base, "/api/archive", body, status=403,
                     headers={"Host": host, "Origin": origin, "X-Forwarded-Host": "other.example:4177"})
        for scheme in ["https", "http"]:
            headers = {"Host": host, "Origin": f"{scheme}://{host}"}
            _request(base, "/api/archive", body, headers=headers)
            _request(base, "/api/unarchive", body, headers=headers)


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
        "dryRun": True, "updatedFiles": [], "updatedLinks": 0,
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
        "dryRun": False, "updatedFiles": [], "updatedLinks": 0,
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
summary: "1 escalation pending; queue stable."
metrics:
  - label: "Pending HITL"
    value: 1
    tone: "warn"
  - label: "Closed Today"
    value: "14"
    target: ">=10"
    delta: "+4"
    tone: "ok"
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
        """---
status: weird
schedule: ''
last_run: 123
summary: 99
metrics:
  - label: "M1"
    value: "1"
    tone: "bogus"
  - label: "M2"
    value: "2"
  - label: "M3"
    value: "3"
  - label: "M4"
    value: "4"
  - label: "M5"
    value: "5"
  - label: "M6"
    value: "6"
  - bad: true
---
# Bad Routine
""",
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
    assert "summary" not in r_main
    assert r_main["metrics"] == [
        {"label": "Pending HITL", "value": "1", "tone": "warn"},
        {
            "label": "Closed Today",
            "value": "14",
            "target": ">=10",
            "delta": "+4",
            "tone": "ok",
        },
    ]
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
    assert not any("summary" in w.lower() for w in r_bad["warnings"])
    assert "Some metrics entries are invalid" in r_bad["warnings"]
    assert (
        "Some metrics entries have an invalid tone (expected ok, warn, danger, info, or neutral)"
        in r_bad["warnings"]
    )
    assert (
        'Frontmatter "metrics" has more than 5 items; keep only core metrics'
        in r_bad["warnings"]
    )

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
        runs_entry = next(a for a in detail["artifacts"] if a["name"] == "runs")
        assert runs_entry["children"] == [{"name": "runs/2026-12-21.md", "type": "file"}]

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


def test_archive_rewrites_relative_links_for_tasks_routines_and_projects(cli, tmp_path):
    ws = (tmp_path / "link-ws").resolve()
    proj = ws / "proj-a"
    sibling_proj = ws / "proj-b"
    unrelated_dir = ws / "notes"
    external_repo = tmp_path / "ext-repo"

    _write_file(external_repo / "README.md", "[DoNotTouch](../../proj-a/tasks/t1/req.md)\n")
    _write_file(sibling_proj / "AGENTS.md", "# Proj B\n")
    _write_file(sibling_proj / "docs" / "ref.md", "[ProjA](../../proj-a/docs/arch.md)\n")
    _write_file(ws / "INDEX.md", "[ProjA Docs](./proj-a/docs/arch.md)\n")
    _write_file(unrelated_dir / "keep.md", "[Unrelated](../proj-a/docs/arch.md)\n")

    # Symlinked repo inside project A (must never be traversed or modified)
    (proj / "repos").mkdir(parents=True)
    (proj / "repos" / "app").symlink_to(external_repo, target_is_directory=True)

    # Docs and AGENTS in project A
    _write_file(
        proj / "AGENTS.md",
        "# Proj A\n\n"
        "- [Task T1](tasks/t1/plan.md)\n"
        "- [Task T1 Dot](./tasks/t1/plan.md)\n"
        "- [Task T1 Dir](tasks/t1/)\n"
        "- [Routine R1](routines/r1/sop.md)\n"
        "- [Proj B](../proj-b/docs/ref.md)\n",
    )
    _write_file(
        proj / "docs" / "roadmap.md",
        "# Roadmap\n\n"
        "- [T1 Req](../tasks/t1/req.md)\n"
        "- [T1 Space](../tasks/t1/my%20doc.md)\n"
        "- [R1 Status](../routines/r1/status.md)\n",
    )
    _write_file(proj / "docs" / "arch.md", "# Arch\n")
    _write_file(proj / "docs" / "my doc.md", "# My Doc\n")
    _write_file(proj / "docs" / "my file.md", "# My File\n")
    _write_file(proj / "docs" / "spec_(v2).md", "# Spec v2\n")
    _write_file(proj / "docs" / "设计.md", "# 设计\n")

    # Task t1 with CRLF endings, YAML frontmatter links, outgoing links, syntax edge cases
    t1_progress_orig = (
        "---\r\n"
        "progress: 100\r\n"
        "milestones:\r\n"
        "  - name: Done\r\n"
        "    done: true\r\n"
        "human_in_the_loop:\r\n"
        "  decisions:\r\n"
        '    - "See [Arch](../../docs/arch.md) and [Plan](./plan.md)"\r\n'
        "  actions:\r\n"
        "    - |\r\n"
        "      Review [Spec](../../docs/spec_(v2).md) and [`AGENTS.md`](../../AGENTS.md)\r\n"
        "---\r\n"
        "# Task T1\r\n\r\n"
        "- Internal: [plan](./plan.md), [plain](plan.md), [run](./runs/day1.md)\r\n"
        "- Outgoing: [arch](../../docs/arch.md), [agents](../../AGENTS.md), "
        "[dir](../../docs/), [code](../../repos/app/src/main.ts#L42-L50), "
        "[line](../../repos/app/src/main.ts:42), [utf8](../../docs/设计.md)\r\n"
        "- Cross-task: [t2](../t2/req.md), [old](../archived/old%20task/req.md)\r\n"
        "- Encoded/Special: [enc](../../docs/my%20doc.md), [angle](<../../docs/my file.md>), "
        "[parens](../../docs/spec_(v2).md), [titled](../../docs/arch.md \"Arch Title\")\r\n"
        "- Nested/Bracketed: [![img](../../docs/a.png)](../../docs/arch.md) and [See [arch](../../docs/arch.md)]\r\n"
        "- HTML: <a href=\"../../docs/arch.md\">arch</a> and <img src=\"../../docs/a.png\" alt=\"a\" />\r\n"
        "- Footnote: [^1]: See [arch](../../docs/arch.md)\r\n"
        "- RefDef:\r\n"
        "[arch-ref]: ../../docs/arch.md \"Architecture\"\r\n"
        "- Untouched: `../../docs/arch.md` ``[x](../../docs/arch.md)`` ```[inline](../../docs/arch.md)``` "
        "\\[esc](../../docs/arch.md) [web](https://example.com) [file](file:///tmp/x) "
        "[mail](mailto:a@b.com) [abs](/abs/path) [hash](#section)\r\n"
        "\r\n"
        "```md\r\n"
        "[fenced-backtick](../../docs/arch.md)\r\n"
        "```\r\n"
        "~~~md\r\n"
        "[fenced-tilde](../../docs/arch.md)\r\n"
        "~~~\r\n"
        "- list item\r\n"
        "  ```md\r\n"
        "  [list-fenced](../../docs/arch.md)\r\n"
        "  ```\r\n"
        "\r\n"
        "Prose ref colon: [keep]: not a def [arch](../../docs/arch.md)\r\n"
    )
    t1_dir = proj / "tasks" / "t1"
    (t1_dir / "progress.md").parent.mkdir(parents=True, exist_ok=True)
    (t1_dir / "progress.md").write_bytes(t1_progress_orig.encode("utf-8"))
    _write_file(t1_dir / "req.md", "# T1 Req\n\nSee [Arch](../../docs/arch.md)\n")
    _write_file(t1_dir / "plan.md", "# T1 Plan\n")
    _write_file(t1_dir / "my doc.md", "# T1 My Doc\n")
    _write_file(
        t1_dir / "runs" / "day1.md",
        "# Day 1\n\n- [Req](../req.md)\n- [Arch](../../../docs/arch.md)\n",
    )

    # Sibling active task t2, archived task "old task", and routine r1
    _write_file(proj / "tasks" / "t2" / "req.md", "# T2\n\n- [T1](../t1/plan.md)\n")
    _write_file(
        proj / "tasks" / "archived" / "old task" / "req.md",
        "# Old Task\n\n- [T1](../../t1/req.md)\n",
    )
    r1_dir = proj / "routines" / "r1"
    _write_file(
        r1_dir / "status.md",
        "---\n"
        "status: active\n"
        "human_in_the_loop:\n"
        "  decisions:\n"
        "    - |\n"
        "      **H1** Check [Roadmap](../../docs/roadmap.md) and [T1](../../tasks/t1/plan.md)\n"
        "---\n"
        "# Routine R1\n\n"
        "- [SOP](./sop.md)\n"
        "- [Arch](../../docs/arch.md)\n",
    )
    _write_file(r1_dir / "sop.md", "# R1 SOP\n")
    _write_file(
        r1_dir / "runs" / "2026-12-21.md",
        "# Run\n\n- [SOP](../sop.md)\n- [Arch](../../../docs/arch.md)\n",
    )

    def snapshot(root_dir):
        snap = {}
        for p in sorted(root_dir.rglob("*.md")):
            if "repos" in p.parts:
                continue
            snap[p.relative_to(root_dir).as_posix()] = p.read_bytes()
        return snap

    initial_snap = snapshot(ws)
    ext_repo_orig = (external_repo / "README.md").read_bytes()

    # 1. Dry-run previews updates without touching disk
    dry_stdout = cli.ok("archive", "proj-a/t1", "--root", str(ws), "--dry-run")
    assert "would update" in dry_stdout and "relative link" in dry_stdout
    dry_json = json.loads(cli.ok("archive", "proj-a/t1", "--root", str(ws), "--dry-run", "--json"))
    assert dry_json["updatedLinks"] > 0
    assert str(proj / "tasks/archived/t1/progress.md") in dry_json["updatedFiles"]
    assert snapshot(ws) == initial_snap

    # 2. Archive t1 via CLI
    t1_arch_res = json.loads(cli.ok("archive", "proj-a/t1", "--root", str(ws), "--json"))
    assert t1_arch_res["updatedLinks"] == dry_json["updatedLinks"]
    t1_arch = proj / "tasks" / "archived" / "t1"
    p_text = (t1_arch / "progress.md").read_bytes().decode("utf-8")
    assert "\r\n" in p_text
    assert 'See [Arch](../../../docs/arch.md) and [Plan](./plan.md)' in p_text
    assert 'Review [Spec](../../../docs/spec_(v2).md) and [`AGENTS.md`](../../../AGENTS.md)' in p_text
    assert '[plan](./plan.md), [plain](plan.md), [run](./runs/day1.md)' in p_text
    assert '[arch](../../../docs/arch.md)' in p_text
    assert '[agents](../../../AGENTS.md)' in p_text
    assert '[dir](../../../docs/)' in p_text
    assert '[code](../../../repos/app/src/main.ts#L42-L50)' in p_text
    assert '[line](../../../repos/app/src/main.ts:42)' in p_text
    assert '[utf8](../../../docs/设计.md)' in p_text
    assert '[t2](../../t2/req.md)' in p_text
    assert '[old](../old%20task/req.md)' in p_text
    assert '[enc](../../../docs/my%20doc.md)' in p_text
    assert '[angle](<../../../docs/my file.md>)' in p_text
    assert '[parens](../../../docs/spec_(v2).md)' in p_text
    assert '[titled](../../../docs/arch.md "Arch Title")' in p_text
    assert '[![img](../../../docs/a.png)](../../../docs/arch.md)' in p_text
    assert '[See [arch](../../../docs/arch.md)]' in p_text
    assert '<a href="../../../docs/arch.md">arch</a>' in p_text
    assert '<img src="../../../docs/a.png" alt="a" />' in p_text
    assert '[^1]: See [arch](../../../docs/arch.md)' in p_text
    assert '[arch-ref]: ../../../docs/arch.md "Architecture"' in p_text
    assert '`../../docs/arch.md`' in p_text
    assert '``[x](../../docs/arch.md)``' in p_text
    assert '```[inline](../../docs/arch.md)```' in p_text
    assert '\\[esc](../../docs/arch.md)' in p_text
    assert '[web](https://example.com)' in p_text
    assert '[file](file:///tmp/x)' in p_text
    assert '[mail](mailto:a@b.com)' in p_text
    assert '[abs](/abs/path)' in p_text
    assert '[hash](#section)' in p_text
    assert '[fenced-backtick](../../docs/arch.md)' in p_text
    assert '[fenced-tilde](../../docs/arch.md)' in p_text
    assert '[list-fenced](../../docs/arch.md)' in p_text
    assert 'Prose ref colon: [keep]: not a def [arch](../../../docs/arch.md)' in p_text

    # Nested run file updated outgoing, kept internal
    run_text = (t1_arch / "runs" / "day1.md").read_text(encoding="utf-8")
    assert "[Req](../req.md)" in run_text
    assert "[Arch](../../../../docs/arch.md)" in run_text

    # Incoming links updated
    agents_text = (proj / "AGENTS.md").read_text(encoding="utf-8")
    assert "[Task T1](tasks/archived/t1/plan.md)" in agents_text
    assert "[Task T1 Dot](./tasks/archived/t1/plan.md)" in agents_text
    assert "[Task T1 Dir](tasks/archived/t1/)" in agents_text
    roadmap_text = (proj / "docs" / "roadmap.md").read_text(encoding="utf-8")
    assert "[T1 Req](../tasks/archived/t1/req.md)" in roadmap_text
    assert "[T1 Space](../tasks/archived/t1/my%20doc.md)" in roadmap_text
    assert "[T1](../../tasks/archived/t1/plan.md)" in (r1_dir / "status.md").read_text(encoding="utf-8")
    assert "[T1](../archived/t1/plan.md)" in (proj / "tasks/t2/req.md").read_text(encoding="utf-8")
    assert "[T1](../t1/req.md)" in (proj / "tasks/archived/old task/req.md").read_text(encoding="utf-8")
    assert (external_repo / "README.md").read_bytes() == ext_repo_orig

    # 3. Sequential archive t2 -> unarchive t2 -> archive r1 -> unarchive r1 -> unarchive t1
    cli.ok("archive", "proj-a/t2", "--root", str(ws))
    assert "[t2](../t2/req.md)" in (t1_arch / "progress.md").read_text(encoding="utf-8")
    assert "[T1](../t1/plan.md)" in (proj / "tasks/archived/t2/req.md").read_text(encoding="utf-8")

    # Exercise HTTP API for routine archive/unarchive and task unarchive
    with _dashboard_server(cli, ws) as base:
        r1_moved = _request(base, "/api/archive", {"type": "routine", "project": "proj-a", "routine": "r1"})
        assert r1_moved["updatedLinks"] > 0
        r1_arch = proj / "routines" / "archived" / "r1"
        r1_prog = (r1_arch / "status.md").read_text(encoding="utf-8")
        assert "[Roadmap](../../../docs/roadmap.md)" in r1_prog
        assert "[T1](../../../tasks/archived/t1/plan.md)" in r1_prog
        assert "[SOP](./sop.md)" in r1_prog
        assert "[Arch](../../../../docs/arch.md)" in (r1_arch / "runs/2026-12-21.md").read_text(encoding="utf-8")
        assert "[Routine R1](routines/archived/r1/sop.md)" in (proj / "AGENTS.md").read_text(encoding="utf-8")
        assert "[R1 Status](../routines/archived/r1/status.md)" in (proj / "docs/roadmap.md").read_text(encoding="utf-8")

        _request(base, "/api/unarchive", {"type": "routine", "project": "proj-a", "routine": "r1"})
        _request(base, "/api/unarchive", {"type": "task", "project": "proj-a", "task": "t2"})
        _request(base, "/api/unarchive", {"type": "task", "project": "proj-a", "task": "t1"})

    assert snapshot(ws) == initial_snap

    # 4. Project archive/unarchive updates cross-project & root links, leaves internal & unrelated untouched
    proj_arch_res = json.loads(cli.ok("archive", "project", "proj-a", "--root", str(ws), "--json"))
    assert proj_arch_res["updatedLinks"] == 3
    proj_arch = ws / "archived" / "proj-a"
    proj_arch_agents = (proj_arch / "AGENTS.md").read_text(encoding="utf-8")
    assert "[Task T1](tasks/t1/plan.md)" in proj_arch_agents
    assert "[Proj B](../../proj-b/docs/ref.md)" in proj_arch_agents
    assert "[ProjA](../../archived/proj-a/docs/arch.md)" in (sibling_proj / "docs/ref.md").read_text(encoding="utf-8")
    assert "[ProjA Docs](./archived/proj-a/docs/arch.md)" in (ws / "INDEX.md").read_text(encoding="utf-8")
    assert "[Unrelated](../proj-a/docs/arch.md)" in (unrelated_dir / "keep.md").read_text(encoding="utf-8")
    assert (external_repo / "README.md").read_bytes() == ext_repo_orig

    cli.ok("unarchive", "project", "proj-a", "--root", str(ws))
    assert snapshot(ws) == initial_snap
    assert (external_repo / "README.md").read_bytes() == ext_repo_orig


def test_dashboard_title_resolution_for_tasks_and_routines(cli, tmp_path):
    ws = tmp_path / "title-ws"
    proj = ws / "proj-titles"
    _write_file(proj / "AGENTS.md", "# Title Project\n")

    # Task with explicit frontmatter title (kept verbatim, beats all H1s)
    t_explicit = proj / "tasks" / "explicit-task"
    _write_file(t_explicit / "req.md", "# Req Title\n")
    _write_file(t_explicit / "plan.md", "# Plan Title\n")
    _write_file(
        t_explicit / "progress.md",
        '---\ntitle: "API Migration Status"\nprogress: 30\n---\n# Progress Body H1\n',
    )

    # Task without title or progress H1: req.md beats plan.md
    t_req_fallback = proj / "tasks" / "req-fallback"
    _write_file(t_req_fallback / "req.md", "# Orbit 泳道销毁链路治理\n")
    _write_file(t_req_fallback / "plan.md", "# 技术方案与移交计划\n")
    _write_file(t_req_fallback / "progress.md", "---\nprogress: 0\n---\n\n- [ ] Step 1\n")

    # Task fallback H1 cleanup cases
    t_prefix_prog = proj / "tasks" / "prefix-prog"
    _write_file(t_prefix_prog / "progress.md", "---\nprogress: 10\n---\n# 进度：Sentry → APE\n")
    _write_file(t_prefix_prog / "req.md", "# Fallback\n")
    _write_file(t_prefix_prog / "plan.md", "# Fallback\n")

    t_prefix_req = proj / "tasks" / "prefix-req"
    _write_file(t_prefix_req / "progress.md", "---\nprogress: 10\n---\n")
    _write_file(t_prefix_req / "req.md", "# 需求说明：网关分流\n")
    _write_file(t_prefix_req / "plan.md", "# Plan\n")

    t_prefix_plan = proj / "tasks" / "prefix-plan"
    _write_file(t_prefix_plan / "progress.md", "---\nprogress: 10\n---\n")
    _write_file(t_prefix_plan / "req.md", "No heading here.\n")
    _write_file(t_prefix_plan / "plan.md", "# 技术方案：只读代理\n")

    t_chained = proj / "tasks" / "chained-suffix"
    _write_file(
        t_chained / "progress.md",
        "---\nprogress: 10\n---\n# 切读（Phase 3）— 实施进度 — 需求范围\n",
    )
    _write_file(t_chained / "req.md", "# Req\n")
    _write_file(t_chained / "plan.md", "# Plan\n")

    t_eng = proj / "tasks" / "eng-suffix"
    _write_file(t_eng / "progress.md", "---\nprogress: 10\n---\n# AIMD Rollout Progress\n")
    _write_file(t_eng / "req.md", "# Req\n")
    _write_file(t_eng / "plan.md", "# Plan\n")

    t_pure = proj / "tasks" / "pure-keyword"
    _write_file(t_pure / "progress.md", "---\nprogress: 10\n---\n# Status\n")
    _write_file(t_pure / "req.md", "# Req\n")
    _write_file(t_pure / "plan.md", "# Plan\n")

    # Invalid frontmatter titles warn and fall back cleanly
    t_empty = proj / "tasks" / "invalid-empty"
    _write_file(t_empty / "progress.md", '---\ntitle: "   "\nprogress: 10\n---\n# Fallback Empty\n')
    _write_file(t_empty / "req.md", "# Req\n")
    _write_file(t_empty / "plan.md", "# Plan\n")

    t_num = proj / "tasks" / "invalid-num"
    _write_file(t_num / "progress.md", "---\ntitle: 123\nprogress: 10\n---\n")
    _write_file(t_num / "req.md", "No heading.\n")
    _write_file(t_num / "plan.md", "No heading.\n")

    # Routine with explicit frontmatter title (kept verbatim, beats all H1s)
    r_explicit = proj / "routines" / "explicit-routine"
    _write_file(r_explicit / "req.md", "# Req Title\n")
    _write_file(r_explicit / "sop.md", "# SOP Title\n")
    _write_file(
        r_explicit / "status.md",
        '---\ntitle: "Release Perf Status"\nstatus: active\n---\n# Status Body H1\n',
    )

    # Routine without title or status H1: req.md beats sop.md and strips parenthetical role
    r_req_fallback = proj / "routines" / "req-fallback"
    _write_file(r_req_fallback / "req.md", "# 告警有效性治理（infra）（需求）\n")
    _write_file(r_req_fallback / "sop.md", "# 巡检 SOP\n")
    _write_file(r_req_fallback / "status.md", "---\nstatus: active\n---\n\nAll good.\n")

    # Routine with invalid frontmatter title
    r_invalid = proj / "routines" / "invalid-title"
    _write_file(r_invalid / "req.md", "# Valid Routine Req\n")
    _write_file(r_invalid / "sop.md", "# Routine SOP\n")
    _write_file(r_invalid / "status.md", "---\ntitle: 456\nstatus: active\n---\n")

    data = json.loads(cli.ok("dashboard", str(ws), "--json"))
    tasks = {t["slug"]: t for t in data["projects"][0]["tasks"]}
    routines = {r["slug"]: r for r in data["projects"][0]["routines"]}

    assert tasks["explicit-task"]["title"] == "API Migration Status"
    assert tasks["explicit-task"]["warnings"] == []

    assert tasks["req-fallback"]["title"] == "Orbit 泳道销毁链路治理"
    assert tasks["req-fallback"]["warnings"] == []

    assert tasks["prefix-prog"]["title"] == "Sentry → APE"
    assert tasks["prefix-req"]["title"] == "网关分流"
    assert tasks["prefix-plan"]["title"] == "只读代理"
    assert tasks["chained-suffix"]["title"] == "切读（Phase 3）"
    assert tasks["eng-suffix"]["title"] == "AIMD Rollout"
    assert tasks["pure-keyword"]["title"] == "Status"

    assert tasks["invalid-empty"]["title"] == "Fallback Empty"
    assert 'Frontmatter "title" must be a non-empty string' in tasks["invalid-empty"]["warnings"]
    assert tasks["invalid-num"]["title"] == "invalid-num"
    assert 'Frontmatter "title" must be a non-empty string' in tasks["invalid-num"]["warnings"]

    assert routines["explicit-routine"]["title"] == "Release Perf Status"
    assert routines["explicit-routine"]["warnings"] == []

    assert routines["req-fallback"]["title"] == "告警有效性治理（infra）"
    assert routines["req-fallback"]["warnings"] == []

    assert routines["invalid-title"]["title"] == "Valid Routine Req"
    assert 'Frontmatter "title" must be a non-empty string' in routines["invalid-title"]["warnings"]

