# Zest Dev

A lightweight, human-interactive development workflow for AI-assisted coding.

## Quick Start

Install the CLI from npm, then install the packaged skills into `~/.agents/skills/`:

```bash
npm install -g zest-dev
zest-dev init
```

If you prefer not to install globally, run it with `npx`:

```bash
npx zest-dev init
```

After installation, verify the CLI is available:

```bash
zest-dev --version
zest-dev --help
```

### Install Skills

`zest-dev init` copies every packaged skill under `skills/<name>/` to `~/.agents/skills/<name>/`.

### Local Development Setup

When developing this repository locally, install dependencies and link the CLI into your global PATH:

```bash
npm install
npm link
```

`npm link` makes the global `zest-dev` command point at this checkout, so local source changes are picked up immediately:

```bash
zest-dev --help
zest-dev init
```

### Publishing to npm

Publishing is automated from GitHub Actions after merge to `main` when `package.json` contains a new version.

Before publishing, validate the package locally:

```bash
npm pack --dry-run --json
pnpm test:local
pnpm test:package
```

The repository uses npm Trusted Publishing with GitHub Actions OIDC:

- PRs that change package-shipped CLI files automatically receive a patch version bump when needed.
- PRs fail CI if their version is not ahead of `main`.
- The `publish-npm.yml` workflow publishes merged versions with `npm publish --access public --provenance`.
- npm package settings must include a trusted publisher for `nettee/zest-dev` with workflow filename `publish-npm.yml`.

Optional repository secret:

- Set `AUTO_BUMP_TOKEN` to a fine-grained GitHub token with write access to this repository if you want PR auto-bump pushes to be attributed to that token owner instead of `github-actions[bot]`. This can avoid GitHub's approval gate on follow-up PR runs triggered by the auto-bump commit.

If publishing fails, inspect the `Publish npm` workflow run on `main` before retrying.

## Usage Workflow

Zest Dev packages two distinct skills:

- **`zest-dev` skill**: lightweight conventions for cross-repo **projects** (`AGENTS.md`, `repos/`, `docs/`, `tasks/`) and **tasks** (`req.md`, `plan.md`, and one-screen `progress.md` with machine-readable frontmatter: `progress` and `milestones`).
- **`zest-dev-spec` skill + `zest-dev` CLI**: single-repo spec-driven development (`new → designed → planned → implemented`), using Section Guides for Overview, Requirements, Design, Plan, and Implementation.

`zest-dev init` installs packaged skills into `~/.agents/skills/<name>/`. There are no editor command entrypoints or Design Approach routes.

## CLI Reference

The `zest-dev` CLI manages projects, tasks, and spec files.

### Commands

| Command | Purpose |
|---------|---------|
| `zest-dev init` | Install packaged skills to `~/.agents/skills/` |
| `zest-dev dashboard [roots...] [--host <host>] [--port <port>] [--open] [--json]` | Launch a local web dashboard with global overview (`/`) and standalone per-task view (`/projects/<project>/tasks/<task>`) (alias: `serve`), or output JSON |
| `zest-dev archive <target> [extra] [--dry-run] [--json]` | Move a project, task, or routine into its sibling `archived/` directory and rewrite affected relative Markdown links |
| `zest-dev unarchive <target> [extra] [--dry-run] [--json]` | Restore a project, task, or routine from its sibling `archived/` directory and restore affected relative Markdown links |
| `zest-dev status` | View project status |
| `zest-dev show <spec-id\|active>` | View spec content |
| `zest-dev create <slug>` | Create new spec |
| `zest-dev set-active <spec-id>` | Set active change spec |
| `zest-dev unset-active` | Unset active change spec |
| `zest-dev update <spec-id\|active> <status>` | Update spec status |
| `zest-dev create-branch` | Create a git branch from the active change spec |
| `zest-dev dump <spec-id\|path\|active> [--dry-run]` | Archive a directory Spec or standalone dated Markdown record as an issue representation or GitHub issue |
| `zest-dev load [issue] [--from-file <path>]` | Reconstruct a spec from an issue representation or GitHub issue |

### Archiving projects, tasks, and routines

Both commands accept a directory path or a slug. Project slugs use the dashboard roots configured below. Pass `--root <roots...>` after the target to override them. A bare slug can also refer to a task or routine in the current project. Use `project`, `task`, `routine`, or `--type` to resolve ambiguity, or pass an explicit path when multiple roots contain the same project.

```bash
zest-dev archive project my-project --root ~/workspace --dry-run
zest-dev archive my-project/first-task
zest-dev archive routine feedback-triage --project my-project
zest-dev unarchive first-task --project my-project
zest-dev archive ./tasks/first-task --json
zest-dev unarchive ./tasks/archived/first-task
```

Archiving moves the entire directory to `archived/<project>`, `tasks/archived/<task>`, or `routines/archived/<routine>` and automatically rewrites affected relative Markdown links in both directions (outgoing links from the moved directory to outside files, and incoming links from outside files into the moved directory). Unarchiving reverses both the move and the link rewrites. Fenced code blocks, inline code spans, external URLs, and internal links within the moved directory are left untouched; symlinked directories (such as `repos/`) are never traversed. Use `--dry-run` to preview `updatedFiles` and `updatedLinks` without modifying disk. Both commands refuse to overwrite an existing destination and roll back on write errors. Archived projects remain visible in the dashboard and are excluded from active workspace totals.

### Dashboard Configuration

Create `~/.zest-dev/config.toml` to configure default dashboard settings (so `zest-dev dashboard` can run without arguments):

```toml
[dashboard]
roots = [
  "~/projects/workspace",
]
host = "127.0.0.1"
port = 4177
```

Explicit CLI arguments (`[roots...]`, `--host`, `--port`) override values from `config.toml`. Defaults apply when neither is set (`roots = [cwd]`, `host = "127.0.0.1"`, `port = 4177`).

The foreground server and background dashboard reload configured roots on the next API request. During an invalid edit, the server logs a warning and keeps the last valid roots. Explicit roots stay fixed. Restart to apply host or port changes. Use `ZEST_DEV_CONFIG` to select a different config file.

### Background Dashboard

Run `zest-dev dashboard start --open` to keep the dashboard running after the terminal closes. Use `--port 0` to choose a free port and `zest-dev dashboard status` to find the URL. The `serve` alias also accepts these commands.

| Command | Behavior |
|---------|----------|
| `zest-dev dashboard start [roots...] [--host <host>] [--port <port>] [--open]` | Start in the background or reuse a healthy managed instance with compatible options. |
| `zest-dev dashboard stop` | Stop the managed instance. A foreground server stays running until you stop it in its terminal. |
| `zest-dev dashboard restart [roots...] [--host <host>] [--port <port>] [--open]` | Stop and start with the supplied options, using defaults for omitted values. |
| `zest-dev dashboard status [--json]` | Show the URL, PID, health, service and log location. JSON also includes roots, uptime and version. |
| `zest-dev dashboard logs [-n <lines>] [-f]` | Show the last 50 lines by default. Use `--lines` to change the count and `--follow` to stream until Ctrl+C. |
| `zest-dev dashboard install [roots...] [--host <host>] [--port <port>]` | Install a per-user login service and start it immediately. |
| `zest-dev dashboard uninstall` | Stop and remove the login service. Configuration and logs are retained. |

On macOS, installation writes `~/Library/LaunchAgents/com.zest-dev.dashboard.plist`. On Linux it writes `$XDG_CONFIG_HOME/systemd/user/zest-dev-dashboard.service` (default `~/.config/systemd/user/`) and requires an available systemd user bus. Use `dashboard start` for a detached process on systems without a service manager.

Installation records absolute Node and CLI paths and the current working directory. Run `install` again if these move. Omit roots during installation to keep using the config file. Explicit roots are stored as absolute paths. With a service installed, `start` and `restart` use it by default. Passing roots, host or port requests a detached process for that run. Use `restart` to switch a running instance.

Runtime state and logs live in `~/.zest-dev/dashboard.json` and `~/.zest-dev/dashboard.log`. Set `ZEST_DEV_HOME` to relocate both. A log larger than 5 MiB rotates to `dashboard.log.1` at startup. The read-only `GET /api/health` endpoint reports the bound port, PID, roots, version, start time and uptime. Keep the default loopback host unless you intend to expose the dashboard to your network.

### Issue Spec Representation Compatibility

Issue Spec Representation evolves without making existing archives unreadable:

| Protocol | Represented source | `dump` behavior | `load` compatibility | Restored shape |
|----------|--------------------|-----------------|----------------------|----------------|
| V1 | Directory with `spec.md` | No longer emitted | Supported | `specs/change/<spec-id>/` |
| V2 | Directory with one or more Markdown files; `spec.md` is optional | Emitted for directory Specs | Supported | `specs/change/<spec-id>/` |
| V3 | Standalone `YYYYMMDD-slug.md` record | Emitted for standalone files | Supported | `specs/change/<spec-id>.md` |

For directory Specs, `dump` accepts the existing Spec ID, directory/Main Spec path, or `active`. For standalone files, it accepts the direct path, filename, or an unambiguous ID without `.md`. If both `specs/change/<id>/` and `specs/change/<id>.md` exist, the bare ID is ambiguous and fails; pass an explicit path to select one. `load` validates the protocol and refuses to overwrite either the target shape or a conflicting directory/file with the same logical ID.

See [Issue Spec Representation](docs/issue-spec-representation.md) for the body/comment protocol and validation rules.

### Status Transitions

Valid status values: `new`, `designed`, `planned`, `implemented`

- Forward-only transitions (skipping is allowed): e.g. `new → designed` is valid
- Backward transitions fail: e.g. `implemented → designed`
- Setting the same status again returns an error

### Resource Layout

Packaged agent skills (`zest-dev`, `zest-dev-spec`, `cli-code-workers`, `t3-task`) live under `skills/` and are installed by `zest-dev init` into `~/.agents/skills/<name>/`.

### Project Structure

```
project/
├── specs/
│   └── change/
│       ├── 20260224-init-project/
│       │   ├── spec.md
│       │   └── implementation.md
│       ├── 20260225-feature-name/
│       │   ├── spec.md
│       │   └── implementation.md
│       └── active -> 20260225-feature-name (symlink)
```

## References

- [OpenSpec](https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md) - Inspired by its current-spec methodology, where specs act as the source of truth for how a system currently behaves and changes are managed separately until they are merged back.
- [Matt Pocock Skills: `to-tickets`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-tickets) - References its tracer-bullet vertical-slice planning style for breaking design work into Zest Dev Plan tickets.
- [Matt Pocock Skills: `tdd`](https://github.com/mattpocock/skills/tree/main/skills/engineering/tdd) - References its test-driven implementation methodology for coding work, separate from Plan ticket slicing.
