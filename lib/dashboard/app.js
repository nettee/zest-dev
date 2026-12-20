(() => {
  const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

  const state = {
    overview: null,
    search: '',
    project: '',
    archive: 'active',
    status: 'all',
    sort: 'default',
    collapsed: new Set(),
    activeTab: 'progress'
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
    drawerClose: document.getElementById('drawer-close')
  };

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

  function renderHeader() {
    const { roots, summary, generatedAt } = state.overview;
    els.rootsList.innerHTML = roots
      .map(r => `<span class="root-badge" title="${escapeHtml(r)}">${escapeHtml(r)}</span>`)
      .join('');
    els.updatedStamp.textContent = `Scanned ${formatDateTime(generatedAt)}`;

    els.metricProjects.textContent = String(summary.projectCount);
    const projectsWithTasks = state.overview.projects.filter(p => p.tasks.length > 0).length;
    els.metricProjectsSub.textContent = `${projectsWithTasks} with tasks`;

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

    const currentProject = els.projectSelect.value;
    els.projectSelect.innerHTML = '<option value="">All Projects</option>' +
      state.overview.projects
        .map(p => `<option value="${escapeHtml(p.slug)}">${escapeHtml(p.name)} (${p.tasks.length})</option>`)
        .join('');
    els.projectSelect.value = currentProject;
  }

  function renderProjects() {
    if (!state.overview) return;
    const query = state.search.trim().toLowerCase();
    const hasTaskFilter = Boolean(query) || state.status !== 'all' || state.archive !== 'active';

    const blocks = [];

    for (const project of state.overview.projects) {
      if (state.project && project.slug !== state.project) continue;

      const filteredTasks = sortTasks(
        project.tasks.filter(task => {
          if (state.archive === 'active' && task.archived) return false;
          if (state.archive === 'archived' && !task.archived) return false;
          if (!matchesStatus(task)) return false;
          if (!matchesSearch(project, task, query)) return false;
          return true;
        })
      );

      const projectMatchesQuery = matchesSearch(project, null, query);
      if (filteredTasks.length === 0) {
        if (query && !projectMatchesQuery) continue;
        if (state.status !== 'all' || state.archive === 'archived') continue;
      }

      const isCollapsed = state.collapsed.has(project.slug) && !hasTaskFilter;
      const stats = project.stats;
      const pct = stats.averageProgress;
      const reposHtml = (project.repos || [])
        .slice(0, 8)
        .map(r => `<span class="repo-pill">${escapeHtml(r)}</span>`)
        .join('');
      const moreRepos = project.repos.length > 8
        ? `<span class="muted-text">+${project.repos.length - 8}</span>`
        : '';

      const tasksHtml = filteredTasks.length > 0
        ? filteredTasks.map(task => {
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

            return `
              <div class="task-row" data-project="${escapeHtml(project.slug)}" data-task="${escapeHtml(task.slug)}" data-archived="${task.archived ? '1' : '0'}">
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
              </div>
            `;
          }).join('')
        : '<div class="project-empty">No matching tasks.</div>';

      blocks.push(`
        <section class="project-card${isCollapsed ? ' collapsed' : ''}" data-project-card="${escapeHtml(project.slug)}">
          <div class="project-header" data-toggle-project="${escapeHtml(project.slug)}">
            <div class="project-header-left">
              <span class="chevron" aria-hidden="true">▾</span>
              <div class="project-info">
                <div class="project-title-row">
                  <h2 class="project-name">${escapeHtml(project.name)}</h2>
                  <span class="slug-tag">${escapeHtml(project.slug)}</span>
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
              ${project.hasAgentsMd ? `<button class="btn btn-secondary btn-xs" type="button" data-open-agents="${escapeHtml(project.slug)}">AGENTS.md</button>` : ''}
            </div>
          </div>
          <div class="task-list">${tasksHtml}</div>
        </section>
      `);
    }

    if (blocks.length === 0) {
      els.content.innerHTML = '<div class="empty-state">No projects or tasks match the current filters.</div>';
      return;
    }

    els.content.innerHTML = blocks.join('');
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
  }

  async function openTaskDetail(projectSlug, taskSlug, archived) {
    els.drawerKicker.textContent = projectSlug;
    els.drawerTitle.textContent = taskSlug;
    els.drawerMeta.textContent = 'Loading…';
    els.drawerBody.innerHTML = '<p class="muted-text">Loading task details…</p>';
    showDrawer();

    try {
      const qs = new URLSearchParams({ project: projectSlug, task: taskSlug, archived: archived ? '1' : '0' });
      const res = await fetch(`/api/task?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail = await res.json();
      renderTaskDrawer(detail);
    } catch (error) {
      els.drawerBody.innerHTML = `<div class="warnings-box">Failed to load task: ${escapeHtml(error.message)}</div>`;
    }
  }

  function renderTaskDrawer(detail) {
    const { project, task, documents, artifacts } = detail;
    const msDone = task.milestones.filter(m => m.done).length;
    const msTotal = task.milestones.length;

    els.drawerKicker.textContent = `${project.name} / ${task.archived ? 'archived/' : ''}${task.slug}`;
    els.drawerTitle.textContent = task.title;
    const standaloneUrl = `/projects/${encodeURIComponent(project.slug)}/tasks/${task.archived ? 'archived/' : ''}${encodeURIComponent(task.slug)}`;
    els.drawerMeta.innerHTML = `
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

  async function openProjectAgents(projectSlug) {
    els.drawerKicker.textContent = projectSlug;
    els.drawerTitle.textContent = 'AGENTS.md';
    els.drawerMeta.textContent = 'Loading…';
    els.drawerBody.innerHTML = '<p class="muted-text">Loading project overview…</p>';
    showDrawer();

    try {
      const qs = new URLSearchParams({ project: projectSlug });
      const res = await fetch(`/api/project?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail = await res.json();
      els.drawerKicker.textContent = detail.project.slug;
      els.drawerTitle.textContent = detail.project.name;
      els.drawerMeta.innerHTML = `<span class="slug-tag">${escapeHtml(detail.project.path)}</span>`;
      els.drawerBody.innerHTML = `<div class="markdown-body">${renderMarkdown(detail.agentsMd || '')}</div>`;
    } catch (error) {
      els.drawerBody.innerHTML = `<div class="warnings-box">Failed to load AGENTS.md: ${escapeHtml(error.message)}</div>`;
    }
  }

  async function loadOverview() {
    els.refreshBtn.disabled = true;
    els.refreshBtn.classList.add('spinning');
    try {
      const res = await fetch('/api/overview');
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

  els.content.addEventListener('click', e => {
    const agentsBtn = e.target.closest('[data-open-agents]');
    if (agentsBtn) {
      e.stopPropagation();
      openProjectAgents(agentsBtn.getAttribute('data-open-agents'));
      return;
    }

    const taskRow = e.target.closest('.task-row');
    if (taskRow) {
      openTaskDetail(
        taskRow.getAttribute('data-project'),
        taskRow.getAttribute('data-task'),
        taskRow.getAttribute('data-archived') === '1'
      );
      return;
    }

    const header = e.target.closest('[data-toggle-project]');
    if (header) {
      const slug = header.getAttribute('data-toggle-project');
      if (state.collapsed.has(slug)) {
        state.collapsed.delete(slug);
      } else {
        state.collapsed.add(slug);
      }
      const card = header.closest('.project-card');
      if (card) card.classList.toggle('collapsed');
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
