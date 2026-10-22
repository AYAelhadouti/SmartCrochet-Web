import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, TextInput, Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useProjects } from '../contexts/ProjectContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import BatteryIndicator from '../components/BatteryIndicator';
import useStore from '../store/useStore';
import { useResponsive } from '../web/useResponsive';
import { Kbd, PageHeader } from '../web/ui';

export default function CounterScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { updateProject, updateSubproject, loadProjects, getProjectById, getSubprojectById } = useProjects();
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();

  const { type, id, name: paramName, stitches: initStitches, rows: initRows } = route.params || {};
  const [name, setName] = useState(paramName);
  const needsLoad = initStitches === undefined || initRows === undefined;
  const [ready, setReady] = useState(!needsLoad);

  const [localRows, setLocalRows] = useState(initRows || 0);
  const [localStitches, setLocalStitches] = useState(initStitches || 0);
  const [isPaused, setIsPaused] = useState(false);
  const [isEditingRows, setIsEditingRows] = useState(false);
  const [isEditingStitches, setIsEditingStitches] = useState(false);
  const [tempRows, setTempRows] = useState((initRows || 0).toString());
  const [tempStitches, setTempStitches] = useState((initStitches || 0).toString());

  const [bleConnected, setBleConnected] = useState(false);
  const batteryLevel = useStore((state) => state.batteryLevel);

  useEffect(() => {
    useStore.getState().setBatteryLevel(15);
  }, []);

  useEffect(() => {
    if (!needsLoad || id === undefined) return;
    let cancelled = false;
    (async () => {
      const item = type === 'project' ? await getProjectById(id) : await getSubprojectById(id);
      if (cancelled) return;
      if (item) {
        setLocalRows(item.rows || 0); setTempRows(String(item.rows || 0));
        setLocalStitches(item.stitches || 0); setTempStitches(String(item.stitches || 0));
        if (!paramName) setName(item.name);
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [id, type]);

  const save = async (updates) => {
    if (!ready) return;
    try {
      if (type === 'project') await updateProject(id, updates);
      else await updateSubproject(id, updates);
    } catch (e) { console.error('CounterScreen save error:', e); }
  };

  const handleBack = async () => { await loadProjects(); navigation.goBack(); };

  const handleAddRow = async () => {
    const next = localRows + 1;
    setLocalRows(next); setTempRows(next.toString());
    await save({ rows: next });
  };
  const handleRemoveRow = async () => {
    if (localRows === 0) return;
    const next = localRows - 1;
    setLocalRows(next); setTempRows(next.toString());
    await save({ rows: next });
  };
  const handleSaveRows = async () => {
    const val = parseInt(tempRows) || 0;
    setLocalRows(val); setIsEditingRows(false);
    await save({ rows: val });
  };

  const handleAddStitch = async () => {
    const next = localStitches + 1;
    setLocalStitches(next); setTempStitches(next.toString());
    await save({ stitches: next });
  };
  const handleRemoveStitch = async () => {
    if (localStitches === 0) return;
    const next = localStitches - 1;
    setLocalStitches(next); setTempStitches(next.toString());
    await save({ stitches: next });
  };
  const handleSaveStitches = async () => {
    const val = parseInt(tempStitches) || 0;
    setLocalStitches(val); setIsEditingStitches(false);
    await save({ stitches: val });
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      const target = e.target || {};
      const tag = (target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditingRows || isEditingStitches) return;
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

  const toggleBleConnected = () => {
    setBleConnected((prev) => {
      const next = !prev;
      if (!next) setIsPaused(false);
      return next;
    });
  };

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
                  <Text style={styles.countLabel}>{t('counter_rows')}</Text>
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
                  <Text style={styles.countLabel}>{t('counter_stitches')}</Text>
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
        {bleConnected ? (
          <View style={[styles.pauseSection, isDesktop && styles.sideSection]}>
            <View style={styles.pauseCard}>
              <TouchableOpacity
                style={[styles.pauseMainButton, isPaused ? styles.pauseMainButtonResume : styles.pauseMainButtonPause]}
                onPress={() => setIsPaused((p) => !p)}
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
                style={[styles.bleStatusDot, bleConnected ? styles.bleDotOn : styles.bleDotOff]}
              />
              <Text style={styles.bleStatusText}>
                {bleConnected ? t('counter_ble_status_on') : t('counter_ble_status_off')}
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
              style={[styles.bleButton, bleConnected && styles.bleButtonSecondary]}
              onPress={toggleBleConnected}
              activeOpacity={0.85}
            >
              {bleConnected ? (
                <>
                  <MaterialCommunityIcons name="bluetooth-off" size={20} color="#555" />
                  <Text style={styles.bleButtonTextSecondary}>{t('counter_ble_disconnect')}</Text>
                </>
              ) : (
                <>
                  <MaterialCommunityIcons name="bluetooth-connect" size={20} color="#fff" />
                  <Text style={styles.bleButtonText}>{t('counter_ble_connect')}</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={styles.bleFootnote}>{t('counter_ble_placeholder')}</Text>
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

  container: { flex: 1, backgroundColor: '#F5F5F5' },
  body: { flex: 1 },
  scroll: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#EEE', elevation: 2 },
  backButton: { padding: 8, width: 40 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#333', textAlign: 'center' },
  langToggle: { flexShrink: 0, minWidth: 40, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 24, flexGrow: 1 },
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