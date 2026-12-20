(() => {
  const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const ARCHIVE_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>`;
  const UNARCHIVE_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M12 17v-5"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5"/></svg>`;
  const ARCHIVE_ICON_SM = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>`;

  const state = {
    overview: null,
    search: '',
    project: '',
    archive: 'all',
    status: 'all',
    sort: 'default',
    collapsed: new Set(),
    expandedArchivedProjects: new Set(),
    expandedArchivedTasks: new Set(),
    archivedProjectsExpanded: false,
    activeTab: 'progress',
    drawerContext: null
  };

  const els = {
    rootsList: document.getElementById('roots-list'),
    updatedStamp: document.getElementById('updated-stamp'),
    refreshBtn: document.getElementById('refresh-btn'),
    themeBtn: document.getElementById('theme-btn'),
    metricProjects: document.getElementById('metric-projects'),
    metricProjectsSub: document.getElementById('metric-projects-sub'),
    metricTasks: document.getElementById('metric-tasks'),
    metricTasksSub: document.getElementById('metric-tasks-sub'),
    metricProgress: document.getElementById('metric-progress'),
    metricProgressBar: document.getElementById('metric-progress-bar'),
    metricMilestones: document.getElementById('metric-milestones'),
    metricMilestonesSub: document.getElementById('metric-milestones-sub'),
    searchInput: document.getElementById('search-input'),
    projectSelect: document.getElementById('project-select'),
    sortSelect: document.getElementById('sort-select'),
    content: document.getElementById('content'),
    backdrop: document.getElementById('drawer-backdrop'),
    drawer: document.getElementById('detail-drawer'),
    drawerKicker: document.getElementById('drawer-kicker'),
    drawerTitle: document.getElementById('drawer-title'),
    drawerMeta: document.getElementById('drawer-meta'),
    drawerBody: document.getElementById('drawer-body'),
    drawerArchiveBtn: document.getElementById('drawer-archive-btn'),
    drawerClose: document.getElementById('drawer-close'),
    toastContainer: document.getElementById('toast-container')
  };

  function projectKey(project) {
    return `${project.archived ? 'archived' : 'active'}:${project.slug}`;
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

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (/^(https?:|mailto:|#)/i.test(url)) return url;
    return '#';
  }

  function formatInline(text) {
    let out = escapeHtml(text);
    const codeTokens = [];
    out = out.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const safe = escapeHtml(sanitizeUrl(url));
      const external = safe.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${safe}"${external}>${label}</a>`;
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)]);
    return out;
  }

  function renderMarkdown(markdown) {
    if (!markdown || !markdown.trim()) {
      return '<p class="muted-text">No content.</p>';
    }

    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (/^```/.test(line)) {
        const codeLines = [];
        i += 1;
        while (i < lines.length && !/^```/.test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        continue;
      }

      if (!line.trim()) {
        i += 1;
        continue;
      }

      if (/^---+$/.test(line.trim())) {
        html.push('<hr />');
        i += 1;
        continue;
      }

      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        const level = heading[1].length;
        html.push(`<h${level}>${formatInline(heading[2].trim())}</h${level}>`);
        i += 1;
        continue;
      }

      if (line.trim().startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i += 1;
        }
        html.push(`<blockquote>${quoteLines.map(formatInline).join('<br />')}</blockquote>`);
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])) {
        const parseCells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const headers = parseCells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          rows.push(parseCells(lines[i]));
          i += 1;
        }
        const thead = `<thead><tr>${headers.map(h => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${formatInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
        html.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      if (/^\s*-\s+/.test(line) || /^\s*\*\s+/.test(line)) {
        const items = [];
        while (i < lines.length && (/^\s*-\s+/.test(lines[i]) || /^\s*\*\s+/.test(lines[i]))) {
          const itemText = lines[i].replace(/^\s*[-*]\s+/, '');
          const check = itemText.match(/^\[([ xX])\]\s+(.*)$/);
          if (check) {
            const checked = check[1].toLowerCase() === 'x';
            items.push(
              `<li class="md-check"><span class="md-box${checked ? ' checked' : ''}">${checked ? '✓' : ''}</span><span>${formatInline(check[2])}</span></li>`
            );
          } else {
            items.push(`<li>${formatInline(itemText)}</li>`);
          }
          i += 1;
        }
        html.push(`<ul>${items.join('')}</ul>`);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
          items.push(`<li>${formatInline(itemText)}</li>`);
          i += 1;
        }
        html.push(`<ol>${items.join('')}</ol>`);
        continue;
      }

      if (/^<!--[\s\S]*?-->$/.test(line.trim())) {
        i += 1;
        continue;
      }

      const para = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s|```|---+$|\s*[-*]\s|\s*\d+\.\s|\s*>)/.test(lines[i])
      ) {
        para.push(lines[i]);
        i += 1;
      }
      html.push(`<p>${para.map(formatInline).join('<br />')}</p>`);
    }

    return html.join('\n');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${mm}-${dd}`;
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

  function matchesStatus(task) {
    switch (state.status) {
      case 'completed':
        return task.progress !== null && task.progress >= 100;
      case 'in-progress':
        return task.progress !== null && task.progress > 0 && task.progress < 100;
      case 'not-started':
        return task.progress === null || task.progress === 0;
      case 'warning':
        return Array.isArray(task.warnings) && task.warnings.length > 0;
      default:
        return true;
    }
  }

  function matchesSearch(project, task, query) {
    if (!query) return true;
    const haystack = [
      project.slug,
      project.name,
      ...(project.repos || []),
      ...(task ? [task.slug, task.title, ...(task.milestones || []).map(m => m.name)] : [])
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  }

  function taskBucket(task) {
    if (task.archived) return 2;
    if (task.progress !== null && task.progress >= 100) return 1;
    return 0;
  }

  function sortTasks(tasks) {
    const copy = tasks.slice();
    if (state.sort === 'progress-desc') {
      copy.sort((a, b) => (b.progress ?? -1) - (a.progress ?? -1));
    } else if (state.sort === 'progress-asc') {
      copy.sort((a, b) => (a.progress ?? 101) - (b.progress ?? 101));
    } else if (state.sort === 'updated-desc') {
      copy.sort((a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0));
    } else if (state.sort === 'name-asc') {
      copy.sort((a, b) => a.slug.localeCompare(b.slug));
    } else {
      copy.sort((a, b) => {
        const bucketDiff = taskBucket(a) - taskBucket(b);
        if (bucketDiff !== 0) return bucketDiff;
        const timeDiff = (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0);
        if (timeDiff !== 0) return timeDiff;
        return a.slug.localeCompare(b.slug);
      });
    }
    return copy;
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

  async function postArchiveAction(action, payload) {
    const endpoint = action === 'archive' ? '/api/archive' : '/api/unarchive';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  async function performArchiveAction({
    action,
    type,
    projectSlug,
    taskSlug = null,
    projectArchived = false,
    label,
    triggerBtn = null
  }) {
    if (triggerBtn) {
      if (triggerBtn.disabled) return;
      triggerBtn.disabled = true;
    }

    const payload = type === 'project'
      ? { type: 'project', project: projectSlug }
      : { type: 'task', project: projectSlug, task: taskSlug, projectArchived: Boolean(projectArchived) };

    try {
      await postArchiveAction(action, payload);
      await loadOverview();

      const ctx = state.drawerContext;
      if (ctx) {
        if (
          type === 'task' &&
          ctx.type === 'task' &&
          ctx.projectSlug === projectSlug &&
          ctx.taskSlug === taskSlug &&
          Boolean(ctx.projectArchived) === Boolean(projectArchived)
        ) {
          await openTaskDetail(projectSlug, taskSlug, action === 'archive', projectArchived, { keepOpen: true });
        } else if (type === 'project' && ctx.type === 'project' && ctx.projectSlug === projectSlug) {
          await openProjectAgents(projectSlug, action === 'archive', { keepOpen: true });
        } else if (type === 'project' && ctx.type === 'task' && ctx.projectSlug === projectSlug) {
          await openTaskDetail(projectSlug, ctx.taskSlug, ctx.archived, action === 'archive', { keepOpen: true });
        }
      }

      const displayLabel = label || (type === 'task' ? taskSlug : projectSlug);
      if (action === 'archive') {
        showToast({
          message: `Archived ${type} "${displayLabel}"`,
          undoAction: () => performArchiveAction({
            action: 'unarchive',
            type,
            projectSlug,
            taskSlug,
            projectArchived,
            label: displayLabel
          })
        });
      } else {
        showToast({
          message: `Restored ${type} "${displayLabel}"`
        });
      }
    } catch (error) {
      showToast({
        message: error.message || `Failed to ${action} ${type}`,
        variant: 'error'
      });
    } finally {
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.disabled = false;
      }
    }
  }

  function renderHeader() {
    const { roots, summary, generatedAt } = state.overview;
    els.rootsList.innerHTML = roots
      .map(r => `<span class="root-badge" title="${escapeHtml(r)}">${escapeHtml(r)}</span>`)
      .join('');
    els.updatedStamp.textContent = `Scanned ${formatDateTime(generatedAt)}`;

    const activeProjects = state.overview.projects.filter(p => !p.archived);
    const archivedProjects = state.overview.projects.filter(p => p.archived);
    const archivedProjectCount = summary.archivedProjectCount ?? archivedProjects.length;

    els.metricProjects.textContent = String(summary.projectCount);
    const projectsWithTasks = activeProjects.filter(p => p.tasks.length > 0).length;
    els.metricProjectsSub.textContent = archivedProjectCount > 0
      ? `${projectsWithTasks} with tasks · ${archivedProjectCount} archived`
      : `${projectsWithTasks} with tasks`;

    els.metricTasks.textContent = String(summary.activeTaskCount);
    els.metricTasksSub.textContent = `${summary.completedTaskCount} done · ${summary.inProgressTaskCount} active · ${summary.archivedTaskCount} archived`;

    const avg = summary.averageProgress;
    els.metricProgress.textContent = avg !== null ? `${avg}%` : '—';
    els.metricProgressBar.style.width = `${avg !== null ? avg : 0}%`;
    els.metricProgressBar.className = `progress-fill ${progressClass(avg)}`;

    els.metricMilestones.textContent = `${summary.milestonesDone} / ${summary.milestonesTotal}`;
    const msPct = summary.milestonesTotal > 0
      ? Math.round((summary.milestonesDone / summary.milestonesTotal) * 100)
      : 0;
    els.metricMilestonesSub.textContent = `${msPct}% completed across active tasks`;

    const activeOptions = activeProjects
      .map(p => `<option value="${escapeHtml(projectKey(p))}">${escapeHtml(p.name)} (${p.tasks.length})</option>`)
      .join('');
    const archivedOptions = archivedProjects.length > 0
      ? `<optgroup label="Archived Projects">${archivedProjects
          .map(p => `<option value="${escapeHtml(projectKey(p))}">${escapeHtml(p.name)} (${p.tasks.length})</option>`)
          .join('')}</optgroup>`
      : '';
    els.projectSelect.innerHTML = '<option value="">All Projects</option>' + activeOptions + archivedOptions;

    const validKeys = new Set(state.overview.projects.map(projectKey));
    if (state.project && !validKeys.has(state.project)) {
      state.project = '';
    }
    els.projectSelect.value = state.project;
  }

  function renderTaskRow(project, task) {
    const msDone = task.milestones.filter(m => m.done).length;
    const msTotal = task.milestones.length;
    const dots = task.milestones.slice(0, 10)
      .map(m => `<span class="ms-dot${m.done ? ' done' : ''}" title="${escapeHtml(m.name)}"></span>`)
      .join('');
    const warnBadge = task.warnings.length > 0
      ? `<span class="badge badge-warning" title="${escapeHtml(task.warnings.join('; '))}">${task.warnings.length} warn</span>`
      : '';
    const archBadge = task.archived
      ? '<span class="badge badge-archived">Archived</span>'
      : '';
    const doneBadge = !task.archived && task.progress === 100
      ? '<span class="badge badge-done">Done</span>'
      : '';
    const projArchivedAttr = project.archived ? '1' : '0';
    const actionBtn = task.archived
      ? `<button class="btn btn-icon btn-icon-sm btn-unarchive" type="button" data-unarchive-task="${escapeHtml(task.slug)}" data-project="${escapeHtml(project.slug)}" data-project-archived="${projArchivedAttr}" data-task-title="${escapeHtml(task.title)}" title="Unarchive task" aria-label="Unarchive task ${escapeHtml(task.title)}">${UNARCHIVE_ICON}</button>`
      : `<button class="btn btn-icon btn-icon-sm btn-archive" type="button" data-archive-task="${escapeHtml(task.slug)}" data-project="${escapeHtml(project.slug)}" data-project-archived="${projArchivedAttr}" data-task-title="${escapeHtml(task.title)}" title="Archive task" aria-label="Archive task ${escapeHtml(task.title)}">${ARCHIVE_ICON}</button>`;

    return `
      <div class="task-row${task.archived ? ' task-row-archived' : ''}" data-project="${escapeHtml(project.slug)}" data-project-archived="${projArchivedAttr}" data-task="${escapeHtml(task.slug)}" data-archived="${task.archived ? '1' : '0'}">
        <div class="task-main">
          <div class="task-title-line">
            <span class="task-title">${escapeHtml(task.title)}</span>
            ${doneBadge}${archBadge}${warnBadge}
          </div>
          <div class="task-slug-line">${escapeHtml(task.slug)}</div>
        </div>
        <div class="milestone-strip" title="Milestones">
          <div class="milestone-dots">${dots}</div>
          <span class="ms-count">${msDone}/${msTotal}</span>
        </div>
        <div class="task-progress-cell">
          <div class="progress-track">
            <div class="progress-fill ${progressClass(task.progress)}" style="width: ${task.progress ?? 0}%"></div>
          </div>
          <span class="progress-pct">${task.progress !== null ? `${task.progress}%` : '—'}</span>
        </div>
        <div class="task-updated">${formatDate(task.updatedAt)}</div>
        <div class="task-actions">${actionBtn}</div>
      </div>
    `;
  }

  function renderProjectCard(project, activeTasks, archivedTasks, { isCollapsed, isArchivedTasksExpanded }) {
    const key = projectKey(project);
    const isArchivedProject = Boolean(project.archived);
    const canArchive = project.canArchive !== false;
    const stats = project.stats;
    const pct = stats.averageProgress;
    const reposHtml = (project.repos || [])
      .slice(0, 8)
      .map(r => `<span class="repo-pill">${escapeHtml(r)}</span>`)
      .join('');
    const moreRepos = (project.repos || []).length > 8
      ? `<span class="muted-text">+${project.repos.length - 8}</span>`
      : '';

    const activeTasksHtml = activeTasks.map(task => renderTaskRow(project, task)).join('');
    const archivedTasksGroupHtml = archivedTasks.length > 0
      ? `
        <div class="archived-tasks-group${isArchivedTasksExpanded ? '' : ' collapsed'}" data-archived-tasks-group="${escapeHtml(key)}">
          <button
            class="archived-tasks-toggle"
            type="button"
            data-toggle-archived-tasks="${escapeHtml(key)}"
            aria-expanded="${isArchivedTasksExpanded ? 'true' : 'false'}"
          >
            <span class="archived-tasks-chevron" aria-hidden="true">▾</span>
            ${ARCHIVE_ICON_SM}
            <span>Archived tasks</span>
            <span class="archived-count-pill">${archivedTasks.length}</span>
          </button>
          <div class="archived-tasks-list">
            ${archivedTasks.map(task => renderTaskRow(project, task)).join('')}
          </div>
        </div>
      `
      : '';

    const tasksHtml = (activeTasks.length === 0 && archivedTasks.length === 0)
      ? '<div class="project-empty">No matching tasks.</div>'
      : `${activeTasksHtml}${archivedTasksGroupHtml}`;

    const projectArchiveBtn = canArchive
      ? (isArchivedProject
          ? `<button class="btn btn-icon btn-unarchive" type="button" data-unarchive-project="${escapeHtml(project.slug)}" data-project-name="${escapeHtml(project.name)}" title="Unarchive project" aria-label="Unarchive project ${escapeHtml(project.name)}">${UNARCHIVE_ICON}</button>`
          : `<button class="btn btn-icon btn-archive" type="button" data-archive-project="${escapeHtml(project.slug)}" data-project-name="${escapeHtml(project.name)}" title="Archive project" aria-label="Archive project ${escapeHtml(project.name)}">${ARCHIVE_ICON}</button>`)
      : '';

    const agentsBtn = project.hasAgentsMd
      ? `<button class="btn btn-secondary btn-xs" type="button" data-open-agents="${escapeHtml(project.slug)}" data-project-archived="${isArchivedProject ? '1' : '0'}">AGENTS.md</button>`
      : '';

    return `
      <section class="project-card${isArchivedProject ? ' project-card-archived' : ''}${isCollapsed ? ' collapsed' : ''}" data-project-card="${escapeHtml(key)}">
        <div class="project-header" data-toggle-project="${escapeHtml(key)}" data-project-archived="${isArchivedProject ? '1' : '0'}">
          <div class="project-header-left">
            <span class="chevron" aria-hidden="true">▾</span>
            <div class="project-info">
              <div class="project-title-row">
                <h2 class="project-name">${escapeHtml(project.name)}</h2>
                <span class="slug-tag">${escapeHtml(project.slug)}</span>
                ${isArchivedProject ? '<span class="badge badge-archived">Archived</span>' : ''}
              </div>
              <div class="project-sub-row">
                ${reposHtml}${moreRepos}
                ${project.docsCount > 0 ? `<span class="muted-text">${project.docsCount} docs</span>` : ''}
              </div>
            </div>
          </div>
          <div class="project-header-right">
            <div class="project-stats">
              <span>${stats.activeTasks} active</span>
              ${stats.archivedTasks > 0 ? `<span>${stats.archivedTasks} archived</span>` : ''}
              <span>MS ${stats.milestonesDone}/${stats.milestonesTotal}</span>
            </div>
            <div class="project-progress-box">
              <div class="progress-track">
                <div class="progress-fill ${progressClass(pct)}" style="width: ${pct ?? 0}%"></div>
              </div>
              <span class="progress-pct">${pct !== null ? `${pct}%` : '—'}</span>
            </div>
            ${agentsBtn}
            ${projectArchiveBtn}
          </div>
        </div>
        <div class="task-list">${tasksHtml}</div>
      </section>
    `;
  }

  function renderProjects() {
    if (!state.overview) return;
    const query = state.search.trim().toLowerCase();
    const hasSearch = Boolean(query);
    const hasStatusFilter = state.status !== 'all';

    const activeBlocks = [];
    const archivedBlocks = [];

    for (const project of state.overview.projects) {
      const key = projectKey(project);
      if (state.project && key !== state.project) continue;

      if (!project.archived) {
        const activeTasks = state.archive === 'archived'
          ? []
          : sortTasks(project.tasks.filter(t => !t.archived && matchesStatus(t) && matchesSearch(project, t, query)));
        const archivedTasks = state.archive === 'active'
          ? []
          : sortTasks(project.tasks.filter(t => t.archived && matchesStatus(t) && matchesSearch(project, t, query)));
        const projectMatchesQuery = matchesSearch(project, null, query);

        if (state.archive === 'archived') {
          if (archivedTasks.length === 0) continue;
        } else if (activeTasks.length === 0 && archivedTasks.length === 0) {
          if (hasSearch && !projectMatchesQuery) continue;
          if (hasStatusFilter) continue;
        }

        const forceExpandCard = hasSearch || hasStatusFilter || state.archive === 'archived';
        const isCollapsed = state.collapsed.has(key) && !forceExpandCard;
        const isArchivedTasksExpanded =
          state.archive === 'archived' ||
          hasSearch ||
          hasStatusFilter ||
          state.expandedArchivedTasks.has(key);

        activeBlocks.push(renderProjectCard(project, activeTasks, archivedTasks, {
          isCollapsed,
          isArchivedTasksExpanded
        }));
      } else {
        if (state.archive === 'active') continue;

        const activeTasks = sortTasks(project.tasks.filter(t => !t.archived && matchesStatus(t) && matchesSearch(project, t, query)));
        const archivedTasks = sortTasks(project.tasks.filter(t => t.archived && matchesStatus(t) && matchesSearch(project, t, query)));
        const projectMatchesQuery = matchesSearch(project, null, query);
        const hasMatchingTasks = activeTasks.length > 0 || archivedTasks.length > 0;

        if (!hasMatchingTasks) {
          if (hasSearch && !projectMatchesQuery) continue;
          if (hasStatusFilter) continue;
        }

        const forceExpandCard = (hasSearch && hasMatchingTasks) || hasStatusFilter || state.project === key;
        const isCollapsed = !state.expandedArchivedProjects.has(key) && !forceExpandCard;
        const isArchivedTasksExpanded =
          state.archive === 'archived' ||
          hasSearch ||
          hasStatusFilter ||
          state.expandedArchivedTasks.has(key);

        archivedBlocks.push(renderProjectCard(project, activeTasks, archivedTasks, {
          isCollapsed,
          isArchivedTasksExpanded
        }));
      }
    }

    if (activeBlocks.length === 0 && archivedBlocks.length === 0) {
      els.content.innerHTML = '<div class="empty-state">No projects or tasks match the current filters.</div>';
      return;
    }

    let archivedSectionHtml = '';
    if (archivedBlocks.length > 0) {
      const autoExpandSection =
        state.archive === 'archived' ||
        hasSearch ||
        hasStatusFilter ||
        (state.project && state.project.startsWith('archived:'));
      const isSectionExpanded = autoExpandSection || state.archivedProjectsExpanded;

      archivedSectionHtml = `
        <section class="archived-projects-section${isSectionExpanded ? '' : ' collapsed'}" data-archived-projects-section>
          <button
            class="archived-projects-header"
            type="button"
            data-toggle-archived-projects
            aria-expanded="${isSectionExpanded ? 'true' : 'false'}"
          >
            <span class="chevron archived-section-chevron" aria-hidden="true">▾</span>
            ${ARCHIVE_ICON}
            <span class="archived-projects-title">Archived Projects</span>
            <span class="archived-count-pill">${archivedBlocks.length}</span>
          </button>
          <div class="archived-projects-body">
            ${archivedBlocks.join('')}
          </div>
        </section>
      `;
    }

    els.content.innerHTML = activeBlocks.join('') + archivedSectionHtml;
  }

  function configureDrawerArchiveButton(config) {
    const btn = els.drawerArchiveBtn;
    if (!btn) return;
    if (!config) {
      btn.classList.add('hidden');
      btn.innerHTML = '';
      btn.disabled = false;
      return;
    }

    const { isArchived, type, label } = config;
    btn.classList.remove('hidden', 'btn-archive', 'btn-unarchive');
    btn.classList.add(isArchived ? 'btn-unarchive' : 'btn-archive');
    btn.innerHTML = isArchived ? UNARCHIVE_ICON : ARCHIVE_ICON;
    const actionLabel = isArchived ? `Unarchive ${type}` : `Archive ${type}`;
    btn.title = actionLabel;
    btn.setAttribute('aria-label', `${actionLabel} ${label}`);
    btn.disabled = false;
  }

  function showDrawer() {
    els.backdrop.classList.remove('hidden');
    els.drawer.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    els.backdrop.classList.add('hidden');
    els.drawer.classList.add('hidden');
    document.body.style.overflow = '';
    state.drawerContext = null;
    configureDrawerArchiveButton(null);
  }

  async function openTaskDetail(projectSlug, taskSlug, archived, projectArchived = false, { keepOpen = false } = {}) {
    if (!keepOpen) {
      els.drawerKicker.textContent = projectSlug;
      els.drawerTitle.textContent = taskSlug;
      els.drawerMeta.textContent = 'Loading…';
      els.drawerBody.innerHTML = '<p class="muted-text">Loading task details…</p>';
      configureDrawerArchiveButton(null);
      showDrawer();
    }

    try {
      const qs = new URLSearchParams({
        project: projectSlug,
        task: taskSlug,
        archived: archived ? '1' : '0',
        projectArchived: projectArchived ? '1' : '0'
      });
      const res = await fetch(`/api/task?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail = await res.json();
      renderTaskDrawer(detail);
    } catch (error) {
      els.drawerBody.innerHTML = `<div class="warnings-box">Failed to load task: ${escapeHtml(error.message)}</div>`;
    }
  }

  function renderTaskDrawer(detail) {
    const { project, task, documents, artifacts } = detail;
    const isProjectArchived = Boolean(project.archived);
    const isTaskArchived = Boolean(task.archived);
    const msDone = task.milestones.filter(m => m.done).length;
    const msTotal = task.milestones.length;

    state.drawerContext = {
      type: 'task',
      projectSlug: project.slug,
      taskSlug: task.slug,
      taskTitle: task.title,
      archived: isTaskArchived,
      projectArchived: isProjectArchived
    };

    configureDrawerArchiveButton({
      isArchived: isTaskArchived,
      type: 'task',
      label: task.title
    });

    const projectPrefix = isProjectArchived ? `archived/${project.name}` : project.name;
    els.drawerKicker.textContent = `${projectPrefix} / ${isTaskArchived ? 'archived/' : ''}${task.slug}`;
    els.drawerTitle.textContent = task.title;
    const standaloneUrl = buildTaskUrl(project.slug, task.slug, isTaskArchived, isProjectArchived);
    els.drawerMeta.innerHTML = `
      ${isTaskArchived ? '<span class="badge badge-archived">Archived</span>' : ''}
      <span>Updated ${formatDateTime(task.updatedAt)}</span>
      <a class="drawer-standalone-link" href="${standaloneUrl}" target="_blank" rel="noopener noreferrer">Standalone View ↗</a>
      <span class="slug-tag">${escapeHtml(task.path)}</span>
    `;

    const warningsHtml = task.warnings.length > 0
      ? `<div class="warnings-box"><strong>Alignment warnings</strong><ul>${task.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul></div>`
      : '';

    const milestonesHtml = task.milestones.length > 0
      ? `<ul class="milestone-list">${task.milestones.map(m => `
          <li class="milestone-item${m.done ? ' done' : ''}">
            <span class="milestone-icon">${m.done ? '✓' : ''}</span>
            <span>${escapeHtml(m.name)}</span>
          </li>
        `).join('')}</ul>`
      : '<p class="muted-text">No milestones defined in frontmatter.</p>';

    const artifactsHtml = artifacts.length > 0
      ? `<div>
          <h3 class="section-heading">Sibling Artifacts</h3>
          <div class="artifacts-row">${artifacts.map(a => `<span class="repo-pill">${escapeHtml(a.name)}${a.type === 'directory' ? '/' : ''}</span>`).join('')}</div>
        </div>`
      : '';

    const availableTabs = ['progress', 'plan', 'req'].filter(k => documents[k] !== null);
    const activeTab = availableTabs.includes(state.activeTab) ? state.activeTab : (availableTabs[0] || 'progress');

    els.drawerBody.innerHTML = `
      ${warningsHtml}
      <div class="drawer-stats">
        <div class="drawer-stat-box">
          <span>Overall Progress</span>
          <strong>${task.progress !== null ? `${task.progress}%` : '—'}</strong>
          <div class="progress-track" style="margin-top:6px;">
            <div class="progress-fill ${progressClass(task.progress)}" style="width: ${task.progress ?? 0}%"></div>
          </div>
        </div>
        <div class="drawer-stat-box">
          <span>Milestones</span>
          <strong>${msDone} / ${msTotal}</strong>
        </div>
        <div class="drawer-stat-box">
          <span>Checklist</span>
          <strong>${task.checklist.done} / ${task.checklist.total}</strong>
        </div>
      </div>

      <div>
        <h3 class="section-heading">Milestones</h3>
        ${milestonesHtml}
      </div>

      ${artifactsHtml}

      <div>
        <div class="tabs" role="tablist">
          ${['progress', 'plan', 'req'].map(key => `
            <button
              class="tab-btn${key === activeTab ? ' active' : ''}"
              type="button"
              role="tab"
              data-doc-tab="${key}"
              ${documents[key] === null ? 'disabled' : ''}
            >${key}.md</button>
          `).join('')}
        </div>
        <div id="drawer-doc-content" class="markdown-body">${renderMarkdown(documents[activeTab] || '')}</div>
      </div>
    `;

    els.drawerBody.querySelectorAll('[data-doc-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-doc-tab');
        if (!tab || documents[tab] === null) return;
        state.activeTab = tab;
        els.drawerBody.querySelectorAll('[data-doc-tab]').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('drawer-doc-content').innerHTML = renderMarkdown(documents[tab] || '');
      });
    });
  }

  async function openProjectAgents(projectSlug, projectArchived = false, { keepOpen = false } = {}) {
    if (!keepOpen) {
      els.drawerKicker.textContent = projectSlug;
      els.drawerTitle.textContent = 'AGENTS.md';
      els.drawerMeta.textContent = 'Loading…';
      els.drawerBody.innerHTML = '<p class="muted-text">Loading project overview…</p>';
      configureDrawerArchiveButton(null);
      showDrawer();
    }

    try {
      const qs = new URLSearchParams({
        project: projectSlug,
        archived: projectArchived ? '1' : '0'
      });
      const res = await fetch(`/api/project?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail = await res.json();
      const isArchived = detail.project.archived !== undefined
        ? Boolean(detail.project.archived)
        : Boolean(projectArchived);
      const overviewMatch = state.overview?.projects?.find(
        p => p.slug === detail.project.slug && Boolean(p.archived) === isArchived
      );
      const canArchive = detail.project.canArchive !== undefined
        ? detail.project.canArchive !== false
        : (overviewMatch ? overviewMatch.canArchive !== false : true);

      state.drawerContext = {
        type: 'project',
        projectSlug: detail.project.slug,
        projectName: detail.project.name,
        archived: isArchived,
        canArchive
      };

      configureDrawerArchiveButton(canArchive ? {
        isArchived,
        type: 'project',
        label: detail.project.name
      } : null);

      els.drawerKicker.textContent = isArchived ? `archived/${detail.project.slug}` : detail.project.slug;
      els.drawerTitle.textContent = detail.project.name;
      els.drawerMeta.innerHTML = `
        ${isArchived ? '<span class="badge badge-archived">Archived</span>' : ''}
        <span class="slug-tag">${escapeHtml(detail.project.path)}</span>
      `;
      els.drawerBody.innerHTML = `<div class="markdown-body">${renderMarkdown(detail.agentsMd || '')}</div>`;
    } catch (error) {
      els.drawerBody.innerHTML = `<div class="warnings-box">Failed to load AGENTS.md: ${escapeHtml(error.message)}</div>`;
    }
  }

  async function loadOverview() {
    els.refreshBtn.disabled = true;
    els.refreshBtn.classList.add('spinning');
    try {
      const res = await fetch('/api/overview', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.overview = await res.json();
      renderHeader();
      renderProjects();
    } catch (error) {
      els.content.innerHTML = `<div class="empty-state">Failed to scan workspace: ${escapeHtml(error.message)}</div>`;
    } finally {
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

  // Event bindings
  els.refreshBtn.addEventListener('click', loadOverview);
  els.themeBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  els.searchInput.addEventListener('input', e => {
    state.search = e.target.value;
    renderProjects();
  });

  els.projectSelect.addEventListener('change', e => {
    state.project = e.target.value;
    renderProjects();
  });

  els.sortSelect.addEventListener('change', e => {
    state.sort = e.target.value;
    renderProjects();
  });

  document.querySelectorAll('[data-archive]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.archive = btn.getAttribute('data-archive');
      document.querySelectorAll('[data-archive]').forEach(b => b.classList.toggle('active', b === btn));
      renderProjects();
    });
  });

  document.querySelectorAll('[data-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.status = btn.getAttribute('data-status');
      document.querySelectorAll('[data-status]').forEach(b => b.classList.toggle('active', b === btn));
      renderProjects();
    });
  });

  els.drawerArchiveBtn.addEventListener('click', () => {
    const ctx = state.drawerContext;
    if (!ctx) return;
    if (ctx.type === 'task') {
      performArchiveAction({
        action: ctx.archived ? 'unarchive' : 'archive',
        type: 'task',
        projectSlug: ctx.projectSlug,
        taskSlug: ctx.taskSlug,
        projectArchived: ctx.projectArchived,
        label: ctx.taskTitle,
        triggerBtn: els.drawerArchiveBtn
      });
    } else if (ctx.type === 'project') {
      performArchiveAction({
        action: ctx.archived ? 'unarchive' : 'archive',
        type: 'project',
        projectSlug: ctx.projectSlug,
        label: ctx.projectName,
        triggerBtn: els.drawerArchiveBtn
      });
    }
  });

  els.content.addEventListener('click', e => {
    const archiveProjBtn = e.target.closest('[data-archive-project]');
    if (archiveProjBtn) {
      e.stopPropagation();
      performArchiveAction({
        action: 'archive',
        type: 'project',
        projectSlug: archiveProjBtn.getAttribute('data-archive-project'),
        label: archiveProjBtn.getAttribute('data-project-name'),
        triggerBtn: archiveProjBtn
      });
      return;
    }

    const unarchiveProjBtn = e.target.closest('[data-unarchive-project]');
    if (unarchiveProjBtn) {
      e.stopPropagation();
      performArchiveAction({
        action: 'unarchive',
        type: 'project',
        projectSlug: unarchiveProjBtn.getAttribute('data-unarchive-project'),
        label: unarchiveProjBtn.getAttribute('data-project-name'),
        triggerBtn: unarchiveProjBtn
      });
      return;
    }

    const archiveTaskBtn = e.target.closest('[data-archive-task]');
    if (archiveTaskBtn) {
      e.stopPropagation();
      performArchiveAction({
        action: 'archive',
        type: 'task',
        projectSlug: archiveTaskBtn.getAttribute('data-project'),
        taskSlug: archiveTaskBtn.getAttribute('data-archive-task'),
        projectArchived: archiveTaskBtn.getAttribute('data-project-archived') === '1',
        label: archiveTaskBtn.getAttribute('data-task-title'),
        triggerBtn: archiveTaskBtn
      });
      return;
    }

    const unarchiveTaskBtn = e.target.closest('[data-unarchive-task]');
    if (unarchiveTaskBtn) {
      e.stopPropagation();
      performArchiveAction({
        action: 'unarchive',
        type: 'task',
        projectSlug: unarchiveTaskBtn.getAttribute('data-project'),
        taskSlug: unarchiveTaskBtn.getAttribute('data-unarchive-task'),
        projectArchived: unarchiveTaskBtn.getAttribute('data-project-archived') === '1',
        label: unarchiveTaskBtn.getAttribute('data-task-title'),
        triggerBtn: unarchiveTaskBtn
      });
      return;
    }

    const agentsBtn = e.target.closest('[data-open-agents]');
    if (agentsBtn) {
      e.stopPropagation();
      openProjectAgents(
        agentsBtn.getAttribute('data-open-agents'),
        agentsBtn.getAttribute('data-project-archived') === '1'
      );
      return;
    }

    const archivedTasksToggle = e.target.closest('[data-toggle-archived-tasks]');
    if (archivedTasksToggle) {
      e.stopPropagation();
      const key = archivedTasksToggle.getAttribute('data-toggle-archived-tasks');
      const group = archivedTasksToggle.closest('.archived-tasks-group');
      if (group) {
        const nowCollapsed = group.classList.toggle('collapsed');
        archivedTasksToggle.setAttribute('aria-expanded', nowCollapsed ? 'false' : 'true');
        if (nowCollapsed) {
          state.expandedArchivedTasks.delete(key);
        } else {
          state.expandedArchivedTasks.add(key);
        }
      }
      return;
    }

    const archivedProjectsToggle = e.target.closest('[data-toggle-archived-projects]');
    if (archivedProjectsToggle) {
      const section = archivedProjectsToggle.closest('.archived-projects-section');
      if (section) {
        const nowCollapsed = section.classList.toggle('collapsed');
        archivedProjectsToggle.setAttribute('aria-expanded', nowCollapsed ? 'false' : 'true');
        state.archivedProjectsExpanded = !nowCollapsed;
      }
      return;
    }

    const taskRow = e.target.closest('.task-row');
    if (taskRow) {
      openTaskDetail(
        taskRow.getAttribute('data-project'),
        taskRow.getAttribute('data-task'),
        taskRow.getAttribute('data-archived') === '1',
        taskRow.getAttribute('data-project-archived') === '1'
      );
      return;
    }

    const header = e.target.closest('[data-toggle-project]');
    if (header) {
      const key = header.getAttribute('data-toggle-project');
      const isArchivedProject = header.getAttribute('data-project-archived') === '1';
      const card = header.closest('.project-card');
      if (card) {
        const nowCollapsed = card.classList.toggle('collapsed');
        if (isArchivedProject) {
          if (nowCollapsed) state.expandedArchivedProjects.delete(key);
          else state.expandedArchivedProjects.add(key);
        } else {
          if (nowCollapsed) state.collapsed.add(key);
          else state.collapsed.delete(key);
        }
      }
    }
  });

  els.drawerClose.addEventListener('click', closeDrawer);
  els.backdrop.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', e => {
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      closeDrawer();
    } else if (e.key === '/' && !inInput) {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === 'r' && !inInput && !e.metaKey && !e.ctrlKey) {
      loadOverview();
    }
  });

  initTheme();
  loadOverview();
})();
