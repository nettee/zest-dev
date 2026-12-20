(() => {
  const POLL_INTERVAL_MS = 30000;

  const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const ARCHIVE_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>`;
  const UNARCHIVE_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M12 17v-5"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5"/></svg>`;

  const state = {
    live: true,
    timer: null,
    loading: false,
    archiving: false,
    currentTaskTitle: '',
    route: null
  };

  const els = {
    breadcrumb: document.getElementById('task-breadcrumb'),
    title: document.getElementById('task-title'),
    meta: document.getElementById('task-meta'),
    warnings: document.getElementById('task-warnings'),
    widgets: document.getElementById('task-widgets'),
    progressValue: document.getElementById('progress-value'),
    progressBar: document.getElementById('progress-bar'),
    progressSub: document.getElementById('progress-sub'),
    milestonesCount: document.getElementById('milestones-count'),
    milestonesBody: document.getElementById('milestones-body'),
    liveBtn: document.getElementById('live-btn'),
    archiveBtn: document.getElementById('archive-btn'),
    refreshBtn: document.getElementById('refresh-btn'),
    themeBtn: document.getElementById('theme-btn'),
    toastContainer: document.getElementById('toast-container')
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function progressClass(pct) {
    if (pct === null || pct === undefined) return 'empty';
    if (pct >= 100) return 'done';
    return '';
  }

  function buildTaskUrl(projectSlug, taskSlug, taskArchived, projectArchived) {
    const projPart = projectArchived
      ? `archived/${encodeURIComponent(projectSlug)}`
      : encodeURIComponent(projectSlug);
    const taskPart = taskArchived
      ? `archived/${encodeURIComponent(taskSlug)}`
      : encodeURIComponent(taskSlug);
    return `/projects/${projPart}/tasks/${taskPart}`;
  }

  function parseRoute(pathname) {
    const archivedProjArchivedTask = pathname.match(/^\/projects\/archived\/([^/]+)\/tasks\/archived\/([^/]+)\/?$/);
    if (archivedProjArchivedTask) {
      return {
        project: decodeURIComponent(archivedProjArchivedTask[1]),
        task: decodeURIComponent(archivedProjArchivedTask[2]),
        archived: true,
        projectArchived: true
      };
    }

    const archivedProjActiveTask = pathname.match(/^\/projects\/archived\/([^/]+)\/tasks\/([^/]+)\/?$/);
    if (archivedProjActiveTask && archivedProjActiveTask[2] !== 'archived') {
      return {
        project: decodeURIComponent(archivedProjActiveTask[1]),
        task: decodeURIComponent(archivedProjActiveTask[2]),
        archived: false,
        projectArchived: true
      };
    }

    const activeProjArchivedTask = pathname.match(/^\/projects\/([^/]+)\/tasks\/archived\/([^/]+)\/?$/);
    if (activeProjArchivedTask && activeProjArchivedTask[1] !== 'archived') {
      return {
        project: decodeURIComponent(activeProjArchivedTask[1]),
        task: decodeURIComponent(activeProjArchivedTask[2]),
        archived: true,
        projectArchived: false
      };
    }

    const activeProjActiveTask = pathname.match(/^\/projects\/([^/]+)\/tasks\/([^/]+)\/?$/);
    if (activeProjActiveTask && activeProjActiveTask[1] !== 'archived' && activeProjActiveTask[2] !== 'archived') {
      return {
        project: decodeURIComponent(activeProjActiveTask[1]),
        task: decodeURIComponent(activeProjActiveTask[2]),
        archived: false,
        projectArchived: false
      };
    }

    return null;
  }

  function showToast({ message, variant = 'default', undoAction = null, duration = 6000 }) {
    if (!els.toastContainer) return;

    while (els.toastContainer.children.length >= 4) {
      els.toastContainer.firstElementChild.remove();
    }

    const toast = document.createElement('div');
    toast.className = `toast${variant === 'error' ? ' toast-error' : ''}`;
    toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;
    toast.appendChild(msgEl);

    let timer = null;
    const dismiss = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      toast.remove();
    };

    if (typeof undoAction === 'function') {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo';
      undoBtn.textContent = 'Undo';
      undoBtn.addEventListener('click', async () => {
        undoBtn.disabled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        try {
          await undoAction();
        } finally {
          dismiss();
        }
      });
      toast.appendChild(undoBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', dismiss);
    toast.appendChild(closeBtn);

    els.toastContainer.appendChild(toast);
    timer = setTimeout(dismiss, duration);
  }

  function updateArchiveButton(task) {
    if (!els.archiveBtn) return;
    if (!task) {
      els.archiveBtn.classList.add('hidden');
      return;
    }
    const isArchived = Boolean(task.archived);
    els.archiveBtn.classList.remove('hidden', 'btn-archive', 'btn-unarchive');
    els.archiveBtn.classList.add(isArchived ? 'btn-unarchive' : 'btn-archive');
    els.archiveBtn.innerHTML = isArchived ? UNARCHIVE_ICON : ARCHIVE_ICON;
    const label = isArchived ? 'Unarchive task' : 'Archive task';
    els.archiveBtn.title = label;
    els.archiveBtn.setAttribute('aria-label', `${label} ${task.title || task.slug}`);
  }

  function renderError(message) {
    els.title.textContent = 'Task Unavailable';
    els.meta.textContent = '';
    els.warnings.innerHTML = `<div class="warnings-box"><strong>Error</strong><p style="margin:4px 0 0;">${escapeHtml(message)}</p></div>`;
    els.widgets.classList.add('hidden');
    updateArchiveButton(null);
  }

  function renderTask(detail) {
    const { project, task } = detail;
    const milestones = Array.isArray(task.milestones) ? task.milestones : [];
    const msDone = milestones.filter(m => m.done).length;
    const msTotal = milestones.length;

    const isProjectArchived = Boolean(project.archived);
    const isTaskArchived = Boolean(task.archived);
    if (state.route) {
      state.route.archived = isTaskArchived;
      state.route.projectArchived = isProjectArchived;
    }
    state.currentTaskTitle = task.title || task.slug;

    els.widgets.classList.remove('hidden');
    document.title = `${task.title} — ${project.slug} · Zest Dev`;

    const archBadge = isTaskArchived ? ' <span class="badge badge-archived">Archived</span>' : '';
    const doneBadge = !isTaskArchived && task.progress === 100 ? ' <span class="badge badge-done">Done</span>' : '';
    els.breadcrumb.innerHTML = `<span>${isProjectArchived ? 'archived/' : ''}${escapeHtml(project.slug)}</span><span class="crumb-sep">/</span><span>${isTaskArchived ? 'archived/' : ''}${escapeHtml(task.slug)}</span>${archBadge}${doneBadge}`;

    els.title.textContent = task.title;
    els.meta.innerHTML = `<span>Updated ${formatDateTime(task.updatedAt)}</span>`;
    updateArchiveButton(task);

    if (Array.isArray(task.warnings) && task.warnings.length > 0) {
      els.warnings.innerHTML = `<div class="warnings-box"><strong>Alignment warnings</strong><ul>${task.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul></div>`;
    } else {
      els.warnings.innerHTML = '';
    }

    els.progressValue.textContent = task.progress !== null ? `${task.progress}%` : '—';
    els.progressBar.style.width = `${task.progress !== null ? task.progress : 0}%`;
    els.progressBar.className = `progress-fill ${progressClass(task.progress)}`;
    els.progressSub.textContent = msTotal > 0
      ? `${msDone} of ${msTotal} milestones completed`
      : 'No milestones defined';

    els.milestonesCount.textContent = `${msDone} / ${msTotal}`;
    if (msTotal > 0) {
      els.milestonesBody.innerHTML = `<ul class="milestone-list">${milestones.map(m => `
        <li class="milestone-item${m.done ? ' done' : ''}">
          <span class="milestone-icon">${m.done ? '✓' : ''}</span>
          <span>${escapeHtml(m.name)}</span>
        </li>
      `).join('')}</ul>`;
    } else {
      els.milestonesBody.innerHTML = '<p class="muted-text" style="margin:0;">No milestones defined in frontmatter.</p>';
    }
  }

  async function loadTask() {
    if (!state.route || state.loading) return;
    state.loading = true;
    els.refreshBtn.disabled = true;
    els.refreshBtn.classList.add('spinning');

    try {
      const qs = new URLSearchParams({
        project: state.route.project,
        task: state.route.task,
        archived: state.route.archived ? '1' : '0',
        projectArchived: state.route.projectArchived ? '1' : '0'
      });
      const res = await fetch(`/api/task?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `HTTP ${res.status}`);
      }
      const detail = await res.json();
      renderTask(detail);
    } catch (error) {
      renderError(error.message || 'Failed to load task');
    } finally {
      state.loading = false;
      els.refreshBtn.disabled = false;
      els.refreshBtn.classList.remove('spinning');
    }
  }

  async function toggleTaskArchive(explicitAction = null) {
    if (!state.route || state.archiving) return;
    state.archiving = true;
    if (els.archiveBtn) els.archiveBtn.disabled = true;

    const action = explicitAction || (state.route.archived ? 'unarchive' : 'archive');
    const endpoint = action === 'archive' ? '/api/archive' : '/api/unarchive';
    const label = state.currentTaskTitle || state.route.task;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'task',
          project: state.route.project,
          task: state.route.task,
          projectArchived: Boolean(state.route.projectArchived)
        })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || `HTTP ${res.status}`);
      }

      state.route.archived = action === 'archive';
      const newPath = buildTaskUrl(
        state.route.project,
        state.route.task,
        state.route.archived,
        state.route.projectArchived
      );
      window.history.replaceState(null, '', newPath);

      await loadTask();

      if (action === 'archive') {
        showToast({
          message: `Archived task "${label}"`,
          undoAction: () => toggleTaskArchive('unarchive')
        });
      } else {
        showToast({
          message: `Restored task "${label}"`
        });
      }
    } catch (error) {
      showToast({
        message: error.message || `Failed to ${action} task`,
        variant: 'error'
      });
    } finally {
      state.archiving = false;
      if (els.archiveBtn) els.archiveBtn.disabled = false;
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    els.themeBtn.innerHTML = isDark ? SUN_ICON : MOON_ICON;
    const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    els.themeBtn.title = label;
    els.themeBtn.setAttribute('aria-label', label);
    try {
      localStorage.setItem('zest-dashboard-theme', theme);
    } catch {
      // ignore storage errors
    }
  }

  function initTheme() {
    let saved = 'light';
    try {
      saved = localStorage.getItem('zest-dashboard-theme') || 'light';
    } catch {
      saved = 'light';
    }
    applyTheme(saved);
  }

  function syncPolling() {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
    els.liveBtn.classList.toggle('active', state.live);
    if (state.live) {
      state.timer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          loadTask();
        }
      }, POLL_INTERVAL_MS);
    }
  }

  els.refreshBtn.addEventListener('click', loadTask);
  if (els.archiveBtn) {
    els.archiveBtn.addEventListener('click', () => toggleTaskArchive());
  }
  els.liveBtn.addEventListener('click', () => {
    state.live = !state.live;
    syncPolling();
    if (state.live) loadTask();
  });
  els.themeBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'r' && !e.metaKey && !e.ctrlKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      loadTask();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (state.live && document.visibilityState === 'visible') {
      loadTask();
    }
  });

  initTheme();
  state.route = parseRoute(window.location.pathname);
  if (!state.route) {
    renderError('Invalid task URL.');
    return;
  }

  loadTask();
  syncPolling();
})();
