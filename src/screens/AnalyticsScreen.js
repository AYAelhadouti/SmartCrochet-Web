import React from 'react';
import { View, Text, StyleSheet, ScrollView, SafeAreaView } from 'react-native';
import { Card, SegmentedButtons, ProgressBar } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LineChart, BarChart, PieChart } from 'react-native-chart-kit';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import { useResponsive } from '../web/useResponsive';
import { PageHeader } from '../web/ui';

function FitChart({ height, children }) {
  const [width, setWidth] = React.useState(0);
  return (
    <View style={{ width: '100%', minHeight: height }} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {width > 0 ? children(width) : null}
    </View>
  );
}

const AnalyticsScreen = () => {
  const [timeRange, setTimeRange] = React.useState('week');
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();

  const lineChartData = {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    datasets: [{ data: [120, 210, 180, 240, 160, 300, 190], color: (opacity = 1) => `rgba(123, 63, 191, ${opacity})`, strokeWidth: 2 }],
  };
  const barChartData = {
    labels: ['Speed', 'Accuracy', 'Consistency', 'Productivity'],
    datasets: [{ data: [85, 92, 78, 88] }],
  };
  const pieChartData = [
    { name: 'Scarf', population: 35, color: '#dc267f', legendFontColor: '#333' },
    { name: 'Blanket', population: 25, color: '#e18b0a', legendFontColor: '#333' },
    { name: 'Amigurumi', population: 20, color: '#065d09', legendFontColor: '#333' },
    { name: 'Other', population: 20, color: '#2092ef', legendFontColor: '#333' },
  ];
  const chartConfig = {
    backgroundColor: '#fff', backgroundGradientFrom: '#fff', backgroundGradientTo: '#fff',
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(123, 63, 191, ${opacity})`,
    labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
    style: { borderRadius: 16 },
    propsForDots: { r: '6', strokeWidth: '2', stroke: '#dc267f' }
  };

  return (
    <SafeAreaView style={[styles.container, isDesktop && styles.transparent]}>
      {!isDesktop && (
        <View style={styles.topBar}>
          <LanguageToggle />
        </View>
      )}
      <ScrollView contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollDesktop]}>
        {isDesktop ? (
          <PageHeader title={t('analytics_title')} />
        ) : (
          <Text style={styles.title}>{t('analytics_title')}</Text>
        )}

        <SegmentedButtons
          value={timeRange}
          onValueChange={setTimeRange}
          buttons={[
            { value: 'day', label: t('analytics_day') },
            { value: 'week', label: t('analytics_week') },
            { value: 'month', label: t('analytics_month') },
            { value: 'year', label: t('analytics_year') },
          ]}
          style={[styles.segmentedButtons, isDesktop && styles.segmentedDesktop]}
        />

        <View style={isDesktop ? styles.row : null}>
        <Card style={[styles.card, isDesktop && styles.col]}>
          <Card.Title title="Progress Overview" left={(props) => <MaterialCommunityIcons {...props} name="chart-line" />} />
          <Card.Content>
            <FitChart height={236}>{(w) => <LineChart data={lineChartData} width={w} height={220} chartConfig={chartConfig} bezier style={styles.chart} />}</FitChart>
          </Card.Content>
        </Card>

        <Card style={[styles.card, isDesktop && styles.col]}>
          <Card.Title title="Performance Metrics" left={(props) => <MaterialCommunityIcons {...props} name="chart-bar" />} />
          <Card.Content>
            <FitChart height={236}>{(w) => <BarChart data={barChartData} width={w} height={220} chartConfig={chartConfig} showValuesOnTopOfBars style={styles.chart} />}</FitChart>
          </Card.Content>
        </Card>
        </View>

        <View style={styles.statsGrid}>
          <Card style={[styles.statCard, isDesktop && styles.statCardDesktop]}><Card.Content style={styles.statContent}><MaterialCommunityIcons name="speedometer" size={32} color="#dc267f" /><Text style={styles.statValue}>12.5</Text><Text style={styles.statLabel}>Stitches/min</Text><ProgressBar progress={0.75} color="#dc267f" style={styles.statProgress} /></Card.Content></Card>
          <Card style={[styles.statCard, isDesktop && styles.statCardDesktop]}><Card.Content style={styles.statContent}><MaterialCommunityIcons name="check-circle" size={32} color="#07750b" /><Text style={styles.statValue}>98%</Text><Text style={styles.statLabel}>Accuracy</Text><ProgressBar progress={0.98} color="#0a610d" style={styles.statProgress} /></Card.Content></Card>
          <Card style={[styles.statCard, isDesktop && styles.statCardDesktop]}><Card.Content style={styles.statContent}><MaterialCommunityIcons name="clock" size={32} color="#716e6b" /><Text style={styles.statValue}>24.5</Text><Text style={styles.statLabel}>Hours Total</Text><ProgressBar progress={0.65} color="#716e6b" style={styles.statProgress} /></Card.Content></Card>
          <Card style={[styles.statCard, isDesktop && styles.statCardDesktop]}><Card.Content style={styles.statContent}><MaterialCommunityIcons name="counter" size={32} color="#2196F3" /><Text style={styles.statValue}>2,847</Text><Text style={styles.statLabel}>Total Stitches</Text><ProgressBar progress={0.85} color="#2196F3" style={styles.statProgress} /></Card.Content></Card>
        </View>

        <View style={isDesktop ? styles.row : null}>
        <Card style={[styles.card, isDesktop && styles.col]}>
          <Card.Title title="Project Distribution" left={(props) => <MaterialCommunityIcons {...props} name="chart-pie" />} />
          <Card.Content>
            <FitChart height={200}>{(w) => <PieChart data={pieChartData} width={w} height={200} chartConfig={chartConfig} accessor="population" backgroundColor="transparent" paddingLeft="15" absolute />}</FitChart>
          </Card.Content>
        </Card>

        <Card style={[styles.card, isDesktop && styles.col]}>
          <Card.Title title="Weekly Goals" left={(props) => <MaterialCommunityIcons {...props} name="target" />} />
          <Card.Content>
            <View style={styles.goalItem}>
              <View style={styles.goalInfo}><Text style={styles.goalTitle}>Complete Scarf Project</Text><Text style={styles.goalProgress}>75% complete</Text><ProgressBar progress={0.75} color="#dc267f" style={styles.goalBar} /></View>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
            </View>
            <View style={styles.goalItem}>
              <View style={styles.goalInfo}><Text style={styles.goalTitle}>Reach 15 stitches/min</Text><Text style={styles.goalProgress}>83% complete</Text><ProgressBar progress={0.83} color="#06700a" style={styles.goalBar} /></View>
              <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
            </View>
          </Card.Content>
        </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  scrollContent: { padding: 16, paddingBottom: 32 },
  scrollDesktop: { paddingHorizontal: 40, paddingTop: 36, paddingBottom: 48 },
  segmentedDesktop: { maxWidth: 480, marginBottom: 24 },
  row: { flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  transparent: { backgroundColor: 'transparent' },
  col: { flex: 1, minWidth: 0 },
  statCardDesktop: { width: '23.5%' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#333', marginBottom: 16 },
  segmentedButtons: { marginBottom: 16 },
  card: { backgroundColor: '#fff', borderRadius: 16, marginBottom: 16, elevation: 2 },
  chart: { marginVertical: 8, borderRadius: 16 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 16 },
  statCard: { width: '48%', marginBottom: 12, elevation: 2 },
  statContent: { alignItems: 'center', padding: 16 },
  statValue: { fontSize: 24, fontWeight: 'bold', color: '#333', marginTop: 8 },
  statLabel: { fontSize: 12, color: '#666', marginTop: 4, marginBottom: 8 },
  statProgress: { width: '100%', height: 6, borderRadius: 3 },
  goalItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  goalInfo: { flex: 1 },
  goalTitle: { fontSize: 16, fontWeight: '500', color: '#333' },
  goalProgress: { fontSize: 14, color: '#666', marginTop: 2, marginBottom: 8 },
  goalBar: { height: 6, borderRadius: 3 },
});

export default AnalyticsScreen;
