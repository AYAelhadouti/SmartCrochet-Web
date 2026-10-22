import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const LOW_BATTERY = 20;

function getIcon(level) {
  if (level == null) return 'battery-unknown';
  if (level <= 5) return 'battery-alert';
  if (level >= 95) return 'battery';
  return `battery-${Math.max(10, Math.round(level / 10) * 10)}`;
}

function getColor(level) {
  if (level == null) return '#999';
  if (level <= LOW_BATTERY) return '#D32F2F';
  if (level <= 50) return '#F57C00';
  return '#27A37E';
}

export default function BatteryIndicator({ level, label = 'Battery', lowText = 'Low battery - please charge the hook' }) {
  const color = getColor(level);

  return (
    <View>
      <View style={styles.row}>
        <MaterialCommunityIcons name={getIcon(level)} size={22} color={color} />
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, { color }]}>{level == null ? '--' : `${level}%`}</Text>
      </View>
      {level != null && level <= LOW_BATTERY ? (
        <Text style={styles.warning}>{lowText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 15, fontWeight: '600', color: '#444', flex: 1 },
  value: { fontSize: 15, fontWeight: '700' },
  warning: { marginTop: 6, fontSize: 12, color: '#D32F2F' },
});