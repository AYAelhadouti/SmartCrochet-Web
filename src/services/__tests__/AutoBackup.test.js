// Unit tests for src/services/AutoBackup.js (automatic cloud backup).

jest.mock('../database/DatabaseService', () => {
  const listeners = new Set();
  return {
    __esModule: true,
    default: {
      onChange: jest.fn((fn) => { listeners.add(fn); return () => listeners.delete(fn); }),
      hasLocalData: jest.fn(),
      // test helper: simulate a write to the local database
      __emit: () => listeners.forEach((fn) => fn('projects')),
    },
  };
});

jest.mock('../BackupService', () => ({
  backupUserData: jest.fn(),
  fetchBackupInfo: jest.fn(),
  restoreUserData: jest.fn(),
  mergeFromCloud: jest.fn(),
  getDeviceId: jest.fn().mockResolvedValue('dev-this'),
}));

// Fake Supabase Realtime: keeps the change handler so tests can "receive" a notification.
jest.mock('../../lib/supabase', () => {
  const realtime = { handlers: {}, onStatus: null, sent: [] };
  const channel = {
    on: jest.fn((type, filter, handler) => { realtime.handlers[type] = handler; return channel; }),
    subscribe: jest.fn((cb) => { realtime.onStatus = cb; return channel; }),
    send: jest.fn((msg) => { realtime.sent.push(msg); return Promise.resolve('ok'); }),
  };
  // table change notification
  Object.defineProperty(realtime, 'handler', { get: () => realtime.handlers.postgres_changes });
  return {
    supabase: { channel: jest.fn(() => channel), removeChannel: jest.fn() },
    __realtime: realtime,
  };
});

const databaseService = require('../database/DatabaseService').default;
const { __realtime: realtime } = require('../../lib/supabase');
const useStore = require('../../store/useStore').default;
const { backupUserData, fetchBackupInfo, restoreUserData, mergeFromCloud } = require('../BackupService');
const AutoBackupModule = require('../AutoBackup');
const autoBackup = AutoBackupModule.default;
const { useBackupStatus, DEBOUNCE_MS, MAX_WAIT_MS, POLL_MS } = AutoBackupModule;

// Let pending promises (and the async steps they chain) run.
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('AutoBackup', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useStore.setState({ activeSession: null });
    require('@react-native-async-storage/async-storage').clear();
    fetchBackupInfo.mockResolvedValue({ success: true, updatedAt: '2026-11-01T00:00:00Z' });
    databaseService.hasLocalData.mockResolvedValue(true);
    backupUserData.mockResolvedValue({ success: true, updatedAt: '2026-11-28T06:00:00Z' });
    restoreUserData.mockResolvedValue({ success: true, updatedAt: '2026-11-01T00:00:00Z' });
    mergeFromCloud.mockResolvedValue({ success: true, updatedAt: '2026-11-01T00:00:00Z', localContributed: false });
    realtime.sent.length = 0;
  });

  afterEach(() => {
    autoBackup.stop();
    jest.useRealTimers();
  });

  test('uploads a few seconds after a change, not on every change', async () => {
    await autoBackup.start('u1');
    expect(useBackupStatus.getState().status).toBe('saved');

    databaseService.__emit();
    databaseService.__emit();
    expect(useBackupStatus.getState().status).toBe('pending');
    expect(backupUserData).not.toHaveBeenCalled();

    jest.advanceTimersByTime(DEBOUNCE_MS);
    await settle();
    expect(backupUserData).toHaveBeenCalledTimes(1);
    expect(useBackupStatus.getState().status).toBe('saved');
    expect(useBackupStatus.getState().lastBackupAt).toBe('2026-11-28T06:00:00Z');
  });

  test('while counting non-stop, still uploads at least every MAX_WAIT_MS', async () => {
    await autoBackup.start('u1');
    for (let t = 0; t < MAX_WAIT_MS; t += 1000) {
      databaseService.__emit();
      jest.advanceTimersByTime(1000);
    }
    await settle();
    expect(backupUserData).toHaveBeenCalledTimes(1);
  });

  test('offline: keeps the change and retries later', async () => {
    backupUserData.mockResolvedValueOnce({ success: false, message: 'TypeError: Failed to fetch' });
    await autoBackup.start('u1');

    databaseService.__emit();
    jest.advanceTimersByTime(DEBOUNCE_MS);
    await settle();
    expect(useBackupStatus.getState().status).toBe('offline');

    jest.advanceTimersByTime(15000); // first retry
    await settle();
    expect(backupUserData).toHaveBeenCalledTimes(2);
    expect(useBackupStatus.getState().status).toBe('saved');
  });

  test('empty device: restores the cloud copy first and does not upload', async () => {
    databaseService.hasLocalData.mockResolvedValue(false);
    const onRestored = jest.fn();
    await autoBackup.start('u1', { onRestored });

    expect(restoreUserData).toHaveBeenCalledWith('u1');
    expect(onRestored).toHaveBeenCalled();
    jest.advanceTimersByTime(MAX_WAIT_MS);
    await settle();
    expect(backupUserData).not.toHaveBeenCalled();
  });

  test('no upload before the first cloud check succeeds', async () => {
    fetchBackupInfo.mockResolvedValueOnce({ success: false, message: 'Network request failed' });
    await autoBackup.start('u1');
    expect(useBackupStatus.getState().status).toBe('offline');

    databaseService.__emit();
    jest.advanceTimersByTime(DEBOUNCE_MS);
    await settle();
    expect(backupUserData).not.toHaveBeenCalled();

    jest.advanceTimersByTime(15000); // retry: check succeeds, then pending change is uploaded
    await settle();
    jest.advanceTimersByTime(0);
    await settle();
    expect(backupUserData).toHaveBeenCalledTimes(1);
  });

  test('stop() turns it off', async () => {
    await autoBackup.start('u1');
    autoBackup.stop();
    databaseService.__emit();
    jest.advanceTimersByTime(MAX_WAIT_MS);
    await settle();
    expect(backupUserData).not.toHaveBeenCalled();
    expect(useBackupStatus.getState().status).toBe('off');
  });

  describe('live updates from another device', () => {
    const OTHER = { success: true, updatedAt: '2026-11-28T07:00:00Z', deviceId: 'dev-other' };
    beforeEach(() => {
      restoreUserData.mockResolvedValue({ success: true, updatedAt: OTHER.updatedAt });
      mergeFromCloud.mockResolvedValue({ success: true, updatedAt: OTHER.updatedAt, localContributed: false });
    });

    test('downloads as soon as Realtime announces a new backup from another device', async () => {
      const onRestored = jest.fn();
      await autoBackup.start('u1', { onRestored });
      expect(restoreUserData).not.toHaveBeenCalled();
      const versionBefore = useBackupStatus.getState().remoteVersion;

      fetchBackupInfo.mockResolvedValueOnce(OTHER);
      realtime.handler({ eventType: 'UPDATE' });
      await settle();

      expect(mergeFromCloud).toHaveBeenCalledWith('u1');
      expect(restoreUserData).not.toHaveBeenCalled(); // merged, not replaced
      expect(onRestored).toHaveBeenCalled();
      expect(useBackupStatus.getState().lastSource).toBe('remote');
      expect(useBackupStatus.getState().remoteVersion).toBe(versionBefore + 1);
    });

    test('ignores its own uploads', async () => {
      await autoBackup.start('u1');
      fetchBackupInfo.mockResolvedValueOnce({ success: true, updatedAt: '2026-11-28T07:00:00Z', deviceId: 'dev-this' });
      realtime.handler({});
      await settle();
      expect(mergeFromCloud).not.toHaveBeenCalled();
    });

    test('before uploading, merges a newer copy from another device (no overwrite)', async () => {
      await autoBackup.start('u1');
      databaseService.__emit(); // this device has unsaved changes
      fetchBackupInfo.mockResolvedValue(OTHER); // ...and the other device saved meanwhile
      jest.advanceTimersByTime(DEBOUNCE_MS);
      await settle();

      expect(mergeFromCloud).toHaveBeenCalledTimes(1);
      expect(backupUserData).toHaveBeenCalledTimes(1);
      expect(mergeFromCloud.mock.invocationCallOrder[0]).toBeLessThan(backupUserData.mock.invocationCallOrder[0]);
    });

    test('tells the other devices after saving, and reacts to their message', async () => {
      await autoBackup.start('u1');
      databaseService.__emit();
      jest.advanceTimersByTime(DEBOUNCE_MS);
      await settle();
      expect(realtime.sent[0]).toMatchObject({ type: 'broadcast', event: 'backup-saved', payload: { deviceId: 'dev-this' } });

      fetchBackupInfo.mockResolvedValueOnce(OTHER);
      realtime.handlers.broadcast({ payload: { deviceId: 'dev-other' } });
      await settle();
      expect(mergeFromCloud).toHaveBeenCalledTimes(1);
    });

    test('pushes the combined copy back when this device had extra data', async () => {
      mergeFromCloud.mockResolvedValue({ success: true, updatedAt: OTHER.updatedAt, localContributed: true });
      await autoBackup.start('u1');
      fetchBackupInfo.mockResolvedValueOnce(OTHER);
      realtime.handler({});
      await settle();
      fetchBackupInfo.mockResolvedValue({ success: true, updatedAt: OTHER.updatedAt, deviceId: 'dev-other' });
      jest.advanceTimersByTime(DEBOUNCE_MS);
      await settle();
      expect(backupUserData).toHaveBeenCalledTimes(1);
    });

    test('checks the cloud once a minute as a safety net', async () => {
      await autoBackup.start('u1');
      fetchBackupInfo.mockClear();
      jest.advanceTimersByTime(POLL_MS);
      await settle();
      expect(fetchBackupInfo).toHaveBeenCalled();
    });

    test('waits for the counting session to end before downloading', async () => {
      await autoBackup.start('u1');
      useStore.setState({ activeSession: { sessionId: 3, type: 'project', id: 1 } });

      fetchBackupInfo.mockResolvedValueOnce(OTHER);
      realtime.handler({});
      await settle();
      expect(mergeFromCloud).not.toHaveBeenCalled();
      expect(useBackupStatus.getState().waitingRemote).toBe(true);

      fetchBackupInfo.mockResolvedValueOnce(OTHER);
      useStore.setState({ activeSession: null });
      await settle();
      expect(mergeFromCloud).toHaveBeenCalledTimes(1);
      expect(useBackupStatus.getState().waitingRemote).toBe(false);
    });

    test('on launch, takes newer work done on another device while this one was closed', async () => {
      fetchBackupInfo.mockResolvedValue(OTHER);
      await autoBackup.start('u1');
      expect(mergeFromCloud).toHaveBeenCalledTimes(1);

      // Same copy announced again: nothing to do.
      realtime.handler({});
      await settle();
      expect(mergeFromCloud).toHaveBeenCalledTimes(1);
    });
  });
});
