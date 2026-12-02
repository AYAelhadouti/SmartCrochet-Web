// Automatic cloud backup.
//
// Every write to the user's crochet data (projects, parts, sessions, counter
// events) marks the data as changed. A few seconds later the full snapshot is
// uploaded to Supabase (user_backups) with the same code as the manual
// "Back up to cloud" button:
//   - waits DEBOUNCE_MS after the last change, but never more than MAX_WAIT_MS
//     while you keep counting, so the cloud is at most ~30 s behind;
//   - uploads right away when the app goes to the background / the tab is hidden;
//   - offline or failed? retries with a growing delay, and as soon as the browser
//     is back online; the "changed" flag is kept on the device, so work done
//     offline is uploaded on the next launch even if the app was closed.
//
// On a device with no projects yet (new phone, new browser, cleared storage),
// the cloud backup is restored first, before anything is uploaded, so an
// empty device can never overwrite your backup.
//
// Live updates between devices. After each upload a device sends a small
// "backup saved" message (Supabase Realtime broadcast); the others also listen
// to the user_backups row itself, check when the app/tab comes back to the
// front or reconnects, and check once a minute while open. When another device
// has uploaded, its copy is MERGED into this device's data (syncMerge.js):
// stitch history is combined, so nothing counted on either device is lost.
//   - Before every upload the device checks the cloud and merges any newer copy
//     from another device first, so a stale device can't overwrite newer work.
//   - A counting session is open here -> the download waits until it ends
//     (an upload during the session still merges first).
import React from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import databaseService from './database/DatabaseService';
import { backupUserData, fetchBackupInfo, restoreUserData, mergeFromCloud, getDeviceId } from './BackupService';
import { supabase } from '../lib/supabase';
import useStore from '../store/useStore';

export const DEBOUNCE_MS = 5 * 1000;
export const MAX_WAIT_MS = 30 * 1000;
const RETRY_MS = [15, 30, 60, 120, 300].map((s) => s * 1000);
export const POLL_MS = 60 * 1000; // safety net if a live notification is missed

const dirtyKey = (userId) => `@smartcrochet_backup_dirty_${userId}`;
// updated_at of the cloud copy this device last uploaded or downloaded
const seenKey = (userId) => `@smartcrochet_backup_seen_${userId}`;

// status: 'off' | 'checking' | 'saved' | 'pending' | 'saving' | 'downloading' | 'offline' | 'error'
// lastSource: 'local' (uploaded from here) | 'remote' (downloaded from another device)
// waitingRemote: a newer copy from another device will be downloaded after the counting session
// live: the Realtime connection is up
export const useBackupStatus = create(() => ({
  status: 'off',
  lastBackupAt: null,
  lastError: null,
  lastSource: 'local',
  waitingRemote: false,
  live: false,
  remoteVersion: 0, // +1 each time data from another device is applied (open screens reload)
}));

/** True while this device is still getting its first copy from the cloud. */
export const isFetchingFromCloud = () => ['checking', 'downloading'].includes(useBackupStatus.getState().status);

/** Re-run a screen's loader when data from another device has been applied. */
export function useRemoteRefresh(reload) {
  const version = useBackupStatus((s) => s.remoteVersion);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
}
const setStatus = (patch) => useBackupStatus.setState(patch);

const isNetworkError = (message = '') =>
  /network|fetch|offline|timed? ?out|connection|ECONN|ENOTFOUND/i.test(message)
  || (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false);

class AutoBackup {
  constructor() {
    this.userId = null;
    this.ready = false; // initial cloud check done
    this.dirty = false;
    this.saving = false;
    this.firstDirtyAt = null;
    this.timer = null;
    this.retryIndex = 0;
    this.cleanups = [];
    this.onRestored = null;
    this.deviceId = null;
    this.lastSeenAt = null;
    this.applying = false;
    this.remotePending = false;
    this.initializing = false;
  }

  async start(userId, { onRestored } = {}) {
    this.stop();
    if (!userId) return;
    this.userId = String(userId);
    this.onRestored = onRestored || null;
    setStatus({ status: 'checking', lastError: null });

    this.deviceId = await getDeviceId();
    try { this.lastSeenAt = await AsyncStorage.getItem(seenKey(this.userId)); } catch (e) { /* ignore */ }

    this.cleanups.push(databaseService.onChange(() => this.markDirty()));

    // Download a waiting copy from another device once the counting session ends.
    this.cleanups.push(useStore.subscribe((state, prev) => {
      if (prev.activeSession && !state.activeSession && this.remotePending) this.checkRemote();
    }));

    this.subscribeRealtime();

    const poll = setInterval(() => {
      const visible = Platform.OS === 'web'
        ? typeof document === 'undefined' || document.visibilityState === 'visible'
        : AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
      if (visible) this.checkRemote();
    }, POLL_MS);
    this.cleanups.push(() => clearInterval(poll));

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') this.flush();
      if (state === 'active') this.wake();
    });
    this.cleanups.push(() => appState.remove());

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onOnline = () => this.wake();
      const onHide = () => {
        if (document.visibilityState === 'hidden') this.flush();
        else this.wake();
      };
      const onPageHide = () => this.flush();
      window.addEventListener('online', onOnline);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onPageHide);
      this.cleanups.push(() => {
        window.removeEventListener('online', onOnline);
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onPageHide);
      });
    }

    try {
      if ((await AsyncStorage.getItem(dirtyKey(this.userId))) === '1') this.dirty = true;
    } catch (e) { /* ignore */ }

    await this.init();
  }

  stop() {
    this.cleanups.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
    this.cleanups = [];
    clearTimeout(this.timer);
    this.timer = null;
    this.userId = null;
    this.ready = false;
    this.dirty = false;
    this.saving = false;
    this.firstDirtyAt = null;
    this.retryIndex = 0;
    this.applying = false;
    this.remotePending = false;
    this.lastSeenAt = null;
    setStatus({ status: 'off', lastBackupAt: null, lastError: null, lastSource: 'local', waitingRemote: false, live: false });
  }

  subscribeRealtime() {
    const userId = this.userId;
    try {
      const channel = supabase
        .channel(`user-backup-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'user_backups', filter: `user_id=eq.${userId}` },
          () => this.checkRemote()
        )
        // Small "I just saved" message from the user's other devices.
        .on('broadcast', { event: 'backup-saved' }, (msg) => {
          if (msg?.payload?.deviceId !== this.deviceId) this.checkRemote();
        })
        .subscribe((state) => {
          if (userId !== this.userId) return;
          setStatus({ live: state === 'SUBSCRIBED' });
          // Missed notifications while disconnected? Check once we're back.
          if (state === 'SUBSCRIBED') this.checkRemote();
        });
      this.channel = channel;
      this.cleanups.push(() => { this.channel = null; supabase.removeChannel(channel); });
    } catch (e) {
      setStatus({ live: false });
    }
  }

  // App / tab back in front, or back online: upload what's waiting and look for newer data.
  wake() {
    if (!this.userId) return;
    if (!this.ready) { this.init(); return; }
    this.flush();
    this.checkRemote();
  }

  // Is the cloud copy newer, from another device? Then download it (see rules above).
  async checkRemote() {
    if (!this.userId || !this.ready || this.applying) return;
    const userId = this.userId;
    const info = await fetchBackupInfo(userId);
    if (userId !== this.userId || !info.success) return; // offline: the next wake() will retry
    await this.considerRemote(info);
  }

  async considerRemote(info) {
    console.log(`[sync] cloud copy from ${info.deviceId} at ${info.updatedAt}; this device ${this.deviceId}, last seen ${this.lastSeenAt}, unsaved changes here: ${this.dirty || this.saving}`);
    if (!info.updatedAt || info.updatedAt === this.lastSeenAt) return;
    if (!info.deviceId || info.deviceId === this.deviceId) {
      // Our own upload (or an old backup made before device ids existed).
      await this.setSeen(info.updatedAt);
      return;
    }
    if (this.dirty || this.saving) return; // this device's newer changes win
    if (useStore.getState().activeSession) {
      this.remotePending = true;
      setStatus({ waitingRemote: true });
      return;
    }
    await this.applyRemote(info);
  }

  async applyRemote(info) {
    const userId = this.userId;
    this.applying = true;
    this.remotePending = false;
    setStatus({ status: 'downloading', waitingRemote: false });
    let pushBack = false;
    try {
      const res = await mergeFromCloud(userId);
      if (userId !== this.userId) return;
      if (res.success) {
        pushBack = res.localContributed; // this device had data the other one lacked
        await this.setSeen(res.updatedAt || info.updatedAt);
        setStatus({ lastBackupAt: res.updatedAt || info.updatedAt, lastSource: 'remote', lastError: null });
        await this.onRestored?.();
        setStatus({ remoteVersion: useBackupStatus.getState().remoteVersion + 1 });
      }
    } catch (e) {
      console.warn('[sync] download/merge error:', e?.message || e);
    } finally {
      this.applying = false;
      if (userId === this.userId) {
        // Changes made while downloading are uploaded as usual; so is the
        // combined copy when this device contributed something.
        if (pushBack) this.markDirty();
        setStatus({ status: this.dirty ? 'pending' : 'saved' });
        if (this.dirty) this.schedule(DEBOUNCE_MS);
      }
    }
  }

  async setSeen(updatedAt) {
    this.lastSeenAt = updatedAt || null;
    if (!this.userId) return;
    try {
      if (updatedAt) await AsyncStorage.setItem(seenKey(this.userId), updatedAt);
    } catch (e) { /* ignore */ }
  }

  // First contact with the cloud: restore onto an empty device, then allow uploads.
  async init() {
    if (!this.userId || this.ready || this.initializing) return;
    this.initializing = true;
    try {
      await this.initOnce();
    } finally {
      this.initializing = false;
    }
  }

  async initOnce() {
    const userId = this.userId;
    console.log(`[sync] starting: this device ${this.deviceId}, last seen ${this.lastSeenAt}, unsaved changes: ${this.dirty}`);
    const info = await fetchBackupInfo(userId);
    if (userId !== this.userId) return; // signed out meanwhile
    if (!info.success) {
      this.fail(info.message);
      return;
    }
    try {
      const hasLocal = await databaseService.hasLocalData(userId);
      if (!hasLocal && info.updatedAt) {
        const res = await restoreUserData(userId);
        if (!res.success && !res.empty) { this.fail(res.message); return; }
        this.dirty = false;
        await this.setDirtyFlag(false);
        await this.setSeen(info.updatedAt);
        await this.onRestored?.();
        setStatus({ remoteVersion: useBackupStatus.getState().remoteVersion + 1, lastSource: 'remote' });
      } else if (hasLocal && info.updatedAt && info.deviceId && info.deviceId !== this.deviceId
        && info.updatedAt !== this.lastSeenAt && !this.dirty) {
        // Another device worked while this one was closed: take its newer copy.
        this.ready = true;
        await this.applyRemote(info);
        this.retryIndex = 0;
        return;
      }
    } catch (e) {
      this.fail(e.message);
      return;
    }
    this.ready = true;
    this.retryIndex = 0;
    setStatus({ lastBackupAt: info.updatedAt || null, lastError: null });
    if (this.dirty) {
      setStatus({ status: 'pending' });
      this.schedule(0);
    } else {
      setStatus({ status: 'saved' });
    }
  }

  flushOrInit() {
    this.wake();
  }

  markDirty() {
    if (!this.userId) return;
    this.dirty = true;
    if (!this.firstDirtyAt) {
      this.firstDirtyAt = Date.now();
      this.setDirtyFlag(true);
    }
    if (!this.saving) setStatus({ status: 'pending' });
    const waited = Date.now() - this.firstDirtyAt;
    this.schedule(Math.max(0, Math.min(DEBOUNCE_MS, MAX_WAIT_MS - waited)));
  }

  schedule(delay) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), delay);
  }

  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.userId) return;
    if (!this.ready) { this.init(); return; }
    if (this.saving || !this.dirty) return;

    const userId = this.userId;
    this.saving = true;
    this.dirty = false; // changes made during the upload set it again
    this.firstDirtyAt = null;
    setStatus({ status: 'saving' });
    let result;
    try {
      // Pull before push: another device saved since we last looked? Merge its
      // copy first, so this upload can't overwrite its work.
      const info = await fetchBackupInfo(userId);
      if (!info.success) throw new Error(info.message || 'Network request failed');
      console.log(`[sync] before upload: cloud copy from ${info.deviceId} at ${info.updatedAt}; this device ${this.deviceId}, last seen ${this.lastSeenAt}`);
      if (info.updatedAt && info.deviceId && info.deviceId !== this.deviceId && info.updatedAt !== this.lastSeenAt) {
        console.log('[sync] another device saved since: merging its copy first');
        setStatus({ status: 'downloading' });
        const merged = await mergeFromCloud(userId);
        if (!merged.success && !merged.empty) throw new Error(merged.message);
        if (merged.success) {
          await this.setSeen(merged.updatedAt);
          setStatus({ lastSource: 'remote', remoteVersion: useBackupStatus.getState().remoteVersion + 1 });
          await this.onRestored?.();
        }
        setStatus({ status: 'saving' });
      }
      result = await backupUserData(userId);
      console.log(`[sync] upload ${result.success ? 'ok' : 'failed'}: ${result.success ? `${result.projectCount} projects, ${result.eventCount} stitch events at ${result.updatedAt}` : result.message}`);
    } catch (e) {
      console.warn('[sync] upload error:', e?.message);
      result = { success: false, message: e.message };
    }
    this.saving = false;
    if (userId !== this.userId) return;

    if (result.success) {
      this.retryIndex = 0;
      await this.setSeen(result.updatedAt);
      setStatus({ lastBackupAt: result.updatedAt, lastError: null, lastSource: 'local' });
      try {
        Promise.resolve(this.channel?.send({ type: 'broadcast', event: 'backup-saved', payload: { deviceId: this.deviceId, updatedAt: result.updatedAt } })).catch(() => {});
      } catch (e) { /* the others will still notice through the table or the next check */ }
      if (this.dirty) {
        setStatus({ status: 'pending' });
        this.schedule(DEBOUNCE_MS);
      } else {
        await this.setDirtyFlag(false);
        setStatus({ status: 'saved' });
      }
    } else {
      this.dirty = true;
      this.fail(result.message);
    }
  }

  // "Back up now" button: upload immediately even if nothing changed.
  async backupNow() {
    if (!this.userId) return { success: false };
    if (!this.ready) await this.init();
    if (!this.ready) return { success: false, message: useBackupStatus.getState().lastError };
    this.dirty = true;
    await this.flush();
    const { status, lastError } = useBackupStatus.getState();
    return status === 'saved' ? { success: true } : { success: false, message: lastError };
  }

  // A manual restore replaced the local data with the cloud copy.
  markRestored(updatedAt) {
    if (updatedAt) this.setSeen(updatedAt);
    this.dirty = false;
    this.firstDirtyAt = null;
    clearTimeout(this.timer);
    this.setDirtyFlag(false);
    setStatus({ status: 'saved', lastBackupAt: updatedAt || useBackupStatus.getState().lastBackupAt, lastError: null });
  }

  fail(message) {
    const offline = isNetworkError(message);
    setStatus({ status: offline ? 'offline' : 'error', lastError: message || null });
    const delay = RETRY_MS[Math.min(this.retryIndex, RETRY_MS.length - 1)];
    this.retryIndex += 1;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flushOrInit(), delay);
  }

  async setDirtyFlag(on) {
    if (!this.userId) return;
    try {
      if (on) await AsyncStorage.setItem(dirtyKey(this.userId), '1');
      else await AsyncStorage.removeItem(dirtyKey(this.userId));
    } catch (e) { /* ignore */ }
  }
}

const autoBackup = new AutoBackup();
export default autoBackup;
