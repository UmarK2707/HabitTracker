import { store, todayISO, formatMinutes, daysUntil, escapeHtml } from '../store.js';
import { ICONS, getColorMeta } from '../icons.js';

const QUOTES = [
  'Small bubbly steps every day build big dreams ✨',
  'Progress over perfection — you are doing amazing 🌸',
  'One focused block at a time, with kindness and tea 🍵',
  'Your future self is already proud of you 💖',
  'Stay soft, stay focused, keep glowing 🦋',
];

const MOODS = [
  { id: 'radiant', emoji: '🥰', label: 'Radiant' },
  { id: 'happy', emoji: '😊', label: 'Happy' },
  { id: 'calm', emoji: '😌', label: 'Calm' },
  { id: 'tired', emoji: '🥱', label: 'Tired' },
  { id: 'stressed', emoji: '🥺', label: 'Need Care' },
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function renderDashboard(container, ctx) {
  const state = store.state;
  const today = todayISO();
  const globalTotals = store.getGlobalTotals();
  const todayMood = state.moodByDate[today] || '';

  // Hours worked today from workSessions
  const todayWorkSec = state.workSessions
    .filter(s => s.date === today)
    .reduce((acc, s) => acc + (Number(s.workSec) || 0), 0);
  const todayWorkMin = Math.round(todayWorkSec / 60);

  // Habits done today
  const habitsDone = state.habits.filter(h => (h.completedDates || []).includes(today)).length;
  const habitsTotal = state.habits.length;

  // Upcoming deadlines across all projects
  const upcomingDeadlines = [];
  for (const p of state.projects) {
    for (const dl of p.deadlines || []) {
      if (!dl.done) {
        upcomingDeadlines.push({ project: p, dl, days: daysUntil(dl.dueDate) });
      }
    }
  }
  upcomingDeadlines.sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  // Today's planned items
  const todayPlan = state.plannerByDate[today] || { focus: '', items: [] };
  const plannedEntries = (todayPlan.items || [])
    .map(item => ({ item, project: store.getProject(item.projectId), task: store.getTask(item.projectId, item.taskId) }))
    .filter(e => e.project && e.task);

  const quote = QUOTES[new Date().getDate() % QUOTES.length];
  const pctWorked = globalTotals.est > 0 ? Math.min(100, Math.round((globalTotals.worked / globalTotals.est) * 100)) : 0;

  container.innerHTML = `
    <div class="hero-banner">
      <div>
        <h2>${getGreeting()}${state.settings.userName ? `, ${escapeHtml(state.settings.userName)}` : ''}! 🌸</h2>
        <p class="hero-quote">${quote}</p>
      </div>
      <div class="mood-picker" title="Daily Mood Check-in">
        <span class="mood-label">Mood:</span>
        ${MOODS.map(m => `
          <button class="mood-btn ${todayMood === m.id ? 'active' : ''}" data-mood="${m.id}" title="${m.label}">${m.emoji}</button>
        `).join('')}
      </div>
    </div>

    <div class="stats-grid">
      <div class="bubble-card stat-card hover-lift" data-nav="projects" style="cursor:pointer">
        <div class="stat-icon badge-pink">${ICONS.folder}</div>
        <div>
          <div class="stat-value">${globalTotals.doneCount}/${globalTotals.totalCount}</div>
          <div class="stat-label">Tasks Completed</div>
        </div>
      </div>

      <div class="bubble-card stat-card hover-lift" data-nav="clock" style="cursor:pointer">
        <div class="stat-icon badge-peach">${ICONS.clock}</div>
        <div>
          <div class="stat-value">${formatMinutes(todayWorkMin)}</div>
          <div class="stat-label">Worked Today</div>
        </div>
      </div>

      <div class="bubble-card stat-card hover-lift" data-nav="habits" style="cursor:pointer">
        <div class="stat-icon badge-mint">${ICONS.sparkle}</div>
        <div>
          <div class="stat-value">${habitsDone}/${habitsTotal}</div>
          <div class="stat-label">Daily Habits</div>
        </div>
      </div>

      <div class="bubble-card stat-card hover-lift" data-nav="projects" style="cursor:pointer">
        <div class="stat-icon badge-lilac">${ICONS.flag}</div>
        <div>
          <div class="stat-value">${upcomingDeadlines.length}</div>
          <div class="stat-label">Open Deadlines</div>
        </div>
      </div>
    </div>

    <div class="bubble-card" style="margin-bottom: 20px;">
      <div class="card-header">
        <h3>✨ Overall Time Estimate vs. Time Worked</h3>
        <span class="pill pill-pink">${formatMinutes(globalTotals.worked)} worked / ${formatMinutes(globalTotals.est)} estimated (${pctWorked}%)</span>
      </div>
      <div class="progress-track" style="height: 14px; margin-bottom: 14px;">
        <div class="progress-fill" style="width: ${pctWorked}%"></div>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:10px;">
        ${state.projects.map(p => {
          const t = store.getProjectTotals(p);
          const cm = getColorMeta(p.color);
          return `
            <button class="project-chip" data-open-project="${p.id}">
              <span>${p.emoji}</span>
              <span>${escapeHtml(p.name)}</span>
              <span class="pill ${cm.pill}">${formatMinutes(t.worked)} / ${formatMinutes(t.est)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Today's Planned Tasks -->
      <div class="bubble-card">
        <div class="card-header">
          <h3>📅 Today's Plan</h3>
          <button class="btn-soft btn-xs" data-nav="planner">Open Planner →</button>
        </div>
        ${todayPlan.focus ? `<div class="pill pill-lilac" style="margin-bottom:12px; white-space:normal;">💫 Focus: ${escapeHtml(todayPlan.focus)}</div>` : ''}
        ${plannedEntries.length === 0 ? `
          <div class="empty-state">
            <div class="empty-emoji">🌷</div>
            <div>No tasks planned for today yet!</div>
            <button class="btn-primary btn-sm" style="margin-top:12px" data-nav="planner">Pick tasks from Projects</button>
          </div>
        ` : `
          <div class="task-list">
            ${plannedEntries.map(({ project, task }) => {
              const cm = getColorMeta(project.color);
              const done = task.status === 'done';
              return `
                <div class="task-row ${done ? 'done' : ''}">
                  <button class="bubble-check ${done ? 'checked' : ''}" data-dash-toggle="${project.id}::${task.id}">
                    ${ICONS.check}
                  </button>
                  <div class="task-body">
                    <div class="task-title">${escapeHtml(task.title)}</div>
                    <div class="task-meta">
                      <span class="pill ${cm.pill}">${project.emoji} ${escapeHtml(project.name)}</span>
                      <span class="pill pill-gray">⏱ ${formatMinutes(task.workedMin)} / ${formatMinutes(task.estimatedMin)}</span>
                    </div>
                  </div>
                  <button class="icon-btn" title="Start Work Clock on this task" data-dash-start-timer="${project.id}::${task.id}">
                    ${ICONS.play}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Right Column: Upcoming Deadlines & Quick Habits -->
      <div style="display:flex; flex-direction:column; gap:20px;">
        <div class="bubble-card">
          <div class="card-header">
            <h3>🎀 Upcoming Deadlines</h3>
          </div>
          ${upcomingDeadlines.length === 0 ? `
            <div class="empty-state" style="padding:20px;">No open deadlines — smooth sailing! ☁️</div>
          ` : `
            <div class="task-list">
              ${upcomingDeadlines.slice(0, 5).map(({ project, dl, days }) => {
                const cm = getColorMeta(project.color);
                const badgeClass = days < 0 ? 'pill-red' : days <= 2 ? 'pill-peach' : 'pill-sky';
                const dayLabel = days === null ? 'No date' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today!' : `In ${days}d`;
                return `
                  <div class="task-row" style="cursor:pointer" data-open-project-tab="${project.id}::deadlines">
                    <div class="task-body">
                      <div class="task-title">${escapeHtml(dl.title)}</div>
                      <div class="task-meta">
                        <span class="pill ${cm.pill}">${project.emoji} ${escapeHtml(project.name)}</span>
                        <span class="pill ${badgeClass}">${dayLabel} (${dl.dueDate})</span>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="bubble-card">
          <div class="card-header">
            <h3>🌿 Today's Routine</h3>
            <button class="btn-soft btn-xs" data-nav="habits">All Habits →</button>
          </div>
          <div class="task-list">
            ${state.habits.slice(0, 5).map(h => {
              const done = (h.completedDates || []).includes(today);
              return `
                <div class="task-row ${done ? 'done' : ''}" style="padding:9px 12px;">
                  <button class="bubble-check ${done ? 'checked' : ''}" data-dash-habit="${h.id}">${ICONS.check}</button>
                  <span style="font-size:1.15rem">${h.emoji}</span>
                  <div class="task-body">
                    <div class="task-title" style="font-size:0.9rem">${escapeHtml(h.name)}</div>
                  </div>
                  <span class="pill pill-gray">${h.period}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  // Mood click
  container.querySelectorAll('[data-mood]').forEach(btn => {
    btn.addEventListener('click', () => {
      const moodId = btn.dataset.mood;
      store.commit(s => { s.moodByDate[today] = moodId; });
      ctx.toast('Mood logged for today 💖');
    });
  });

  // Quick nav cards
  container.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => ctx.navigate(el.dataset.nav));
  });

  // Open specific project
  container.querySelectorAll('[data-open-project]').forEach(el => {
    el.addEventListener('click', () => ctx.openProject(el.dataset.openProject, 'todos'));
  });

  container.querySelectorAll('[data-open-project-tab]').forEach(el => {
    el.addEventListener('click', () => {
      const [pid, tab] = el.dataset.openProjectTab.split('::');
      ctx.openProject(pid, tab);
    });
  });

  // Toggle planned task
  container.querySelectorAll('[data-dash-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const [pid, tid] = btn.dataset.dashToggle.split('::');
      let becameDone = false;
      store.commit(s => {
        const t = store.getTask(pid, tid);
        if (!t) return;
        t.status = t.status === 'done' ? 'todo' : 'done';
        becameDone = t.status === 'done';
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });

  // Start timer on task
  container.querySelectorAll('[data-dash-start-timer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [pid, tid] = btn.dataset.dashStartTimer.split('::');
      ctx.startTimerForTask(pid, tid);
    });
  });

  // Toggle habit
  container.querySelectorAll('[data-dash-habit]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const hid = btn.dataset.dashHabit;
      let becameDone = false;
      store.commit(s => {
        const h = s.habits.find(x => x.id === hid);
        if (!h) return;
        h.completedDates = h.completedDates || [];
        const idx = h.completedDates.indexOf(today);
        if (idx >= 0) h.completedDates.splice(idx, 1);
        else { h.completedDates.push(today); becameDone = true; }
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });
}
