import { store, todayISO, addDaysISO, escapeHtml } from '../store.js';
import { ICONS } from '../icons.js';

let selectedDate = todayISO();
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth(); // 0-11

const FLOW_LEVELS = [
  { id: 'none', label: 'None', dots: '' },
  { id: 'spotting', label: 'Spotting', dots: '·' },
  { id: 'light', label: 'Light', dots: '💧' },
  { id: 'medium', label: 'Medium', dots: '💧💧' },
  { id: 'heavy', label: 'Heavy', dots: '💧💧💧' },
];

const SYMPTOMS = [
  'Cramps', 'Bloating', 'Headache', 'Backache', 'Fatigue',
  'Tender Breasts', 'Acne', 'Nausea', 'Cravings', 'Insomnia',
  'Dizziness', 'Hot Flashes',
];

const MOODS = [
  'Calm', 'Happy', 'Energetic', 'Sensitive',
  'Irritable', 'Anxious', 'Low Energy', 'Brain Fog',
];

const RELIEF = [
  'Painkiller', 'Heating Pad', 'Herbal Tea',
  'Extra Rest', 'Light Stretch', 'Hydration',
];

const PHASE_TIPS = {
  Menstrual: 'Prioritize rest, warmth, hydration, and iron-rich foods. Go gently on yourself.',
  Follicular: 'Energy and focus typically rise now — a great window for planning and deep work.',
  Ovulation: 'Peak energy and social flow for many people — stay hydrated and listen to your body.',
  Luteal: 'Energy may gradually wind down. Lighter schedules, cozy snacks, and extra sleep help.',
};

function diffDays(isoA, isoB) {
  const a = new Date(`${isoA}T00:00:00`);
  const b = new Date(`${isoB}T00:00:00`);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function isPeriodFlow(flow) {
  return flow === 'light' || flow === 'medium' || flow === 'heavy';
}

export function computeCycleInsights(cycle) {
  const settings = cycle?.settings || { cycleLength: 28, periodLength: 5, autoCalculate: true, showFertility: true };
  const logs = cycle?.logsByDate || {};

  // Extract sorted dates that have period flow (light/medium/heavy)
  const periodDates = Object.keys(logs)
    .filter(d => isPeriodFlow(logs[d]?.flow))
    .sort();

  // Group into distinct periods (allow 1-day gap within the same period)
  const periods = [];
  for (const d of periodDates) {
    const last = periods[periods.length - 1];
    if (!last || diffDays(last.end, d) > 2) {
      periods.push({ start: d, end: d, dates: [d] });
    } else {
      last.end = d;
      last.dates.push(d);
    }
  }

  // Compute durations & cycle lengths
  const cycleLengths = [];
  const periodLengths = [];
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    p.duration = diffDays(p.start, p.end) + 1;
    periodLengths.push(p.duration);
    if (i > 0) {
      const len = diffDays(periods[i - 1].start, p.start);
      p.cycleLengthFromPrev = len;
      if (len >= 18 && len <= 60) {
        cycleLengths.push(len);
      }
    }
  }

  const avgCycle = (settings.autoCalculate && cycleLengths.length > 0)
    ? Math.round(cycleLengths.reduce((a, b) => a + b, 0) / cycleLengths.length)
    : Number(settings.cycleLength) || 28;

  const avgPeriod = (settings.autoCalculate && periodLengths.length > 0)
    ? Math.round(periodLengths.reduce((a, b) => a + b, 0) / periodLengths.length)
    : Number(settings.periodLength) || 5;

  const today = todayISO();
  const latest = periods.length > 0 ? periods[periods.length - 1] : null;

  let cycleDay = null;
  let phase = null;
  let nextPeriodStart = null;
  let daysUntilNext = null;
  let predictedPeriodSet = new Set();
  let fertileSet = new Set();
  let ovulationSet = new Set();

  if (latest) {
    const daysSinceStart = diffDays(latest.start, today);
    cycleDay = daysSinceStart >= 0 ? daysSinceStart + 1 : 1;

    // Predict next 3 cycles from latest period start
    let cursorStart = addDaysISO(latest.start, avgCycle);
    while (diffDays(today, cursorStart) < -avgPeriod) {
      cursorStart = addDaysISO(cursorStart, avgCycle);
    }
    nextPeriodStart = cursorStart;
    daysUntilNext = diffDays(today, nextPeriodStart);

    // Current cycle fertile window & next 3 predicted cycles
    const cycleStartsToMark = [latest.start];
    for (let k = 0; k < 3; k++) {
      const pStart = addDaysISO(nextPeriodStart, k * avgCycle);
      cycleStartsToMark.push(pStart);
      for (let d = 0; d < avgPeriod; d++) {
        predictedPeriodSet.add(addDaysISO(pStart, d));
      }
    }

    for (const cStart of cycleStartsToMark) {
      const ovuOffset = Math.max(10, avgCycle - 14);
      const ovuDay = addDaysISO(cStart, ovuOffset);
      ovulationSet.add(ovuDay);
      for (let f = -5; f <= 1; f++) {
        fertileSet.add(addDaysISO(ovuDay, f));
      }
    }

    // Determine current phase
    const todayLog = logs[today];
    if (isPeriodFlow(todayLog?.flow) || (cycleDay >= 1 && cycleDay <= avgPeriod)) {
      phase = 'Menstrual';
    } else if (fertileSet.has(today) || ovulationSet.has(today)) {
      phase = 'Ovulation';
    } else if (cycleDay < Math.max(10, avgCycle - 14)) {
      phase = 'Follicular';
    } else {
      phase = 'Luteal';
    }
  }

  // Top symptoms across all logs
  const symptomCounts = {};
  for (const log of Object.values(logs)) {
    for (const sym of log.symptoms || []) {
      symptomCounts[sym] = (symptomCounts[sym] || 0) + 1;
    }
  }
  const topSymptoms = Object.entries(symptomCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return {
    settings,
    periods,
    avgCycle,
    avgPeriod,
    minCycle: cycleLengths.length ? Math.min(...cycleLengths) : null,
    maxCycle: cycleLengths.length ? Math.max(...cycleLengths) : null,
    cycleDay,
    phase,
    nextPeriodStart,
    daysUntilNext,
    predictedPeriodSet,
    fertileSet,
    ovulationSet,
    topSymptoms,
    latest,
  };
}

function ensureDateLog(state, dateIso) {
  if (!state.cycle.logsByDate[dateIso]) {
    state.cycle.logsByDate[dateIso] = {
      flow: 'none',
      pain: 0,
      symptoms: [],
      moods: [],
      relief: [],
      notes: '',
    };
  }
  return state.cycle.logsByDate[dateIso];
}

function openPeriodRangeModal(ctx) {
  const today = todayISO();
  const defLen = store.state.cycle.settings.periodLength || 5;
  const defStart = addDaysISO(today, -(defLen - 1));

  ctx.openModal('Log Period Range', `
    <form id="period-range-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label>Period Start Date</label>
          <input class="input" type="date" name="startDate" required value="${defStart}" />
        </div>
        <div class="field">
          <label>Period End Date</label>
          <input class="input" type="date" name="endDate" required value="${today}" />
        </div>
      </div>
      <div class="field">
        <label>Default Flow Level</label>
        <select class="input" name="flow">
          <option value="light">Light</option>
          <option value="medium" selected>Medium</option>
          <option value="heavy">Heavy</option>
        </select>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">Save Period</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#period-range-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const start = fd.get('startDate');
      const end = fd.get('endDate');
      const flow = fd.get('flow');
      if (!start || !end || end < start) {
        ctx.toast('End date must be on or after start date');
        return;
      }
      const span = diffDays(start, end);
      if (span > 20) {
        ctx.toast('Please enter a range of 20 days or fewer');
        return;
      }
      store.commit(s => {
        for (let i = 0; i <= span; i++) {
          const iso = addDaysISO(start, i);
          const log = ensureDateLog(s, iso);
          log.flow = flow;
        }
      }, { immediate: true });
      selectedDate = start;
      ctx.toast(`Logged ${span + 1}-day period`);
      ctx.closeModal();
    });
  });
}

function openCycleSettingsModal(ctx) {
  const s = store.state.cycle.settings;
  ctx.openModal('Cycle Tracker Settings', `
    <form id="cycle-settings-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label>Typical Cycle Length (days)</label>
          <input class="input" type="number" min="18" max="60" name="cycleLength" value="${s.cycleLength || 28}" />
        </div>
        <div class="field">
          <label>Typical Period Length (days)</label>
          <input class="input" type="number" min="1" max="14" name="periodLength" value="${s.periodLength || 5}" />
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:10px; padding:12px 14px; background:var(--surface-soft); border-radius:12px; border:1px solid var(--border-pink);">
        <label style="display:flex; align-items:center; justify-content:space-between; font-weight:700; cursor:pointer;">
          <span>Auto-calculate averages from my logged cycles</span>
          <input type="checkbox" name="autoCalculate" ${s.autoCalculate !== false ? 'checked' : ''} />
        </label>
        <label style="display:flex; align-items:center; justify-content:space-between; font-weight:700; cursor:pointer;">
          <span>Show estimated fertile window & ovulation</span>
          <input type="checkbox" name="showFertility" ${s.showFertility !== false ? 'checked' : ''} />
        </label>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-soft" id="cancel-modal">Cancel</button>
        <button type="submit" class="btn-primary">Save Settings</button>
      </div>
    </form>
  `, (body) => {
    body.querySelector('#cancel-modal').addEventListener('click', ctx.closeModal);
    body.querySelector('#cycle-settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.commit(st => {
        st.cycle.settings.cycleLength = Number(fd.get('cycleLength')) || 28;
        st.cycle.settings.periodLength = Number(fd.get('periodLength')) || 5;
        st.cycle.settings.autoCalculate = fd.get('autoCalculate') === 'on';
        st.cycle.settings.showFertility = fd.get('showFertility') === 'on';
      }, { immediate: true });
      ctx.toast('Cycle settings updated');
      ctx.closeModal();
    });
  });
}

function exportCycleCsv(ctx) {
  const logs = store.state.cycle.logsByDate || {};
  const dates = Object.keys(logs).sort().reverse();
  const csvEsc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'Flow', 'Pain (0-5)', 'Symptoms', 'Moods', 'Relief/Care', 'Notes'];
  const rows = dates.map(d => {
    const l = logs[d];
    return [
      csvEsc(d),
      csvEsc(l.flow || 'none'),
      l.pain || 0,
      csvEsc((l.symptoms || []).join('; ')),
      csvEsc((l.moods || []).join('; ')),
      csvEsc((l.relief || []).join('; ')),
      csvEsc(l.notes || ''),
    ].join(',');
  });
  const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pinkbloom-cycle-log-${todayISO()}.csv`;
  a.click();
  ctx.toast('Cycle report exported as CSV');
}

export function renderCycle(container, ctx) {
  const cycle = store.state.cycle;
  const info = computeCycleInsights(cycle);
  const today = todayISO();
  const todayLog = cycle.logsByDate[today];
  const todayHasPeriod = isPeriodFlow(todayLog?.flow);

  // Calendar grid dates for viewYear/viewMonth
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const monthLabel = firstOfMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const startDow = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const calCells = [];
  for (let i = 0; i < startDow; i++) calCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calCells.push({ day: d, iso });
  }

  const selLog = cycle.logsByDate[selectedDate] || {
    flow: 'none', pain: 0, symptoms: [], moods: [], relief: [], notes: '',
  };

  const nextCountdownText = info.daysUntilNext === null
    ? 'Log a period to predict'
    : info.daysUntilNext < 0
      ? `${Math.abs(info.daysUntilNext)}d late`
      : info.daysUntilNext === 0
        ? 'Expected today'
        : `In ${info.daysUntilNext} days`;

  container.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-icon-bubble badge-pink">${ICONS.droplet}</div>
        <div>
          <h2>Cycle & Period Tracker</h2>
          <p class="page-subtitle">Private, local-only period calendar, predictions, symptoms & cycle history</p>
        </div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn-primary btn-sm" id="btn-quick-period">
          ${todayHasPeriod ? '✓ Period Logged Today' : '+ Log Period Today'}
        </button>
        <button class="btn-soft btn-sm" id="btn-log-range">+ Log Period Range</button>
        <button class="btn-soft btn-sm" id="btn-cycle-csv">${ICONS.download} Export CSV</button>
        <button class="btn-soft btn-sm" id="btn-cycle-settings">${ICONS.settings} Settings</button>
      </div>
    </div>

    <!-- Top Cycle Status & Predictions -->
    <div class="stats-grid">
      <div class="bubble-card stat-card">
        <div class="stat-icon badge-pink">${ICONS.droplet}</div>
        <div>
          <div class="stat-value">${info.cycleDay ? `Day ${info.cycleDay}` : '—'}</div>
          <div class="stat-label">${info.phase ? `${info.phase} Phase` : 'No cycle logged yet'}</div>
        </div>
      </div>

      <div class="bubble-card stat-card">
        <div class="stat-icon badge-peach">${ICONS.calendar}</div>
        <div>
          <div class="stat-value">${nextCountdownText}</div>
          <div class="stat-label">${info.nextPeriodStart ? `Next est: ${info.nextPeriodStart}` : 'Next Period'}</div>
        </div>
      </div>

      <div class="bubble-card stat-card">
        <div class="stat-icon badge-lilac">${ICONS.clock}</div>
        <div>
          <div class="stat-value">${info.avgCycle}d / ${info.avgPeriod}d</div>
          <div class="stat-label">Avg Cycle / Period</div>
        </div>
      </div>

      <div class="bubble-card stat-card">
        <div class="stat-icon badge-mint">${ICONS.sparkle}</div>
        <div>
          <div class="stat-value">${info.periods.length}</div>
          <div class="stat-label">Logged Cycles</div>
        </div>
      </div>
    </div>

    ${info.phase ? `
      <div class="bubble-card" style="margin-bottom:18px; padding:14px 18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
        <div>
          <span class="pill pill-red" style="margin-right:8px;">${info.phase} Phase</span>
          <span style="font-size:0.88rem; font-weight:600; color:var(--text-main);">${PHASE_TIPS[info.phase]}</span>
        </div>
        ${info.settings.showFertility && info.latest ? `
          <span class="pill pill-pink">Est. Ovulation: ${addDaysISO(info.latest.start, Math.max(10, info.avgCycle - 14))}</span>
        ` : ''}
      </div>
    ` : ''}

    <!-- Main Calendar + Daily Log Split -->
    <div class="cycle-layout">
      <!-- Left: Monthly Calendar -->
      <div class="bubble-card">
        <div class="card-header">
          <div style="display:flex; align-items:center; gap:8px;">
            <button class="icon-btn" id="cal-prev">‹</button>
            <h3 style="min-width:155px; justify-content:center;">${monthLabel}</h3>
            <button class="icon-btn" id="cal-next">›</button>
          </div>
          <button class="btn-soft btn-xs" id="cal-today">Today</button>
        </div>

        <div class="cycle-cal-weekdays">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
        </div>

        <div class="cycle-cal-grid">
          ${calCells.map(cell => {
            if (!cell) return `<div class="cycle-day empty"></div>`;
            const log = cycle.logsByDate[cell.iso];
            const hasFlow = isPeriodFlow(log?.flow);
            const isSpotting = log?.flow === 'spotting';
            const isPredicted = !hasFlow && info.predictedPeriodSet.has(cell.iso);
            const isOvu = info.settings.showFertility && info.ovulationSet.has(cell.iso);
            const isFertile = info.settings.showFertility && !hasFlow && !isOvu && info.fertileSet.has(cell.iso);
            const hasDetails = Boolean((log?.symptoms?.length || log?.moods?.length || log?.notes || log?.pain > 0));
            const isToday = cell.iso === today;
            const isSel = cell.iso === selectedDate;

            const classes = [
              'cycle-day',
              hasFlow ? `flow-${log.flow}` : '',
              isSpotting ? 'flow-spotting' : '',
              isPredicted ? 'predicted-period' : '',
              isFertile ? 'fertile-day' : '',
              isOvu ? 'ovulation-day' : '',
              isToday ? 'is-today' : '',
              isSel ? 'is-selected' : '',
            ].filter(Boolean).join(' ');

            return `
              <button class="${classes}" data-cal-date="${cell.iso}">
                <span class="cycle-day-num">${cell.day}</span>
                <span class="cycle-day-marks">
                  ${hasFlow ? '●' : isSpotting ? '◦' : isOvu ? '✦' : ''}
                  ${hasDetails ? '·' : ''}
                </span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="cycle-legend">
          <span class="legend-item"><i class="leg-dot leg-period"></i> Period</span>
          <span class="legend-item"><i class="leg-dot leg-predicted"></i> Predicted</span>
          ${info.settings.showFertility ? `
            <span class="legend-item"><i class="leg-dot leg-fertile"></i> Fertile</span>
            <span class="legend-item"><i class="leg-dot leg-ovu"></i> Est. Ovulation</span>
          ` : ''}
          <span class="legend-item"><i class="leg-dot leg-note"></i> Logged Note/Symptom</span>
        </div>
      </div>

      <!-- Right: Daily Cycle Log for Selected Date -->
      <div class="bubble-card">
        <div class="card-header">
          <h3>Daily Log · ${selectedDate}${selectedDate === today ? ' (Today)' : ''}</h3>
          ${(selLog.flow !== 'none' || selLog.pain > 0 || selLog.symptoms.length || selLog.moods.length || selLog.notes)
            ? `<button class="btn-danger-soft btn-xs" id="btn-clear-day">Clear Day</button>` : ''}
        </div>

        <div class="form-grid">
          <div class="field">
            <label>Flow Level</label>
            <div class="chip-group">
              ${FLOW_LEVELS.map(f => `
                <button type="button" class="cycle-chip ${selLog.flow === f.id ? 'active' : ''}" data-set-flow="${f.id}">
                  ${f.label}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label>Pain / Cramp Intensity (${selLog.pain || 0} / 5)</label>
            <div class="chip-group">
              ${[0, 1, 2, 3, 4, 5].map(n => `
                <button type="button" class="cycle-chip ${Number(selLog.pain || 0) === n ? 'active' : ''}" data-set-pain="${n}">
                  ${n === 0 ? 'None' : n}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label>Physical Symptoms</label>
            <div class="chip-group">
              ${SYMPTOMS.map(sym => `
                <button type="button" class="cycle-chip ${(selLog.symptoms || []).includes(sym) ? 'active' : ''}" data-toggle-arr="symptoms::${escapeHtml(sym)}">
                  ${escapeHtml(sym)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label>Mood & Energy</label>
            <div class="chip-group">
              ${MOODS.map(m => `
                <button type="button" class="cycle-chip ${(selLog.moods || []).includes(m) ? 'active' : ''}" data-toggle-arr="moods::${escapeHtml(m)}">
                  ${escapeHtml(m)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label>Care & Relief</label>
            <div class="chip-group">
              ${RELIEF.map(r => `
                <button type="button" class="cycle-chip ${(selLog.relief || []).includes(r) ? 'active' : ''}" data-toggle-arr="relief::${escapeHtml(r)}">
                  ${escapeHtml(r)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field">
            <label>Notes for ${selectedDate}</label>
            <textarea class="input" id="cycle-day-notes" style="min-height:70px;" placeholder="Sleep, triggers, medication timing, doctor notes...">${escapeHtml(selLog.notes || '')}</textarea>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom: Cycle History & Insights -->
    <div class="dashboard-grid" style="margin-top:18px;">
      <div class="bubble-card">
        <div class="card-header">
          <h3>Period History</h3>
          <span class="pill pill-pink">${info.periods.length} recorded</span>
        </div>
        ${info.periods.length === 0 ? `
          <div class="empty-state" style="padding:22px;">
            Log your current or past periods using the calendar or "+ Log Period Range" to track your history & predictions.
          </div>
        ` : `
          <div class="table-wrap">
            <table class="tracksheet-table">
              <thead>
                <tr>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Period Length</th>
                  <th>Cycle Length</th>
                </tr>
              </thead>
              <tbody>
                ${[...info.periods].reverse().map(p => `
                  <tr>
                    <td><strong>${p.start}</strong></td>
                    <td>${p.end}</td>
                    <td><span class="pill pill-pink">${p.duration} days</span></td>
                    <td>${p.cycleLengthFromPrev ? `<span class="pill pill-lilac">${p.cycleLengthFromPrev} days</span>` : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="bubble-card">
        <div class="card-header">
          <h3>Cycle Insights & Top Symptoms</h3>
        </div>
        <div class="form-grid" style="gap:10px;">
          <div style="display:flex; justify-content:space-between; padding:10px 12px; border-radius:10px; background:var(--surface-elevated); border:1px solid var(--border-pink);">
            <span style="font-weight:700; color:var(--text-muted);">Cycle Length Range</span>
            <strong>${info.minCycle ? `${info.minCycle} – ${info.maxCycle} days` : `${info.avgCycle} days (default)`}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; padding:10px 12px; border-radius:10px; background:var(--surface-elevated); border:1px solid var(--border-pink);">
            <span style="font-weight:700; color:var(--text-muted);">Average Period Duration</span>
            <strong>${info.avgPeriod} days</strong>
          </div>
          <div>
            <div style="font-size:0.78rem; font-weight:800; color:var(--text-muted); margin-bottom:8px;">MOST FREQUENT SYMPTOMS</div>
            ${info.topSymptoms.length === 0 ? `
              <div style="font-size:0.84rem; color:var(--text-soft); font-weight:600;">Log symptoms on any day to see patterns here.</div>
            ` : `
              <div style="display:flex; flex-wrap:wrap; gap:6px;">
                ${info.topSymptoms.map(([sym, count]) => `
                  <span class="pill pill-pink">${escapeHtml(sym)} · ${count}d</span>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `;

  // Header buttons
  container.querySelector('#btn-quick-period').addEventListener('click', () => {
    store.commit(s => {
      const log = ensureDateLog(s, today);
      log.flow = isPeriodFlow(log.flow) ? 'none' : 'medium';
    }, { immediate: true });
    selectedDate = today;
    ctx.toast(todayHasPeriod ? 'Removed today’s period flow' : 'Period logged for today');
  });

  container.querySelector('#btn-log-range').addEventListener('click', () => openPeriodRangeModal(ctx));
  container.querySelector('#btn-cycle-csv').addEventListener('click', () => exportCycleCsv(ctx));
  container.querySelector('#btn-cycle-settings').addEventListener('click', () => openCycleSettingsModal(ctx));

  // Calendar navigation
  container.querySelector('#cal-prev').addEventListener('click', () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    renderCycle(container, ctx);
  });
  container.querySelector('#cal-next').addEventListener('click', () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    renderCycle(container, ctx);
  });
  container.querySelector('#cal-today').addEventListener('click', () => {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    selectedDate = todayISO();
    renderCycle(container, ctx);
  });

  container.querySelectorAll('[data-cal-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDate = btn.dataset.calDate;
      renderCycle(container, ctx);
    });
  });

  // Daily log interactions
  container.querySelectorAll('[data-set-flow]').forEach(btn => {
    btn.addEventListener('click', () => {
      const flow = btn.dataset.setFlow;
      store.commit(s => { ensureDateLog(s, selectedDate).flow = flow; });
    });
  });

  container.querySelectorAll('[data-set-pain]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pain = Number(btn.dataset.setPain);
      store.commit(s => { ensureDateLog(s, selectedDate).pain = pain; });
    });
  });

  container.querySelectorAll('[data-toggle-arr]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [field, val] = btn.dataset.toggleArr.split('::');
      store.commit(s => {
        const log = ensureDateLog(s, selectedDate);
        log[field] = log[field] || [];
        const idx = log[field].indexOf(val);
        if (idx >= 0) log[field].splice(idx, 1);
        else log[field].push(val);
      });
    });
  });

  const notesEl = container.querySelector('#cycle-day-notes');
  notesEl.addEventListener('change', () => {
    store.commit(s => {
      ensureDateLog(s, selectedDate).notes = notesEl.value.trim();
    }, { silent: true });
    ctx.toast('Cycle note saved');
  });

  container.querySelector('#btn-clear-day')?.addEventListener('click', () => {
    store.commit(s => {
      delete s.cycle.logsByDate[selectedDate];
    });
    ctx.toast(`Cleared log for ${selectedDate}`);
  });
}
