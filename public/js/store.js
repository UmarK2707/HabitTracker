// Persistent State Store for PinkBloom (Disk JSON via Node server + localStorage mirror)

const LOCAL_BACKUP_KEY = 'pinkbloom_local_mirror_v1';

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO, deltaDays) {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return todayISO(dt);
}

export function getWeekDates(weekOffset = 0) {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day === 0 ? -6 : 1 - day) + weekOffset * 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    days.push({
      iso: todayISO(dt),
      short: dt.toLocaleDateString(undefined, { weekday: 'short' }),
      num: dt.getDate(),
      monthShort: dt.toLocaleDateString(undefined, { month: 'short' }),
    });
  }
  return days;
}

export function formatMinutes(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  if (total < 60) return `${total}m`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatDurationSec(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = n => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date(`${todayISO()}T00:00:00`);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createDefaultState() {
  const today = todayISO();
  const in3Days = addDaysISO(today, 3);
  const in7Days = addDaysISO(today, 7);
  const in14Days = addDaysISO(today, 14);
  const yesterday = addDaysISO(today, -1);

  const pThesis = 'proj_thesis';
  const pIntern = 'proj_internship';
  const pCoding = 'proj_coding';
  const pLearning = 'proj_learning';

  const t1 = 'task_thesis_1';
  const t2 = 'task_thesis_2';
  const t3 = 'task_intern_1';
  const t4 = 'task_coding_1';
  const t5 = 'task_learning_1';

  return {
    version: 1,
    settings: {
      bubblesEnabled: true,
      soundEnabled: true,
      userName: '',
    },
    moodByDate: {},
    projects: [
      {
        id: pThesis,
        name: 'Thesis',
        emoji: '🎓',
        color: 'pink',
        description: 'Research, literature review, experiments, and chapter drafts.',
        tasks: [
          {
            id: t1,
            title: 'Outline Chapter 2 Literature Review',
            priority: 'high',
            status: 'in_progress',
            estimatedMin: 120,
            workedMin: 45,
            dueDate: in3Days,
            notes: 'Group papers by methodology and highlight key gaps.',
          },
          {
            id: t2,
            title: 'Summarize 5 core papers in reference manager',
            priority: 'medium',
            status: 'todo',
            estimatedMin: 90,
            workedMin: 0,
            dueDate: in7Days,
            notes: '',
          },
        ],
        deadlines: [
          {
            id: uid('dl'),
            title: 'Submit Chapter 2 draft to advisor',
            dueDate: in7Days,
            priority: 'high',
            done: false,
            notes: 'Send PDF + slide summary 24h before meeting.',
          },
        ],
        meetings: [
          {
            id: uid('mtg'),
            title: 'Weekly Thesis Advisor Sync',
            date: in3Days,
            time: '14:00',
            attendees: 'Advisor',
            preps: [
              { id: uid('pr'), text: 'Prepare 3-slide progress update', done: false },
              { id: uid('pr'), text: 'List 2 open methodology questions', done: true },
            ],
            notes: 'Discuss baseline comparison metrics and timeline for experiments.',
            actionItems: ['Share updated bibliography document'],
          },
        ],
        notes: [
          {
            id: uid('note'),
            title: 'Key Research Questions',
            topic: 'Methodology',
            tags: ['thesis', 'ideas', 'chapter-1'],
            content: '1. Keep hypotheses crisp and measurable.\n2. Document every ablation experiment in the tracksheet.',
            updatedAt: new Date().toISOString(),
          },
        ],
        tracksheet: [
          {
            id: uid('tr'),
            date: yesterday,
            hoursWorked: 1.5,
            taskWorkedOn: 'Outline Chapter 2 Literature Review',
            notes: 'Drafted section headings and pulled 6 key citations.',
            reminder: 'Check formatting guidelines for citations',
            reminderDone: false,
          },
        ],
      },
      {
        id: pIntern,
        name: 'Internship',
        emoji: '💼',
        color: 'lilac',
        description: 'Work deliverables, team standups, and mentor feedback.',
        tasks: [
          {
            id: t3,
            title: 'Prepare sprint demo slides',
            priority: 'high',
            status: 'todo',
            estimatedMin: 60,
            workedMin: 15,
            dueDate: in3Days,
            notes: 'Include before/after screenshots.',
          },
        ],
        deadlines: [
          {
            id: uid('dl'),
            title: 'Mid-internship check-in presentation',
            dueDate: in14Days,
            priority: 'medium',
            done: false,
            notes: '',
          },
        ],
        meetings: [],
        notes: [
          {
            id: uid('note'),
            title: 'Onboarding & Team Links',
            topic: 'General',
            tags: ['onboarding', 'team'],
            content: 'Keep track of mentor tips, PR conventions, and weekly goals here.',
            updatedAt: new Date().toISOString(),
          },
        ],
        tracksheet: [],
      },
      {
        id: pCoding,
        name: 'Coding',
        emoji: '💻',
        color: 'sky',
        description: 'Side projects, algorithms, and portfolio builds.',
        tasks: [
          {
            id: t4,
            title: 'Refactor API helper & write unit tests',
            priority: 'medium',
            status: 'todo',
            estimatedMin: 75,
            workedMin: 0,
            dueDate: in7Days,
            notes: '',
          },
        ],
        deadlines: [],
        meetings: [],
        notes: [],
        tracksheet: [],
      },
      {
        id: pLearning,
        name: 'Learning',
        emoji: '📚',
        color: 'mint',
        description: 'Courses, books, tutorials, and personal skill growth.',
        tasks: [
          {
            id: t5,
            title: 'Complete Module 3 lecture & exercises',
            priority: 'low',
            status: 'todo',
            estimatedMin: 60,
            workedMin: 20,
            dueDate: '',
            notes: '',
          },
        ],
        deadlines: [],
        meetings: [],
        notes: [],
        tracksheet: [],
      },
    ],
    // Planner: map of YYYY-MM-DD -> { focus: string, items: [{ id, projectId, taskId, timeBlock: 'morning'|'afternoon'|'evening' }] }
    plannerByDate: {
      [today]: {
        focus: 'Make steady progress and take mindful breaks 🌸',
        items: [
          { id: uid('pl'), projectId: pThesis, taskId: t1, timeBlock: 'morning' },
          { id: uid('pl'), projectId: pIntern, taskId: t3, timeBlock: 'afternoon' },
        ],
      },
    },
    // Personal Habit Tracker
    habits: [
      { id: uid('hab'), name: 'Take Supplements', emoji: '💊', color: 'pink', period: 'Morning', reminderTime: '08:30', completedDates: [yesterday] },
      { id: uid('hab'), name: '10-Min Meditation', emoji: '🧘‍♀️', color: 'lilac', period: 'Morning', reminderTime: '09:00', completedDates: [yesterday] },
      { id: uid('hab'), name: 'Drink 8 Glasses of Water', emoji: '💧', color: 'sky', period: 'Anytime', reminderTime: '14:00', completedDates: [yesterday] },
      { id: uid('hab'), name: 'Stretch / Walk Outside', emoji: '🚶‍♀️', color: 'mint', period: 'Afternoon', reminderTime: '17:00', completedDates: [] },
      { id: uid('hab'), name: 'Evening Skincare Routine', emoji: '🧴', color: 'peach', period: 'Evening', reminderTime: '21:30', completedDates: [yesterday] },
    ],
    // Work Clock active state (persisted so reload/close doesn't lose running timer!)
    activeTimer: {
      status: 'idle', // 'idle' | 'working' | 'break' | 'paused'
      mode: 'stopwatch', // 'stopwatch' | 'pomodoro'
      focusDurationMin: 25,
      breakDurationMin: 5,
      projectId: pThesis,
      taskId: t1,
      customTaskName: '',
      sessionStartedAt: null,
      segmentStartedAt: null,
      accumulatedWorkSec: 0,
      accumulatedBreakSec: 0,
      breakSegmentStartedAt: null,
      notes: '',
    },
    // Completed Work Clock sessions history
    workSessions: [
      {
        id: uid('sess'),
        date: yesterday,
        startedAt: `${yesterday}T10:00:00.000Z`,
        endedAt: `${yesterday}T10:50:00.000Z`,
        projectId: pThesis,
        projectName: 'Thesis',
        taskId: t1,
        taskTitle: 'Outline Chapter 2 Literature Review',
        workSec: 2700,
        breakSec: 300,
        notes: 'Great focus session!',
      },
    ],
    // Period & Cycle Tracker
    cycle: {
      settings: {
        cycleLength: 28,
        periodLength: 5,
        autoCalculate: true,
        showFertility: true,
      },
      // Map of YYYY-MM-DD -> { flow: 'none'|'spotting'|'light'|'medium'|'heavy', pain: 0..5, symptoms: [], moods: [], relief: [], notes: '' }
      logsByDate: {},
    },
  };
}

function isLocalNodeBackend() {
  const { hostname, port, protocol } = window.location;
  return (protocol === 'http:' || protocol === 'https:') &&
    (hostname === 'localhost' || hostname === '127.0.0.1') &&
    port === '3456';
}

class Store {
  constructor() {
    this.state = null;
    this.listeners = new Set();
    this.saveTimer = null;
    this.saveStatusCb = null;
    this.hasLocalServer = false;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onSaveStatus(fn) {
    this.saveStatusCb = fn;
  }

  setSaveStatus(status, text) {
    if (this.saveStatusCb) this.saveStatusCb(status, text);
  }

  readLocalMirror() {
    try {
      const raw = localStorage.getItem(LOCAL_BACKUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  writeLocalMirror() {
    if (!this.state) return false;
    try {
      this.state.lastSavedAt = new Date().toISOString();
      localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(this.state));
      return true;
    } catch (err) {
      console.error('localStorage save error:', err);
      return false;
    }
  }

  async load() {
    // 1. Always read localStorage first as primary client-side source of truth
    const localData = this.readLocalMirror();

    // 2. Only probe /api/data when running on the local Node server (zero network calls on Vercel/static hosts)
    if (isLocalNodeBackend()) {
      try {
        const res = await fetch('/api/data', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          this.hasLocalServer = true;
          if (json.exists && json.data) {
            this.state = this.normalize(json.data);
            this.writeLocalMirror();
            this.setSaveStatus('saved', 'Saved locally & to disk');
            return this.state;
          }
        }
      } catch {
        this.hasLocalServer = false;
      }
    }

    if (localData) {
      this.state = this.normalize(localData);
    } else {
      this.state = createDefaultState();
      this.writeLocalMirror();
    }

    if (this.hasLocalServer) {
      await this.saveToLocalServer();
    } else {
      this.setSaveStatus('saved', 'Saved in browser');
    }
    return this.state;
  }

  normalize(data) {
    const def = createDefaultState();
    const merged = {
      ...def,
      ...data,
      settings: { ...def.settings, ...(data.settings || {}) },
      activeTimer: { ...def.activeTimer, ...(data.activeTimer || {}) },
      projects: Array.isArray(data.projects) ? data.projects : def.projects,
      habits: Array.isArray(data.habits) ? data.habits : def.habits,
      workSessions: Array.isArray(data.workSessions) ? data.workSessions : [],
      plannerByDate: data.plannerByDate || {},
      moodByDate: data.moodByDate || {},
      cycle: {
        settings: { ...def.cycle.settings, ...(data.cycle?.settings || {}) },
        logsByDate: data.cycle?.logsByDate || {},
      },
    };
    merged.projects = merged.projects.map(p => ({
      tasks: [],
      deadlines: [],
      meetings: [],
      notes: [],
      tracksheet: [],
      ...p,
    }));
    return merged;
  }

  commit(mutator, { immediate = false, silent = false } = {}) {
    if (typeof mutator === 'function') {
      mutator(this.state);
    }
    // Always persist synchronously to localStorage immediately
    const ok = this.writeLocalMirror();
    if (!ok) {
      this.setSaveStatus('error', 'Browser storage full');
    } else if (this.hasLocalServer) {
      this.scheduleLocalServerSave(immediate);
    } else {
      this.setSaveStatus('saved', 'Saved in browser');
    }

    if (!silent) {
      this.listeners.forEach(fn => fn(this.state));
    }
  }

  scheduleLocalServerSave(immediate = false) {
    this.setSaveStatus('saving', 'Saving...');
    clearTimeout(this.saveTimer);
    if (immediate) {
      this.saveToLocalServer();
    } else {
      this.saveTimer = setTimeout(() => this.saveToLocalServer(), 350);
    }
  }

  async saveToLocalServer() {
    if (!this.state || !this.hasLocalServer) return;
    try {
      const res = await fetch('/api/data', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.state),
      });
      if (!res.ok) throw new Error('Save failed');
      this.setSaveStatus('saved', 'Saved locally & to disk');
    } catch {
      this.hasLocalServer = false;
      this.setSaveStatus('saved', 'Saved in browser');
    }
  }

  async saveNow() {
    this.writeLocalMirror();
    if (this.hasLocalServer) {
      await this.saveToLocalServer();
    } else {
      this.setSaveStatus('saved', 'Saved in browser');
    }
  }

  flushLocal() {
    this.writeLocalMirror();
  }

  // Convenience selectors
  getProject(id) {
    return this.state.projects.find(p => p.id === id);
  }

  getTask(projectId, taskId) {
    const p = this.getProject(projectId);
    return p ? p.tasks.find(t => t.id === taskId) : null;
  }

  getAllRemainingTasks() {
    const out = [];
    for (const p of this.state.projects) {
      for (const t of p.tasks) {
        if (t.status !== 'done') {
          out.push({ project: p, task: t });
        }
      }
    }
    return out;
  }

  getProjectTotals(project) {
    let est = 0;
    let worked = 0;
    let doneCount = 0;
    for (const t of project.tasks) {
      est += Number(t.estimatedMin) || 0;
      worked += Number(t.workedMin) || 0;
      if (t.status === 'done') doneCount++;
    }
    return { est, worked, doneCount, totalCount: project.tasks.length };
  }

  getGlobalTotals() {
    let est = 0;
    let worked = 0;
    let doneCount = 0;
    let totalCount = 0;
    for (const p of this.state.projects) {
      const pt = this.getProjectTotals(p);
      est += pt.est;
      worked += pt.worked;
      doneCount += pt.doneCount;
      totalCount += pt.totalCount;
    }
    return { est, worked, doneCount, totalCount };
  }
}

export const store = new Store();
