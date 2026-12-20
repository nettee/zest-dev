---
name: zest-dev
description: Organize cross-repo projects and tasks with lightweight docs and machine-readable progress tracking.
---

# Zest Dev

Conventions for managing cross-repo **projects** and their **tasks**. Use the user's language for conversation and written documents while preserving code, commands, and established terms.

## Project layout

A project is a lightweight context workspace (usually its own git repo), not a code repository.

```text
<project>/
├── AGENTS.md           # Concise entry point
├── .gitignore          # Ignore repos/ and local secrets/artifacts
├── repos/              # Symlinks to stable local repo clones
├── docs/               # Current-state durable docs
└── tasks/
    ├── <slug>/         # Active tasks (kebab-case, no date prefix)
    │   ├── req.md
    │   ├── plan.md
    │   └── progress.md
    └── archived/
        └── <slug>/     # Completed or closed tasks
```

### Placement boundaries

- **`AGENTS.md`**: Keep brief and stable. Hold only the project goal, key rules/guardrails, repo map (`repos/*` → remote & role), and links to key `docs/`. Do not list tasks, task status, or `tasks/` links—tasks are volatile and archived independently, so referencing them here drifts. Do not accumulate process logs or long delivery narratives.
- **`docs/`**: Hold durable **current state** only (architecture, system/environment baselines, runbooks). Update in place when state changes; keep episodic history out.
- **`repos/`**: Symlinks to existing local clones only; always gitignored.
- **`tasks/`**: Hold all process-oriented work; discover active and archived tasks from `tasks/` directly rather than indexing them in `AGENTS.md`. When a task finishes or closes, move it to `tasks/archived/<slug>/`.

## Task structure

Every task under `tasks/<slug>/` uses three files with distinct ownership—avoid duplicating content across them:

- **`req.md`**: Confirmed user intent only—record what the user explicitly stated or aligned on, and never pad with unconfirmed scope, background, or acceptance criteria. No fixed template: for a simple, clear task, a single sentence is enough (proceed without an alignment round); for a complex or ambiguous task, align with the user first and record only the agreed conclusions, updating them if requirements change.
- **`plan.md`**: Technical approach, cross-repo changes, phases, risks, plus your own design choices and working assumptions. Source of truth for design and decisions.
- **`progress.md`**: Concise status dashboard, readable in **one screen**.

Put raw evidence, logs, scripts, screenshots, or one-off runbooks in sibling files or folders inside `tasks/<slug>/` and link to them rather than embedding them in `progress.md`.

### `progress.md` format

Start `progress.md` with YAML frontmatter for programmatic aggregation across tasks:

```yaml
---
progress: 60
milestones:
  - name: Milestone one
    done: true
  - name: Milestone two
    done: false
human_in_the_loop:
  decisions:
    - "**H1** Choose deployment domain (`a.example.com` vs `b.example.com`)"
  actions:
    - "**H2** Review and merge [org/repo#123](https://example.com/org/repo/pulls/123)"
---
```

- `progress`: integer `0`–`100` representing estimated share of total effort completed—base it on overall workload rather than milestone or checklist counts. When not estimating effort, falling back to the completed checklist item ratio is acceptable; never compute `progress` from milestone counts, since milestones are typically sparse.
- `milestones`: ordered list of `{ name, done }` entries; keep in sync with checklist milestones (`🏁 M`).
- `human_in_the_loop` *(optional, omit when empty)*: mapping with optional `decisions` (待拍板/待决策) and `actions` (待人工处理) lists, each entry a concise Markdown string prefixed with a sequential ID (`H1`, `H2`, …—unique across `decisions` and `actions`, without renumbering remaining items when earlier ones are resolved; quote strings containing `:`, `[...]`, or leading `*`). Whenever you ask the user for a decision, approval/authorization, login, PR review/merge, or manual action, add it to frontmatter `human_in_the_loop` at the same time and remove it once resolved. The dashboard reads `human_in_the_loop` exclusively from YAML frontmatter—never record HITL items only in a Markdown body section or table.
- Update frontmatter whenever completion, milestones, or human-in-the-loop items change.

Keep the body short and scannable:

1. One-line header links to `req.md`, `plan.md`, and relevant external issues/docs.
2. Phased checklist—aim for one line per item (what landed + PR/commit anchor or brief outcome), following lightweight conventions rather than a fixed template:
   - **Phases (`P1`, `P1.1`, …)**: group multi-stage work by phase (`P0` optional for upfront prep; skip numbering for trivial tasks). Avoid alternate prefixes (`W`/`Stage`/`Track`) or using `P0`/`P1` for priorities, and drop the checkbox on cancelled or handed-off items instead of checking them off.
   - **Milestones (`🏁 M1`, `🏁 M2`, …)**: optional special items placed only at the end of a phase when completion marks a milestone—never use `M` as a phase container, and keep them consistent with frontmatter `milestones`.
   - **Gates (`🚦 G1`, `🚦 G2`, …)**: special items for prerequisites required before continuing (others' work, observation conditions, or user confirmation), placed before the work they guard. Do not treat gates as separate dashboard metadata; surface a gate in `human_in_the_loop` only when reaching it requires human input or action.
3. Brief reverse-chronological changelog for material shifts or milestones only.

### Dashboard link when creating a task

Whenever you create a new task under `tasks/<task-slug>/`, include its local dashboard page URL in your response so the user can open it directly:

- URL format: `http://localhost:<port>/projects/<project-slug>/tasks/<task-slug>` (archived: `/projects/<project-slug>/tasks/archived/<task-slug>`).
- `<project-slug>` is the project root directory name; `<task-slug>` is the task directory name (URL-encode if needed).
- Use `dashboard.port` from `~/.zest-dev/config.toml` if configured (default `4177`).
