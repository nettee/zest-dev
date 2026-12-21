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
├── tasks/
│   ├── <slug>/         # Active tasks (kebab-case, no date prefix)
│   │   ├── req.md
│   │   ├── plan.md
│   │   └── progress.md
│   └── archived/
│       └── <slug>/     # Completed or closed tasks
└── routines/
    ├── <slug>/         # Recurring / long-running HITL loops
    │   ├── req.md
    │   ├── sop.md
    │   └── status.md
    └── archived/
        └── <slug>/     # Retired routines
```

### Placement boundaries

- **`AGENTS.md`**: Keep brief and stable. Hold only the project goal, key rules/guardrails, repo map (`repos/*` → remote & role), and links to key `docs/`. Do not list tasks, task status, or `tasks/` links (nor routines, routine status, or `routines/` links)—they are volatile and archived independently, so referencing them here drifts. Do not accumulate process logs or long delivery narratives.
- **`docs/`**: Hold durable **current state** only (architecture, system/environment baselines, runbooks). Update in place when state changes; keep episodic history out.
- **`repos/`**: Symlinks to existing local clones only; always gitignored.
- **`tasks/`**: Hold finite, goal-converging work; discover active and archived tasks from `tasks/` directly rather than indexing them in `AGENTS.md`. When a task finishes or closes, run `zest-dev archive` (and `zest-dev unarchive` to restore) to move it to `tasks/archived/<slug>/` while automatically updating relative Markdown links.
- **`routines/`**: Hold recurring or ongoing work (e.g., scheduled triage, periodic monitoring) that does not converge to 100%; discover active and archived routines from `routines/` directly. When a routine is permanently retired, run `zest-dev archive` (and `zest-dev unarchive` to restore) to move it to `routines/archived/<slug>/` while automatically updating relative Markdown links.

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

## Routine structure

Use `routines/<slug>/` for recurring or long-running loops (e.g., scheduled user-feedback triage, periodic alert review) whose purpose is **continuous HITL reporting and follow-up**, not linear progression toward 100% completion.

Every routine under `routines/<slug>/` uses three files with distinct ownership:

- **`req.md`**: Confirmed user intent, scope, trigger sources, triage principles, and guardrails.
- **`sop.md`**: Living SOP, runbook, tool commands, triage rules, and lessons learned updated as runs reveal edge cases.
- **`status.md`**: Ongoing HITL and open-item board. Put bulky per-run ledgers or evidence in sibling Markdown files (e.g., `runs/YYYY-MM-DD.md` or `pilot-run-YYYY-MM-DD.md`) and link to them—sibling `.md` files are clickable directly in the dashboard.

**Do NOT use `progress` (0–100), `milestones` (`🏁 M`), `gates` (`🚦 G`), or `P1`/`P2`/`P3` delivery phases in routines.**

### Routine `status.md` format

```yaml
---
status: active
schedule: "Daily 09:00 BJT"
last_run: "2026-12-21T16:58:00+08:00"
human_in_the_loop:
  decisions:
    - |
      **H2** [OPEND-8045](https://example.com/OPEND-8045): Upstream returns early `finish_reason="length"`
      - **Evidence**: Trace `66a2...` confirms gateway did not clamp output tokens (601/442/718 tokens).
      - **Options**: A. File vendor ticket; B. Shift primary route.
      - **Recommendation**: Option A first while monitoring impact.
  actions:
    - |
      **H6** Review and merge [org/repo#2356](https://example.com/org/repo/pulls/2356)
      - **Scope**: Maps upstream HTTP 422 to `400 invalid_request`; tests pass locally.
---
```

- `status` *(optional, default `active`)*: `active` or `paused`.
- `schedule` *(optional)*: human-readable trigger cadence (e.g., `"Hourly"`, `"Daily 09:00 BJT"`, `"Manual"`).
- `last_run` *(optional)*: ISO timestamp or short label for the most recent execution.
- `human_in_the_loop` *(optional, omit when empty)*: same mapping as tasks (`decisions` and `actions` lists of Markdown strings, sequential IDs `H1`, `H2`, … without renumbering). For routines, prefer **multi-line YAML block scalars (`- |`)** with a concise headline on the first line followed by structured facts/evidence, options, recommendation, and links—so the user can observe and decide directly on the dashboard.

Organize the routine `status.md` body by status rather than delivery phases:

1. One-line header links to `req.md`, `sop.md`, and recent run ledgers.
2. **Open / active items at the top**: detailed checklist entries with nested indented bullets covering current state, evidence, external links, and next steps. (Completed groups collapse by default in the dashboard.)
3. **Completed items below**: concise single-line entries for recently resolved items; archive older run-by-run history into sibling Markdown files.
4. Brief reverse-chronological changelog for material shifts only.

## Dashboard link when creating a task or routine

Whenever you create a new task or routine, include its local dashboard page URL in your response so the user can open it directly:

- Task URL: `http://localhost:<port>/projects/<project-slug>/tasks/<task-slug>` (archived: `/projects/<project-slug>/tasks/archived/<task-slug>`).
- Routine URL: `http://localhost:<port>/projects/<project-slug>/routines/<routine-slug>` (archived: `/projects/<project-slug>/routines/archived/<routine-slug>`).
- `<project-slug>` is the project root directory name; `<task-slug>` / `<routine-slug>` is the item directory name (URL-encode if needed).
- Use `dashboard.port` from `~/.zest-dev/config.toml` if configured (default `4177`).
