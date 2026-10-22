import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, shadow } from './theme';
import { columnsFor } from './useResponsive';

export function PageHeader({ title, subtitle, onBack, right, style }) {
  return (
    <View style={[styles.header, style]}>
      {onBack ? (
        <IconButton icon="arrow-left" onPress={onBack} label="Back" style={{ marginRight: 14 }} />
      ) : null}
      <View style={styles.headerText}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function Button({ label, icon, onPress, variant = 'primary', disabled, style, small }) {
  const solid = variant === 'primary' || variant === 'danger';
  const fg = solid ? '#fff' : variant === 'ghostDanger' ? colors.danger : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ hovered, pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        styles[`btn_${variant}`],
        hovered && !disabled && styles[`btn_${variant}_hover`],
        pressed && { opacity: 0.88 },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={[styles.btnText, small && styles.btnTextSmall, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = colors.textMuted, hoverColor, danger, style, size = 20 }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
      style={({ hovered }) => [styles.iconBtn, hovered && (danger ? styles.iconBtnDangerHover : styles.iconBtnHover), style]}
    >
      {({ hovered }) => (
        <MaterialCommunityIcons
          name={icon}
          size={size}
          color={hovered ? (danger ? colors.danger : hoverColor || colors.text) : color}
        />
      )}
    </Pressable>
  );
}

export function Card({ children, style, padded = true }) {
  return <View style={[styles.card, padded && styles.cardPadded, style]}>{children}</View>;
}

export function HoverCard({ children, onPress, style }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered, pressed }) => [styles.card, styles.hoverCard, hovered && styles.hoverCardOn, pressed && { opacity: 0.95 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function StatTile({ icon, value, label, tint = colors.primary, soft = colors.primarySoft }) {
  return (
    <View style={[styles.card, styles.cardPadded, styles.stat]}>
      <View style={[styles.statIcon, { backgroundColor: soft }]}>
        <MaterialCommunityIcons name={icon} size={22} color={tint} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
        <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}

export function StatusPill({ status, label }) {
  const done = status === 'completed' || status === 'done';
  const paused = status === 'paused';
  const fg = done ? colors.success : paused ? colors.warning : colors.info;
  const bg = done ? colors.successSoft : paused ? colors.warningSoft : colors.infoSoft;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={[styles.pillDot, { backgroundColor: fg }]} />
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value = 0, color = colors.primary, height = 6 }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      <View style={{ width: `${pct}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

export function SectionTitle({ title, right }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {right}
    </View>
  );
}

export function Grid({ data, renderItem, keyExtractor, gap = 16, itemMin = 300, max = 3 }) {
  const [width, setWidth] = useState(0);
  const cols = columnsFor(width, { max, itemMin });
  const itemWidth = width ? (width - gap * (cols - 1)) / cols : 0;
  return (
    <View style={[styles.grid, { gap }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {itemWidth > 0 &&
        data.map((item, i) => (
          <View key={keyExtractor ? keyExtractor(item, i) : i} style={{ width: itemWidth }}>
            {renderItem(item, itemWidth)}
          </View>
        ))}
    </View>
  );
}

export function Kbd({ children }) {
  return (
    <View style={styles.kbd}>
      <Text style={styles.kbdText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  headerText: { flex: 1, minWidth: 0 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 16 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 15, color: colors.textMuted, marginTop: 4 },

  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 42, paddingHorizontal: 18, borderRadius: radius.md,
    transitionProperty: 'background-color, border-color', transitionDuration: '140ms',
  },
  btnSmall: { height: 34, paddingHorizontal: 12, borderRadius: 10, gap: 6 },
  btn_primary: { backgroundColor: colors.primary, ...shadow.primary },
  btn_primary_hover: { backgroundColor: colors.primaryDark },
  btn_danger: { backgroundColor: colors.danger },
  btn_danger_hover: { backgroundColor: '#c94443' },
  btn_secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  btn_secondary_hover: { backgroundColor: colors.surfaceAlt, borderColor: colors.textFaint },
  btn_ghostDanger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#f3c5c5' },
  btn_ghostDanger_hover: { backgroundColor: colors.dangerSoft },
  btnText: { fontSize: 15, fontWeight: '700' },
  btnTextSmall: { fontSize: 13.5 },

  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconBtnHover: { backgroundColor: colors.bg },
  iconBtnDangerHover: { backgroundColor: colors.dangerSoft },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  cardPadded: { padding: 20 },
  hoverCard: { transitionProperty: 'box-shadow, transform, border-color', transitionDuration: '160ms' },
  hoverCardOn: { ...shadow.md, borderColor: colors.borderStrong, transform: [{ translateY: -2 }] },

  stat: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  statIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  statLabel: { fontSize: 13, color: colors.textMuted, marginTop: 1 },

  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 24, borderRadius: radius.pill, alignSelf: 'flex-start' },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 12, fontWeight: '700' },

  track: { backgroundColor: colors.bg, overflow: 'hidden', width: '100%' },

  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },

  grid: { flexDirection: 'row', flexWrap: 'wrap' },

  kbd: {
    minWidth: 26, height: 26, paddingHorizontal: 7, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong,
    borderBottomWidth: 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  kbdText: { fontSize: 12, fontWeight: '700', color: colors.text },
});
