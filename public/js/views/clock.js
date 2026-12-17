import { store, uid, todayISO, formatDurationSec, formatMinutes, escapeHtml } from '../store.js';
import { ICONS, getColorMeta } from '../icons.js';

let historyFilterProject = 'all';

// Gentle Web Audio chime (zero external audio files needed)
export function playGentleChime() {
  if (!store.state?.settings?.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ac = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ac.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, ac.currentTime + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.14 + 0.45);
      osc.connect(gain).connect(ac.destination);
      osc.start(ac.currentTime + i * 0.14);
      osc.stop(ac.currentTime + i * 0.14 + 0.46);
    });
  } catch {}
}

export function getLiveTimerSnapshot() {
  const t = store.state.activeTimer;
  const now = Date.now();
  let workSec = Number(t.accumulatedWorkSec) || 0;
  let breakSec = Number(t.accumulatedBreakSec) || 0;

  if (t.status === 'working' && t.segmentStartedAt) {
    workSec += Math.max(0, Math.floor((now - t.segmentStartedAt) / 1000));
  } else if (t.status === 'break' && t.breakSegmentStartedAt) {
    breakSec += Math.max(0, Math.floor((now - t.breakSegmentStartedAt) / 1000));
  }

  let displaySec = workSec;
  if (t.status === 'break') {
    displaySec = breakSec;
  } else if (t.mode === 'pomodoro') {
    const targetSec = (Number(t.focusDurationMin) || 25) * 60;
    displaySec = Math.max(0, targetSec - workSec);
  }

  return { workSec, breakSec, displaySec, status: t.status, mode: t.mode };
}

export function startWorkClockForTask(projectId, taskId, ctx) {
  const t = store.state.activeTimer;
  if (t.status === 'working' || t.status === 'break') {
    ctx.toast('A timer is already running — switched to Work Clock! ⏱️');
    ctx.navigate('clock');
    return;
  }
  store.commit(s => {
    const at = s.activeTimer;
    at.projectId = projectId;
    at.taskId = taskId;
    at.customTaskName = '';
    at.status = 'working';
    at.sessionStartedAt = new Date().toISOString();
    at.segmentStartedAt = Date.now();
    at.accumulatedWorkSec = 0;
    at.accumulatedBreakSec = 0;
    at.breakSegmentStartedAt = null;
  }, { immediate: true });
  ctx.toast('Work Clock started! You got this 🌸');
  ctx.navigate('clock');
}

export function renderClock(container, ctx) {
  const state = store.state;
  const t = state.activeTimer;
  const snap = getLiveTimerSnapshot();
  const selectedProject = store.getProject(t.projectId) || state.projects[0] || null;
  const projectTasks = selectedProject ? selectedProject.tasks : [];

  const today = todayISO();
  const todayTotalSec = state.workSessions
    .filter(s => s.date === today)
    .reduce((acc, s) => acc + (Number(s.workSec) || 0), 0);

  const filteredSessions = state.workSessions.filter(s =>
    historyFilterProject === 'all' || s.projectId === historyFilterProject
  );

  const ringClass = t.status === 'working' ? 'running' : t.status === 'break' ? 'on-break' : '';
  const statusLabel = t.status === 'working'
    ? (t.mode === 'pomodoro' ? 'Focus Session' : 'Working')
    : t.status === 'break'
      ? 'On Break ☕'
      : t.status === 'paused'
        ? 'Paused'
        : 'Ready to Bloom';

  container.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-icon-bubble badge-peach">${ICONS.clock}</div>
        <div>
          <h2>Work Clock & Session History</h2>
          <p class="page-subtitle">Track focused work, take mindful breaks & auto-log to your projects ⏱️</p>
        </div>
      </div>
      <span class="pill pill-pink" style="font-size:0.9rem; padding:8px 16px;">✨ Worked Today: ${formatMinutes(Math.round(todayTotalSec / 60))}</span>
    </div>

    <div class="clock-layout">
      <!-- Left: Timer Dial & Controls -->
      <div class="bubble-card clock-dial-card">
        <div class="project-tabs" style="margin-bottom:8px;">
          <button class="tab-btn ${t.mode === 'stopwatch' ? 'active' : ''}" data-clock-mode="stopwatch">⏱️ Work Stopwatch</button>
          <button class="tab-btn ${t.mode === 'pomodoro' ? 'active' : ''}" data-clock-mode="pomodoro">🍅 Focus Timer</button>
        </div>

        ${t.mode === 'pomodoro' ? `
          <div style="display:flex; gap:6px; justify-content:center; margin-bottom:4px;">
            ${[25, 45, 60].map(m => `
              <button class="pill ${Number(t.focusDurationMin) === m ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-focus-min="${m}">${m} min</button>
            `).join('')}
          </div>
        ` : ''}

        <div class="clock-ring ${ringClass}" id="clock-ring">
          <div class="clock-status-badge" id="clock-status-badge">${statusLabel}</div>
          <div class="clock-digits" id="clock-digits">${formatDurationSec(snap.displaySec)}</div>
          <div class="clock-sub-info" id="clock-sub-info">
            Work: ${formatDurationSec(snap.workSec)} · Break: ${formatDurationSec(snap.breakSec)}
          </div>
        </div>

        <!-- Project & Task Selector -->
        <div class="form-grid" style="width:100%; max-width:420px; text-align:left; margin-bottom:16px;">
          <div class="form-row-2">
            <div class="field">
              <label>Project</label>
              <select class="input" id="clock-project-sel">
                <option value="">General / No Project</option>
                ${state.projects.map(p => `
                  <option value="${p.id}" ${t.projectId === p.id ? 'selected' : ''}>${p.emoji} ${escapeHtml(p.name)}</option>
                `).join('')}
              </select>
            </div>
            <div class="field">
              <label>Project Task</label>
              <select class="input" id="clock-task-sel">
                <option value="">Custom / Free-form</option>
                ${projectTasks.map(tk => `
                  <option value="${tk.id}" ${t.taskId === tk.id ? 'selected' : ''}>${escapeHtml(tk.title)}</option>
                `).join('')}
              </select>
            </div>
          </div>
          ${!t.taskId ? `
            <div class="field">
              <label>What are you working on?</label>
              <input class="input" id="clock-custom-task" placeholder="e.g., Reading papers, fixing bug..." value="${escapeHtml(t.customTaskName || '')}" />
            </div>
          ` : ''}
          <div class="field">
            <label>Session Notes (saved to history & tracksheet)</label>
            <input class="input" id="clock-notes-input" placeholder="Optional notes about this session..." value="${escapeHtml(t.notes || '')}" />
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="clock-controls">
          ${t.status === 'idle' ? `
            <button class="btn-primary" id="btn-clock-start">${ICONS.play} Start Working</button>
          ` : ''}

          ${t.status === 'working' ? `
            <button class="btn-soft" id="btn-clock-pause">${ICONS.pause} Pause</button>
            <button class="btn-mint" id="btn-clock-break">${ICONS.coffee} Start Break</button>
            <button class="btn-peach" id="btn-clock-finish">✓ Finish & Save</button>
          ` : ''}

          ${t.status === 'break' ? `
            <button class="btn-primary" id="btn-clock-resume-work">${ICONS.play} Back to Work</button>
            <button class="btn-peach" id="btn-clock-finish">✓ Finish & Save</button>
          ` : ''}

          ${t.status === 'paused' ? `
            <button class="btn-primary" id="btn-clock-resume-work">${ICONS.play} Resume</button>
            <button class="btn-mint" id="btn-clock-break">${ICONS.coffee} Take Break</button>
            <button class="btn-peach" id="btn-clock-finish">✓ Finish & Save</button>
            <button class="btn-danger-soft" id="btn-clock-reset">Reset</button>
          ` : ''}
        </div>
      </div>

      <!-- Right: Session History -->
      <div class="bubble-card">
        <div class="card-header">
          <h3>📖 Completed Work History</h3>
          <span class="pill pill-lilac">${filteredSessions.length} sessions</span>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:14px;">
          <button class="pill ${historyFilterProject === 'all' ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-hist-proj="all">All</button>
          ${state.projects.map(p => `
            <button class="pill ${historyFilterProject === p.id ? 'pill-pink' : 'pill-gray'}" style="border:none; cursor:pointer;" data-hist-proj="${p.id}">${p.emoji} ${escapeHtml(p.name)}</button>
          `).join('')}
        </div>

        ${filteredSessions.length === 0 ? `
          <div class="empty-state">
            <div class="empty-emoji">⏱️</div>
            <div>No completed work sessions yet. Start the clock and finish a session to see it logged here!</div>
          </div>
        ` : `
          <div class="session-history-list">
            ${filteredSessions.map(s => {
              const proj = store.getProject(s.projectId);
              const cm = proj ? getColorMeta(proj.color) : { pill: 'pill-gray' };
              const startT = s.startedAt ? new Date(s.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
              const endT = s.endedAt ? new Date(s.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
              return `
                <div class="session-item">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                    <div style="font-weight:800; font-size:0.95rem;">${escapeHtml(s.taskTitle || 'Focus Session')}</div>
                    <button class="icon-btn danger" style="width:26px; height:26px;" data-del-sess="${s.id}" title="Delete log">×</button>
                  </div>
                  <div class="task-meta">
                    <span class="pill ${cm.pill}">${proj ? `${proj.emoji} ${escapeHtml(proj.name)}` : escapeHtml(s.projectName || 'General')}</span>
                    <span class="pill pill-mint">⏱ Work: ${formatDurationSec(s.workSec)}</span>
                    ${s.breakSec > 0 ? `<span class="pill pill-sky">☕ Break: ${formatDurationSec(s.breakSec)}</span>` : ''}
                    <span class="pill pill-gray">📆 ${s.date}${startT ? ` (${startT}–${endT})` : ''}</span>
                  </div>
                  ${s.notes ? `<div style="font-size:0.84rem; color:var(--text-muted); margin-top:2px;">📝 ${escapeHtml(s.notes)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  // Mode switch
  container.querySelectorAll('[data-clock-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      store.commit(s => { s.activeTimer.mode = btn.dataset.clockMode; });
    });
  });

  // Pomodoro presets
  container.querySelectorAll('[data-focus-min]').forEach(btn => {
    btn.addEventListener('click', () => {
      store.commit(s => { s.activeTimer.focusDurationMin = Number(btn.dataset.focusMin); });
    });
  });

  // Selectors
  container.querySelector('#clock-project-sel').addEventListener('change', (e) => {
    store.commit(s => {
      s.activeTimer.projectId = e.target.value;
      s.activeTimer.taskId = '';
    });
  });

  container.querySelector('#clock-task-sel').addEventListener('change', (e) => {
    store.commit(s => { s.activeTimer.taskId = e.target.value; });
  });

  container.querySelector('#clock-custom-task')?.addEventListener('input', (e) => {
    store.commit(s => { s.activeTimer.customTaskName = e.target.value; }, { silent: true });
  });

  container.querySelector('#clock-notes-input').addEventListener('input', (e) => {
    store.commit(s => { s.activeTimer.notes = e.target.value; }, { silent: true });
  });

  // Start
  container.querySelector('#btn-clock-start')?.addEventListener('click', () => {
    store.commit(s => {
      const at = s.activeTimer;
      at.status = 'working';
      at.sessionStartedAt = new Date().toISOString();
      at.segmentStartedAt = Date.now();
      at.accumulatedWorkSec = 0;
      at.accumulatedBreakSec = 0;
      at.breakSegmentStartedAt = null;
    }, { immediate: true });
    ctx.toast('Timer started! Focus mode on 🌸');
  });

  // Pause
  container.querySelector('#btn-clock-pause')?.addEventListener('click', () => {
    const snapNow = getLiveTimerSnapshot();
    store.commit(s => {
      const at = s.activeTimer;
      at.accumulatedWorkSec = snapNow.workSec;
      at.accumulatedBreakSec = snapNow.breakSec;
      at.segmentStartedAt = null;
      at.breakSegmentStartedAt = null;
      at.status = 'paused';
    }, { immediate: true });
  });

  // Start Break
  container.querySelector('#btn-clock-break')?.addEventListener('click', () => {
    const snapNow = getLiveTimerSnapshot();
    store.commit(s => {
      const at = s.activeTimer;
      at.accumulatedWorkSec = snapNow.workSec;
      at.accumulatedBreakSec = snapNow.breakSec;
      at.segmentStartedAt = null;
      at.breakSegmentStartedAt = Date.now();
      at.status = 'break';
    }, { immediate: true });
    playGentleChime();
    ctx.toast('Break started! Stretch & hydrate ☕');
  });

  // Resume Work
  container.querySelector('#btn-clock-resume-work')?.addEventListener('click', () => {
    const snapNow = getLiveTimerSnapshot();
    store.commit(s => {
      const at = s.activeTimer;
      at.accumulatedWorkSec = snapNow.workSec;
      at.accumulatedBreakSec = snapNow.breakSec;
      at.breakSegmentStartedAt = null;
      at.segmentStartedAt = Date.now();
      at.status = 'working';
    }, { immediate: true });
    ctx.toast('Back to work! You got this ✨');
  });

  // Reset
  container.querySelector('#btn-clock-reset')?.addEventListener('click', () => {
    store.commit(s => {
      const at = s.activeTimer;
      at.status = 'idle';
      at.sessionStartedAt = null;
      at.segmentStartedAt = null;
      at.breakSegmentStartedAt = null;
      at.accumulatedWorkSec = 0;
      at.accumulatedBreakSec = 0;
    }, { immediate: true });
  });

  // Finish & Save
  container.querySelector('#btn-clock-finish')?.addEventListener('click', (e) => {
    const snapNow = getLiveTimerSnapshot();
    const at = store.state.activeTimer;
    const proj = store.getProject(at.projectId);
    const task = proj && at.taskId ? proj.tasks.find(x => x.id === at.taskId) : null;
    const taskTitle = task ? task.title : (at.customTaskName?.trim() || 'Focused Work Session');
    const workedMinutes = Math.max(1, Math.round(snapNow.workSec / 60));
    const workedHours = Number((snapNow.workSec / 3600).toFixed(2));

    store.commit(s => {
      const cur = s.activeTimer;
      const endedAt = new Date().toISOString();
      s.workSessions.unshift({
        id: uid('sess'),
        date: todayISO(),
        startedAt: cur.sessionStartedAt || endedAt,
        endedAt,
        projectId: proj ? proj.id : '',
        projectName: proj ? proj.name : 'General',
        taskId: task ? task.id : '',
        taskTitle,
        workSec: snapNow.workSec,
        breakSec: snapNow.breakSec,
        notes: (cur.notes || '').trim(),
      });

      // Add worked time to linked project task
      if (proj && task) {
        const p = s.projects.find(x => x.id === proj.id);
        const tk = p?.tasks.find(x => x.id === task.id);
        if (tk) tk.workedMin = (Number(tk.workedMin) || 0) + workedMinutes;
      }

      // Also auto-log to project tracksheet if linked to a project!
      if (proj && snapNow.workSec >= 30) {
        const p = s.projects.find(x => x.id === proj.id);
        if (p) {
          p.tracksheet.unshift({
            id: uid('tr'),
            date: todayISO(),
            hoursWorked: Math.max(0.05, workedHours),
            taskWorkedOn: taskTitle,
            notes: (cur.notes || '').trim() || 'Logged from Work Clock',
            reminder: '',
            reminderDone: false,
          });
        }
      }

      // Reset timer
      cur.status = 'idle';
      cur.sessionStartedAt = null;
      cur.segmentStartedAt = null;
      cur.breakSegmentStartedAt = null;
      cur.accumulatedWorkSec = 0;
      cur.accumulatedBreakSec = 0;
      cur.notes = '';
    }, { immediate: true });

    playGentleChime();
    ctx.burstConfetti(e.clientX, e.clientY);
    ctx.toast(`Session saved (${formatDurationSec(snapNow.workSec)}) & synced! 🎉`);
  });

  // History filter & delete
  container.querySelectorAll('[data-hist-proj]').forEach(btn => {
    btn.addEventListener('click', () => {
      historyFilterProject = btn.dataset.histProj;
      renderClock(container, ctx);
    });
  });

  container.querySelectorAll('[data-del-sess]').forEach(btn => {
    btn.addEventListener('click', () => {
      store.commit(s => {
        s.workSessions = s.workSessions.filter(x => x.id !== btn.dataset.delSess);
      });
    });
  });
}

// Fast 1-second UI tick without re-rendering the whole page
export function tickClockElements() {
  const snap = getLiveTimerSnapshot();
  const digits = document.getElementById('clock-digits');
  const sub = document.getElementById('clock-sub-info');
  if (digits) digits.textContent = formatDurationSec(snap.displaySec);
  if (sub) sub.textContent = `Work: ${formatDurationSec(snap.workSec)} · Break: ${formatDurationSec(snap.breakSec)}`;

  // Mini timer pill in topbar
  const miniPill = document.getElementById('mini-timer-pill');
  const miniMode = document.getElementById('mini-timer-mode');
  const miniTime = document.getElementById('mini-timer-time');
  const navDot = document.getElementById('nav-clock-dot');

  const active = snap.status === 'working' || snap.status === 'break';
  if (miniPill) {
    miniPill.classList.toggle('hidden', !active);
    miniPill.classList.toggle('is-break', snap.status === 'break');
    if (miniMode) miniMode.textContent = snap.status === 'break' ? 'Break ☕' : 'Work ⏱️';
    if (miniTime) miniTime.textContent = formatDurationSec(snap.displaySec);
  }
  if (navDot) {
    navDot.classList.toggle('hidden', !active);
  }
}
