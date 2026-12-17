import { store, uid, todayISO, formatMinutes, daysUntil, escapeHtml } from '../store.js';
import { ICONS, PROJECT_COLORS, PROJECT_EMOJIS, getColorMeta } from '../icons.js';

let activeProjectId = null;
let activeTab = 'todos'; // 'todos' | 'deadlines' | 'meetings' | 'notes' | 'tracksheet'
let noteSearchQuery = '';
let noteTagFilter = '';

export function setProjectSelection(projectId, tab = 'todos') {
  if (projectId) activeProjectId = projectId;
  if (tab) activeTab = tab;
}

export function openNewProjectModal(ctx, editProject = null) {
  const isEdit = Boolean(editProject);
  let selectedColor = editProject?.color || 'pink';
  let selectedEmoji = editProject?.emoji || '🌸';

  ctx.openModal(isEdit ? 'Edit Project ✨' : 'Create New Project 🌸', `
    <form id="project-form" class="form-grid">
      <div class="field">
        <label>Project Name</label>
        <input class="input" name="name" required placeholder="e.g., Thesis, Internship, Coding..." value="${escapeHtml(editProject?.name || '')}" />
      </div>
      <div class="field">
        <label>Short Description</label>
        <input class="input" name="description" placeholder="What is this project about?" value="${escapeHtml(editProject?.description || '')}" />
      </div>
      <div class="field">
        <label>Pick an Icon</label>
        <div class="swatch-row" id="emoji-picker">
          ${PROJECT_EMOJIS.map(em => `
            <button type="button" class="mood-btn ${em === selectedEmoji ? 'active' : ''}" data-em="${em}">${em}</button>
          `).join('')}
        </div>
      </div>
      <div class="field">
        <label>Pick a Bubble Color</label>
        <div class="swatch-row" id="color-picker">
          ${PROJECT_COLORS.map(c => `
            <button type="button" class="swatch-btn ${c.id === selectedColor ? 'selected' : ''}" data-col="${c.id}" style="background:${c.gradient}"></button>
          `).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Changes' : 'Create Project'}</button>
      </div>
    </form>
  `, (modalBody) => {
    modalBody.querySelectorAll('[data-em]').forEach(b => {
      b.addEventListener('click', () => {
        selectedEmoji = b.dataset.em;
        modalBody.querySelectorAll('[data-em]').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
      });
    });
    modalBody.querySelectorAll('[data-col]').forEach(b => {
      b.addEventListener('click', () => {
        selectedColor = b.dataset.col;
        modalBody.querySelectorAll('[data-col]').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
      });
    });
    modalBody.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    modalBody.querySelector('#project-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = fd.get('name').trim();
      if (!name) return;
      if (isEdit) {
        store.commit(s => {
          const p = s.projects.find(x => x.id === editProject.id);
          if (p) {
            p.name = name;
            p.description = fd.get('description').trim();
            p.emoji = selectedEmoji;
            p.color = selectedColor;
          }
        });
        ctx.toast('Project updated ✨');
      } else {
        const newId = uid('proj');
        store.commit(s => {
          s.projects.push({
            id: newId,
            name,
            description: fd.get('description').trim(),
            emoji: selectedEmoji,
            color: selectedColor,
            tasks: [],
            deadlines: [],
            meetings: [],
            notes: [],
            tracksheet: [],
          });
        });
        activeProjectId = newId;
        activeTab = 'todos';
        ctx.toast(`Project "${name}" created! 🌸`);
      }
      ctx.closeModal();
    });
  });
}

export function renderProjects(container, ctx) {
  const projects = store.state.projects;
  if (projects.length === 0) {
    container.innerHTML = `
      <div class="bubble-card empty-state">
        <div class="empty-emoji">🌸</div>
        <h3>No projects yet!</h3>
        <p>Create your first project (Thesis, Internship, Coding, Learning...) to get started.</p>
        <button class="btn-primary" id="empty-new-project">+ New Project</button>
      </div>
    `;
    container.querySelector('#empty-new-project').addEventListener('click', () => openNewProjectModal(ctx));
    return;
  }

  if (!activeProjectId || !projects.some(p => p.id === activeProjectId)) {
    activeProjectId = projects[0].id;
  }
  const project = store.getProject(activeProjectId);
  const cm = getColorMeta(project.color);
  const totals = store.getProjectTotals(project);
  const pct = totals.est > 0 ? Math.min(100, Math.round((totals.worked / totals.est) * 100)) : 0;
  const openDeadlines = (project.deadlines || []).filter(d => !d.done).length;
  const trackHours = (project.tracksheet || []).reduce((acc, r) => acc + (Number(r.hoursWorked) || 0), 0);

  container.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-icon-bubble" style="background:${cm.gradient}; font-size:1.5rem;">${project.emoji}</div>
        <div>
          <h2>${escapeHtml(project.name)}</h2>
          <p class="page-subtitle">${escapeHtml(project.description || 'Manage tasks, deadlines, meetings, notes & tracksheet')}</p>
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn-soft btn-sm" id="edit-project-btn">${ICONS.edit} Edit</button>
        <button class="btn-danger-soft btn-sm" id="delete-project-btn">${ICONS.trash} Delete</button>
        <button class="btn-primary btn-sm" id="new-project-btn">${ICONS.plus} New Project</button>
      </div>
    </div>

    <!-- Project Switcher -->
    <div class="projects-selector-row">
      ${projects.map(p => {
        const pt = store.getProjectTotals(p);
        const active = p.id === project.id;
        return `
          <button class="project-chip ${active ? 'active' : ''}" data-select-project="${p.id}">
            <span>${p.emoji}</span>
            <span>${escapeHtml(p.name)}</span>
            <span class="pill ${getColorMeta(p.color).pill}">${pt.doneCount}/${pt.totalCount}</span>
          </button>
        `;
      }).join('')}
    </div>

    <!-- Project Summary Metrics -->
    <div class="project-summary-bar">
      <div class="bubble-card" style="padding:16px 18px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:0.8rem; font-weight:800; color:var(--text-muted);">TIME WORKED VS. ESTIMATED</span>
          <span class="pill ${cm.pill}">${pct}%</span>
        </div>
        <div style="font-family:var(--font-display); font-size:1.25rem; font-weight:700; margin-bottom:8px;">
          ${formatMinutes(totals.worked)} <span style="font-size:0.9rem; color:var(--text-soft);">/ ${formatMinutes(totals.est)}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>

      <div class="bubble-card" style="padding:16px 18px;">
        <div style="font-size:0.8rem; font-weight:800; color:var(--text-muted);">TO-DO PROGRESS</div>
        <div style="font-family:var(--font-display); font-size:1.45rem; font-weight:700; margin-top:6px;">
          ${totals.doneCount} <span style="font-size:0.95rem; color:var(--text-soft);">of ${totals.totalCount} done</span>
        </div>
      </div>

      <div class="bubble-card" style="padding:16px 18px;">
        <div style="font-size:0.8rem; font-weight:800; color:var(--text-muted);">OPEN DEADLINES</div>
        <div style="font-family:var(--font-display); font-size:1.45rem; font-weight:700; margin-top:6px; color:var(--pink-dark);">
          ${openDeadlines}
        </div>
      </div>

      <div class="bubble-card" style="padding:16px 18px;">
        <div style="font-size:0.8rem; font-weight:800; color:var(--text-muted);">TRACKSHEET HOURS</div>
        <div style="font-family:var(--font-display); font-size:1.45rem; font-weight:700; margin-top:6px;">
          ${trackHours.toFixed(1)}h
        </div>
      </div>
    </div>

    <!-- Section Tabs -->
    <div class="project-tabs">
      <button class="tab-btn ${activeTab === 'todos' ? 'active' : ''}" data-tab="todos">${ICONS.list} To-Do List (${project.tasks.length})</button>
      <button class="tab-btn ${activeTab === 'deadlines' ? 'active' : ''}" data-tab="deadlines">${ICONS.flag} Deadlines (${project.deadlines.length})</button>
      <button class="tab-btn ${activeTab === 'meetings' ? 'active' : ''}" data-tab="meetings">${ICONS.users} Meetings & Preps (${project.meetings.length})</button>
      <button class="tab-btn ${activeTab === 'notes' ? 'active' : ''}" data-tab="notes">${ICONS.note} Notes (${project.notes.length})</button>
      <button class="tab-btn ${activeTab === 'tracksheet' ? 'active' : ''}" data-tab="tracksheet">${ICONS.table} Tracksheet (${project.tracksheet.length})</button>
    </div>

    <div id="project-tab-content"></div>
  `;

  // Wire top controls
  container.querySelector('#new-project-btn').addEventListener('click', () => openNewProjectModal(ctx));
  container.querySelector('#edit-project-btn').addEventListener('click', () => openNewProjectModal(ctx, project));
  container.querySelector('#delete-project-btn').addEventListener('click', () => {
    if (!confirm(`Delete project "${project.name}" and all its tasks, notes, and logs?`)) return;
    store.commit(s => {
      s.projects = s.projects.filter(p => p.id !== project.id);
    });
    activeProjectId = null;
    ctx.toast('Project deleted');
  });

  container.querySelectorAll('[data-select-project]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeProjectId = btn.dataset.selectProject;
      renderProjects(container, ctx);
    });
  });

  container.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderProjects(container, ctx);
    });
  });

  const tabContainer = container.querySelector('#project-tab-content');
  if (activeTab === 'todos') renderTodosTab(tabContainer, project, ctx);
  else if (activeTab === 'deadlines') renderDeadlinesTab(tabContainer, project, ctx);
  else if (activeTab === 'meetings') renderMeetingsTab(tabContainer, project, ctx);
  else if (activeTab === 'notes') renderNotesTab(tabContainer, project, ctx);
  else if (activeTab === 'tracksheet') renderTracksheetTab(tabContainer, project, ctx);
}

/* ---------------- TO-DO TAB ---------------- */
function openTaskModal(project, ctx, editTask = null) {
  const isEdit = Boolean(editTask);
  ctx.openModal(isEdit ? 'Edit Task ✨' : `Add Task to ${project.name} 🌸`, `
    <form id="task-form" class="form-grid">
      <div class="field">
        <label>Task Title</label>
        <input class="input" name="title" required placeholder="What needs to be done?" value="${escapeHtml(editTask?.title || '')}" />
      </div>
      <div class="form-row-3">
        <div class="field">
          <label>Estimated Time (min)</label>
          <input class="input" type="number" min="0" step="5" name="estimatedMin" value="${editTask?.estimatedMin ?? 45}" />
        </div>
        <div class="field">
          <label>Time Worked (min)</label>
          <input class="input" type="number" min="0" step="5" name="workedMin" value="${editTask?.workedMin ?? 0}" />
        </div>
        <div class="field">
          <label>Priority</label>
          <select class="input" name="priority">
            <option value="low" ${editTask?.priority === 'low' ? 'selected' : ''}>Low 🌷</option>
            <option value="medium" ${!editTask || editTask?.priority === 'medium' ? 'selected' : ''}>Medium 🌸</option>
            <option value="high" ${editTask?.priority === 'high' ? 'selected' : ''}>High 🔥</option>
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Status</label>
          <select class="input" name="status">
            <option value="todo" ${!editTask || editTask?.status === 'todo' ? 'selected' : ''}>To Do</option>
            <option value="in_progress" ${editTask?.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
            <option value="done" ${editTask?.status === 'done' ? 'selected' : ''}>Done</option>
          </select>
        </div>
        <div class="field">
          <label>Due Date (optional)</label>
          <input class="input" type="date" name="dueDate" value="${editTask?.dueDate || ''}" />
        </div>
      </div>
      <div class="field">
        <label>Notes</label>
        <textarea class="input" name="notes" placeholder="Extra details or sub-steps...">${escapeHtml(editTask?.notes || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Task' : 'Add Task'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#task-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get('title').trim(),
        estimatedMin: Number(fd.get('estimatedMin')) || 0,
        workedMin: Number(fd.get('workedMin')) || 0,
        priority: fd.get('priority'),
        status: fd.get('status'),
        dueDate: fd.get('dueDate') || '',
        notes: fd.get('notes').trim(),
      };
      if (!payload.title) return;
      store.commit(s => {
        const p = s.projects.find(x => x.id === project.id);
        if (!p) return;
        if (isEdit) {
          const t = p.tasks.find(x => x.id === editTask.id);
          if (t) Object.assign(t, payload);
        } else {
          p.tasks.unshift({ id: uid('task'), ...payload });
        }
      });
      ctx.toast(isEdit ? 'Task updated ✨' : 'Task added 🌸');
      ctx.closeModal();
    });
  });
}

function renderTodosTab(el, project, ctx) {
  const priorityPill = (p) => p === 'high' ? 'pill-red' : p === 'medium' ? 'pill-peach' : 'pill-mint';
  el.innerHTML = `
    <div class="bubble-card">
      <div class="card-header">
        <h3>✅ Project To-Do List</h3>
        <button class="btn-primary btn-sm" id="add-task-btn">${ICONS.plus} Add Task</button>
      </div>

      ${project.tasks.length === 0 ? `
        <div class="empty-state">
          <div class="empty-emoji">🎀</div>
          <div>No tasks in ${escapeHtml(project.name)} yet!</div>
        </div>
      ` : `
        <div class="task-list">
          ${project.tasks.map(t => {
            const done = t.status === 'done';
            return `
              <div class="task-row ${done ? 'done' : ''}">
                <button class="bubble-check ${done ? 'checked' : ''}" data-toggle-task="${t.id}">${ICONS.check}</button>
                <div class="task-body">
                  <div class="task-title">${escapeHtml(t.title)}</div>
                  ${t.notes ? `<div style="font-size:0.82rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(t.notes)}</div>` : ''}
                  <div class="task-meta">
                    <span class="pill ${priorityPill(t.priority)}">${t.priority}</span>
                    <span class="pill pill-lilac">Est: ${formatMinutes(t.estimatedMin)}</span>
                    <span class="pill pill-sky">Worked: ${formatMinutes(t.workedMin)}</span>
                    ${t.dueDate ? `<span class="pill pill-butter">Due ${t.dueDate}</span>` : ''}
                  </div>
                </div>
                <div class="task-actions">
                  ${!done ? `<button class="btn-soft btn-xs" title="Add to Today's Planner" data-plan-today="${t.id}">+ Today</button>` : ''}
                  <button class="icon-btn" title="Start Work Clock" data-timer-task="${t.id}">${ICONS.play}</button>
                  <button class="icon-btn" title="Edit Task" data-edit-task="${t.id}">${ICONS.edit}</button>
                  <button class="icon-btn danger" title="Delete Task" data-del-task="${t.id}">${ICONS.trash}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  el.querySelector('#add-task-btn').addEventListener('click', () => openTaskModal(project, ctx));

  el.querySelectorAll('[data-toggle-task]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const tid = btn.dataset.toggleTask;
      let becameDone = false;
      store.commit(s => {
        const t = store.getTask(project.id, tid);
        if (!t) return;
        t.status = t.status === 'done' ? 'todo' : 'done';
        becameDone = t.status === 'done';
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });

  el.querySelectorAll('[data-plan-today]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.planToday;
      const today = todayISO();
      let already = false;
      store.commit(s => {
        if (!s.plannerByDate[today]) s.plannerByDate[today] = { focus: '', items: [] };
        if (s.plannerByDate[today].items.some(i => i.taskId === tid)) {
          already = true;
          return;
        }
        s.plannerByDate[today].items.push({ id: uid('pl'), projectId: project.id, taskId: tid, timeBlock: 'morning' });
      });
      ctx.toast(already ? 'Already in Today’s Planner 🌸' : 'Added to Today’s Planner! 📅');
    });
  });

  el.querySelectorAll('[data-timer-task]').forEach(btn => {
    btn.addEventListener('click', () => ctx.startTimerForTask(project.id, btn.dataset.timerTask));
  });

  el.querySelectorAll('[data-edit-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = project.tasks.find(x => x.id === btn.dataset.editTask);
      if (t) openTaskModal(project, ctx, t);
    });
  });

  el.querySelectorAll('[data-del-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.delTask;
      store.commit(s => {
        const p = s.projects.find(x => x.id === project.id);
        if (p) p.tasks = p.tasks.filter(x => x.id !== tid);
      });
      ctx.toast('Task removed');
    });
  });
}

/* ---------------- DEADLINES TAB ---------------- */
function openDeadlineModal(project, ctx, editDl = null) {
  const isEdit = Boolean(editDl);
  ctx.openModal(isEdit ? 'Edit Deadline ✨' : `Add Deadline to ${project.name} 🚩`, `
    <form id="dl-form" class="form-grid">
      <div class="field">
        <label>Milestone / Deadline Title</label>
        <input class="input" name="title" required placeholder="e.g., Submit Draft, Final Presentation" value="${escapeHtml(editDl?.title || '')}" />
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Due Date</label>
          <input class="input" type="date" name="dueDate" required value="${editDl?.dueDate || todayISO()}" />
        </div>
        <div class="field">
          <label>Priority</label>
          <select class="input" name="priority">
            <option value="low" ${editDl?.priority === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${!editDl || editDl?.priority === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${editDl?.priority === 'high' ? 'selected' : ''}>High</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label>Notes</label>
        <textarea class="input" name="notes" placeholder="Submission portal, requirements...">${escapeHtml(editDl?.notes || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Deadline' : 'Add Deadline'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#dl-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get('title').trim(),
        dueDate: fd.get('dueDate'),
        priority: fd.get('priority'),
        notes: fd.get('notes').trim(),
      };
      store.commit(s => {
        const p = s.projects.find(x => x.id === project.id);
        if (!p) return;
        if (isEdit) {
          const d = p.deadlines.find(x => x.id === editDl.id);
          if (d) Object.assign(d, payload);
        } else {
          p.deadlines.push({ id: uid('dl'), done: false, ...payload });
        }
      });
      ctx.toast(isEdit ? 'Deadline updated ✨' : 'Deadline added 🚩');
      ctx.closeModal();
    });
  });
}

function renderDeadlinesTab(el, project, ctx) {
  const sorted = [...project.deadlines].sort((a, b) => (a.done - b.done) || (a.dueDate || '').localeCompare(b.dueDate || ''));
  el.innerHTML = `
    <div class="bubble-card">
      <div class="card-header">
        <h3>🚩 Project Deadlines</h3>
        <button class="btn-primary btn-sm" id="add-dl-btn">${ICONS.plus} Add Deadline</button>
      </div>
      ${sorted.length === 0 ? `
        <div class="empty-state"><div class="empty-emoji">📅</div><div>No deadlines set for ${escapeHtml(project.name)}.</div></div>
      ` : `
        <div class="task-list">
          ${sorted.map(d => {
            const days = daysUntil(d.dueDate);
            const pillCls = d.done ? 'pill-mint' : days < 0 ? 'pill-red' : days <= 3 ? 'pill-peach' : 'pill-sky';
            const label = d.done ? 'Completed ✓' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due Today!' : `${days} days left`;
            return `
              <div class="task-row ${d.done ? 'done' : ''}">
                <button class="bubble-check ${d.done ? 'checked' : ''}" data-toggle-dl="${d.id}">${ICONS.check}</button>
                <div class="task-body">
                  <div class="task-title">${escapeHtml(d.title)}</div>
                  ${d.notes ? `<div style="font-size:0.83rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(d.notes)}</div>` : ''}
                  <div class="task-meta">
                    <span class="pill ${pillCls}">${label}</span>
                    <span class="pill pill-gray">📆 ${d.dueDate}</span>
                    <span class="pill pill-pink">${d.priority}</span>
                  </div>
                </div>
                <div class="task-actions">
                  <button class="icon-btn" data-edit-dl="${d.id}">${ICONS.edit}</button>
                  <button class="icon-btn danger" data-del-dl="${d.id}">${ICONS.trash}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  el.querySelector('#add-dl-btn').addEventListener('click', () => openDeadlineModal(project, ctx));
  el.querySelectorAll('[data-toggle-dl]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = btn.dataset.toggleDl;
      let becameDone = false;
      store.commit(s => {
        const d = store.getProject(project.id)?.deadlines.find(x => x.id === id);
        if (d) { d.done = !d.done; becameDone = d.done; }
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });
  el.querySelectorAll('[data-edit-dl]').forEach(btn => {
    btn.addEventListener('click', () => {
      const d = project.deadlines.find(x => x.id === btn.dataset.editDl);
      if (d) openDeadlineModal(project, ctx, d);
    });
  });
  el.querySelectorAll('[data-del-dl]').forEach(btn => {
    btn.addEventListener('click', () => {
      store.commit(s => {
        const p = store.getProject(project.id);
        if (p) p.deadlines = p.deadlines.filter(x => x.id !== btn.dataset.delDl);
      });
    });
  });
}

/* ---------------- MEETINGS & PREPS TAB ---------------- */
function openMeetingModal(project, ctx, editMtg = null) {
  const isEdit = Boolean(editMtg);
  const prepsText = (editMtg?.preps || []).map(p => p.text).join('\n');
  const actionsText = (editMtg?.actionItems || []).join('\n');

  ctx.openModal(isEdit ? 'Edit Meeting ✨' : `New Meeting Log & Prep 🗣️`, `
    <form id="mtg-form" class="form-grid">
      <div class="field">
        <label>Meeting Title</label>
        <input class="input" name="title" required placeholder="e.g., Advisor Sync, Sprint Standup" value="${escapeHtml(editMtg?.title || '')}" />
      </div>
      <div class="form-row-3">
        <div class="field">
          <label>Date</label>
          <input class="input" type="date" name="date" required value="${editMtg?.date || todayISO()}" />
        </div>
        <div class="field">
          <label>Time</label>
          <input class="input" type="time" name="time" value="${editMtg?.time || '10:00'}" />
        </div>
        <div class="field">
          <label>Attendees</label>
          <input class="input" name="attendees" placeholder="Names / Team" value="${escapeHtml(editMtg?.attendees || '')}" />
        </div>
      </div>
      <div class="field">
        <label>Preparation Checklist (one item per line)</label>
        <textarea class="input" name="preps" placeholder="Prepare slides&#10;Review PR #12&#10;Write down 3 questions">${escapeHtml(prepsText)}</textarea>
      </div>
      <div class="field">
        <label>Meeting Notes / Discussion Log</label>
        <textarea class="input" name="notes" placeholder="Key takeaways, feedback, decisions...">${escapeHtml(editMtg?.notes || '')}</textarea>
      </div>
      <div class="field">
        <label>Action Items (one per line — can convert to To-Do later!)</label>
        <textarea class="input" name="actions" placeholder="Send follow-up email&#10;Update methodology diagram">${escapeHtml(actionsText)}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Meeting' : 'Save Meeting'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#mtg-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const oldPrepMap = new Map((editMtg?.preps || []).map(p => [p.text, p.done]));
      const preps = fd.get('preps').split('\n').map(s => s.trim()).filter(Boolean)
        .map(text => ({ id: uid('pr'), text, done: Boolean(oldPrepMap.get(text)) }));
      const actionItems = fd.get('actions').split('\n').map(s => s.trim()).filter(Boolean);
      const payload = {
        title: fd.get('title').trim(),
        date: fd.get('date'),
        time: fd.get('time'),
        attendees: fd.get('attendees').trim(),
        preps,
        notes: fd.get('notes').trim(),
        actionItems,
      };
      store.commit(s => {
        const p = store.getProject(project.id);
        if (!p) return;
        if (isEdit) {
          const m = p.meetings.find(x => x.id === editMtg.id);
          if (m) Object.assign(m, payload);
        } else {
          p.meetings.unshift({ id: uid('mtg'), ...payload });
        }
      });
      ctx.toast('Meeting saved ✨');
      ctx.closeModal();
    });
  });
}

function renderMeetingsTab(el, project, ctx) {
  const meetings = [...project.meetings].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
      <h3 style="margin:0; font-family:var(--font-display);">🗣️ Meeting Logs & Preparations</h3>
      <button class="btn-primary btn-sm" id="add-mtg-btn">${ICONS.plus} New Meeting</button>
    </div>
    ${meetings.length === 0 ? `
      <div class="bubble-card empty-state"><div class="empty-emoji">💬</div><div>No meetings logged for ${escapeHtml(project.name)} yet.</div></div>
    ` : meetings.map(m => `
      <div class="meeting-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
          <div>
            <div style="font-family:var(--font-display); font-size:1.15rem; font-weight:700;">${escapeHtml(m.title)}</div>
            <div class="task-meta">
              <span class="pill pill-pink">📆 ${m.date}${m.time ? ` · ${m.time}` : ''}</span>
              ${m.attendees ? `<span class="pill pill-lilac">👥 ${escapeHtml(m.attendees)}</span>` : ''}
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="icon-btn" data-edit-mtg="${m.id}">${ICONS.edit}</button>
            <button class="icon-btn danger" data-del-mtg="${m.id}">${ICONS.trash}</button>
          </div>
        </div>

        ${(m.preps || []).length > 0 ? `
          <div style="margin-top:10px;">
            <div style="font-size:0.78rem; font-weight:800; color:var(--pink-dark); letter-spacing:0.04em;">PREPARATION CHECKLIST</div>
            <div class="prep-list">
              ${m.preps.map(pr => `
                <div class="prep-item">
                  <button class="bubble-check ${pr.done ? 'checked' : ''}" style="width:20px; height:20px;" data-toggle-prep="${m.id}::${pr.id}">${ICONS.check}</button>
                  <span style="${pr.done ? 'text-decoration:line-through; color:var(--text-soft);' : ''}">${escapeHtml(pr.text)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${m.notes ? `
          <div style="margin-top:12px;">
            <div style="font-size:0.78rem; font-weight:800; color:var(--text-muted); letter-spacing:0.04em;">MEETING NOTES</div>
            <div style="margin-top:4px; white-space:pre-wrap; font-size:0.9rem; color:var(--text-main); background:var(--surface-soft); padding:10px 14px; border-radius:14px;">${escapeHtml(m.notes)}</div>
          </div>
        ` : ''}

        ${(m.actionItems || []).length > 0 ? `
          <div style="margin-top:12px;">
            <div style="font-size:0.78rem; font-weight:800; color:var(--text-muted); letter-spacing:0.04em; margin-bottom:6px;">ACTION ITEMS</div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${m.actionItems.map((act, idx) => `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:var(--surface-soft); padding:7px 12px; border-radius:9px; font-size:0.86rem; font-weight:700;">
                  <span>⚡ ${escapeHtml(act)}</span>
                  <button class="btn-soft btn-xs" data-act-to-todo="${m.id}::${idx}">+ Send to To-Do</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `).join('')}
  `;

  el.querySelector('#add-mtg-btn').addEventListener('click', () => openMeetingModal(project, ctx));
  el.querySelectorAll('[data-edit-mtg]').forEach(b => {
    b.addEventListener('click', () => {
      const m = project.meetings.find(x => x.id === b.dataset.editMtg);
      if (m) openMeetingModal(project, ctx, m);
    });
  });
  el.querySelectorAll('[data-del-mtg]').forEach(b => {
    b.addEventListener('click', () => {
      store.commit(s => {
        const p = store.getProject(project.id);
        if (p) p.meetings = p.meetings.filter(x => x.id !== b.dataset.delMtg);
      });
    });
  });
  el.querySelectorAll('[data-toggle-prep]').forEach(b => {
    b.addEventListener('click', () => {
      const [mid, pid] = b.dataset.togglePrep.split('::');
      store.commit(s => {
        const m = store.getProject(project.id)?.meetings.find(x => x.id === mid);
        const pr = m?.preps.find(x => x.id === pid);
        if (pr) pr.done = !pr.done;
      });
    });
  });
  el.querySelectorAll('[data-act-to-todo]').forEach(b => {
    b.addEventListener('click', () => {
      const [mid, idx] = b.dataset.actToTodo.split('::');
      const m = project.meetings.find(x => x.id === mid);
      const text = m?.actionItems?.[Number(idx)];
      if (!text) return;
      store.commit(s => {
        store.getProject(project.id)?.tasks.unshift({
          id: uid('task'),
          title: text,
          priority: 'medium',
          status: 'todo',
          estimatedMin: 30,
          workedMin: 0,
          dueDate: '',
          notes: `From meeting: ${m.title} (${m.date})`,
        });
      });
      ctx.toast('Action item added to To-Do List! ✅');
    });
  });
}

/* ---------------- NOTES TAB ---------------- */
function openNoteModal(project, ctx, editNote = null) {
  const isEdit = Boolean(editNote);
  ctx.openModal(isEdit ? 'Edit Note 📝' : `New Note in ${project.name} 🌸`, `
    <form id="note-form" class="form-grid">
      <div class="field">
        <label>Title</label>
        <input class="input" name="title" required placeholder="Note title..." value="${escapeHtml(editNote?.title || '')}" />
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Topic</label>
          <input class="input" name="topic" placeholder="e.g., Methodology, Architecture, Tips" value="${escapeHtml(editNote?.topic || '')}" />
        </div>
        <div class="field">
          <label>Tags (comma-separated)</label>
          <input class="input" name="tags" placeholder="e.g., ideas, important, reading" value="${escapeHtml((editNote?.tags || []).join(', '))}" />
        </div>
      </div>
      <div class="field">
        <label>Note Content</label>
        <textarea class="input" name="content" style="min-height:170px;" required placeholder="Write your thoughts, summaries, snippets...">${escapeHtml(editNote?.content || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Note' : 'Create Note'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const tags = fd.get('tags').split(',').map(t => t.trim()).filter(Boolean);
      const payload = {
        title: fd.get('title').trim(),
        topic: fd.get('topic').trim() || 'General',
        tags,
        content: fd.get('content').trim(),
        updatedAt: new Date().toISOString(),
      };
      store.commit(s => {
        const p = store.getProject(project.id);
        if (!p) return;
        if (isEdit) {
          const n = p.notes.find(x => x.id === editNote.id);
          if (n) Object.assign(n, payload);
        } else {
          p.notes.unshift({ id: uid('note'), ...payload });
        }
      });
      ctx.toast('Note saved 📝');
      ctx.closeModal();
    });
  });
}

function renderNotesTab(el, project, ctx) {
  const allTags = [...new Set(project.notes.flatMap(n => n.tags || []))];
  const q = noteSearchQuery.toLowerCase();
  const filtered = project.notes.filter(n => {
    const matchesTag = !noteTagFilter || (n.tags || []).includes(noteTagFilter);
    const matchesQ = !q ||
      n.title.toLowerCase().includes(q) ||
      (n.topic || '').toLowerCase().includes(q) ||
      (n.content || '').toLowerCase().includes(q) ||
      (n.tags || []).some(t => t.toLowerCase().includes(q));
    return matchesTag && matchesQ;
  });

  const tagPills = ['pill-pink', 'pill-lilac', 'pill-sky', 'pill-mint', 'pill-peach', 'pill-butter'];

  el.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px;">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; flex:1;">
        <input class="input" id="note-filter-input" style="max-width:260px;" placeholder="Filter notes by title, topic, tag..." value="${escapeHtml(noteSearchQuery)}" />
        ${allTags.length > 0 ? `
          <button class="pill ${!noteTagFilter ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-tag-filter="">All Tags</button>
          ${allTags.map((t, i) => `
            <button class="pill ${noteTagFilter === t ? 'pill-pink' : tagPills[i % tagPills.length]}" style="border:none; cursor:pointer;" data-tag-filter="${escapeHtml(t)}">#${escapeHtml(t)}</button>
          `).join('')}
        ` : ''}
      </div>
      <button class="btn-primary btn-sm" id="add-note-btn">${ICONS.plus} New Note</button>
    </div>

    ${filtered.length === 0 ? `
      <div class="bubble-card empty-state"><div class="empty-emoji">📝</div><div>No notes match yet. Jot down your ideas!</div></div>
    ` : `
      <div class="notes-grid">
        ${filtered.map(n => `
          <div class="note-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div>
                <span class="pill pill-lilac" style="margin-bottom:6px;">📌 ${escapeHtml(n.topic || 'General')}</span>
                <div style="font-family:var(--font-display); font-size:1.1rem; font-weight:700;">${escapeHtml(n.title)}</div>
              </div>
              <div style="display:flex; gap:5px;">
                <button class="icon-btn" data-edit-note="${n.id}">${ICONS.edit}</button>
                <button class="icon-btn danger" data-del-note="${n.id}">${ICONS.trash}</button>
              </div>
            </div>
            <div class="note-content">${escapeHtml(n.content)}</div>
            <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:auto; padding-top:8px; border-top:1px dashed rgba(244,152,198,0.3);">
              ${(n.tags || []).map((t, i) => `<span class="pill ${tagPills[i % tagPills.length]}">#${escapeHtml(t)}</span>`).join('')}
              <span style="margin-left:auto; font-size:0.72rem; color:var(--text-soft); font-weight:700;">${(n.updatedAt || '').slice(0, 10)}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `;

  el.querySelector('#add-note-btn').addEventListener('click', () => openNoteModal(project, ctx));
  const input = el.querySelector('#note-filter-input');
  input.addEventListener('input', () => {
    noteSearchQuery = input.value;
    renderNotesTab(el, project, ctx);
    const refocused = el.querySelector('#note-filter-input');
    if (refocused) { refocused.focus(); refocused.setSelectionRange(refocused.value.length, refocused.value.length); }
  });
  el.querySelectorAll('[data-tag-filter]').forEach(b => {
    b.addEventListener('click', () => {
      noteTagFilter = b.dataset.tagFilter;
      renderNotesTab(el, project, ctx);
    });
  });
  el.querySelectorAll('[data-edit-note]').forEach(b => {
    b.addEventListener('click', () => {
      const n = project.notes.find(x => x.id === b.dataset.editNote);
      if (n) openNoteModal(project, ctx, n);
    });
  });
  el.querySelectorAll('[data-del-note]').forEach(b => {
    b.addEventListener('click', () => {
      store.commit(s => {
        const p = store.getProject(project.id);
        if (p) p.notes = p.notes.filter(x => x.id !== b.dataset.delNote);
      });
    });
  });
}

/* ---------------- TRACKSHEET TAB ---------------- */
function openTracksheetModal(project, ctx, editRow = null) {
  const isEdit = Boolean(editRow);
  ctx.openModal(isEdit ? 'Edit Tracksheet Entry ✨' : `Log Work in ${project.name} Tracksheet 📊`, `
    <form id="track-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label>Day / Date</label>
          <input class="input" type="date" name="date" required value="${editRow?.date || todayISO()}" />
        </div>
        <div class="field">
          <label>Hours Worked</label>
          <input class="input" type="number" step="0.25" min="0" name="hoursWorked" required value="${editRow?.hoursWorked ?? 1}" />
        </div>
      </div>
      <div class="field">
        <label>Task Worked On</label>
        <input class="input" name="taskWorkedOn" list="project-tasks-datalist" required placeholder="Select or type task..." value="${escapeHtml(editRow?.taskWorkedOn || '')}" />
        <datalist id="project-tasks-datalist">
          ${project.tasks.map(t => `<option value="${escapeHtml(t.title)}"></option>`).join('')}
        </datalist>
      </div>
      <div class="field">
        <label>Notes / Summary</label>
        <textarea class="input" name="notes" placeholder="What did you accomplish or discover?">${escapeHtml(editRow?.notes || '')}</textarea>
      </div>
      <div class="field">
        <label>Reminder for Next Time</label>
        <input class="input" name="reminder" placeholder="e.g., Follow up on bug, email advisor..." value="${escapeHtml(editRow?.reminder || '')}" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Entry' : 'Add Entry'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#track-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        date: fd.get('date'),
        hoursWorked: Number(fd.get('hoursWorked')) || 0,
        taskWorkedOn: fd.get('taskWorkedOn').trim(),
        notes: fd.get('notes').trim(),
        reminder: fd.get('reminder').trim(),
      };
      store.commit(s => {
        const p = store.getProject(project.id);
        if (!p) return;
        if (isEdit) {
          const r = p.tracksheet.find(x => x.id === editRow.id);
          if (r) Object.assign(r, payload);
        } else {
          p.tracksheet.unshift({ id: uid('tr'), reminderDone: false, ...payload });
        }
      });
      ctx.toast('Tracksheet updated 📊');
      ctx.closeModal();
    });
  });
}

function renderTracksheetTab(el, project, ctx) {
  const rows = [...project.tracksheet].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const totalHrs = rows.reduce((sum, r) => sum + (Number(r.hoursWorked) || 0), 0);

  el.innerHTML = `
    <div class="bubble-card">
      <div class="card-header">
        <h3>📊 Work Tracksheet</h3>
        <div style="display:flex; gap:8px;">
          <button class="btn-soft btn-sm" id="export-csv-btn">${ICONS.download} Export CSV</button>
          <button class="btn-primary btn-sm" id="add-track-btn">${ICONS.plus} Log Entry</button>
        </div>
      </div>

      ${rows.length === 0 ? `
        <div class="empty-state"><div class="empty-emoji">📒</div><div>No tracksheet entries yet. Log manually or save from the Work Clock!</div></div>
      ` : `
        <div class="table-wrap">
          <table class="tracksheet-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Hours</th>
                <th>Task Worked On</th>
                <th>Notes</th>
                <th>Reminders</th>
                <th style="width:82px;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(r => `
                <tr>
                  <td><span class="pill pill-pink">${r.date}</span></td>
                  <td><strong>${Number(r.hoursWorked).toFixed(2)}h</strong></td>
                  <td><strong>${escapeHtml(r.taskWorkedOn)}</strong></td>
                  <td style="color:var(--text-muted);">${escapeHtml(r.notes || '—')}</td>
                  <td>
                    ${r.reminder ? `
                      <div style="display:flex; align-items:center; gap:7px;">
                        <button class="bubble-check ${r.reminderDone ? 'checked' : ''}" style="width:19px; height:19px;" data-toggle-rem="${r.id}">${ICONS.check}</button>
                        <span style="${r.reminderDone ? 'text-decoration:line-through; color:var(--text-soft);' : ''}">${escapeHtml(r.reminder)}</span>
                      </div>
                    ` : '—'}
                  </td>
                  <td>
                    <div style="display:flex; gap:5px;">
                      <button class="icon-btn" data-edit-tr="${r.id}">${ICONS.edit}</button>
                      <button class="icon-btn danger" data-del-tr="${r.id}">${ICONS.trash}</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background:var(--pink-100); font-weight:800;">
                <td>Total</td>
                <td style="color:var(--pink-700);">${totalHrs.toFixed(2)}h</td>
                <td colspan="4">${rows.length} logged session${rows.length === 1 ? '' : 's'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `}
    </div>
  `;

  el.querySelector('#add-track-btn').addEventListener('click', () => openTracksheetModal(project, ctx));

  el.querySelector('#export-csv-btn').addEventListener('click', () => {
    const csvEscape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Day', 'Hours Worked', 'Task Worked On', 'Notes', 'Reminder', 'Reminder Done'];
    const lines = [header.join(','), ...rows.map(r => [
      csvEscape(r.date),
      r.hoursWorked,
      csvEscape(r.taskWorkedOn),
      csvEscape(r.notes),
      csvEscape(r.reminder),
      r.reminderDone ? 'Yes' : 'No',
    ].join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '-')}-tracksheet.csv`;
    a.click();
    ctx.toast('Tracksheet exported as CSV 📥');
  });

  el.querySelectorAll('[data-toggle-rem]').forEach(b => {
    b.addEventListener('click', () => {
      store.commit(s => {
        const r = store.getProject(project.id)?.tracksheet.find(x => x.id === b.dataset.toggleRem);
        if (r) r.reminderDone = !r.reminderDone;
      });
    });
  });

  el.querySelectorAll('[data-edit-tr]').forEach(b => {
    b.addEventListener('click', () => {
      const r = project.tracksheet.find(x => x.id === b.dataset.editTr);
      if (r) openTracksheetModal(project, ctx, r);
    });
  });

  el.querySelectorAll('[data-del-tr]').forEach(b => {
    b.addEventListener('click', () => {
      store.commit(s => {
        const p = store.getProject(project.id);
        if (p) p.tracksheet = p.tracksheet.filter(x => x.id !== b.dataset.delTr);
      });
    });
  });
}
