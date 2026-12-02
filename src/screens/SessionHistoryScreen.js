import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import useEventStore from '../analytics/eventStore';
import { useRemoteRefresh } from '../services/AutoBackup';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import databaseService from '../services/database/DatabaseService';
import { formatDateTimeEastern, parseSqliteUtcDate } from '../lib/easternTime';
import { useResponsive } from '../web/useResponsive';
import { PageHeader } from '../web/ui';

function parseSqliteDate(value) {
  return parseSqliteUtcDate(value);
}

function formatDuration(start, end, t) {
  const s = parseSqliteDate(start);
  if (!s) return '—';
  const e = end ? parseSqliteDate(end) : new Date();
  if (!e) return '—';
  const ms = e.getTime() - s.getTime();
  if (ms < 0) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return t('session_duration_under_min');
  if (mins < 60) return t('session_duration_minutes').replace('{n}', String(mins));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return t('session_duration_hours').replace('{n}', String(h));
  return t('session_duration_hours_mins').replace('{h}', String(h)).replace('{m}', String(m));
}

export default function SessionHistoryScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { t, language } = useLanguage();
  const projectId = route.params?.projectId;
  const projectName = route.params?.projectName || '';
  const { isDesktop } = useResponsive();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (projectId == null) {
      setSessions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = await databaseService.getProjectSessions(projectId, 100);
      setSessions(rows || []);
    } catch (e) {
      console.error('SessionHistory load:', e);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  useRemoteRefresh(() => load()); // changes from another device

  const onDelete = (row) => {
    Alert.alert(t('session_delete_title'), t('session_delete_msg'), [
      { text: t('counter_reset_cancel'), style: 'cancel' },
      {
        text: t('session_delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await databaseService.deleteSession(row.id);
            useEventStore.getState().forgetSession(row.id); // keep the dashboard in step
            await load();
          } catch (e) {
            console.error('SessionHistory delete:', e);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.container, isDesktop && styles.containerDesktop]}>
      {isDesktop ? (
        <View style={styles.desktopHeader}>
          <PageHeader
            title={t('session_history_title')}
            subtitle={projectName || null}
            onBack={() => navigation.goBack()}
            style={{ marginBottom: 0 }}
          />
        </View>
      ) : (
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('session_history_title')}
        </Text>
        <LanguageToggle style={styles.langToggle} />
      </View>
      )}

      {!isDesktop && projectName ? (
        <Text style={styles.projectSubtitle} numberOfLines={2}>
          {projectName}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#dc267f" />
        </View>
      ) : sessions.length === 0 ? (
        <View style={styles.emptyWrap}>
          <MaterialCommunityIcons name="history" size={48} color="#ccc" />
          <Text style={styles.emptyTitle}>{t('session_empty_title')}</Text>
          <Text style={styles.emptyHint}>{t('session_empty_hint')}</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={isDesktop ? styles.gridDesktop : null}>
          {sessions.map((row) => {
            const isPart = Number(row.is_subproject) === 1 && row.subproject_name;
            const title = isPart ? row.subproject_name : row.project_name || '—';
            const subtitle = isPart ? row.project_name : null;
            const active = !row.end_time;

            return (
              <View key={row.id} style={[styles.card, isDesktop && styles.cardDesktop]}>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleBlock}>
                    <Text style={styles.cardTitle}>{title}</Text>
                    {subtitle ? (
                      <Text style={styles.cardSubtitle}>{subtitle}</Text>
                    ) : null}
                    {active ? (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{t('session_in_progress')}</Text>
                      </View>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => onDelete(row)}
                    style={styles.deleteBtn}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <MaterialCommunityIcons name="trash-can-outline" size={22} color="#c45c5c" />
                  </TouchableOpacity>
                </View>

                <View style={styles.metaRow}>
                  <MaterialCommunityIcons name="clock-outline" size={18} color="#666" />
                  <Text style={styles.metaText}>
                    {formatDuration(row.start_time, row.end_time, t)}
                    {' · '}
                    {formatDateTimeEastern(row.start_time, language)}
                    {row.end_time ? ` → ${formatDateTimeEastern(row.end_time, language)}` : ''}
                  </Text>
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.statChip}>
                    <Text style={styles.statChipLabel}>{t('session_stitches_label')}</Text>
                    <Text style={styles.statChipValue}>{row.total_stitches ?? 0}</Text>
                  </View>
                  <View style={styles.statChip}>
                    <Text style={styles.statChipLabel}>{t('session_rows_label')}</Text>
                    <Text style={styles.statChipValue}>{row.total_rows ?? 0}</Text>
                  </View>
                </View>
              </View>
            );
          })}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  containerDesktop: { backgroundColor: 'transparent' },
  desktopHeader: { paddingHorizontal: 40, paddingTop: 32, paddingBottom: 12 },
  scrollContentDesktop: { paddingHorizontal: 40, paddingTop: 8, paddingBottom: 48 },
  gridDesktop: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  cardDesktop: { flexBasis: '40%', minWidth: 280, flexGrow: 1, marginBottom: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
    elevation: 2,
  },
  backButton: { padding: 8, width: 40 },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  langToggle: { flexShrink: 0, minWidth: 40, alignItems: 'center', justifyContent: 'center' },
  projectSubtitle: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
    fontSize: 15,
    color: '#666',
    fontWeight: '600',
  },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: { marginTop: 16, fontSize: 18, fontWeight: '700', color: '#333', textAlign: 'center' },
  emptyHint: { marginTop: 8, fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 20 },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#f0e6ec',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  cardTitleBlock: { flex: 1, paddingRight: 8 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#333' },
  cardSubtitle: { fontSize: 14, color: '#888', marginTop: 2 },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: '#e8f4fd',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: { fontSize: 12, fontWeight: '700', color: '#5DA9E9' },
  deleteBtn: { padding: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  metaText: { flex: 1, fontSize: 14, color: '#555' },
  statsRow: { flexDirection: 'row', gap: 10 },
  statChip: {
    flex: 1,
    backgroundColor: '#f9f5f7',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statChipLabel: { fontSize: 12, color: '#888', fontWeight: '600', marginBottom: 4 },
  statChipValue: { fontSize: 20, fontWeight: '800', color: '#dc267f' },
});
