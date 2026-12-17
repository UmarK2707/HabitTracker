import { store, todayISO, escapeHtml } from './store.js';
import { ICONS, getColorMeta } from './icons.js';
import { renderDashboard } from './views/dashboard.js';
import { renderProjects, setProjectSelection, openNewProjectModal } from './views/projects.js';
import { renderPlanner } from './views/planner.js';
import { renderHabits } from './views/habits.js';
import { renderClock, tickClockElements, startWorkClockForTask } from './views/clock.js';
import { renderCycle, computeCycleInsights } from './views/cycle.js';

let currentView = 'dashboard';
let dismissedReminderIds = new Set();

const viewContainer = document.getElementById('view-container');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const sidebar = document.getElementById('sidebar');

function toast(message) {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

function burstConfetti(x = window.innerWidth / 2, y = window.innerHeight / 2) {
  const layer = document.getElementById('confetti-layer');
  const colors = ['#ff8fc4', '#f75fa8', '#e6398d', '#c72473', '#ffb8d9', '#9e1759'];
  for (let i = 0; i < 18; i++) {
    const dot = document.createElement('span');
    dot.className = 'confetti-dot';
    const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.4;
    const dist = 45 + Math.random() * 75;
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.background = colors[i % colors.length];
    dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    dot.style.setProperty('--dy', `${Math.sin(angle) * dist - 18}px`);
    layer.appendChild(dot);
    setTimeout(() => dot.remove(), 980);
  }
}

function openModal(title, html, onReady) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
  if (typeof onReady === 'function') onReady(modalBody);
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalBody.innerHTML = '';
}

const ctx = {
  navigate(view) {
    currentView = view;
    sidebar.classList.remove('open');
    updateNavActive();
    renderCurrentView();
  },
  openProject(projectId, tab = 'todos') {
    setProjectSelection(projectId, tab);
    currentView = 'projects';
    sidebar.classList.remove('open');
    updateNavActive();
    renderCurrentView();
  },
  startTimerForTask(projectId, taskId) {
    startWorkClockForTask(projectId, taskId, ctx);
  },
  openModal,
  closeModal,
  toast,
  burstConfetti,
};

function updateNavActive() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === currentView);
  });
}

function updateSidebarChrome() {
  const state = store.state;
  if (!state) return;

  // Apply bubble background preference
  document.body.classList.toggle('no-bubbles', state.settings.bubblesEnabled === false);

  // Nav pills
  const projCount = document.getElementById('nav-projects-count');
  if (projCount) projCount.textContent = state.projects.length;

  const today = todayISO();
  const habitsDone = state.habits.filter(h => (h.completedDates || []).includes(today)).length;
  const habitsPill = document.getElementById('nav-habits-pill');
  if (habitsPill) habitsPill.textContent = `${habitsDone}/${state.habits.length}`;

  const cyclePill = document.getElementById('nav-cycle-pill');
  if (cyclePill && state.cycle) {
    const ci = computeCycleInsights(state.cycle);
    cyclePill.textContent = ci.cycleDay ? `Day ${ci.cycleDay}` : 'Log';
  }

  // Sidebar quick project list
  const list = document.getElementById('sidebar-project-list');
  if (list) {
    list.innerHTML = state.projects.map(p => {
      const cm = getColorMeta(p.color);
      const remaining = (p.tasks || []).filter(t => t.status !== 'done').length;
      return `
        <button class="sidebar-project-item" data-side-proj="${p.id}">
          <span class="sidebar-project-dot" style="background:${cm.gradient}">${p.emoji}</span>
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(p.name)}</span>
          <span class="sidebar-project-count">${remaining}</span>
        </button>
      `;
    }).join('');
    list.querySelectorAll('[data-side-proj]').forEach(btn => {
      btn.addEventListener('click', () => ctx.openProject(btn.dataset.sideProj, 'todos'));
    });
  }
}

function renderCurrentView() {
  if (!store.state) return;
  updateSidebarChrome();
  if (currentView === 'dashboard') renderDashboard(viewContainer, ctx);
  else if (currentView === 'projects') renderProjects(viewContainer, ctx);
  else if (currentView === 'planner') renderPlanner(viewContainer, ctx);
  else if (currentView === 'habits') renderHabits(viewContainer, ctx);
  else if (currentView === 'clock') renderClock(viewContainer, ctx);
  else if (currentView === 'cycle') renderCycle(viewContainer, ctx);
  tickClockElements();
}

function checkHabitReminders() {
  const state = store.state;
  if (!state) return;
  const banner = document.getElementById('reminder-banner');
  const textEl = document.getElementById('reminder-banner-text');
  const actionBtn = document.getElementById('reminder-banner-action');
  const closeBtn = document.getElementById('reminder-banner-close');

  const today = todayISO();
  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const dueHabit = state.habits.find(h =>
    h.reminderTime &&
    h.reminderTime <= nowHHMM &&
    !(h.completedDates || []).includes(today) &&
    !dismissedReminderIds.has(h.id)
  );

  if (!dueHabit) {
    banner.classList.add('hidden');
    return;
  }

  textEl.textContent = `Gentle reminder (${dueHabit.reminderTime}): ${dueHabit.emoji} ${dueHabit.name}`;
  banner.classList.remove('hidden');

  actionBtn.onclick = (e) => {
    store.commit(s => {
      const h = s.habits.find(x => x.id === dueHabit.id);
      if (h) {
        h.completedDates = h.completedDates || [];
        if (!h.completedDates.includes(today)) h.completedDates.push(today);
      }
    });
    burstConfetti(e.clientX, e.clientY);
    toast(`Checked off ${dueHabit.name}! ✨`);
    checkHabitReminders();
  };

  closeBtn.onclick = () => {
    dismissedReminderIds.add(dueHabit.id);
    banner.classList.add('hidden');
  };
}

function openSettingsModal() {
  const s = store.state.settings;
  openModal('Backup & Studio Settings ⚙️', `
    <div class="form-grid">
      <div class="field">
        <label>Your Name (for Home Greeting)</label>
        <input class="input" id="set-name" placeholder="e.g., Sofia" value="${escapeHtml(s.userName || '')}" />
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; padding:12px 14px; background:var(--surface-soft); border-radius:12px; border:1px solid var(--border-pink);">
        <label style="display:flex; align-items:center; justify-content:space-between; font-weight:700; cursor:pointer;">
          <span>🔔 Gentle Timer & Break Chime</span>
          <input type="checkbox" id="set-sound" ${s.soundEnabled !== false ? 'checked' : ''} />
        </label>
      </div>

      <div style="padding:14px; background:var(--surface-elevated); border-radius:12px; border:1px solid var(--border-strong);">
        <div style="font-weight:800; margin-bottom:6px; color:var(--pink-700);">💾 Local Browser Storage & Backups</div>
        <p style="margin:0 0 12px; font-size:0.84rem; color:var(--text-muted); line-height:1.5;">
          All your tasks, notes, habits, timer logs, and cycle data are saved <strong>privately and locally in your browser</strong> — nothing is sent to any external server. Export a JSON backup anytime to transfer devices or keep an extra copy.
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button type="button" class="btn-primary btn-sm" id="btn-export-json">${ICONS.download} Export Full Backup (.json)</button>
          <label class="btn-soft btn-sm" style="cursor:pointer;">
            📂 Import Backup (.json)
            <input type="file" id="input-import-json" accept=".json" style="display:none;" />
          </label>
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn-primary" id="save-settings-btn">Done</button>
      </div>
    </div>
  `, (body) => {
    body.querySelector('#save-settings-btn').addEventListener('click', () => {
      store.commit(st => {
        st.settings.userName = body.querySelector('#set-name').value.trim();
        st.settings.soundEnabled = body.querySelector('#set-sound').checked;
      }, { immediate: true });
      toast('Settings saved ✨');
      closeModal();
    });

    body.querySelector('#btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `pinkbloom-backup-${todayISO()}.json`;
      a.click();
      toast('Backup exported! 💾');
    });

    body.querySelector('#input-import-json').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.projects)) {
          throw new Error('Not a valid PinkBloom backup file');
        }
        store.state = store.normalize(parsed);
        await store.saveNow();
        renderCurrentView();
        toast('Backup restored successfully! 🌸');
        closeModal();
      } catch (err) {
        toast(`Import failed: ${err.message}`);
      }
    });
  });
}

function setupGlobalSearch() {
  const input = document.getElementById('global-search');
  const resultsEl = document.getElementById('search-results');

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q || !store.state) {
      resultsEl.classList.add('hidden');
      return;
    }

    const hits = [];
    for (const p of store.state.projects) {
      if (p.name.toLowerCase().includes(q)) {
        hits.push({ badge: `${p.emoji} Project`, title: p.name, action: () => ctx.openProject(p.id, 'todos') });
      }
      for (const t of p.tasks || []) {
        if (t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q)) {
          hits.push({ badge: `${p.emoji} Task`, title: t.title, action: () => ctx.openProject(p.id, 'todos') });
        }
      }
      for (const n of p.notes || []) {
        if (n.title.toLowerCase().includes(q) || (n.topic || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q) || (n.tags || []).some(tg => tg.toLowerCase().includes(q))) {
          hits.push({ badge: `📝 Note · ${p.name}`, title: n.title, action: () => ctx.openProject(p.id, 'notes') });
        }
      }
      for (const m of p.meetings || []) {
        if (m.title.toLowerCase().includes(q) || (m.notes || '').toLowerCase().includes(q)) {
          hits.push({ badge: `🗣️ Meeting · ${p.name}`, title: m.title, action: () => ctx.openProject(p.id, 'meetings') });
        }
      }
    }

    if (hits.length === 0) {
      resultsEl.innerHTML = `<div style="padding:12px; text-align:center; color:var(--text-soft); font-weight:700;">No matches found</div>`;
    } else {
      resultsEl.innerHTML = hits.slice(0, 10).map((h, i) => `
        <button class="search-result-item" data-sr="${i}">
          <span class="pill pill-pink">${escapeHtml(h.badge)}</span>
          <span style="font-weight:700;">${escapeHtml(h.title)}</span>
        </button>
      `).join('');
      resultsEl.querySelectorAll('[data-sr]').forEach(btn => {
        btn.addEventListener('click', () => {
          hits[Number(btn.dataset.sr)].action();
          resultsEl.classList.add('hidden');
          input.value = '';
        });
      });
    }
    resultsEl.classList.remove('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) {
      resultsEl.classList.add('hidden');
    }
  });
}

function hydrateStaticIcons() {
  const brandIcon = document.getElementById('brand-icon');
  if (brandIcon) brandIcon.innerHTML = ICONS.bloom;
  document.querySelectorAll('[data-icon]').forEach(el => {
    const key = el.dataset.icon;
    if (ICONS[key]) el.innerHTML = ICONS[key];
  });
}

async function boot() {
  hydrateStaticIcons();

  // Today chip
  const todayChip = document.getElementById('today-chip');
  if (todayChip) {
    todayChip.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  }

  // Save status indicator
  store.onSaveStatus((status, text) => {
    const el = document.getElementById('save-status');
    if (!el) return;
    el.querySelector('.status-dot').className = `status-dot ${status}`;
    el.querySelector('.status-text').textContent = text;
  });

  // Wire nav & global buttons
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => ctx.navigate(btn.dataset.view));
  });
  document.getElementById('sidebar-add-project').addEventListener('click', () => openNewProjectModal(ctx));
  document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
  document.getElementById('mini-timer-pill').addEventListener('click', () => ctx.navigate('clock'));
  document.getElementById('modal-close').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  setupGlobalSearch();

  // Load state from disk
  await store.load();
  store.onChange(() => {
    renderCurrentView();
    checkHabitReminders();
  });

  renderCurrentView();
  checkHabitReminders();

  // 1-second timer ticker + 30-second habit reminder check
  setInterval(tickClockElements, 1000);
  setInterval(checkHabitReminders, 30000);

  // Flush latest state synchronously to localStorage on tab close / reload
  window.addEventListener('beforeunload', () => store.flushLocal());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') store.flushLocal();
  });
}

boot();
