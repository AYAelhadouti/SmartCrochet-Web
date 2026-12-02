import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import BackupStatus from '../components/BackupStatus';
import Mainlogo from '../../assets/Mainlogo.png';
import { colors, radius, shadow, SIDEBAR_WIDTH } from './theme';

export const NAV_ITEMS = [
  { key: 'Home', icon: 'home-variant-outline', activeIcon: 'home-variant', label: 'tab_home' },
  { key: 'Projects', icon: 'folder-multiple-outline', activeIcon: 'folder-multiple', label: 'tab_projects' },
  { key: 'Analytics', icon: 'chart-line', activeIcon: 'chart-line', label: 'tab_analytics' },
  { key: 'Profile', icon: 'account-circle-outline', activeIcon: 'account-circle', label: 'tab_profile' },
];

function initials(name, email) {
  const src = (name || email || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

export default function WebSidebar({ activeKey, onNavigate, onNewProject }) {
  const { currentUser } = useAuth();
  const { t, language, toggleLanguage } = useLanguage();

  return (
    <View style={styles.sidebar}>
      <View style={styles.brand}>
        <View style={styles.logoWrap}>
          <Image source={Mainlogo} style={styles.logo} resizeMode="contain" />
        </View>
        <View>
          <Text style={styles.brandName}>SmartCrochet</Text>
          <Text style={styles.brandTag}>{t('login_subtitle')}</Text>
        </View>
      </View>

      <Pressable
        onPress={onNewProject}
        style={({ hovered, pressed }) => [styles.cta, hovered && styles.ctaHover, pressed && { opacity: 0.9 }]}
      >
        <MaterialCommunityIcons name="plus" size={20} color="#fff" />
        <Text style={styles.ctaText}>{t('home_new_project')}</Text>
      </Pressable>

      <View style={styles.nav} accessibilityRole="navigation">
        {NAV_ITEMS.map((item) => {
          const active = item.key === activeKey;
          return (
            <Pressable
              key={item.key}
              onPress={() => onNavigate(item.key)}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              style={({ hovered }) => [styles.navItem, hovered && !active && styles.navItemHover, active && styles.navItemActive]}
            >
              {active ? <View style={styles.activeBar} /> : null}
              <MaterialCommunityIcons
                name={active ? item.activeIcon : item.icon}
                size={22}
                color={active ? colors.primary : colors.textMuted}
              />
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{t(item.label)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.spacer} />

      <BackupStatus style={{ marginBottom: 6 }} />

      <View style={styles.langSwitch}>
        {['en', 'fr'].map((code) => {
          const active = language === code;
          return (
            <Pressable
              key={code}
              onPress={() => { if (!active) toggleLanguage(); }}
              style={({ hovered }) => [styles.langOpt, active && styles.langOptActive, hovered && !active && styles.langOptHover]}
            >
              <Text style={[styles.langText, active && styles.langTextActive]}>{code.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>

      {currentUser ? (
        <Pressable
          onPress={() => onNavigate('Profile')}
          style={({ hovered }) => [styles.user, hovered && styles.navItemHover]}
        >
          {currentUser.avatarUri ? (
            <Image source={{ uri: currentUser.avatarUri }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(currentUser.name, currentUser.email)}</Text>
            </View>
          )}
          <View style={styles.userText}>
            <Text style={styles.userName} numberOfLines={1}>{currentUser.name || 'User'}</Text>
            <Text style={styles.userEmail} numberOfLines={1}>{currentUser.email}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textFaint} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: SIDEBAR_WIDTH, height: '100%', backgroundColor: colors.surface,
    borderRightWidth: 1, borderRightColor: colors.border, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 16,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, marginBottom: 24 },
  logoWrap: {
    width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  logo: { width: 30, height: 30 },
  brandName: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  brandTag: { fontSize: 11.5, color: colors.textFaint, marginTop: 1 },
  cta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, height: 44, borderRadius: radius.md, marginBottom: 22, ...shadow.primary,
    transitionProperty: 'background-color', transitionDuration: '150ms',
  },
  ctaHover: { backgroundColor: colors.primaryDark },
  ctaText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  nav: { gap: 4 },
  navItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 12,
    borderRadius: radius.md, position: 'relative',
    transitionProperty: 'background-color', transitionDuration: '120ms',
  },
  navItemHover: { backgroundColor: colors.surfaceAlt },
  navItemActive: { backgroundColor: colors.primarySoft },
  activeBar: { position: 'absolute', left: -16, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: colors.primary },
  navLabel: { fontSize: 15, fontWeight: '500', color: colors.textMuted },
  navLabelActive: { color: colors.primary, fontWeight: '700' },
  spacer: { flex: 1 },
  langSwitch: {
    flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, padding: 3, marginBottom: 12,
  },
  langOpt: { flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  langOptActive: { backgroundColor: colors.surface, ...shadow.sm },
  langOptHover: { backgroundColor: colors.border },
  langText: { fontSize: 12.5, fontWeight: '700', color: colors.textFaint, letterSpacing: 0.5 },
  langTextActive: { color: colors.primary },
  user: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md,
    borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12,
  },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  userText: { flex: 1, minWidth: 0 },
  userName: { fontSize: 14, fontWeight: '700', color: colors.text },
  userEmail: { fontSize: 12, color: colors.textFaint, marginTop: 1 },
});
