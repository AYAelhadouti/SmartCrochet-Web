// Small "saved to cloud / saving / offline" indicator for the automatic backup.
// Tapping it when something went wrong retries right away.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import autoBackup, { useBackupStatus } from '../services/AutoBackup';
import { useLanguage } from '../contexts/LanguageContext';
import { colors } from '../web/theme';

function ago(iso, t) {
  const ts = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ts)) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return t('sync_just_now');
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} d`;
}

export default function BackupStatus({ style }) {
  const { t } = useLanguage();
  const { status, lastBackupAt, lastError, lastSource, waitingRemote } = useBackupStatus();
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  if (status === 'off') return null;

  let icon = 'cloud-check-outline';
  let color = colors.success;
  const savedLabel = lastSource === 'remote' ? t('sync_received') : t('sync_backed_up');
  let label = lastBackupAt ? `${savedLabel} · ${ago(lastBackupAt, t)}` : savedLabel;
  if (status === 'checking') {
    icon = 'cloud-search-outline'; color = colors.textMuted; label = t('sync_checking');
  } else if (status === 'downloading') {
    icon = 'cloud-download-outline'; color = colors.info; label = t('sync_downloading');
  } else if (waitingRemote) {
    icon = 'cloud-clock-outline'; color = colors.info; label = t('sync_waiting_session');
  } else if (status === 'saving') {
    icon = 'cloud-sync-outline'; color = colors.info; label = t('sync_syncing');
  } else if (status === 'pending') {
    icon = 'cloud-upload-outline'; color = colors.info; label = t('sync_pending');
  } else if (status === 'offline') {
    icon = 'cloud-off-outline'; color = colors.warning; label = t('sync_offline');
  } else if (status === 'error') {
    icon = 'cloud-alert'; color = colors.danger; label = t('sync_error');
  } else if (!lastBackupAt) {
    label = t('sync_nothing_yet');
  }

  return (
    <Pressable
      onPress={() => autoBackup.flushOrInit()}
      accessibilityRole="button"
      accessibilityHint={lastError || undefined}
      style={[styles.row, style]}
    >
      <MaterialCommunityIcons name={icon} size={16} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.text, { color }]} numberOfLines={1}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },
  text: { fontSize: 12.5, fontWeight: '600' },
});
