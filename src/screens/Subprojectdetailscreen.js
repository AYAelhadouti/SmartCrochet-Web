// src/screens/SubprojectDetailScreen.js
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useRemoteRefresh, isFetchingFromCloud } from '../services/AutoBackup';
import { useProjects } from '../contexts/ProjectContext';
import PatternSection from '../components/PatternSection';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import { openCountingSession } from '../lib/openCountingSession';
import useStore from '../store/useStore';

export default function SubprojectDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { t } = useLanguage();
  const activeSession = useStore((state) => state.activeSession);
  const { getSubprojectById, updateSubproject } = useProjects();

  const subprojectId = route.params?.subprojectId;

  const [subproject, setSubproject] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [patternRows, setPatternRows] = useState([]);

  // ─── Load from DB ──────────────────────────────────────────────────────────

  const loadSubproject = async () => {
    setIsLoading(true);
    let waiting = false;
    try {
      if (!subprojectId) {
        Alert.alert('Error', 'Subproject ID missing');
        navigation.goBack();
        return;
      }
      const found = await getSubprojectById(subprojectId);
      if (found) {
        setSubproject(found);
        try { setPatternRows(JSON.parse(found.pattern_rows || '[]')); }
        catch { setPatternRows([]); }
      } else if (isFetchingFromCloud()) {
        // New device: the part is still being downloaded; useRemoteRefresh reloads it.
        waiting = true;
      } else {
        Alert.alert('Error', 'Subproject not found');
        navigation.goBack();
      }
    } catch (e) {
      Alert.alert('Error', 'Unable to load subproject');
    } finally {
      if (!waiting) setIsLoading(false);
    }
  };

  useEffect(() => { loadSubproject(); }, [subprojectId]);
  useFocusEffect(useCallback(() => { loadSubproject(); }, [subprojectId]));
  useRemoteRefresh(() => loadSubproject()); // changes from another device

  // ─── Save helper ───────────────────────────────────────────────────────────

  const save = async (updates) => {
    if (!subproject) return;
    try {
      const result = await updateSubproject(subproject.id, updates);
      if (result?.success && result.subproject) setSubproject(result.subproject);
    } catch (e) {
      console.error('Update error:', e);
    }
  };

  // ─── Pattern rows ──────────────────────────────────────────────────────────

  const handleSavePatternRows = async (rows) => {
    setPatternRows(rows);
    await save({ patternRows: JSON.stringify(rows) });
  };

  // ─── Loading / error states ────────────────────────────────────────────────

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#dc267f" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!subproject) return null;

  const hasProgress = (subproject.stitches || 0) > 0 || (subproject.rows || 0) > 0;
  const targetStitches = subproject.target_stitches || 0;
  const progress = targetStitches > 0
    ? Math.min(100, Math.round(((subproject.stitches || 0) / targetStitches) * 100))
    : 0;

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{subproject.name}</Text>
        <LanguageToggle />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 110 }}>

        {/* ── START SESSION ── */}
        {!activeSession ? (
          <TouchableOpacity
            style={styles.startSessionButton}
            onPress={async () => {
              const result = await openCountingSession(navigation, {
                type: 'subproject',
                id: subproject.id,
                projectId: subproject.project_id,
                name: subproject.name,
                stitches: subproject.stitches || 0,
                rows: subproject.rows || 0,
              });
              if (!result.success) {
                Alert.alert(t('error_title'), t('counter_start_session_error'));
              }
            }}
          >
            <MaterialCommunityIcons name="play-circle" size={26} color="#fff" />
            <Text style={styles.startSessionText}>Start Session</Text>
          </TouchableOpacity>
        ) : null}

        {/* ── PROGRESS BAR ── */}
        {hasProgress && targetStitches > 0 && (
          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressLabel}>Progress</Text>
              <Text style={styles.progressPercent}>{progress}%</Text>
            </View>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.progressSub}>
              {subproject.stitches || 0} / {targetStitches} stitches
            </Text>
          </View>
        )}

        {/* ── PATTERN SECTION ── */}
        <PatternSection
          patternRows={patternRows}
          onSaveRows={handleSavePatternRows}
        />

        {/* ── INFO CARD ── */}
        {(hasProgress || subproject.description || subproject.notes) ? (
          <View style={styles.card}>
            {hasProgress ? (
              <Text style={styles.cardTitle}>Progress</Text>
            ) : null}
            {subproject.description ? (
              <Text style={styles.cardDesc}>{subproject.description}</Text>
            ) : null}
            {hasProgress ? (
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{subproject.stitches || 0}</Text>
                  <Text style={styles.statLabel}>Stitch</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{subproject.rows || 0}</Text>
                  <Text style={styles.statLabel}>Row</Text>
                </View>
              </View>
            ) : null}
            {subproject.notes ? (
              <View style={styles.notesSection}>
                <Text style={styles.notesLabel}>Notes</Text>
                <Text style={styles.notesText}>{subproject.notes}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  startSessionButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#dc267f', borderRadius: 14, paddingVertical: 14,
    marginBottom: 20, gap: 10,
    shadowColor: '#dc267f', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  startSessionText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, fontSize: 15, color: '#666' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#EEE', elevation: 2,
  },
  backButton: { padding: 8 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#333', textAlign: 'center', marginHorizontal: 8 },
  content: { flex: 1, padding: 16 },
  progressCard: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 16, elevation: 2,
  },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progressLabel: { fontSize: 14, fontWeight: '600', color: '#333' },
  progressPercent: { fontSize: 14, fontWeight: 'bold', color: '#dc267f' },
  progressBarBg: { height: 8, backgroundColor: '#F0F0F0', borderRadius: 4, overflow: 'hidden' },
  progressBarFill: { height: 8, backgroundColor: '#dc267f', borderRadius: 4 },
  progressSub: { fontSize: 12, color: '#999', marginTop: 6, textAlign: 'center' },
  counterSection: {
    backgroundColor: '#FFF', borderRadius: 16, padding: 20, marginBottom: 16, elevation: 2,
  },
  counterTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 20, textAlign: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bottomRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 20, paddingHorizontal: 4,
  },
  controlButton: {
    alignItems: 'center', justifyContent: 'center', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 8, width: '30%', minHeight: 100,
  },
  addButton: { backgroundColor: '#27A37E' },
  removeButton: { backgroundColor: '#e15554' },
  pauseButton: { backgroundColor: '#5DA9E9' },
  pauseButtonActive: { backgroundColor: '#27A37E' },
  resetButton: { backgroundColor: '#FDCA40' },
  disabledButton: { backgroundColor: '#e0e0e0' },
  pausedButton: { backgroundColor: '#e0e0e0' },
  totalContainer: { alignItems: 'center', justifyContent: 'center', width: '35%', paddingVertical: 10 },
  totalLabel: { fontSize: 12, color: '#666', fontWeight: '600', textTransform: 'uppercase' },
  totalNumber: { fontSize: 48, fontWeight: 'bold', color: '#dc267f', marginVertical: 5 },
  pausedNumber: { color: '#ccc' },
  editHint: { fontSize: 10, color: '#999', fontStyle: 'italic', marginTop: 4 },
  editContainer: { alignItems: 'center', marginVertical: 4 },
  editInput: {
    fontSize: 38, fontWeight: 'bold', color: '#dc267f',
    borderWidth: 2, borderColor: '#dc267f', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4, textAlign: 'center', minWidth: 100,
  },
  editButtons: { flexDirection: 'row', marginTop: 8, gap: 10 },
  confirmBtn: {
    backgroundColor: '#27A37E', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
  },
  confirmBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  cancelBtn: {
    backgroundColor: '#F44336', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
  },
  cancelBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center', marginTop: 6 },
  pausedBtnText: { color: '#aaa' },
  disabledText: { color: '#aaa' },
  pauseIndicatorContainer: { width: '35%', alignItems: 'center', justifyContent: 'center' },
  pausedIndicator: { paddingHorizontal: 15, paddingVertical: 6, backgroundColor: '#FF9800', borderRadius: 15 },
  pausedText: { color: '#fff', fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  card: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 20, marginBottom: 20, elevation: 2,
  },
  cardTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 6 },
  cardDesc: { fontSize: 14, color: '#666', marginBottom: 16 },
  statsRow: {
    flexDirection: 'row', justifyContent: 'space-around',
    paddingTop: 16, borderTopWidth: 1, borderTopColor: '#F0F0F0',
  },
  statBox: { alignItems: 'center' },
  statNumber: { fontSize: 26, fontWeight: 'bold', color: '#dc267f' },
  statLabel: { fontSize: 13, color: '#666', marginTop: 4 },
  notesSection: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#F0F0F0' },
  notesLabel: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 6 },
  notesText: { fontSize: 14, color: '#333', lineHeight: 20 },
});