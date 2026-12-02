import databaseService from '../services/database/DatabaseService';
import useStore from '../store/useStore';
import useEventStore from '../analytics/eventStore';

function counterParams(session) {
  return {
    type: session.type,
    id: session.id,
    name: session.name,
    stitches: session.stitches || 0,
    rows: session.rows || 0,
    sessionId: session.sessionId,
    // Parent project of a part, so the dashboard can attribute its stitches.
    ...(session.projectId != null ? { projectId: session.projectId } : {}),
  };
}

/**
 * Open the counter for this project or part.
 * Going back keeps the session; starting a different one ends the previous session.
 */
export async function openCountingSession(navigation, next) {
  const active = useStore.getState().activeSession;
  if (active?.sessionId) {
    const same = active.type === next.type && String(active.id) === String(next.id);
    if (same) {
      navigation.navigate('Counter', counterParams(active));
      return { success: true, resumed: true };
    }
    await databaseService.endSession(active.sessionId, active.stitches || 0, active.rows || 0);
    useStore.getState().clearActiveSession();
    const endedProject = active.type === 'project' ? active.id : active.projectId;
    if (endedProject != null) useEventStore.getState().endSession(endedProject); // no longer live on the dashboard
  }

  const sessionId = await databaseService.startSession(next.id);
  if (sessionId == null) return { success: false };

  navigation.navigate('Counter', counterParams({ ...next, sessionId }));
  return { success: true, resumed: false };
}
