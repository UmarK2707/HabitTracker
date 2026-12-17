import { store, uid, todayISO, addDaysISO, escapeHtml } from '../store.js';
import { ICONS, PROJECT_COLORS, HABIT_EMOJIS, getColorMeta } from '../icons.js';

function calcStreak(completedDates = []) {
  const set = new Set(completedDates);
  let streak = 0;
  let cursor = todayISO();
  if (!set.has(cursor)) {
    cursor = addDaysISO(cursor, -1);
  }
  while (set.has(cursor)) {
    streak++;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

function getLast7Days() {
  const today = todayISO();
  const list = [];
  for (let i = 6; i >= 0; i--) {
    const iso = addDaysISO(today, -i);
    const dt = new Date(`${iso}T00:00:00`);
    list.push({
      iso,
      short: dt.toLocaleDateString(undefined, { weekday: 'narrow' }),
      isToday: i === 0,
    });
  }
  return list;
}

function openHabitModal(ctx, editHabit = null) {
  const isEdit = Boolean(editHabit);
  let selectedEmoji = editHabit?.emoji || '💊';
  let selectedColor = editHabit?.color || 'pink';

  ctx.openModal(isEdit ? 'Edit Habit ✨' : 'New Daily Habit 🌸', `
    <form id="habit-form" class="form-grid">
      <div class="field">
        <label>Habit Name</label>
        <input class="input" name="name" required placeholder="e.g., Take Supplements, Meditation, Drink Water" value="${escapeHtml(editHabit?.name || '')}" />
      </div>
      <div class="form-row-2">
        <div class="field">
          <label>Routine Time of Day</label>
          <select class="input" name="period">
            ${['Morning', 'Afternoon', 'Evening', 'Anytime'].map(p => `
              <option value="${p}" ${editHabit?.period === p ? 'selected' : ''}>${p}</option>
            `).join('')}
          </select>
        </div>
        <div class="field">
          <label>Reminder Time (optional)</label>
          <input class="input" type="time" name="reminderTime" value="${editHabit?.reminderTime || ''}" />
        </div>
      </div>
      <div class="field">
        <label>Cute Icon</label>
        <div class="swatch-row">
          ${HABIT_EMOJIS.map(em => `
            <button type="button" class="mood-btn ${em === selectedEmoji ? 'active' : ''}" data-hem="${em}">${em}</button>
          `).join('')}
        </div>
      </div>
      <div class="field">
        <label>Bubble Color</label>
        <div class="swatch-row">
          ${PROJECT_COLORS.map(c => `
            <button type="button" class="swatch-btn ${c.id === selectedColor ? 'selected' : ''}" data-hcol="${c.id}" style="background:${c.gradient}"></button>
          `).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">${isEdit ? 'Save Habit' : 'Add Habit'}</button>
      </div>
    </form>
  `, (body) => {
    body.querySelectorAll('[data-hem]').forEach(b => {
      b.addEventListener('click', () => {
        selectedEmoji = b.dataset.hem;
        body.querySelectorAll('[data-hem]').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
      });
    });
    body.querySelectorAll('[data-hcol]').forEach(b => {
      b.addEventListener('click', () => {
        selectedColor = b.dataset.hcol;
        body.querySelectorAll('[data-hcol]').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
      });
    });
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#habit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        period: fd.get('period'),
        reminderTime: fd.get('reminderTime') || '',
        emoji: selectedEmoji,
        color: selectedColor,
      };
      if (!payload.name) return;
      store.commit(s => {
        if (isEdit) {
          const h = s.habits.find(x => x.id === editHabit.id);
          if (h) Object.assign(h, payload);
        } else {
          s.habits.push({ id: uid('hab'), completedDates: [], ...payload });
        }
      });
      ctx.toast(isEdit ? 'Habit updated ✨' : 'New habit added! 🌷');
      ctx.closeModal();
    });
  });
}

export function renderHabits(container, ctx) {
  const habits = store.state.habits;
  const today = todayISO();
  const last7 = getLast7Days();
  const doneToday = habits.filter(h => (h.completedDates || []).includes(today)).length;
  const pct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;

  container.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-icon-bubble badge-mint">${ICONS.sparkle}</div>
        <div>
          <h2>Personal Habit Tracker</h2>
          <p class="page-subtitle">Daily routines, supplements, meditation & joyful streaks ✨</p>
        </div>
      </div>
      <button class="btn-primary" id="add-habit-btn">${ICONS.plus} Add Habit</button>
    </div>

    <div class="bubble-card" style="margin-bottom:20px;">
      <div class="card-header" style="margin-bottom:10px;">
        <h3>🌷 Today's Routine Progress</h3>
        <span class="pill pill-mint" style="font-size:0.86rem;">${doneToday} / ${habits.length} completed (${pct}%)</span>
      </div>
      <div class="progress-track" style="height:14px;">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
    </div>

    ${habits.length === 0 ? `
      <div class="bubble-card empty-state">
        <div class="empty-emoji">🧘‍♀️</div>
        <div>No daily habits yet! Add supplements, meditation, hydration, or skincare.</div>
      </div>
    ` : `
      <div class="habit-grid">
        ${habits.map(h => {
          const dates = h.completedDates || [];
          const isDoneToday = dates.includes(today);
          const streak = calcStreak(dates);
          const cm = getColorMeta(h.color);
          return `
            <div class="habit-card ${isDoneToday ? 'completed-today' : ''}">
              <div class="habit-top">
                <div class="habit-icon-circle" style="background:${cm.gradient}">${h.emoji}</div>
                <div style="flex:1; min-width:0;">
                  <div style="font-family:var(--font-display); font-size:1.08rem; font-weight:700;">${escapeHtml(h.name)}</div>
                  <div class="task-meta" style="margin-top:4px;">
                    <span class="pill ${cm.pill}">${h.period}</span>
                    ${h.reminderTime ? `<span class="pill pill-butter">🔔 ${h.reminderTime}</span>` : ''}
                    <span class="pill pill-pink">🔥 ${streak}d streak</span>
                  </div>
                </div>
                <button class="bubble-check ${isDoneToday ? 'checked' : ''}" style="width:30px; height:30px;" data-toggle-habit="${h.id}::${today}" title="Toggle today">
                  ${ICONS.check}
                </button>
              </div>

              <div class="habit-week-dots">
                ${last7.map(d => {
                  const filled = dates.includes(d.iso);
                  return `
                    <div class="habit-day-dot">
                      <span>${d.isToday ? '★' : d.short}</span>
                      <button class="dot-bubble ${filled ? 'filled' : ''}" data-toggle-habit="${h.id}::${d.iso}" title="${d.iso}">
                        ${filled ? '✓' : ''}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>

              <div style="display:flex; justify-content:flex-end; gap:6px;">
                <button class="icon-btn" data-edit-habit="${h.id}" title="Edit">${ICONS.edit}</button>
                <button class="icon-btn danger" data-del-habit="${h.id}" title="Delete">${ICONS.trash}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;

  container.querySelector('#add-habit-btn').addEventListener('click', () => openHabitModal(ctx));

  container.querySelectorAll('[data-toggle-habit]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const [hid, iso] = btn.dataset.toggleHabit.split('::');
      let becameDone = false;
      store.commit(s => {
        const h = s.habits.find(x => x.id === hid);
        if (!h) return;
        h.completedDates = h.completedDates || [];
        const idx = h.completedDates.indexOf(iso);
        if (idx >= 0) h.completedDates.splice(idx, 1);
        else { h.completedDates.push(iso); becameDone = true; }
      });
      if (becameDone) ctx.burstConfetti(e.clientX, e.clientY);
    });
  });

  container.querySelectorAll('[data-edit-habit]').forEach(btn => {
    btn.addEventListener('click', () => {
      const h = habits.find(x => x.id === btn.dataset.editHabit);
      if (h) openHabitModal(ctx, h);
    });
  });

  container.querySelectorAll('[data-del-habit]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!confirm('Remove this habit from your tracker?')) return;
      store.commit(s => {
        s.habits = s.habits.filter(x => x.id !== btn.dataset.delHabit);
      });
      ctx.toast('Habit removed');
    });
  });
}
