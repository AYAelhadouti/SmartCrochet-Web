import React from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView, Pressable } from 'react-native';
import { SegmentedButtons } from 'react-native-paper';
import paperTheme, { PINK_RIPPLE } from '../theme/paperTheme';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LineChart, BarChart } from 'react-native-chart-kit';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import { useResponsive } from '../web/useResponsive';
import { PageHeader, Card, StatTile, ProgressBar, SectionTitle, Button } from '../web/ui';
import { colors } from '../web/theme';
import { useAnalytics } from '../analytics/useAnalytics';
import useEventStore from '../analytics/eventStore';
import { formatDuration, formatNumber, formatDate } from '../analytics/metrics';

function FitChart({ height, children }) {
  const [width, setWidth] = React.useState(0);
  return (
    <View style={{ width: '100%', minHeight: height }} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {width > 0 ? children(width) : null}
    </View>
  );
}

const rgba = (hex, o) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${o})`;
};

const chartConfig = (hex) => ({
  backgroundColor: '#fff', backgroundGradientFrom: '#fff', backgroundGradientTo: '#fff',
  decimalPlaces: 0,
  color: (o = 1) => rgba(hex, o),
  labelColor: (o = 1) => rgba(colors.textMuted, o),
  barPercentage: 0.55,
  propsForBackgroundLines: { stroke: colors.border, strokeDasharray: '' },
  propsForDots: { r: '3', strokeWidth: '0' },
  fillShadowGradientOpacity: 0.9,
});

// 9:05 pm style clock time for per-session chart labels.
const formatClock = (ts) => {
  const d = new Date(ts);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const STITCH_COLORS = { sc: colors.primary, hdc: colors.info, dc: colors.success, tr: colors.warning, ch: '#f48fb1', sl: colors.textFaint };

function EmptyChart({ label }) {
  return (
    <View style={styles.emptyChart}>
      <MaterialCommunityIcons name="chart-line-variant" size={28} color={colors.textFaint} />
      <Text style={styles.emptyText}>{label}</Text>
    </View>
  );
}

function Chip({ label, active, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }) => [styles.chip, active && styles.chipActive, hovered && !active && styles.chipHover]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const AnalyticsScreen = () => {
  const [timeRange, setTimeRange] = React.useState('week');
  const [projectId, setProjectId] = React.useState('all');
  const { t, language } = useLanguage();
  const { isDesktop, width } = useResponsive();
  const narrow = !isDesktop && width < 560;

  const { summary, series, stitchMix, sessions, progress, live, projects, subprojectNames, isMock } =
    useAnalytics({ range: timeRange, projectId, lang: language });

  const simulation = useEventStore((s) => s.simulation);
  const startSimulation = useEventStore((s) => s.startSimulation);
  const stopSimulation = useEventStore((s) => s.stopSimulation);
  React.useEffect(() => () => useEventStore.getState().stopSimulation(), []);

  // If the selected project gets deleted, fall back to "All projects".
  React.useEffect(() => {
    if (projectId !== 'all' && !projects.some((p) => String(p.id) === String(projectId))) setProjectId('all');
  }, [projects, projectId]);

  const simTarget = projectId !== 'all'
    ? projectId
    : (projects.find((p) => p.status !== 'completed') || projects[0])?.id;

  const labels = series.map((b) => b.label);
  const stitchValues = series.map((b) => b.stitches);
  const hasStitches = stitchValues.some((v) => v > 0);
  // Speed: only periods where you actually crocheted (a day off isn't a speed of 0).
  // A period/session needs >= 1 min of active counting to have a speed.
  // Fewer than 2 such periods (e.g. all your work this week was on one day)?
  // Plot each session instead, so there is still a trend to see.
  const periodSpeed = series.filter((b) => b.speed > 0).map((b) => ({ label: b.fullLabel, speed: b.speed }));
  const sessionSpeed = sessions.filter((s) => s.speed > 0).slice().reverse()
    .map((s) => ({ label: formatClock(s.start), speed: s.speed }));
  const speedPoints = periodSpeed.length >= 2 ? periodSpeed : sessionSpeed.length >= 2 ? sessionSpeed : periodSpeed;
  const speedStep = Math.max(1, Math.ceil(speedPoints.length / (isDesktop ? 8 : 5)));
  const speedLabels = speedPoints.map((b, i) => (i % speedStep === 0 ? b.label : ''));
  const speedValues = speedPoints.map((b) => Math.round(b.speed * 10) / 10);
  const hasSpeed = speedValues.length >= 2;
  const singleSpeed = speedValues.length === 1 ? speedPoints[0] : null;
  const speedEmptyLabel = hasStitches ? t('analytics_speed_need_minute') : t('analytics_no_data');
  const mixTotal = stitchMix.reduce((a, x) => a + x.count, 0);

  const colStyle = [styles.block, isDesktop && styles.col];

  return (
    <SafeAreaView style={[styles.container, isDesktop && styles.transparent]}>
      {!isDesktop && (
        <View style={styles.topBar}>
          <LanguageToggle />
        </View>
      )}
      <ScrollView contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollDesktop]}>
        {isDesktop ? (
          <PageHeader
            title={t('analytics_title')}
            right={isMock ? <View style={styles.demoBadge}><Text style={styles.demoText}>{t('analytics_demo_badge')}</Text></View> : null}
          />
        ) : (
          <Text style={styles.title}>{t('analytics_title')}</Text>
        )}

        {/* Filters */}
        <SegmentedButtons
          value={timeRange}
          onValueChange={setTimeRange}
          theme={paperTheme}
          buttons={['day', 'week', 'month', 'year'].map((value) => ({
            value,
            label: t(`analytics_${value}`),
            checkedColor: colors.primary,
            uncheckedColor: colors.text,
            rippleColor: PINK_RIPPLE,
            showSelectedCheck: false,
          }))}
          style={[styles.segmentedButtons, isDesktop && styles.segmentedDesktop]}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label={t('analytics_all_projects')} active={projectId === 'all'} onPress={() => setProjectId('all')} />
          {projects.map((p) => (
            <Chip key={p.id} label={p.name} active={String(projectId) === String(p.id)} onPress={() => setProjectId(String(p.id))} />
          ))}
        </ScrollView>

        {/* Live session */}
        {live ? (
          <Card style={[styles.block, styles.liveCard]}>
            <View style={styles.liveHeader}>
              <View style={styles.liveDot} />
              <Text style={styles.liveTitle}>{t('analytics_live_session')}</Text>
              {live.projectName ? <Text style={styles.liveProject} numberOfLines={1}>· {live.projectName}</Text> : null}
              <View style={{ flex: 1 }} />
              {simulation ? <Button small variant="secondary" icon="stop" label={t('analytics_stop_sim')} onPress={stopSimulation} /> : null}
            </View>
            <View style={styles.liveStats}>
              <LiveStat value={formatNumber(live.stitches)} label={t('analytics_stitches')} />
              <LiveStat value={formatNumber(live.rows)} label={t('analytics_rows')} />
              <LiveStat value={formatDuration(live.elapsedMin)} label={t('analytics_elapsed')} />
              <LiveStat value={`${live.currentSpeed}`} label={`${t('analytics_current_speed')} (${t('analytics_speed_unit')})`} />
            </View>
          </Card>
        ) : isMock && simTarget ? (
          <Card style={[styles.block, styles.simCard, narrow && styles.simCardNarrow]}>
            <MaterialCommunityIcons name="access-point" size={22} color={colors.primary} />
            <Text style={styles.simText}>{t('analytics_sim_hint')}</Text>
            <Button small icon="play" label={t('analytics_simulate')} onPress={() => startSimulation(simTarget)} />
          </Card>
        ) : null}

        {/* KPIs: stitch counting, row counting, session duration, speed */}
        <View style={styles.kpis}>
          <View style={[styles.kpi, isDesktop && styles.kpiDesktop, narrow && styles.kpiNarrow]}>
            <StatTile icon="counter" value={formatNumber(summary.stitches)} label={t('analytics_stitches')} />
          </View>
          <View style={[styles.kpi, isDesktop && styles.kpiDesktop, narrow && styles.kpiNarrow]}>
            <StatTile icon="format-list-numbered" value={formatNumber(summary.rows)} label={t('analytics_rows')} />
          </View>
          <View style={[styles.kpi, isDesktop && styles.kpiDesktop, narrow && styles.kpiNarrow]}>
            <StatTile
              icon="clock-outline"
              value={formatDuration(summary.activeMin)}
              label={`${summary.sessions} ${t('analytics_sessions')} · ${t('analytics_avg')} ${formatDuration(summary.avgSessionMin)}`}
            />
          </View>
          <View style={[styles.kpi, isDesktop && styles.kpiDesktop, narrow && styles.kpiNarrow]}>
            <StatTile
              icon="speedometer"
              value={`${summary.avgSpeed.toFixed(1)}`}
              label={`${t('analytics_speed_unit')} · ${t('analytics_best')} ${summary.bestSpeed > 0 ? summary.bestSpeed.toFixed(1) : '—'}`}
            />
          </View>
        </View>

        {/* Charts */}
        <Row desktop={isDesktop}>
          <Card style={colStyle}>
            <SectionTitle title={t('analytics_stitches_over_time')} />
            <FitChart height={220}>
              {(w) => (hasStitches
                ? <BarChart data={{ labels, datasets: [{ data: stitchValues }] }} width={w} height={220} chartConfig={chartConfig(colors.primary)} fromZero withInnerLines style={styles.chart} />
                : <EmptyChart label={t('analytics_no_data')} />)}
            </FitChart>
          </Card>
          <Card style={colStyle}>
            <SectionTitle title={`${t('analytics_speed_trend')} (${t('analytics_speed_unit')})`} />
            <FitChart height={220}>
              {(w) => (hasSpeed
                ? <LineChart data={{ labels: speedLabels, datasets: [{ data: speedValues }] }} width={w} height={220} chartConfig={{ ...chartConfig(colors.success), decimalPlaces: 1 }} bezier fromZero style={styles.chart} />
                : singleSpeed
                  ? (
                    <View style={styles.emptyChart}>
                      <Text style={styles.singleSpeed}>{speedValues[0]}</Text>
                      <Text style={styles.metaText}>{t('analytics_speed_unit')} · {singleSpeed.label}</Text>
                      <Text style={[styles.emptyText, styles.centerText]}>{t('analytics_speed_one_point')}</Text>
                    </View>
                  )
                  : <EmptyChart label={speedEmptyLabel} />)}
            </FitChart>
          </Card>
        </Row>

        <Row desktop={isDesktop}>
          {/* Project progress + estimated completion */}
          <Card style={colStyle}>
            <SectionTitle title={t('analytics_progress')} />
            {progress.length === 0 ? <Text style={styles.emptyText}>{t('analytics_no_projects')}</Text> : null}
            {progress.map((p) => (
              <View key={p.id} style={styles.progressItem}>
                <View style={styles.progressTop}>
                  <Text style={styles.progressName} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.progressPct}>{p.pct != null ? `${Math.round(p.pct * 100)}%` : '—'}</Text>
                </View>
                <ProgressBar value={(p.pct || 0) * 100} color={p.pct === 1 ? colors.success : colors.primary} />
                <View style={styles.progressMeta}>
                  <Text style={styles.metaText}>
                    {p.target
                      ? `${formatNumber(p.done)} / ${formatNumber(p.target)} ${t(p.unit === 'rows' ? 'analytics_rows' : 'analytics_stitches').toLowerCase()}${p.demoTarget ? ` (${t('analytics_demo_target')})` : ''}`
                      : t('analytics_no_target')}
                  </Text>
                  <Text style={styles.metaText}>
                    {p.remainingMin === 0
                      ? t('analytics_done')
                      : p.remainingMin != null
                        ? `${formatDuration(p.remainingMin)} ${t('analytics_time_left')}${p.etaDate ? ` · ${t('analytics_eta')} ${formatDate(p.etaDate, language)}` : ''}`
                        : p.target ? t('analytics_not_enough_data') : ''}
                  </Text>
                </View>
                {p.parts?.length ? (
                  <View style={styles.parts}>
                    {p.parts.map((part) => (
                      <View key={part.id} style={styles.partRow}>
                        <MaterialCommunityIcons name="subdirectory-arrow-right" size={14} color={colors.textFaint} />
                        <Text style={styles.partName} numberOfLines={1}>{part.name}</Text>
                        <Text style={styles.metaText}>
                          {part.unit === 'rows'
                            ? `${formatNumber(part.rows)}${part.target ? ` / ${formatNumber(part.target)}` : ''} ${t('analytics_rows').toLowerCase()} · ${formatNumber(part.stitches)} ${t('analytics_stitches').toLowerCase()}`
                            : `${formatNumber(part.stitches)}${part.target ? ` / ${formatNumber(part.target)}` : ''} ${t('analytics_stitches').toLowerCase()} · ${formatNumber(part.rows)} ${t('analytics_rows').toLowerCase()}`}
                          {part.pct != null ? ` · ${Math.round(part.pct * 100)}%` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
          </Card>

          {/* Stitch history */}
          <Card style={colStyle}>
            <SectionTitle title={t('analytics_history')} />
            {mixTotal > 0 ? (
              <>
                <View style={styles.mixBar}>
                  {stitchMix.map((x) => (
                    <View key={x.type} style={{ flex: x.count, backgroundColor: STITCH_COLORS[x.type] || colors.textFaint }} />
                  ))}
                </View>
                <View style={styles.mixLegend}>
                  {stitchMix.map((x) => (
                    <View key={x.type} style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: STITCH_COLORS[x.type] || colors.textFaint }]} />
                      <Text style={styles.metaText}>{t(`stitch_${x.type}`)} {x.count / mixTotal < 0.01 ? '<1' : Math.round((x.count / mixTotal) * 100)}%</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.subhead}>{t('analytics_recent_sessions')}</Text>
            {sessions.length === 0 ? <Text style={styles.emptyText}>{t(isMock ? 'analytics_no_data' : 'analytics_no_sessions_hint')}</Text> : null}
            {sessions.slice(0, 6).map((s) => {
              const projectName = projects.find((p) => String(p.id) === s.projectId)?.name;
              const subName = s.subprojectIds?.length === 1 ? subprojectNames[s.subprojectIds[0]] : null;
              const name = subName ? `${projectName} › ${subName}` : projectName;
              return (
                <View key={s.id} style={styles.sessionRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.sessionTitle} numberOfLines={1}>{formatDate(s.start, language)} · {name || '—'}</Text>
                    <Text style={styles.metaText}>{formatDuration(s.durationMin)}{s.speed > 0 ? ` · ${s.speed.toFixed(1)} ${t('analytics_speed_unit')}` : ''}</Text>
                  </View>
                  <Text style={styles.sessionCount}>{formatNumber(s.stitches)}</Text>
                  <Text style={styles.sessionRows}>{s.rows} {t('analytics_rows').toLowerCase()}</Text>
                </View>
              );
            })}
          </Card>
        </Row>
      </ScrollView>
    </SafeAreaView>
  );
};

function Row({ desktop, children }) {
  return <View style={desktop ? styles.row : null}>{children}</View>;
}

function LiveStat({ value, label }) {
  return (
    <View style={styles.liveStat}>
      <Text style={styles.liveValue}>{value}</Text>
      <Text style={styles.metaText} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  scrollContent: { padding: 16, paddingBottom: 32 },
  scrollDesktop: { paddingHorizontal: 40, paddingTop: 36, paddingBottom: 48 },
  transparent: { backgroundColor: 'transparent' },
  title: { fontSize: 28, fontWeight: 'bold', color: colors.text, marginBottom: 16 },
  segmentedButtons: { marginBottom: 12 },
  segmentedDesktop: { maxWidth: 480 },

  demoBadge: { backgroundColor: colors.warningSoft, paddingHorizontal: 10, height: 26, borderRadius: 999, justifyContent: 'center' },
  demoText: { color: colors.warning, fontSize: 12, fontWeight: '700' },

  chips: { gap: 8, paddingBottom: 16 },
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 999, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, justifyContent: 'center' },
  chipHover: { backgroundColor: colors.surfaceAlt },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextActive: { color: '#fff' },

  row: { flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  col: { flex: 1, minWidth: 0 },
  block: { marginBottom: 16 },
  chart: { marginLeft: -8, marginTop: 4 },

  liveCard: { borderColor: colors.primary, backgroundColor: colors.primarySofter },
  liveHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  liveTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  liveProject: { fontSize: 15, color: colors.textMuted, flexShrink: 1 },
  liveStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  liveStat: { flexGrow: 1, flexBasis: 120 },
  liveValue: { fontSize: 26, fontWeight: '800', color: colors.primary, letterSpacing: -0.5 },

  simCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderStyle: 'dashed' },
  simText: { flex: 1, flexShrink: 1, color: colors.textMuted, fontSize: 14 },

  kpis: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 4 },
  kpi: { width: '48.5%', marginBottom: 12 },
  kpiDesktop: { width: '23.8%' },
  kpiNarrow: { width: '100%' },
  simCardNarrow: { flexDirection: 'column', alignItems: 'flex-start' },

  emptyChart: { height: 200, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { color: colors.textFaint, fontSize: 14 },
  centerText: { textAlign: 'center', maxWidth: 280 },
  singleSpeed: { fontSize: 40, fontWeight: '800', color: colors.success, letterSpacing: -1 },

  progressItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 },
  progressTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressName: { fontSize: 15, fontWeight: '600', color: colors.text, flex: 1, marginRight: 8 },
  progressPct: { fontSize: 15, fontWeight: '800', color: colors.text },
  parts: { gap: 4, marginTop: 2 },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  partName: { flex: 1, fontSize: 13, color: colors.text, minWidth: 0 },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  metaText: { fontSize: 12.5, color: colors.textMuted },

  mixBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2, marginBottom: 10 },
  mixLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 18 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },

  subhead: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  sessionTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  sessionCount: { fontSize: 15, fontWeight: '800', color: colors.text, minWidth: 48, textAlign: 'right' },
  sessionRows: { fontSize: 12.5, color: colors.textMuted, minWidth: 54, textAlign: 'right' },
});

export default AnalyticsScreen;
