const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const IGNORED_TOP_LEVEL_DIRS = new Set(['node_modules', 'archived', 'deprecated']);
const TASK_CORE_FILES = ['req.md', 'plan.md', 'progress.md'];
const ROUTINE_CORE_FILES = ['req.md', 'sop.md', 'status.md'];
const ROUTINE_METRIC_TONES = new Set(['ok', 'warn', 'danger', 'info', 'neutral']);
const MAX_ROUTINE_METRICS = 5;
const MAX_ARTIFACT_BYTES = 256 * 1024;

function isDirectory(targetPath) {
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function isFile(targetPath) {
  try {
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function safeRealpath(targetPath) {
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

function safeMtimeMs(targetPath) {
  try {
    return fs.statSync(targetPath).mtimeMs;
  } catch {
    return 0;
  }
}

function timestampMs(iso) {
  if (!iso) return 0;
  return Date.parse(iso) || 0;
}

function taskBucket(task) {
  if (task.archived) return 2;
  if (task.progress !== null && task.progress >= 100) return 1;
  return 0;
}

function compareTasksDefault(a, b) {
  const bucketDiff = taskBucket(a) - taskBucket(b);
  if (bucketDiff !== 0) return bucketDiff;
  const timeDiff = timestampMs(b.updatedAt) - timestampMs(a.updatedAt);
  if (timeDiff !== 0) return timeDiff;
  return a.slug.localeCompare(b.slug);
}

function extractFirstHeading(markdown) {
  if (!markdown) return null;
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^#\s+(.+?)\s*$/);
    if (match) {
      return match[1].trim();
    }
  }
  return null;
}

const FALLBACK_TITLE_PREFIX_RE = /^(?:实施进度|进度追踪|进度看板|进度|状态看板|状态|需求说明|需求范围|需求约定|需求|技术方案与实施计划|技术方案与执行计划|技术方案|实施计划|执行计划|方案|Task|Routine|Status|Progress|SOP|Runbook|Plan|Req)\s*[:：]\s*/i;
const FALLBACK_TITLE_SUFFIX_RES = [
  /(?:\s*[—–]\s*|\s+[-|]\s+)(?:实施进度|进度追踪|进度看板|进度|状态看板|状态|技术方案与实施计划|技术方案与执行计划|技术方案(?:（SoT）|\(SoT\))?|技术方案|实施计划|执行计划|方案|需求范围|需求约定|需求说明|需求|Status|Progress|SOP|Runbook|Plan)$/i,
  /\s*(?:（(?:需求|需求范围|进度|实施进度|状态|方案|Plan|SoT|Status|Progress|SOP)）|\((?:需求|需求范围|进度|实施进度|状态|方案|Plan|SoT|Status|Progress|SOP)\))$/i,
  /\s+(?:Progress|Status)$/i
];

function parseFrontmatterTitle(rawTitle, warnings) {
  if (rawTitle === undefined || rawTitle === null) return null;
  if (typeof rawTitle === 'string' && rawTitle.trim()) {
    return rawTitle.trim();
  }
  warnings.push('Frontmatter "title" must be a non-empty string');
  return null;
}

function cleanFallbackTitle(heading) {
  if (!heading) return null;
  let cleaned = heading.trim();
  if (!cleaned) return null;

  const withoutPrefix = cleaned.replace(FALLBACK_TITLE_PREFIX_RE, '').trim();
  if (withoutPrefix) {
    cleaned = withoutPrefix;
  }

  while (true) {
    let changed = false;
    for (const pattern of FALLBACK_TITLE_SUFFIX_RES) {
      const candidate = cleaned.replace(pattern, '').trim();
      if (candidate && candidate !== cleaned) {
        cleaned = candidate;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return cleaned || null;
}

function extractFallbackHeading(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const { body } = parseFrontmatter(raw);
  return cleanFallbackTitle(extractFirstHeading(body));
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return { hasFrontmatter: false, data: null, body: content, error: null };
  }

  try {
    const data = yaml.load(match[1]);
    if (data !== null && typeof data !== 'object') {
      return {
        hasFrontmatter: true,
        data: null,
        body: content.slice(match[0].length),
        error: 'Frontmatter must be a YAML mapping'
      };
    }
    return {
      hasFrontmatter: true,
      data: data || {},
      body: content.slice(match[0].length),
      error: null
    };
  } catch (error) {
    return {
      hasFrontmatter: true,
      data: null,
      body: content.slice(match[0].length),
      error: `Invalid YAML frontmatter: ${error.message}`
    };
  }
}

function parseHumanItems(rawList, kind, warnings) {
  if (rawList === undefined || rawList === null) return [];
  if (!Array.isArray(rawList)) {
    warnings.push(`Frontmatter "human_in_the_loop.${kind}" must be a list`);
    return [];
  }

  const items = [];
  let invalidCount = 0;

  for (const entry of rawList) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push(entry.trim());
    } else {
      invalidCount += 1;
    }
  }

  if (invalidCount > 0) {
    warnings.push(`Some human_in_the_loop.${kind} entries are invalid`);
  }

  return items;
}

function parseHumanInTheLoop(raw, warnings) {
  if (raw === undefined || raw === null) {
    return { decisions: [], actions: [] };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push('Frontmatter "human_in_the_loop" must be a mapping');
    return { decisions: [], actions: [] };
  }
  return {
    decisions: parseHumanItems(raw.decisions, 'decisions', warnings),
    actions: parseHumanItems(raw.actions, 'actions', warnings)
  };
}

function countChecklist(body) {
  if (!body) return { done: 0, total: 0 };
  let done = 0;
  let todo = 0;
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    if (/^\s*-\s*\[[xX]\]/.test(line)) {
      done += 1;
    } else if (/^\s*-\s*\[ \]/.test(line)) {
      todo += 1;
    }
  }
  return { done, total: done + todo };
}

function normalizeRoots(roots) {
  const input = Array.isArray(roots) && roots.length > 0 ? roots : [process.cwd()];
  const seen = new Set();
  const normalized = [];

  for (const root of input) {
    const resolved = path.resolve(root);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      normalized.push(resolved);
    }
  }

  return normalized;
}

function isProjectDir(dirPath) {
  const hasTasks = isDirectory(path.join(dirPath, 'tasks'));
  const hasRoutines = isDirectory(path.join(dirPath, 'routines'));
  const hasAgents = isFile(path.join(dirPath, 'AGENTS.md'));
  const hasRepos = isDirectory(path.join(dirPath, 'repos'));
  const hasDocs = isDirectory(path.join(dirPath, 'docs'));
  return hasTasks || hasRoutines || (hasAgents && (hasRepos || hasDocs));
}

function discoverProjectDirs(roots) {
  const seenReal = new Set();
  const discovered = [];

  function addProject(dirPath, archived, canArchive) {
    const real = safeRealpath(dirPath);
    if (seenReal.has(real)) return;
    seenReal.add(real);
    discovered.push({ path: dirPath, slug: path.basename(dirPath), archived, canArchive });
  }

  function scanChildren(dir, archived) {
    for (const name of fs.readdirSync(dir)) {
      if (name.startsWith('.') || (!archived && IGNORED_TOP_LEVEL_DIRS.has(name))) continue;
      const candidate = path.join(dir, name);
      if (isDirectory(candidate) && isProjectDir(candidate)) {
        addProject(candidate, archived, true);
      }
    }
  }

  // Register project roots first so overlapping roots cannot make them movable.
  const workspaces = [];
  for (const root of roots) {
    if (!isDirectory(root)) continue;
    if (isProjectDir(root)) {
      addProject(root, path.basename(path.dirname(root)) === 'archived', false);
    } else {
      workspaces.push(root);
    }
  }

  for (const root of workspaces) {
    scanChildren(root, false);
    const archivedDir = path.join(root, 'archived');
    if (isDirectory(archivedDir)) scanChildren(archivedDir, true);
  }

  return discovered.sort((a, b) => a.slug.localeCompare(b.slug));
}

function listRepos(projectDir) {
  const reposDir = path.join(projectDir, 'repos');
  if (!isDirectory(reposDir)) return [];
  try {
    return fs.readdirSync(reposDir)
      .filter(name => !name.startsWith('.'))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function countDocsMarkdown(dirPath) {
  if (!isDirectory(dirPath)) return 0;
  let count = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return 0;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += countDocsMarkdown(full);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      count += 1;
    }
  }
  return count;
}

function scanTask(projectSlug, taskDir, archived) {
  const slug = path.basename(taskDir);
  const reqPath = path.join(taskDir, 'req.md');
  const planPath = path.join(taskDir, 'plan.md');
  const progressPath = path.join(taskDir, 'progress.md');

  const files = {
    req: isFile(reqPath),
    plan: isFile(planPath),
    progress: isFile(progressPath)
  };

  const warnings = [];
  for (const name of TASK_CORE_FILES) {
    const key = name.replace('.md', '');
    if (!files[key]) {
      warnings.push(`Missing ${name}`);
    }
  }

  let progress = null;
  let milestones = [];
  let humanInTheLoop = { decisions: [], actions: [] };
  let checklist = { done: 0, total: 0 };
  let title = null;
  let maxMtime = safeMtimeMs(taskDir);

  for (const p of [reqPath, planPath, progressPath]) {
    if (isFile(p)) {
      maxMtime = Math.max(maxMtime, safeMtimeMs(p));
    }
  }

  if (files.progress) {
    const raw = fs.readFileSync(progressPath, 'utf8');
    const parsed = parseFrontmatter(raw);
    if (!parsed.hasFrontmatter) {
      warnings.push('Missing YAML frontmatter in progress.md');
    } else if (parsed.error) {
      warnings.push(parsed.error);
    } else if (parsed.data) {
      title = parseFrontmatterTitle(parsed.data.title, warnings);

      const rawProgress = parsed.data.progress;
      if (typeof rawProgress === 'number' && Number.isFinite(rawProgress) && rawProgress >= 0 && rawProgress <= 100) {
        progress = Math.round(rawProgress);
      } else {
        warnings.push('Missing or invalid frontmatter "progress" (expected 0-100)');
      }

      if (Array.isArray(parsed.data.milestones)) {
        milestones = parsed.data.milestones
          .filter(item => item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim())
          .map(item => ({
            name: item.name.trim(),
            done: Boolean(item.done)
          }));
        if (milestones.length !== parsed.data.milestones.length) {
          warnings.push('Some milestones entries are invalid');
        }
      } else if (parsed.data.milestones !== undefined) {
        warnings.push('Frontmatter "milestones" must be a list');
      }

      const rawHitl = parsed.data.human_in_the_loop !== undefined
        ? parsed.data.human_in_the_loop
        : parsed.data.humanInTheLoop;
      humanInTheLoop = parseHumanInTheLoop(rawHitl, warnings);
    }

    checklist = countChecklist(parsed.body);
    if (!title) {
      title = cleanFallbackTitle(extractFirstHeading(parsed.body));
    }
  }

  if (!title && files.req) {
    title = extractFallbackHeading(reqPath);
  }
  if (!title && files.plan) {
    title = extractFallbackHeading(planPath);
  }
  if (!title) {
    title = slug;
  }

  return {
    kind: 'task',
    slug,
    projectSlug,
    archived,
    title,
    path: taskDir,
    files,
    progress,
    milestones,
    humanInTheLoop,
    checklist,
    warnings,
    updatedAt: maxMtime > 0 ? new Date(maxMtime).toISOString() : null
  };
}

function compareRoutinesDefault(a, b) {
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  const timeDiff = timestampMs(b.updatedAt) - timestampMs(a.updatedAt);
  if (timeDiff !== 0) return timeDiff;
  return a.slug.localeCompare(b.slug);
}

function parseRoutineStatus(rawStatus, warnings) {
  if (rawStatus === undefined || rawStatus === null) return 'active';
  if (typeof rawStatus === 'string') {
    const normalized = rawStatus.trim().toLowerCase();
    if (normalized === 'active' || normalized === 'paused') return normalized;
  }
  warnings.push('Invalid frontmatter "status" (expected "active" or "paused")');
  return 'active';
}

function parseRoutineSchedule(rawSchedule, warnings) {
  if (rawSchedule === undefined || rawSchedule === null) return null;
  if (typeof rawSchedule === 'string' && rawSchedule.trim()) {
    return rawSchedule.trim();
  }
  warnings.push('Frontmatter "schedule" must be a non-empty string');
  return null;
}

function parseRoutineLastRun(rawLastRun, warnings) {
  if (rawLastRun === undefined || rawLastRun === null) return null;
  if (rawLastRun instanceof Date) {
    if (!Number.isNaN(rawLastRun.getTime())) {
      return rawLastRun.toISOString();
    }
    warnings.push('Frontmatter "last_run" must be a string or timestamp');
    return null;
  }
  if (typeof rawLastRun === 'string' && rawLastRun.trim()) {
    return rawLastRun.trim();
  }
  warnings.push('Frontmatter "last_run" must be a string or timestamp');
  return null;
}

function coerceMetricText(value) {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function parseRoutineMetrics(rawMetrics, warnings) {
  if (rawMetrics === undefined || rawMetrics === null) return [];
  if (!Array.isArray(rawMetrics)) {
    warnings.push('Frontmatter "metrics" must be a list');
    return [];
  }

  const metrics = [];
  let invalidCount = 0;
  let hasInvalidTone = false;

  for (const entry of rawMetrics) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      invalidCount += 1;
      continue;
    }

    const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim() : null;
    const value = coerceMetricText(entry.value);
    if (!label || value === null) {
      invalidCount += 1;
      continue;
    }

    const target = coerceMetricText(entry.target);
    const delta = coerceMetricText(entry.delta);
    let tone = 'neutral';
    if (entry.tone !== undefined && entry.tone !== null) {
      if (typeof entry.tone === 'string' && ROUTINE_METRIC_TONES.has(entry.tone.trim().toLowerCase())) {
        tone = entry.tone.trim().toLowerCase();
      } else {
        hasInvalidTone = true;
      }
    }

    const metric = { label, value, tone };
    if (target !== null) metric.target = target;
    if (delta !== null) metric.delta = delta;
    metrics.push(metric);
  }

  if (invalidCount > 0) {
    warnings.push('Some metrics entries are invalid');
  }
  if (hasInvalidTone) {
    warnings.push('Some metrics entries have an invalid tone (expected ok, warn, danger, info, or neutral)');
  }
  if (metrics.length > MAX_ROUTINE_METRICS) {
    warnings.push(`Frontmatter "metrics" has more than ${MAX_ROUTINE_METRICS} items; keep only core metrics`);
  }

  return metrics;
}

function scanRoutine(projectSlug, routineDir, archived) {
  const slug = path.basename(routineDir);
  const reqPath = path.join(routineDir, 'req.md');
  const sopPath = path.join(routineDir, 'sop.md');
  const statusPath = path.join(routineDir, 'status.md');

  const files = {
    req: isFile(reqPath),
    sop: isFile(sopPath),
    status: isFile(statusPath)
  };

  const warnings = [];
  for (const name of ROUTINE_CORE_FILES) {
    const key = name.replace('.md', '');
    if (!files[key]) {
      warnings.push(`Missing ${name}`);
    }
  }

  let status = 'active';
  let schedule = null;
  let lastRun = null;
  let metrics = [];
  let humanInTheLoop = { decisions: [], actions: [] };
  let checklist = { done: 0, total: 0 };
  let title = null;
  let maxMtime = safeMtimeMs(routineDir);

  for (const p of [reqPath, sopPath, statusPath]) {
    if (isFile(p)) {
      maxMtime = Math.max(maxMtime, safeMtimeMs(p));
    }
  }
  const runsDir = path.join(routineDir, 'runs');
  if (isDirectory(runsDir)) {
    maxMtime = Math.max(maxMtime, safeMtimeMs(runsDir));
    try {
      for (const entry of fs.readdirSync(runsDir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink() || !entry.isFile()) continue;
        if (/\.md$/i.test(entry.name)) {
          maxMtime = Math.max(maxMtime, safeMtimeMs(path.join(runsDir, entry.name)));
        }
      }
    } catch {
      // ignore unreadable runs directory
    }
  }

  if (files.status) {
    const raw = fs.readFileSync(statusPath, 'utf8');
    const parsed = parseFrontmatter(raw);
    if (!parsed.hasFrontmatter) {
      warnings.push('Missing YAML frontmatter in status.md');
    } else if (parsed.error) {
      warnings.push(parsed.error);
    } else if (parsed.data) {
      title = parseFrontmatterTitle(parsed.data.title, warnings);
      status = parseRoutineStatus(parsed.data.status, warnings);
      schedule = parseRoutineSchedule(parsed.data.schedule, warnings);
      const rawLastRun = parsed.data.last_run !== undefined
        ? parsed.data.last_run
        : parsed.data.lastRun;
      lastRun = parseRoutineLastRun(rawLastRun, warnings);
      metrics = parseRoutineMetrics(parsed.data.metrics, warnings);

      const rawHitl = parsed.data.human_in_the_loop !== undefined
        ? parsed.data.human_in_the_loop
        : parsed.data.humanInTheLoop;
      humanInTheLoop = parseHumanInTheLoop(rawHitl, warnings);
    }

    checklist = countChecklist(parsed.body);
    if (!title) {
      title = cleanFallbackTitle(extractFirstHeading(parsed.body));
    }
  }

  if (!title && files.req) {
    title = extractFallbackHeading(reqPath);
  }
  if (!title && files.sop) {
    title = extractFallbackHeading(sopPath);
  }
  if (!title) {
    title = slug;
  }

  return {
    kind: 'routine',
    slug,
    projectSlug,
    archived,
    title,
    path: routineDir,
    files,
    status,
    schedule,
    lastRun,
    metrics,
    progress: null,
    milestones: [],
    humanInTheLoop,
    checklist,
    warnings,
    updatedAt: maxMtime > 0 ? new Date(maxMtime).toISOString() : null
  };
}

function scanProjectRoutines(projectDir, projectSlug) {
  const routinesDir = path.join(projectDir, 'routines');
  if (!isDirectory(routinesDir)) return [];

  const active = [];
  const archived = [];

  let entries = [];
  try {
    entries = fs.readdirSync(routinesDir, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'archived') continue;
    const routineDir = path.join(routinesDir, entry.name);
    if (isDirectory(routineDir)) {
      active.push(scanRoutine(projectSlug, routineDir, false));
    }
  }

  const archivedDir = path.join(routinesDir, 'archived');
  if (isDirectory(archivedDir)) {
    let archivedEntries = [];
    try {
      archivedEntries = fs.readdirSync(archivedDir, { withFileTypes: true });
    } catch {
      archivedEntries = [];
    }
    for (const entry of archivedEntries) {
      if (entry.name.startsWith('.')) continue;
      const routineDir = path.join(archivedDir, entry.name);
      if (isDirectory(routineDir)) {
        archived.push(scanRoutine(projectSlug, routineDir, true));
      }
    }
  }

  active.sort(compareRoutinesDefault);
  archived.sort(compareRoutinesDefault);
  return [...active, ...archived];
}

function scanProjectTasks(projectDir, projectSlug) {
  const tasksDir = path.join(projectDir, 'tasks');
  if (!isDirectory(tasksDir)) return [];

  const active = [];
  const archived = [];

  let entries = [];
  try {
    entries = fs.readdirSync(tasksDir, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'archived') continue;
    const taskDir = path.join(tasksDir, entry.name);
    if (isDirectory(taskDir)) {
      active.push(scanTask(projectSlug, taskDir, false));
    }
  }

  const archivedDir = path.join(tasksDir, 'archived');
  if (isDirectory(archivedDir)) {
    let archivedEntries = [];
    try {
      archivedEntries = fs.readdirSync(archivedDir, { withFileTypes: true });
    } catch {
      archivedEntries = [];
    }
    for (const entry of archivedEntries) {
      if (entry.name.startsWith('.')) continue;
      const taskDir = path.join(archivedDir, entry.name);
      if (isDirectory(taskDir)) {
        archived.push(scanTask(projectSlug, taskDir, true));
      }
    }
  }

  active.sort(compareTasksDefault);
  archived.sort(compareTasksDefault);
  return [...active, ...archived];
}

function computeTaskStats(tasks, routines = []) {
  let activeTasks = 0;
  let archivedTasks = 0;
  let completedTasks = 0;
  let inProgressTasks = 0;
  let notStartedTasks = 0;
  let progressSum = 0;
  let progressCount = 0;
  let milestonesDone = 0;
  let milestonesTotal = 0;

  for (const task of tasks) {
    if (task.archived) {
      archivedTasks += 1;
      continue;
    }

    activeTasks += 1;
    if (task.progress !== null) {
      progressSum += task.progress;
      progressCount += 1;
      if (task.progress >= 100) {
        completedTasks += 1;
      } else if (task.progress > 0) {
        inProgressTasks += 1;
      } else {
        notStartedTasks += 1;
      }
    } else {
      notStartedTasks += 1;
    }

    for (const ms of task.milestones) {
      milestonesTotal += 1;
      if (ms.done) milestonesDone += 1;
    }
  }

  let activeRoutines = 0;
  let archivedRoutines = 0;
  for (const routine of routines) {
    if (routine.archived) {
      archivedRoutines += 1;
    } else {
      activeRoutines += 1;
    }
  }

  return {
    activeTasks,
    archivedTasks,
    activeRoutines,
    archivedRoutines,
    completedTasks,
    inProgressTasks,
    notStartedTasks,
    averageProgress: progressCount > 0 ? Math.round(progressSum / progressCount) : null,
    milestonesDone,
    milestonesTotal
  };
}

function scanProject(projectEntry) {
  const { path: projectDir, slug } = projectEntry;
  const agentsPath = path.join(projectDir, 'AGENTS.md');
  const hasAgentsMd = isFile(agentsPath);
  const name = hasAgentsMd
    ? (extractFirstHeading(fs.readFileSync(agentsPath, 'utf8')) || slug)
    : slug;

  const repos = listRepos(projectDir);
  const docsCount = countDocsMarkdown(path.join(projectDir, 'docs'));
  const tasks = scanProjectTasks(projectDir, slug);
  const routines = scanProjectRoutines(projectDir, slug);
  const stats = computeTaskStats(tasks, routines);

  let updatedMs = safeMtimeMs(agentsPath);
  for (const item of [...tasks, ...routines]) {
    if (item.updatedAt) {
      updatedMs = Math.max(updatedMs, Date.parse(item.updatedAt) || 0);
    }
  }
  if (updatedMs === 0) {
    updatedMs = safeMtimeMs(projectDir);
  }

  return {
    slug,
    name,
    path: projectDir,
    archived: projectEntry.archived,
    canArchive: projectEntry.canArchive,
    hasAgentsMd,
    repos,
    docsCount,
    tasks,
    routines,
    stats,
    updatedAt: updatedMs > 0 ? new Date(updatedMs).toISOString() : null
  };
}

function scanWorkspace(roots) {
  const normalizedRoots = normalizeRoots(roots);
  const projectDirs = discoverProjectDirs(normalizedRoots);
  const projects = projectDirs.map(scanProject);
  projects.sort((a, b) => {
    if (a.archived !== b.archived) return a.archived ? 1 : -1;
    const timeDiff = timestampMs(b.updatedAt) - timestampMs(a.updatedAt);
    if (timeDiff !== 0) return timeDiff;
    return a.slug.localeCompare(b.slug);
  });

  let archivedProjectCount = 0;
  let activeTaskCount = 0;
  let archivedTaskCount = 0;
  let activeRoutineCount = 0;
  let archivedRoutineCount = 0;
  let completedTaskCount = 0;
  let inProgressTaskCount = 0;
  let notStartedTaskCount = 0;
  let progressSum = 0;
  let progressCount = 0;
  let milestonesDone = 0;
  let milestonesTotal = 0;

  for (const project of projects) {
    if (project.archived) {
      archivedProjectCount += 1;
      continue;
    }
    activeTaskCount += project.stats.activeTasks;
    archivedTaskCount += project.stats.archivedTasks;
    activeRoutineCount += project.stats.activeRoutines;
    archivedRoutineCount += project.stats.archivedRoutines;
    completedTaskCount += project.stats.completedTasks;
    inProgressTaskCount += project.stats.inProgressTasks;
    notStartedTaskCount += project.stats.notStartedTasks;
    milestonesDone += project.stats.milestonesDone;
    milestonesTotal += project.stats.milestonesTotal;

    for (const task of project.tasks) {
      if (!task.archived && task.progress !== null) {
        progressSum += task.progress;
        progressCount += 1;
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    roots: normalizedRoots,
    summary: {
      projectCount: projects.length - archivedProjectCount,
      archivedProjectCount,
      activeTaskCount,
      archivedTaskCount,
      activeRoutineCount,
      archivedRoutineCount,
      completedTaskCount,
      inProgressTaskCount,
      notStartedTaskCount,
      averageProgress: progressCount > 0 ? Math.round(progressSum / progressCount) : null,
      milestonesDone,
      milestonesTotal
    },
    projects
  };
}

function collectNestedMarkdownFiles(rootDir, currentDir, depth, results) {
  if (depth > 2) return;
  let entries = [];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectNestedMarkdownFiles(rootDir, fullPath, depth + 1, results);
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
      results.push({ name: rel, type: 'file' });
    }
  }
}

function listTaskArtifacts(itemDir, coreFiles = TASK_CORE_FILES) {
  const coreSet = new Set(coreFiles);
  try {
    return fs.readdirSync(itemDir, { withFileTypes: true })
      .filter(entry => !entry.name.startsWith('.') && !coreSet.has(entry.name))
      .map(entry => {
        if (entry.isDirectory() && !entry.isSymbolicLink()) {
          const children = [];
          collectNestedMarkdownFiles(itemDir, path.join(itemDir, entry.name), 1, children);
          children.sort((a, b) =>
            entry.name === 'runs'
              ? b.name.localeCompare(a.name)
              : a.name.localeCompare(b.name)
          );
          return children.length > 0
            ? { name: entry.name, type: 'directory', children }
            : { name: entry.name, type: 'directory' };
        }
        return {
          name: entry.name,
          type: entry.isDirectory() ? 'directory' : 'file'
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

function findProject(roots, slug, archived) {
  // scanWorkspace orders active projects before archived ones.
  return scanWorkspace(roots).projects.find(p =>
    p.slug === slug && (typeof archived !== 'boolean' || p.archived === archived)
  );
}

function readTaskDetail(roots, projectSlug, taskSlug, archived = false, projectArchived) {
  const project = findProject(roots, projectSlug, projectArchived);
  if (!project) return null;

  const task = project.tasks.find(t => t.slug === taskSlug && t.archived === Boolean(archived));
  if (!task) return null;

  const documents = { progress: null, plan: null, req: null };

  const progressPath = path.join(task.path, 'progress.md');
  if (isFile(progressPath)) {
    const raw = fs.readFileSync(progressPath, 'utf8');
    documents.progress = parseFrontmatter(raw).body.trimStart();
  }

  const planPath = path.join(task.path, 'plan.md');
  if (isFile(planPath)) {
    documents.plan = fs.readFileSync(planPath, 'utf8');
  }

  const reqPath = path.join(task.path, 'req.md');
  if (isFile(reqPath)) {
    documents.req = fs.readFileSync(reqPath, 'utf8');
  }

  return {
    project: {
      slug: project.slug,
      archived: project.archived,
      name: project.name,
      path: project.path,
      repos: project.repos
    },
    task,
    documents,
    artifacts: listTaskArtifacts(task.path)
  };
}

function readRoutineDetail(roots, projectSlug, routineSlug, archived = false, projectArchived) {
  const project = findProject(roots, projectSlug, projectArchived);
  if (!project) return null;

  const routine = project.routines.find(r => r.slug === routineSlug && r.archived === Boolean(archived));
  if (!routine) return null;

  const documents = { status: null, sop: null, req: null };

  const statusPath = path.join(routine.path, 'status.md');
  if (isFile(statusPath)) {
    const raw = fs.readFileSync(statusPath, 'utf8');
    documents.status = parseFrontmatter(raw).body.trimStart();
  }

  const sopPath = path.join(routine.path, 'sop.md');
  if (isFile(sopPath)) {
    documents.sop = fs.readFileSync(sopPath, 'utf8');
  }

  const reqPath = path.join(routine.path, 'req.md');
  if (isFile(reqPath)) {
    documents.req = fs.readFileSync(reqPath, 'utf8');
  }

  return {
    project: {
      slug: project.slug,
      archived: project.archived,
      name: project.name,
      path: project.path,
      repos: project.repos
    },
    routine,
    documents,
    artifacts: listTaskArtifacts(routine.path, ROUTINE_CORE_FILES)
  };
}

function readArtifactContent(roots, { kind, projectSlug, slug, archived = false, projectArchived, relativePath }) {
  if (kind !== 'task' && kind !== 'routine') return { error: 'INVALID_PATH' };
  const project = findProject(roots, projectSlug, projectArchived);
  if (!project) return null;

  const pool = kind === 'routine' ? project.routines : project.tasks;
  const item = pool.find(entry => entry.slug === slug && entry.archived === Boolean(archived));
  if (!item) return null;

  if (typeof relativePath !== 'string') return { error: 'INVALID_PATH' };
  const normalized = relativePath.trim().replace(/^\.\//, '');
  if (!normalized || normalized.includes('\0') || normalized.includes('\\') || normalized.startsWith('/')) {
    return { error: 'INVALID_PATH' };
  }
  const segments = normalized.split('/');
  if (segments.some(seg => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    return { error: 'INVALID_PATH' };
  }
  if (!/\.md$/i.test(normalized)) {
    return { error: 'INVALID_PATH' };
  }
  const coreSet = new Set(kind === 'routine' ? ROUTINE_CORE_FILES : TASK_CORE_FILES);
  if (segments.length === 1 && coreSet.has(normalized.toLowerCase())) {
    return { error: 'INVALID_PATH' };
  }

  const itemRoot = path.resolve(item.path);
  const candidate = path.resolve(itemRoot, normalized);
  if (!candidate.startsWith(itemRoot + path.sep)) {
    return { error: 'INVALID_PATH' };
  }

  let stat;
  try {
    stat = fs.statSync(candidate);
  } catch {
    return null;
  }
  if (!stat.isFile()) return null;

  try {
    const realRoot = fs.realpathSync(itemRoot);
    const realCandidate = fs.realpathSync(candidate);
    if (!realCandidate.startsWith(realRoot + path.sep)) {
      return { error: 'INVALID_PATH' };
    }
  } catch {
    return { error: 'INVALID_PATH' };
  }

  if (stat.size > MAX_ARTIFACT_BYTES) {
    return { error: 'FILE_TOO_LARGE' };
  }

  return {
    path: normalized,
    content: fs.readFileSync(candidate, 'utf8')
  };
}

function readProjectDetail(roots, projectSlug, archived) {
  const project = findProject(roots, projectSlug, archived);
  if (!project) return null;

  const agentsPath = path.join(project.path, 'AGENTS.md');
  const agentsMd = isFile(agentsPath) ? fs.readFileSync(agentsPath, 'utf8') : null;

  return {
    project,
    agentsMd
  };
}

module.exports = {
  scanWorkspace,
  readTaskDetail,
  readRoutineDetail,
  readArtifactContent,
  readProjectDetail,
  isProjectDir,
  normalizeRoots
};
