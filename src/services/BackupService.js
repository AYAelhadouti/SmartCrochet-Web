import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import databaseService from './database/DatabaseService';
import useEventStore from '../analytics/eventStore';

const TABLE = 'user_backups';
const DEVICE_KEY = '@smartcrochet_device_id';

let deviceIdPromise = null;
/** Random id for this browser / phone, so a device can tell its own uploads from others'. */
export function getDeviceId() {
  if (!deviceIdPromise) {
    deviceIdPromise = (async () => {
      try {
        const saved = await AsyncStorage.getItem(DEVICE_KEY);
        if (saved) return saved;
      } catch (e) { /* ignore */ }
      const id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      try { await AsyncStorage.setItem(DEVICE_KEY, id); } catch (e) { /* ignore */ }
      return id;
    })();
  }
  return deviceIdPromise;
}

function friendlyError(error) {
  const message = error?.message || String(error);
  if (/user_backups|schema cache|relation|does not exist|404/i.test(message)) {
    return 'Cloud backup is not set up yet. Create the user_backups table in Supabase, then try again.';
  }
  return message;
}

export async function backupUserData(userId) {
  const snapshot = await databaseService.exportUserData(userId);
  const deviceId = await getDeviceId();
  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from(TABLE).upsert(
    {
      user_id: String(userId),
      snapshot: { ...snapshot, exportedAt: updatedAt, deviceId },
      updated_at: updatedAt,
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    return { success: false, message: friendlyError(error) };
  }
  return {
    success: true,
    updatedAt,
    projectCount: snapshot.projects.length,
    eventCount: snapshot.stitchEvents.length,
    sessionCount: snapshot.sessions.length,
  };
}

export async function fetchBackupInfo(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('updated_at, device_id:snapshot->>deviceId')
    .eq('user_id', String(userId))
    .maybeSingle();
  if (error) return { success: false, updatedAt: null, message: friendlyError(error) };
  // device_id: which device made this backup (only the small field is downloaded)
  return { success: true, updatedAt: data?.updated_at || null, deviceId: data?.device_id || null };
}

/**
 * Automatic sync: combine the cloud copy (from another device) with this
 * device's data instead of replacing it, so nothing counted here is lost.
 */
export async function mergeFromCloud(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('snapshot, updated_at')
    .eq('user_id', String(userId))
    .maybeSingle();
  if (error) {
    return { success: false, message: friendlyError(error) };
  }
  if (!data?.snapshot) {
    return { success: false, empty: true };
  }
  const { localContributed } = await databaseService.mergeUserData(userId, data.snapshot);
  useEventStore.getState().reload(); // re-read the dashboard history
  return {
    success: true,
    updatedAt: data.updated_at,
    deviceId: data.snapshot.deviceId || null,
    localContributed,
  };
}

// Manual "Restore backup": replace this device's data with the cloud copy.
export async function restoreUserData(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('snapshot, updated_at')
    .eq('user_id', String(userId))
    .maybeSingle();
  if (error) {
    return { success: false, message: friendlyError(error) };
  }
  if (!data?.snapshot) {
    return { success: false, empty: true };
  }
  await databaseService.replaceUserData(userId, data.snapshot);
  useEventStore.getState().reload(); // ids were remapped: re-read the dashboard history
  return { success: true, updatedAt: data.updated_at };
}
