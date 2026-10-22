import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView,
  StatusBar, TouchableOpacity, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';

export default function PatternScreen() {
  const { t } = useLanguage();

  const shareDb = async () => {
    try {
      const dbPath = FileSystem.documentDirectory + 'SQLite/SmartCrochetDB';
      const copyPath = FileSystem.cacheDirectory + 'SmartCrochetDB.db';
      await FileSystem.copyAsync({ from: dbPath, to: copyPath });
      await Sharing.shareAsync(copyPath, { mimeType: 'application/octet-stream', dialogTitle: 'Save SmartCrochetDB.db', UTI: 'public.database' });
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      <View style={styles.topBar}>
        <Text style={styles.topBarTitle}>{t('pattern_title')}</Text>
        <LanguageToggle />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <TouchableOpacity style={styles.debugButton} onPress={shareDb}>
          <MaterialCommunityIcons name="database-export" size={18} color="#fff" />
          <Text style={styles.debugButtonText}>Export SQLite Database</Text>
        </TouchableOpacity>

        <View style={styles.statsCard}>
          <View style={styles.statRow}>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>4</Text>
              <Text style={styles.statLabel}>{t('counter_rows')}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>87</Text>
              <Text style={styles.statLabel}>{t('counter_stitches')}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pattern Chart</Text>
          <View style={styles.chartContainer}>
            <View style={styles.chartRow}>
              {[1,2,3,4,5,6].map(i => <View key={i} style={styles.chartItem}><Text style={styles.chartText}>SC</Text></View>)}
            </View>
            <View style={styles.chartRow}>
              {[1,2,3,4,5,6].map(i => <View key={i} style={styles.chartItem}><Text style={styles.chartText}>DC</Text></View>)}
            </View>
          </View>
          <Text style={styles.chartNote}>SC = Single Crochet, DC = Double Crochet</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Notes</Text>
          <View style={styles.notesContainer}><MaterialCommunityIcons name="note-text" size={24} color="#dc267f" /><Text style={styles.notesText}>Using chunky yarn with 6mm hook</Text></View>
          <View style={styles.notesContainer}><MaterialCommunityIcons name="palette" size={24} color="#dc267f" /><Text style={styles.notesText}>Color: Sky Blue</Text></View>
          <View style={styles.notesContainer}><MaterialCommunityIcons name="ruler" size={24} color="#dc267f" /><Text style={styles.notesText}>Target size: 40x60 inches</Text></View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Instructions</Text>
          {['Chain 100 stitches','Single crochet in each chain','Repeat for 12 rows','Fasten off and weave ends'].map((step, i) => (
            <View key={i} style={styles.instructionStep}>
              <Text style={styles.stepNumber}>{i+1}</Text>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  topBarTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  debugButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#6c757d', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16, marginBottom: 20 },
  debugButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  statsCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, elevation: 3 },
  statRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 36, fontWeight: 'bold', color: '#dc267f' },
  statLabel: { fontSize: 14, color: '#666', marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, elevation: 3 },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 15 },
  chartContainer: { alignItems: 'center', marginBottom: 10 },
  chartRow: { flexDirection: 'row', marginBottom: 8 },
  chartItem: { width: 40, height: 40, backgroundColor: '#dc267f', borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  chartText: { fontSize: 12, fontWeight: 'bold', color: '#f9f9f9' },
  chartNote: { fontSize: 12, color: '#999', textAlign: 'center', marginTop: 10 },
  notesContainer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  notesText: { marginLeft: 12, fontSize: 16, color: '#333' },
  instructionStep: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  stepNumber: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#dc267f', color: '#fff', textAlign: 'center', lineHeight: 30, fontWeight: 'bold', marginRight: 12 },
  stepText: { fontSize: 16, color: '#333', flex: 1 },
});
