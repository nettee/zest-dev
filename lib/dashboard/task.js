(() => {
  const POLL_INTERVAL_MS = 30000;

  const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

  const state = {
    live: true,
    timer: null,
    loading: false,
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
    refreshBtn: document.getElementById('refresh-btn'),
    themeBtn: document.getElementById('theme-btn')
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

  function parseRoute(pathname) {
    const archivedMatch = pathname.match(/^\/projects\/([^/]+)\/tasks\/archived\/([^/]+)\/?$/);
    if (archivedMatch) {
      return {
        project: decodeURIComponent(archivedMatch[1]),
        task: decodeURIComponent(archivedMatch[2]),
        archived: true
      };
    }

    const activeMatch = pathname.match(/^\/projects\/([^/]+)\/tasks\/([^/]+)\/?$/);
    if (activeMatch && activeMatch[2] !== 'archived') {
      return {
        project: decodeURIComponent(activeMatch[1]),
        task: decodeURIComponent(activeMatch[2]),
        archived: false
      };
    }

    return null;
  }

  function renderError(message) {
    els.title.textContent = 'Task Unavailable';
    els.meta.textContent = '';
    els.warnings.innerHTML = `<div class="warnings-box"><strong>Error</strong><p style="margin:4px 0 0;">${escapeHtml(message)}</p></div>`;
    els.widgets.classList.add('hidden');
  }

  function renderTask(detail) {
    const { project, task } = detail;
    const milestones = Array.isArray(task.milestones) ? task.milestones : [];
    const msDone = milestones.filter(m => m.done).length;
    const msTotal = milestones.length;

    els.widgets.classList.remove('hidden');
    document.title = `${task.title} — ${project.slug} · Zest Dev`;

    const archBadge = task.archived ? ' <span class="badge badge-archived">Archived</span>' : '';
    const doneBadge = !task.archived && task.progress === 100 ? ' <span class="badge badge-done">Done</span>' : '';
    els.breadcrumb.innerHTML = `<span>${escapeHtml(project.slug)}</span><span class="crumb-sep">/</span><span>${task.archived ? 'archived/' : ''}${escapeHtml(task.slug)}</span>${archBadge}${doneBadge}`;

    els.title.textContent = task.title;
    els.meta.innerHTML = `<span>Updated ${formatDateTime(task.updatedAt)}</span>`;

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
        archived: state.route.archived ? '1' : '0'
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
