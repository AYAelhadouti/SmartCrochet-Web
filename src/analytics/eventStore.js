// Single source of truth for recorded crochet events (powers the Analytics dashboard).
//
// Event shape (one per stitch or row change, from any source):
// {
//   id:            string
//   type:          'stitch' | 'row'
//   count:         number   // +1 normally, -1 for an undo, >1 if the Smart Hook batches
//   ts:            number   // epoch ms
//   projectId:     string   // always the parent project
//   subprojectId?: string   // set when counting a part
//   sessionId:     string   // 's<id>' for a counting session from the sessions table,
//                           // otherwise assigned automatically (see SESSION_TIMEOUT_MS)
//   stitchType?:   'sc' | 'hdc' | 'dc' | 'tr' | 'ch' | 'sl'
//   source:        'device' | 'manual' | 'edit' | 'mock'
// }
//
// Events are saved in the stitch_events table (see DatabaseService) so the
// dashboard keeps its history between visits and is included in backups.
//
// Which projects exist is NOT stored here: the dashboard reads the project
// list from ProjectContext and ignores events of projects that no longer exist.
import { create } from 'zustand';
import { SESSION_TIMEOUT_MS } from './config';
import databaseService from '../services/database/DatabaseService';

const uid = () => {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

// Key used to group events of one counting session from the sessions table.
export const sessionKey = (dbSessionId) => (dbSessionId == null ? null : `s${dbSessionId}`);

const useEventStore = create((set, get) => ({
  events: [],
  loadedKey: null, // which project ids have been loaded from the database
  loadSeq: 0, // only the newest database load may update the events
  // projectId -> { sessionId, lastTs }
  openSessions: {},
  simulation: null, // { projectId, timer }

  // Load saved events (counter taps / Smart Hook counts from previous visits) for these projects.
  // replace: true -> use exactly what the database has (after a sync), dropping
  // anything held in memory, so every device groups stitches the same way.
  loadFromDb: async (projectIds, { force = false, replace = false } = {}) => {
    const ids = [...new Set(projectIds.map(String))].sort();
    const key = ids.join(',');
    if (!force && get().loadedKey === key) return;
    const seq = get().loadSeq + 1;
    set({ loadedKey: key, loadSeq: seq });
    const res = await databaseService.getStitchEvents(ids);
    if (!res?.success || get().loadSeq !== seq) return; // a newer load has started: ignore this one
    if (replace) {
      set({ events: [...res.events].sort((a, b) => a.ts - b.ts) });
      return;
    }
    set((s) => {
      const known = new Set(res.events.map((e) => e.id));
      // keep anything recorded in this visit that isn't in the DB result yet
      const merged = [...res.events, ...s.events.filter((e) => !known.has(e.id))].sort((a, b) => a.ts - b.ts);
      return { events: merged };
    });
  },

  // Re-read from the database (e.g. after a restore from backup).
  reload: () => {
    const key = get().loadedKey;
    set({ events: [], openSessions: {} });
    if (key) get().loadFromDb(key.split(','), { force: true, replace: true });
  },

  // Low-level: append any event. Assigns a session if none given.
  record: (partial) => {
    const ts = partial.ts ?? Date.now();
    const projectId = String(partial.projectId);
    const open = get().openSessions[projectId];
    let sessionId = partial.sessionId;
    if (!sessionId) {
      sessionId = open && ts - open.lastTs < SESSION_TIMEOUT_MS ? open.sessionId : uid();
    }
    const event = {
      id: uid(),
      count: 1,
      source: 'manual',
      ...partial,
      projectId,
      subprojectId: partial.subprojectId != null ? String(partial.subprojectId) : undefined,
      ts,
      sessionId,
    };
    set((s) => ({
      events: [...s.events, event],
      openSessions: { ...s.openSessions, [projectId]: { sessionId, lastTs: ts } },
    }));
    if (event.source !== 'mock') databaseService.addStitchEvent(event); // persist (fire and forget)
    return event;
  },

  // source: 'manual' (counter +/- tap or keyboard), 'edit' (number typed in: counts
  // toward totals but not toward speed/time), 'device' (Smart Hook), 'mock' (simulation).
  // stitchType is left empty for counter taps (the counter doesn't know it); the device can send it.
  recordStitch: ({ projectId, subprojectId, sessionId, count = 1, stitchType, source = 'manual', ts }) =>
    get().record({ type: 'stitch', projectId, subprojectId, sessionId, count, stitchType, source, ts }),

  recordRow: ({ projectId, subprojectId, sessionId, count = 1, source = 'manual', ts }) =>
    get().record({ type: 'row', projectId, subprojectId, sessionId, count, source, ts }),

  // Explicitly close a session (End session, starting another session, device disconnect).
  endSession: (projectId) =>
    set((s) => {
      const next = { ...s.openSessions };
      delete next[String(projectId)];
      return { openSessions: next };
    }),

  // A counting session was deleted from Session history: drop its events too.
  forgetSession: (dbSessionId) => {
    const key = sessionKey(dbSessionId);
    set((s) => ({ events: s.events.filter((e) => e.sessionId !== key) }));
  },

  forgetSubproject: (subprojectId) => {
    const sid = String(subprojectId);
    set((s) => ({ events: s.events.filter((e) => String(e.subprojectId) !== sid) }));
  },

  // Call when a project is deleted so its recorded events are dropped too.
  forgetProject: (projectId) => {
    const pid = String(projectId);
    if (get().simulation?.projectId === pid) get().stopSimulation();
    set((s) => {
      const open = { ...s.openSessions };
      delete open[pid];
      return { events: s.events.filter((e) => e.projectId !== pid), openSessions: open };
    });
  },

  // ---- Dummy live feed (demo mode): a stitch every ~3–6 s, a row every 20 stitches ----
  startSimulation: (projectId) => {
    get().stopSimulation();
    const pid = String(projectId);
    const types = ['sc', 'sc', 'sc', 'hdc', 'dc'];
    let n = 0;
    const tick = () => {
      get().recordStitch({ projectId: pid, stitchType: types[Math.floor(Math.random() * types.length)], source: 'mock' });
      n += 1;
      if (n % 20 === 0) get().recordRow({ projectId: pid, source: 'mock' });
      const timer = setTimeout(tick, 3000 + Math.random() * 3000);
      set({ simulation: { projectId: pid, timer } });
    };
    tick();
  },

  stopSimulation: () => {
    const sim = get().simulation;
    if (sim) {
      clearTimeout(sim.timer);
      get().endSession(sim.projectId);
    }
    set({ simulation: null });
  },
}));

export default useEventStore;
