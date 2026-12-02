jest.mock('../../services/database/DatabaseService', () => ({
  __esModule: true,
  default: { getStitchEvents: jest.fn(), addStitchEvent: jest.fn() },
}));
const databaseService = require('../../services/database/DatabaseService').default;
const useEventStore = require('../eventStore').default;

const ev = (id, sessionId) => ({ id, type: 'stitch', count: 1, ts: 1, projectId: '1', sessionId, source: 'manual' });

test('after a sync, a slower older load cannot put back the old session grouping', async () => {
  let finishOld;
  databaseService.getStitchEvents
    .mockImplementationOnce(() => new Promise((r) => { finishOld = r; })) // old, slow
    .mockResolvedValueOnce({ success: true, events: [ev('e1', 's7')] }); // after sync

  const old = useEventStore.getState().loadFromDb(['1']);
  useEventStore.getState().reload(); // sync finished: reload from the database
  await Promise.resolve(); await Promise.resolve();
  finishOld({ success: true, events: [ev('e1', 's6')] }); // old result arrives last
  await old;
  await Promise.resolve();

  expect(useEventStore.getState().events.map((e) => e.sessionId)).toEqual(['s7']);
});
