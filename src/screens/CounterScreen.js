// src/screens/CounterScreen.js
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, TextInput, Alert, ActivityIndicator, Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useProjects } from '../contexts/ProjectContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import hookService from '../ble/SmartHookService';
import databaseService from '../services/database/DatabaseService';
import BatteryIndicator from '../components/BatteryIndicator';
import useStore from '../store/useStore';
import useEventStore, { sessionKey } from '../analytics/eventStore';
import { useResponsive } from '../web/useResponsive';
import { Kbd, PageHeader } from '../web/ui';

export default function CounterScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { updateProject, updateSubproject, loadProjects, getProjectById, getSubprojectById } = useProjects();
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();

  const {
    type,
    id,
    name: paramName,
    stitches: initStitches,
    rows: initRows,
    sessionId: routeSessionId,
    projectId: parentProjectId,
  } = route.params || {};

  // Every counter change is also logged as a dashboard event (stitch history,
  // speed, sessions, live view). Part events are attributed to the parent project
  // (looked up if the route didn't pass it, e.g. after a browser refresh).
  const [parentId, setParentId] = useState(type === 'project' ? id : parentProjectId);
  useEffect(() => {
    if (type === 'project' || parentId != null || id === undefined) return;
    let cancelled = false;
    getSubprojectById(id).then((sub) => { if (!cancelled && sub?.project_id != null) setParentId(sub.project_id); });
    return () => { cancelled = true; };
  }, [type, id, parentId]);

  // Web: the counter can be opened from its URL (refresh / bookmark), without counts in the params.
  const [name, setName] = useState(paramName);
  const needsLoad = initStitches === undefined || initRows === undefined;
  const [ready, setReady] = useState(!needsLoad);
  const readyRef = useRef(!needsLoad);

  const [localRows, setLocalRows] = useState(initRows || 0);
  const [localStitches, setLocalStitches] = useState(initStitches || 0);
  const [isPaused, setIsPaused] = useState(false);
  const [isEditingRows, setIsEditingRows] = useState(false);
  const [isEditingStitches, setIsEditingStitches] = useState(false);
  const [tempRows, setTempRows] = useState((initRows || 0).toString());
  const [tempStitches, setTempStitches] = useState((initStitches || 0).toString());

  const [bleConnected, setBleConnected] = useState(false);
  const [bleConnecting, setBleConnecting] = useState(false);
  const [connectedId, setConnectedId] = useState(null); //smart hook device id
  const [currentSessionId, setCurrentSessionId] = useState(routeSessionId ?? null);

  // Latest values for callbacks registered once (Smart Hook listener).
  const eventTargetRef = useRef({});
  eventTargetRef.current = {
    projectId: type === 'project' ? id : parentId,
    subprojectId: type === 'project' ? undefined : id,
    sessionId: sessionKey(currentSessionId) || undefined,
  };
  // source 'manual' = a +/- tap or key (timed: feeds speed & session time)
  // source 'edit'   = a value typed in (only changes totals)
  // source 'device' = a count sent by the Smart Hook
  const logStitch = (count, source = 'manual') => {
    const target = eventTargetRef.current;
    if (count && readyRef.current && target.projectId != null) useEventStore.getState().recordStitch({ ...target, count, source });
  };
  const logRow = (count, source = 'manual') => {
    const target = eventTargetRef.current;
    if (count && readyRef.current && target.projectId != null) useEventStore.getState().recordRow({ ...target, count, source });
  };
  const stitchesRef = useRef(initStitches || 0);
  const logStitchRef = useRef(logStitch);
  logStitchRef.current = logStitch;

  const leaveRef = useRef({
    sessionId: null,
    stitches: 0,
    rows: 0,
    bleConnected: false,
    connectedId: null,
  });
  const skipAutoEndOnLeaveRef = useRef(false);

  useEffect(() => {
    if (!needsLoad || id === undefined) return;
    let cancelled = false;
    (async () => {
      const item = type === 'project' ? await getProjectById(id) : await getSubprojectById(id);
      if (cancelled) return;
      if (item) {
        setLocalRows(item.rows || 0); setTempRows(String(item.rows || 0));
        setLocalStitches(item.stitches || 0); setTempStitches(String(item.stitches || 0));
        stitchesRef.current = item.stitches || 0;
        if (!paramName) setName(item.name);
      }
      readyRef.current = true;
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [id, type]);

  useEffect(() => { stitchesRef.current = localStitches; }, [localStitches]);

  useEffect(() => {
    leaveRef.current = {
      sessionId: currentSessionId,
      stitches: localStitches,
      rows: localRows,
      bleConnected,
      connectedId,
    };
  }, [currentSessionId, localStitches, localRows, bleConnected, connectedId]);

  useEffect(() => {
    if (!currentSessionId || !ready) return;
    useStore.getState().setActiveSession({
      sessionId: currentSessionId,
      type,
      id,
      name,
      stitches: localStitches,
      rows: localRows,
      ...(type !== 'project' && parentId != null ? { projectId: parentId } : {}),
    });
  }, [currentSessionId, ready, type, id, name, localStitches, localRows, parentId]);

  useEffect(() => {
    return navigation.addListener('beforeRemove', () => {
      if (skipAutoEndOnLeaveRef.current) {
        skipAutoEndOnLeaveRef.current = false;
        return;
      }
      const { bleConnected: ble, connectedId: cid } = leaveRef.current;
      if (ble && cid) {
        hookService.disconnect(cid);
      }
    });
  }, [navigation]);

  // Bluetooth useEffect
  useEffect(() => {
    // setting up listeners -> when new count sent, update the screen
    hookService.setupListeners((newCount) => {
      // The hook sends its running count for the current row; log the difference.
      const delta = newCount - stitchesRef.current;
      stitchesRef.current = newCount;
      logStitchRef.current(delta, 'device');
      setLocalStitches(newCount);
      setTempStitches(newCount.toString());
      save({ stitches: newCount });
    });

    return () => {
      // Clean up listener when user leaves the screen
      if (hookService.handlerUpdate) {
        hookService.handlerUpdate.remove();
      }
    };
  }, []);

  const handleBLEConnection = async () => {
    if (bleConnected) {
      await hookService.disconnect(connectedId);
      useEventStore.getState().endSession(eventTargetRef.current.projectId);
      setBleConnected(false);
      setConnectedId(null);
      setIsPaused(false);
    } else {
      setBleConnecting(true);
      try {
        // find and connect to hook (opens the browser's Bluetooth picker on web)
        const deviceId = await hookService.findAndConnect();
        if (!deviceId) throw new Error('No device ID returned from findAndConnect');
        setConnectedId(deviceId);

        await hookService.startStreaming(deviceId);
        await hookService.writeCountToDevice(deviceId, localStitches);

        setBleConnected(true);
      } catch (error) {
        console.error('BLE connection error:', error);
        if (error?.code === 'BLE_UNSUPPORTED') {
          Alert.alert(t('error_title'), t('web_ble_unsupported'));
        } else if (error?.name !== 'NotFoundError') {
          // NotFoundError = the user closed the browser's device picker
          Alert.alert(t('error_title'), 'Could not find or connect to Smart_Hook. Is it on?');
        }
      } finally {
        setBleConnecting(false);
      }
    }
  };

  const handleTogglePause = () => {
    const nextPauseState = !isPaused; // toggle pause
    setIsPaused(nextPauseState);

    if (nextPauseState) {
      hookService.pause();
    } else {
      hookService.unpause(connectedId);
    }
  };

  const batteryLevel = useStore((state) => state.batteryLevel);

  useEffect(() => {
    useStore.getState().setBatteryLevel(15);
  }, []);

  const save = async (updates) => {
    if (!readyRef.current) return; // counts not loaded yet (web deep link)
    try {
      if (type === 'project') await updateProject(id, updates);
      else await updateSubproject(id, updates);
    } catch (e) { console.error('CounterScreen save error:', e); }
  };

  const leaveScreen = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Main', { screen: 'Projects' });
  };

  const handleBack = () => {
    leaveScreen();
  };

  const handleAddRow = async () => {
    const next = localRows + 1;
    logRow(1); // the stitch count restarting at 0 is a new row, not an undo: not logged
    setLocalRows(next);
    setTempRows(next.toString());
    stitchesRef.current = 0;
    setLocalStitches(0);
    setTempStitches('0');
    hookService.stitch_count = 0;
    if (bleConnected && connectedId) {
      await hookService.writeCountToDevice(connectedId, 0);
    }
    await save({ rows: next, stitches: 0 });
  };
  const handleRemoveRow = async () => {
    if (localRows === 0) return;
    const next = localRows - 1;
    setLocalRows(next); setTempRows(next.toString()); logRow(-1);
    await save({ rows: next });
  };
  const handleSaveRows = async () => {
    const val = parseInt(tempRows) || 0;
    logRow(val - localRows, 'edit');
    setLocalRows(val); setIsEditingRows(false);
    await save({ rows: val });
  };

  const handleAddStitch = async () => {
    const next = localStitches + 1;
    stitchesRef.current = next;
    setLocalStitches(next); setTempStitches(next.toString()); logStitch(1);
    await save({ stitches: next });
  };
  const handleRemoveStitch = async () => {
    if (localStitches === 0) return;
    const next = localStitches - 1;
    stitchesRef.current = next;
    setLocalStitches(next); setTempStitches(next.toString()); logStitch(-1);
    await save({ stitches: next });
  };
  const handleSaveStitches = async () => {
    const val = parseInt(tempStitches) || 0;
    logStitch(val - localStitches, 'edit');
    stitchesRef.current = val;
    setLocalStitches(val); setIsEditingStitches(false);
    await save({ stitches: val });
  };

  const handleEndSession = () => {
    if (!currentSessionId) return;
    Alert.alert(
      t('counter_end_session_confirm_title'),
      t('counter_end_session_confirm_msg'),
      [
        { text: t('counter_reset_cancel'), style: 'cancel' },
        {
          text: t('counter_end_session'),
          style: 'destructive',
          onPress: async () => {
            skipAutoEndOnLeaveRef.current = true;
            try {
              await databaseService.endSession(
                currentSessionId,
                localStitches,
                localRows
              );
              setCurrentSessionId(null);
              useStore.getState().clearActiveSession();
              useEventStore.getState().endSession(eventTargetRef.current.projectId); // no longer live
              if (bleConnected && connectedId) {
                await hookService.disconnect(connectedId);
              }
              await loadProjects();
              leaveScreen();
            } catch (e) {
              console.error('End session error:', e);
              skipAutoEndOnLeaveRef.current = false;
            }
          },
        },
      ]
    );
  };

  // Web: keyboard shortcuts (desktop)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      const target = e.target || {};
      const tag = (target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditingRows || isEditingStitches || !ready) return;
      if (e.key === ' ' && target.getAttribute?.('role') === 'button') return;
      switch (e.key) {
        case ' ':
        case 'ArrowUp':
        case '+':
          e.preventDefault(); handleAddStitch(); break;
        case 'ArrowDown':
        case '-':
          e.preventDefault(); handleRemoveStitch(); break;
        case 'ArrowRight':
          e.preventDefault(); handleAddRow(); break;
        case 'ArrowLeft':
          e.preventDefault(); handleRemoveRow(); break;
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const bleSupported = hookService.isSupported();

  return (
    <SafeAreaView style={[styles.container, isDesktop && { backgroundColor: 'transparent' }]}>
      {isDesktop ? (
        <View style={styles.desktopHeader}>
          <PageHeader title={name || 'Counter'} onBack={handleBack} style={{ marginBottom: 0 }} />
        </View>
      ) : (
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{name || 'Counter'}</Text>
        <LanguageToggle style={styles.langToggle} />
      </View>
      )}

      <View style={[styles.body, isDesktop && styles.bodyDesktop]}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]}
          keyboardShouldPersistTaps="handled"
        >
        <View style={isDesktop ? styles.countersRow : null}>
        {/* ROW COUNTER */}
        <View style={[styles.counterCard, isDesktop && styles.counterCardDesktop]}>
          <Text style={styles.counterTitle}>{t('counter_row')}</Text>
          <View style={styles.counterRow}>
            <TouchableOpacity
              style={[styles.btn, styles.btnRed, localRows === 0 && styles.btnDisabled]}
              onPress={handleRemoveRow}
              disabled={localRows === 0}
            >
              <MaterialCommunityIcons name="minus-circle" size={32} color={localRows === 0 ? '#aaa' : '#fff'} />
              <Text style={[styles.btnText, localRows === 0 && styles.btnTextDisabled]}>{t('counter_remove')}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.countDisplay} onPress={() => setIsEditingRows(true)}>
              {isEditingRows ? (
                <View style={styles.editWrap}>
                  <TextInput style={styles.editInput} value={tempRows} onChangeText={setTempRows} keyboardType="numeric" autoFocus />
                  <View style={styles.editActions}>
                    <TouchableOpacity style={styles.confirmBtn} onPress={handleSaveRows}><Text style={styles.confirmText}>✓</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsEditingRows(false)}><Text style={styles.confirmText}>✕</Text></TouchableOpacity>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={styles.countNumber}>{localRows}</Text>
                  <Text style={styles.countLabel}>{t('counter_current_row')}</Text>
                  <Text style={styles.editHint}>{t('counter_tap_edit')}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={[styles.btn, styles.btnGreen]} onPress={handleAddRow}>
              <MaterialCommunityIcons name="plus-circle" size={32} color="#fff" />
              <Text style={styles.btnText}>{t('counter_add')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* STITCH COUNTER */}
        <View style={[styles.counterCard, isDesktop && styles.counterCardDesktop]}>
          <Text style={styles.counterTitle}>{t('counter_stitch')}</Text>
          <View style={styles.counterRow}>
            <TouchableOpacity
              style={[styles.btn, styles.btnRed, localStitches === 0 && styles.btnDisabled]}
              onPress={handleRemoveStitch}
              disabled={localStitches === 0}
            >
              <MaterialCommunityIcons name="minus-circle" size={32} color={localStitches === 0 ? '#aaa' : '#fff'} />
              <Text style={[styles.btnText, localStitches === 0 && styles.btnTextDisabled]}>{t('counter_remove')}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.countDisplay} onPress={() => setIsEditingStitches(true)}>
              {isEditingStitches ? (
                <View style={styles.editWrap}>
                  <TextInput style={styles.editInput} value={tempStitches} onChangeText={setTempStitches} keyboardType="numeric" autoFocus />
                  <View style={styles.editActions}>
                    <TouchableOpacity style={styles.confirmBtn} onPress={handleSaveStitches}><Text style={styles.confirmText}>✓</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsEditingStitches(false)}><Text style={styles.confirmText}>✕</Text></TouchableOpacity>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={styles.countNumber}>{localStitches}</Text>
                  <Text style={styles.countLabel}>{t('counter_current_stitch')}</Text>
                  <Text style={styles.editHint}>{t('counter_tap_edit')}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={[styles.btn, styles.btnGreen]} onPress={handleAddStitch}>
              <MaterialCommunityIcons name="plus-circle" size={32} color="#fff" />
              <Text style={styles.btnText}>{t('counter_add')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        </View>

        {isDesktop && (
          <View style={styles.shortcuts}>
            <MaterialCommunityIcons name="keyboard-outline" size={20} color="#6b6472" />
            <Text style={styles.shortcutsTitle}>{t('web_shortcuts')}</Text>
            <View style={styles.shortcut}><Kbd>Space</Kbd><Kbd>↑</Kbd><Text style={styles.shortcutText}>+1 {t('web_shortcut_stitch')}</Text></View>
            <View style={styles.shortcut}><Kbd>↓</Kbd><Text style={styles.shortcutText}>−1 {t('web_shortcut_stitch')}</Text></View>
            <View style={styles.shortcut}><Kbd>→</Kbd><Text style={styles.shortcutText}>+1 {t('web_shortcut_row')}</Text></View>
            <View style={styles.shortcut}><Kbd>←</Kbd><Text style={styles.shortcutText}>−1 {t('web_shortcut_row')}</Text></View>
          </View>
        )}
        </ScrollView>

        <View style={isDesktop ? styles.sideCol : styles.sideColMobile}>
        <View style={[styles.sessionEndSection, isDesktop && styles.sideSection, isDesktop && styles.sideSectionEnd]}>
          <TouchableOpacity
            style={[
              styles.sessionEndButton,
              !currentSessionId && styles.sessionEndButtonDisabled,
            ]}
            onPress={handleEndSession}
            activeOpacity={currentSessionId ? 0.88 : 1}
            disabled={!currentSessionId}
          >
            <MaterialCommunityIcons
              name="stop-circle-outline"
              size={22}
              color={currentSessionId ? '#c45c5c' : '#bbb'}
            />
            <Text
              style={[
                styles.sessionEndButtonText,
                !currentSessionId && styles.sessionEndButtonTextDisabled,
              ]}
            >
              {t('counter_end_session')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Pause / resume only when hook (Bluetooth) is connected */}
        {bleConnected ? (
          <View style={[styles.pauseSection, isDesktop && styles.sideSection]}>
            <View style={styles.pauseCard}>
              <TouchableOpacity
                style={[styles.pauseMainButton, isPaused ? styles.pauseMainButtonResume : styles.pauseMainButtonPause]}
                onPress={handleTogglePause}
                activeOpacity={0.88}
              >
                <MaterialCommunityIcons
                  name={isPaused ? 'play-circle' : 'pause-circle'}
                  size={26}
                  color="#fff"
                />
                <Text style={styles.pauseMainButtonText}>
                  {isPaused ? t('counter_resume') : t('counter_pause')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={[styles.bleFooter, isDesktop && styles.sideSection]}>
          <View style={styles.bleCard}>
            <View style={styles.bleHeaderRow}>
              <MaterialCommunityIcons name="bluetooth" size={22} color="#dc267f" />
              <Text style={styles.bleTitle}>{t('counter_ble_title')}</Text>
            </View>
            <View style={styles.bleStatusRow}>
              <View
                style={[
                  styles.bleStatusDot,
                  bleConnecting && styles.bleDotConnecting,
                  !bleConnecting && bleConnected && styles.bleDotOn,
                  !bleConnecting && !bleConnected && styles.bleDotOff,
                ]}
              />
              <Text style={styles.bleStatusText}>
                {bleConnecting
                  ? t('counter_ble_status_connecting')
                  : bleConnected
                    ? t('counter_ble_status_on')
                    : t('counter_ble_status_off')}
              </Text>
            </View>
            {bleConnected ? (
              <View style={styles.batteryRow}>
                <BatteryIndicator
                  level={batteryLevel}
                  label={t('counter_battery')}
                  lowText={t('counter_battery_low')}
                />
              </View>
            ) : null}
            <TouchableOpacity
              style={[
                styles.bleButton,
                bleConnected && styles.bleButtonSecondary,
                bleConnecting && styles.bleButtonDisabled,
              ]}
              onPress={handleBLEConnection}
              activeOpacity={0.85}
              disabled={bleConnecting}
            >
              {bleConnected ? (
                <>
                  <MaterialCommunityIcons name="bluetooth-off" size={20} color="#555" />
                  <Text style={styles.bleButtonTextSecondary}>{t('counter_ble_disconnect')}</Text>
                </>
              ) : bleConnecting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <MaterialCommunityIcons name="bluetooth-connect" size={20} color="#fff" />
                  <Text style={styles.bleButtonText}>{t('counter_ble_connect')}</Text>
                </>
              )}
            </TouchableOpacity>
            {!bleSupported ? (
              <Text style={styles.bleFootnote}>{t('web_ble_unsupported')}</Text>
            ) : null}
          </View>
        </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  desktopHeader: { paddingHorizontal: 40, paddingTop: 32, paddingBottom: 16 },
  bodyDesktop: { flexDirection: 'row', paddingHorizontal: 24, gap: 8 },
  contentDesktop: { paddingTop: 8 },
  countersRow: { flexDirection: 'row', gap: 16 },
  counterCardDesktop: { flex: 1, paddingVertical: 32, paddingHorizontal: 28, marginBottom: 16 },
  shortcuts: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, backgroundColor: '#fff',
    borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, borderWidth: 1, borderColor: '#ece8ee',
  },
  shortcutsTitle: { fontSize: 14, fontWeight: '700', color: '#1f1b24', marginRight: 6 },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shortcutText: { fontSize: 13, color: '#6b6472', marginLeft: 2 },
  sideCol: { width: 340, paddingTop: 8 },
  sideColMobile: {},
  sideSection: { borderTopWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, paddingTop: 0 },
  sideSectionEnd: { alignItems: 'stretch', paddingBottom: 16 },

  container: { flex: 1, backgroundColor: '#F5F5F5' },
  body: { flex: 1 },
  scroll: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#EEE', elevation: 2 },
  backButton: { padding: 8, width: 40 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#333', textAlign: 'center' },
  langToggle: { flexShrink: 0, minWidth: 40, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 24, flexGrow: 1 },
  sessionEndSection: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    backgroundColor: '#F5F5F5',
    borderTopWidth: 1,
    borderTopColor: '#e8e8e8',
    alignItems: 'center',
  },
  sessionEndButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 400,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#e8b4b4',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  sessionEndButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#c45c5c',
  },
  sessionEndButtonDisabled: {
    borderColor: '#e8e8e8',
    backgroundColor: '#fafafa',
    opacity: 1,
  },
  sessionEndButtonTextDisabled: {
    color: '#bbb',
  },
  pauseSection: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    backgroundColor: '#F5F5F5',
    borderTopWidth: 1,
    borderTopColor: '#e8e8e8',
  },
  pauseCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#f0e6ec',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  pauseMainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  pauseMainButtonPause: { backgroundColor: '#5DA9E9' },
  pauseMainButtonResume: { backgroundColor: '#27A37E' },
  pauseMainButtonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  bleFooter: {
    borderTopWidth: 1,
    borderTopColor: '#e8e8e8',
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  bleCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 0,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#f0e6ec',
  },
  bleHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  bleTitle: { fontSize: 16, fontWeight: '700', color: '#333', flex: 1 },
  bleStatusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  bleStatusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  bleDotOff: { backgroundColor: '#bbb' },
  bleDotConnecting: { backgroundColor: '#e6a336' },
  bleDotOn: { backgroundColor: '#27A37E' },
  bleStatusText: { fontSize: 15, fontWeight: '600', color: '#444', flex: 1 },
  batteryRow: { marginBottom: 14 },
  bleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#dc267f',
    paddingVertical: 14,
    borderRadius: 12,
  },
  bleButtonSecondary: {
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  bleButtonDisabled: {
    opacity: 0.85,
  },
  bleButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  bleButtonTextSecondary: { color: '#555', fontSize: 16, fontWeight: '700' },
  bleFootnote: { marginTop: 12, fontSize: 12, color: '#999', lineHeight: 17, textAlign: 'center' },
  counterCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 16, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8 },
  counterTitle: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 16, textAlign: 'center' },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countDisplay: { alignItems: 'center', flex: 1 },
  countNumber: { fontSize: 52, fontWeight: 'bold', color: '#dc267f' },
  countLabel: { fontSize: 13, color: '#666', fontWeight: '600', marginTop: 2 },
  editHint: { fontSize: 10, color: '#bbb', fontStyle: 'italic', marginTop: 4 },
  editWrap: { alignItems: 'center' },
  editInput: { fontSize: 40, fontWeight: 'bold', color: '#dc267f', borderWidth: 2, borderColor: '#dc267f', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, textAlign: 'center', minWidth: 100, backgroundColor: '#fff' },
  editActions: { flexDirection: 'row', marginTop: 8, gap: 10 },
  confirmBtn: { backgroundColor: '#27A37E', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cancelBtn: { backgroundColor: '#F44336', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  confirmText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  btn: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 8, width: '30%', minHeight: 90 },
  btnGreen: { backgroundColor: '#27A37E' },
  btnRed: { backgroundColor: '#e15554' },
  btnDisabled: { backgroundColor: '#e0e0e0' },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 6, textAlign: 'center' },
  btnTextDisabled: { color: '#aaa' },
});