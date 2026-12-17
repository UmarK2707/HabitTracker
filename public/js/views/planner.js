import { store, uid, todayISO, addDaysISO, getWeekDates, formatMinutes, escapeHtml } from '../store.js';
import { ICONS, getColorMeta } from '../icons.js';

let plannerMode = 'daily'; // 'daily' | 'weekly'
let selectedDate = todayISO();
let weekOffset = 0;
let filterProjectId = 'all';

function ensureDayPlan(state, dateIso) {
  if (!state.plannerByDate[dateIso]) {
    state.plannerByDate[dateIso] = { focus: '', items: [] };
  }
  return state.plannerByDate[dateIso];
}

export function renderPlanner(container, ctx) {
  container.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-icon-bubble badge-sky">${ICONS.calendar}</div>
        <div>
          <h2>Daily & Weekly Planner</h2>
          <p class="page-subtitle">Pick remaining tasks from your projects and plan your day or week ✨</p>
        </div>
      </div>

      <div class="project-tabs" style="margin-bottom:0;">
        <button class="tab-btn ${plannerMode === 'daily' ? 'active' : ''}" data-pmode="daily">🌸 Daily Plan</button>
        <button class="tab-btn ${plannerMode === 'weekly' ? 'active' : ''}" data-pmode="weekly">🗓️ Weekly Overview</button>
      </div>
    </div>

    <div id="planner-body"></div>
  `;

  container.querySelectorAll('[data-pmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      plannerMode = btn.dataset.pmode;
      renderPlanner(container, ctx);
    });
  });

  const body = container.querySelector('#planner-body');
  if (plannerMode === 'daily') renderDailyView(body, ctx);
  else renderWeeklyView(body, ctx);
}

function renderDailyView(el, ctx) {
  const state = store.state;
  const plan = state.plannerByDate[selectedDate] || { focus: '', items: [] };
  const plannedEntries = (plan.items || [])
    .map(item => ({ item, project: store.getProject(item.projectId), task: store.getTask(item.projectId, item.taskId) }))
    .filter(e => e.project && e.task);

  const plannedTaskIds = new Set(plannedEntries.map(e => e.task.id));
  const totalEst = plannedEntries.reduce((s, e) => s + (Number(e.task.estimatedMin) || 0), 0);
  const totalWorked = plannedEntries.reduce((s, e) => s + (Number(e.task.workedMin) || 0), 0);
  const doneCount = plannedEntries.filter(e => e.task.status === 'done').length;

  const remainingAll = store.getAllRemainingTasks().filter(({ project }) =>
    filterProjectId === 'all' || project.id === filterProjectId
  );

  const blocks = [
    { id: 'morning', label: '🌅 Morning Glow', pill: 'pill-peach' },
    { id: 'afternoon', label: '☀️ Afternoon Flow', pill: 'pill-sky' },
    { id: 'evening', label: '🌙 Evening Wind-Down', pill: 'pill-lilac' },
  ];

  el.innerHTML = `
    <div class="planner-daily-layout">
      <!-- Left: Planned Day -->
      <div class="bubble-card">
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <button class="icon-btn" id="prev-day" title="Previous Day">‹</button>
            <input class="input" type="date" id="date-picker" value="${selectedDate}" style="width:auto; padding:7px 12px;" />
            <button class="icon-btn" id="next-day" title="Next Day">›</button>
            ${selectedDate !== todayISO() ? `<button class="btn-soft btn-xs" id="go-today">Today</button>` : `<span class="pill pill-pink">Today ✨</span>`}
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <span class="pill pill-lilac">Est: ${formatMinutes(totalEst)}</span>
            <span class="pill pill-mint">${doneCount}/${plannedEntries.length} Done</span>
          </div>
        </div>

        <div class="field" style="margin-bottom:18px;">
          <label>💫 Daily Intention / Top Focus</label>
          <input class="input" id="daily-focus-input" placeholder="What would make today feel wonderful?" value="${escapeHtml(plan.focus || '')}" />
        </div>

        ${plannedEntries.length === 0 ? `
          <div class="empty-state">
            <div class="empty-emoji">🌸</div>
            <div>Your plan for ${selectedDate} is open!</div>
            <div style="font-size:0.86rem; margin-top:4px;">Pick tasks from the Remaining Project Tasks panel on the right →</div>
          </div>
        ` : blocks.map(blk => {
          const items = plannedEntries.filter(e => (e.item.timeBlock || 'morning') === blk.id);
          return `
            <div class="timeblock-section">
              <h4 class="timeblock-title">${blk.label} <span class="pill ${blk.pill}">${items.length}</span></h4>
              ${items.length === 0 ? `<div style="font-size:0.82rem; color:var(--text-soft); padding:6px 10px;">Nothing scheduled here yet</div>` : `
                <div class="task-list">
                  ${items.map(({ item, project, task }) => {
                    const cm = getColorMeta(project.color);
                    const done = task.status === 'done';
                    return `
                      <div class="task-row ${done ? 'done' : ''}">
                        <button class="bubble-check ${done ? 'checked' : ''}" data-plan-toggle="${project.id}::${task.id}">${ICONS.check}</button>
                        <div class="task-body">
                          <div class="task-title">${escapeHtml(task.title)}</div>
                          <div class="task-meta">
                            <span class="pill ${cm.pill}">${project.emoji} ${escapeHtml(project.name)}</span>
                            <span class="pill pill-gray">⏱ ${formatMinutes(task.workedMin)} / ${formatMinutes(task.estimatedMin)}</span>
                          </div>
                        </div>
                        <div class="task-actions">
                          <select class="input" style="width:auto; padding:5px 8px; font-size:0.76rem; border-radius:12px;" data-move-block="${item.id}" title="Time block">
                            <option value="morning" ${item.timeBlock === 'morning' ? 'selected' : ''}>Morning</option>
                            <option value="afternoon" ${item.timeBlock === 'afternoon' ? 'selected' : ''}>Afternoon</option>
                            <option value="evening" ${item.timeBlock === 'evening' ? 'selected' : ''}>Evening</option>
                          </select>
                          <button class="icon-btn" title="Start Work Clock" data-plan-timer="${project.id}::${task.id}">${ICONS.play}</button>
                          <button class="icon-btn danger" title="Remove from this day" data-remove-plan="${item.id}">×</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>

      <!-- Right: Remaining Tasks from Projects -->
      <div class="bubble-card">
        <div class="card-header">
          <h3>🎀 Remaining Project Tasks</h3>
          <span class="pill pill-pink">${remainingAll.length}</span>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:14px;">
          <button class="pill ${filterProjectId === 'all' ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-filter-proj="all">All Projects</button>
          ${state.projects.map(p => `
            <button class="pill ${filterProjectId === p.id ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-filter-proj="${p.id}">${p.emoji} ${escapeHtml(p.name)}</button>
          `).join('')}
        </div>

        ${remainingAll.length === 0 ? `
          <div class="empty-state" style="padding:24px;">
            <div class="empty-emoji">🎉</div>
            <div>All tasks completed! You're unstoppable!</div>
          </div>
        ` : `
          <div class="task-list" style="max-height:540px; overflow-y:auto; padding-right:4px;">
            ${remainingAll.map(({ project, task }) => {
              const cm = getColorMeta(project.color);
              const inPlan = plannedTaskIds.has(task.id);
              return `
                <div class="task-row" style="padding:11px 13px;">
                  <div class="task-body">
                    <div class="task-title" style="font-size:0.9rem;">${escapeHtml(task.title)}</div>
                    <div class="task-meta">
                      <span class="pill ${cm.pill}">${project.emoji} ${escapeHtml(project.name)}</span>
                      <span class="pill pill-lilac">${formatMinutes(task.estimatedMin)}</span>
                    </div>
                  </div>
                  ${inPlan ? `
                    <span class="pill pill-mint">Planned ✓</span>
                  ` : `
                    <button class="btn-primary btn-xs" data-add-to-day="${project.id}::${task.id}">+ Plan</button>
                  `}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  // Date navigation
  el.querySelector('#prev-day').addEventListener('click', () => {
    selectedDate = addDaysISO(selectedDate, -1);
    renderDailyView(el, ctx);
  });
  el.querySelector('#next-day').addEventListener('click', () => {
    selectedDate = addDaysISO(selectedDate, 1);
    renderDailyView(el, ctx);
  });
  el.querySelector('#date-picker').addEventListener('change', (e) => {
    if (e.target.value) {
      selectedDate = e.target.value;
      renderDailyView(el, ctx);
    }
  });
  el.querySelector('#go-today')?.addEventListener('click', () => {
    selectedDate = todayISO();
    renderDailyView(el, ctx);
  });

  // Focus text (debounced via store)
  const focusInput = el.querySelector('#daily-focus-input');
  focusInput.addEventListener('change', () => {
    store.commit(s => {
      ensureDayPlan(s, selectedDate).focus = focusInput.value.trim();
    }, { silent: true });
    ctx.toast('Daily focus saved 💫');
  });

  // Filter project chips
  el.querySelectorAll('[data-filter-proj]').forEach(btn => {
    btn.addEventListener('click', () => {
      filterProjectId = btn.dataset.filterProj;
      renderDailyView(el, ctx);
    });
  });

  // Add task to selected day
  el.querySelectorAll('[data-add-to-day]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [pid, tid] = btn.dataset.addToDay.split('::');
      store.commit(s => {
        const dayPlan = ensureDayPlan(s, selectedDate);
        if (!dayPlan.items.some(i => i.taskId === tid)) {
          dayPlan.items.push({ id: uid('pl'), projectId: pid, taskId: tid, timeBlock: 'morning' });
        }
      });
      ctx.toast(`Added to ${selectedDate} 🌸`);
    });
  });

  // Remove from day
  el.querySelectorAll('[data-remove-plan]').forEach(btn => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.removePlan;
      store.commit(s => {
        const dayPlan = ensureDayPlan(s, selectedDate);
        dayPlan.items = dayPlan.items.filter(i => i.id !== itemId);
      });
    });
  });

  // Move time block
  el.querySelectorAll('[data-move-block]').forEach(sel => {
    sel.addEventListener('change', () => {
      const itemId = sel.dataset.moveBlock;
      store.commit(s => {
        const dayPlan = ensureDayPlan(s, selectedDate);
        const it = dayPlan.items.find(i => i.id === itemId);
        if (it) it.timeBlock = sel.value;
      });
    });
  });

  // Toggle task done
  el.querySelectorAll('[data-plan-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const [pid, tid] = btn.dataset.planToggle.split('::');
      let becameDone = false;
      store.commit(s => {
        const t = store.getTask(pid, tid);
        if (t) {
          t.status = t.status === 'done' ? 'todo' : 'done';
          becameDone = t.status === 'done';
        }
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });

  // Start timer
  el.querySelectorAll('[data-plan-timer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [pid, tid] = btn.dataset.planTimer.split('::');
      ctx.startTimerForTask(pid, tid);
    });
  });
}

function renderWeeklyView(el, ctx) {
  const days = getWeekDates(weekOffset);
  const today = todayISO();
  const state = store.state;

  const weekLabel = `${days[0].monthShort} ${days[0].num} – ${days[6].monthShort} ${days[6].num}`;

  el.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div style="display:flex; align-items:center; gap:8px;">
        <button class="icon-btn" id="prev-week">‹</button>
        <span class="pill pill-pink" style="font-size:0.9rem; padding:7px 16px;">🗓️ ${weekLabel}</span>
        <button class="icon-btn" id="next-week">›</button>
        ${weekOffset !== 0 ? `<button class="btn-soft btn-xs" id="this-week">This Week</button>` : ''}
      </div>
      <span style="font-size:0.84rem; font-weight:700; color:var(--text-muted);">Click "+ Add" on any day to schedule a project task ✨</span>
    </div>

    <div class="weekly-grid">
      ${days.map(d => {
        const isToday = d.iso === today;
        const plan = state.plannerByDate[d.iso] || { items: [] };
        const entries = (plan.items || [])
          .map(item => ({ item, project: store.getProject(item.projectId), task: store.getTask(item.projectId, item.taskId) }))
          .filter(e => e.project && e.task);

        // Deadlines & meetings on this day
        const dayDeadlines = [];
        const dayMeetings = [];
        for (const p of state.projects) {
          for (const dl of p.deadlines || []) {
            if (dl.dueDate === d.iso && !dl.done) dayDeadlines.push({ project: p, dl });
          }
          for (const m of p.meetings || []) {
            if (m.date === d.iso) dayMeetings.push({ project: p, m });
          }
        }

        const estTotal = entries.reduce((sum, e) => sum + (Number(e.task.estimatedMin) || 0), 0);

        return `
          <div class="week-day-col ${isToday ? 'is-today' : ''}">
            <div class="week-day-header">
              <div>
                <div class="week-day-name">${d.short} ${d.num}</div>
                ${estTotal > 0 ? `<div style="font-size:0.72rem; color:var(--text-soft); font-weight:800;">⏱ ${formatMinutes(estTotal)}</div>` : ''}
              </div>
              <button class="icon-mini-btn" title="Plan task for ${d.iso}" data-week-add="${d.iso}">+</button>
            </div>

            ${dayDeadlines.map(({ project, dl }) => `
              <div class="pill pill-red" style="white-space:normal; border-radius:12px;">🚩 ${escapeHtml(dl.title)}</div>
            `).join('')}

            ${dayMeetings.map(({ project, m }) => `
              <div class="pill pill-lilac" style="white-space:normal; border-radius:12px;">🗣️ ${m.time ? m.time + ' ' : ''}${escapeHtml(m.title)}</div>
            `).join('')}

            ${entries.map(({ item, project, task }) => `
              <div class="week-task-pill ${task.status === 'done' ? 'done' : ''}">
                <div style="display:flex; justify-content:space-between; gap:4px; align-items:flex-start;">
                  <span>${project.emoji} ${escapeHtml(task.title)}</span>
                  <button style="border:none; background:none; color:var(--text-soft); cursor:pointer; font-weight:800;" data-week-del="${d.iso}::${item.id}">×</button>
                </div>
                <span style="font-size:0.72rem; color:var(--text-soft);">${formatMinutes(task.estimatedMin)}</span>
              </div>
            `).join('')}

            <button class="btn-soft btn-xs" style="margin-top:auto;" data-open-day="${d.iso}">Open Day</button>
          </div>
        `;
      }).join('')}
    </div>
  `;

  el.querySelector('#prev-week').addEventListener('click', () => { weekOffset--; renderWeeklyView(el, ctx); });
  el.querySelector('#next-week').addEventListener('click', () => { weekOffset++; renderWeeklyView(el, ctx); });
  el.querySelector('#this-week')?.addEventListener('click', () => { weekOffset = 0; renderWeeklyView(el, ctx); });

  el.querySelectorAll('[data-open-day]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDate = btn.dataset.openDay;
      plannerMode = 'daily';
      renderPlanner(el.parentElement, ctx);
    });
  });

  el.querySelectorAll('[data-week-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [iso, itemId] = btn.dataset.weekDel.split('::');
      store.commit(s => {
        const dp = ensureDayPlan(s, iso);
        dp.items = dp.items.filter(i => i.id !== itemId);
      });
    });
  });

  el.querySelectorAll('[data-week-add]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetIso = btn.dataset.weekAdd;
      const remaining = store.getAllRemainingTasks();
      ctx.openModal(`Schedule Task for ${targetIso} 🌸`, remaining.length === 0
        ? `<div class="empty-state">No remaining project tasks!</div>`
        : `
          <div class="task-list" style="max-height:380px; overflow-y:auto;">
            ${remaining.map(({ project, task }) => `
              <div class="task-row" style="padding:10px 12px;">
                <div class="task-body">
                  <div class="task-title" style="font-size:0.9rem;">${escapeHtml(task.title)}</div>
                  <div class="task-meta">
                    <span class="pill ${getColorMeta(project.color).pill}">${project.emoji} ${escapeHtml(project.name)}</span>
                    <span class="pill pill-gray">${formatMinutes(task.estimatedMin)}</span>
                  </div>
                </div>
                <button class="btn-primary btn-xs" data-pick-week-task="${project.id}::${task.id}">Add</button>
              </div>
            `).join('')}
          </div>
        `, (body) => {
          body.querySelectorAll('[data-pick-week-task]').forEach(b => {
            b.addEventListener('click', () => {
              const [pid, tid] = b.dataset.pickWeekTask.split('::');
              store.commit(s => {
                const dp = ensureDayPlan(s, targetIso);
                if (!dp.items.some(i => i.taskId === tid)) {
                  dp.items.push({ id: uid('pl'), projectId: pid, taskId: tid, timeBlock: 'morning' });
                }
              });
              ctx.toast(`Scheduled for ${targetIso} ✨`);
              ctx.closeModal();
            });
          });
        });
    });
  });
}
