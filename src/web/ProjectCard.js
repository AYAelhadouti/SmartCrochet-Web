import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLanguage } from '../contexts/LanguageContext';
import { colors } from './theme';
import { HoverCard, IconButton, ProgressBar, StatusPill } from './ui';

export function formatDate(value, language) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ProjectCard({ project, onOpen, onEdit, onDelete }) {
  const { t, language } = useLanguage();
  const done = project.status === 'completed' || project.status === 'done';
  const target = project.target_stitches || 0;
  const pct = target > 0 ? Math.min(100, Math.round(((project.stitches || 0) / target) * 100)) : null;

  return (
    <HoverCard onPress={onOpen} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.icon}>
          <MaterialCommunityIcons name={done ? 'folder-check' : 'folder'} size={22} color={colors.primary} />
        </View>
        <View style={styles.actions}>
          {onEdit ? <IconButton icon="pencil-outline" label={t('edit')} onPress={onEdit} size={18} /> : null}
          {onDelete ? <IconButton icon="trash-can-outline" label={t('delete')} onPress={onDelete} danger size={18} /> : null}
        </View>
      </View>

      <Text style={styles.name} numberOfLines={1}>{project.name || 'Untitled'}</Text>
      <Text style={[styles.desc, !project.description && styles.descEmpty]} numberOfLines={2}>
        {project.description || ' '}
      </Text>

      <View style={styles.statusRow}>
        <StatusPill
          status={done ? 'completed' : 'active'}
          label={done ? t('projects_status_done') : t('projects_status_active')}
        />
        {pct !== null ? <Text style={styles.pct}>{pct}%</Text> : null}
      </View>
      {pct !== null ? <View style={{ marginTop: 10 }}><ProgressBar value={pct} color={done ? colors.success : colors.primary} /></View> : null}

      <View style={styles.footer}>
        <View style={styles.meta}>
          <MaterialCommunityIcons name="needle" size={15} color={colors.textFaint} />
          <Text style={styles.metaText}>{project.stitches || 0} {t('counter_stitches').toLowerCase()}</Text>
        </View>
        <View style={styles.meta}>
          <MaterialCommunityIcons name="format-line-spacing" size={15} color={colors.textFaint} />
          <Text style={styles.metaText}>{project.rows || 0} {t('counter_rows').toLowerCase()}</Text>
        </View>
        <View style={[styles.meta, { marginLeft: 'auto' }]}>
          <MaterialCommunityIcons name="calendar-blank-outline" size={15} color={colors.textFaint} />
          <Text style={styles.metaText}>{formatDate(project.updated_at || project.created_at || project.createdAt, language)}</Text>
        </View>
      </View>
    </HoverCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, minHeight: 210 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 },
  icon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 2, marginTop: -4, marginRight: -6 },
  name: { fontSize: 17, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  desc: { fontSize: 14, lineHeight: 20, color: colors.textMuted, marginTop: 4, minHeight: 40 },
  descEmpty: { color: colors.textFaint },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  pct: { fontSize: 13, fontWeight: '700', color: colors.text },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12.5, color: colors.textMuted },
});
