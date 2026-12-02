import { mergeSnapshots } from '../syncMerge';

const P = (id, extra = {}) => ({ id, user_id: 'u1', name: `P${id}`, rows: 0, stitches: 0, created_at: '2026-11-20 10:00:00', updated_at: '2026-11-20 10:00:00', ...extra });
const S = (id, projectId, extra = {}) => ({ id, project_id: projectId, name: `S${id}`, rows: 0, created_at: '2026-11-20 10:00:00', updated_at: '2026-11-20 10:00:00', ...extra });
const SES = (id, scope, start, extra = {}) => ({ id, project_id: scope, start_time: start, end_time: null, total_stitches: 0, total_rows: 0, ...extra });
const E = (uid, projectId, extra = {}) => ({ event_uid: uid, project_id: projectId, subproject_id: null, session_id: 0, session_key: 'k', type: 'stitch', count: 1, ts: 1, ...extra });

describe('mergeSnapshots', () => {
  test('stitch history from both devices is combined (nothing lost)', () => {
    const base = { projects: [P(1)] };
    const phone = { ...base, stitchEvents: [E('a', 1), E('b', 1)] };
    const web = { ...base, stitchEvents: [E('a', 1), E('c', 1)] };
    const { snapshot, localContributed } = mergeSnapshots(phone, web);
    expect(snapshot.stitchEvents.map((e) => e.event_uid).sort()).toEqual(['a', 'b', 'c']);
    expect(localContributed).toBe(true);
  });

  test('nothing new locally -> merged copy equals the remote one', () => {
    const snap = { projects: [P(1)], stitchEvents: [E('a', 1)] };
    const { snapshot, localContributed } = mergeSnapshots(snap, snap);
    expect(localContributed).toBe(false);
    expect(snapshot.stitchEvents).toHaveLength(1);
  });

  test('same project on both: the most recently changed copy wins', () => {
    const local = { projects: [P(1, { rows: 9, updated_at: '2026-11-20 12:00:00' })] };
    const remote = { projects: [P(1, { rows: 4, updated_at: '2026-11-20 11:00:00' })] };
    expect(mergeSnapshots(local, remote).snapshot.projects[0].rows).toBe(9);
    expect(mergeSnapshots(remote, local).snapshot.projects[0].rows).toBe(9);
  });

  test('a project deleted on one device is not brought back by the other', () => {
    const local = { projects: [P(1), P(2)], stitchEvents: [E('x', 2)] };
    const remote = { projects: [P(1)], deleted: { projects: [2] } };
    const { snapshot } = mergeSnapshots(local, remote);
    expect(snapshot.projects.map((p) => p.id)).toEqual([1]);
    expect(snapshot.stitchEvents).toHaveLength(0);
    expect(snapshot.deleted.projects).toEqual([2]);
  });

  test('a deletion made here is kept and reported as a local change', () => {
    const local = { projects: [P(1)], deleted: { projects: [2] } };
    const remote = { projects: [P(1), P(2)] };
    const { snapshot, localContributed } = mergeSnapshots(local, remote);
    expect(snapshot.projects.map((p) => p.id)).toEqual([1]);
    expect(localContributed).toBe(true);
  });

  test('two different projects created on two devices with the same id are both kept', () => {
    const local = {
      projects: [P(1), P(2, { name: 'Hat', created_at: '2026-11-21 09:00:00' })],
      subprojects: [S(5, 2, { created_at: '2026-11-21 09:05:00' })],
      sessions: [SES(7, 2, '2026-11-21 09:10:00')],
      stitchEvents: [E('h1', 2, { session_id: 7, session_key: 's7' }), E('h2', 2, { subproject_id: 5 })],
    };
    const remote = {
      projects: [P(1), P(2, { name: 'Scarf', created_at: '2026-11-21 08:00:00' })],
      sessions: [SES(7, 2, '2026-11-21 08:10:00')],
      stitchEvents: [E('s1', 2, { session_id: 7, session_key: 's7' })],
    };
    const { snapshot } = mergeSnapshots(local, remote);
    const hat = snapshot.projects.find((p) => p.name === 'Hat');
    const scarf = snapshot.projects.find((p) => p.name === 'Scarf');
    expect(scarf.id).toBe(2);
    expect(hat.id).not.toBe(2);
    // the Hat's part, session and stitches follow it to its new id
    expect(snapshot.subprojects.find((s) => s.id === 5).project_id).toBe(hat.id);
    const hatSession = snapshot.sessions.find((s) => s.start_time === '2026-11-21 09:10:00');
    expect(hatSession.project_id).toBe(hat.id);
    expect(hatSession.id).not.toBe(7);
    const h1 = snapshot.stitchEvents.find((e) => e.event_uid === 'h1');
    expect(h1.project_id).toBe(hat.id);
    expect(h1.session_id).toBe(hatSession.id);
    expect(h1.session_key).toBe(`s${hatSession.id}`);
    expect(snapshot.stitchEvents.find((e) => e.event_uid === 's1').project_id).toBe(2);
  });

  test('same session on both: the finished copy wins', () => {
    const open = SES(3, 1, '2026-11-21 08:00:00');
    const done = { ...open, end_time: '2026-11-21 08:30:00', total_stitches: 40 };
    const a = mergeSnapshots({ projects: [P(1)], sessions: [open] }, { projects: [P(1)], sessions: [done] });
    expect(a.snapshot.sessions[0].end_time).toBe('2026-11-21 08:30:00');
    const b = mergeSnapshots({ projects: [P(1)], sessions: [done] }, { projects: [P(1)], sessions: [open] });
    expect(b.snapshot.sessions[0].end_time).toBe('2026-11-21 08:30:00');
  });
});
