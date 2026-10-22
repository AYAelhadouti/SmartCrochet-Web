import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLanguage } from '../contexts/LanguageContext';
import Mainlogo from '../../assets/Mainlogo.png';
import WebSidebar from './WebSidebar';
import { colors, radius, shadow } from './theme';
import { useResponsive } from './useResponsive';

export function PageFrame({ children, maxWidth = 1160 }) {
  return (
    <View style={styles.pageOuter}>
      <View style={[styles.pageInner, { maxWidth }]}>{children}</View>
    </View>
  );
}

function ShellFrame({ navigation, activeKey, maxWidth, card, children }) {
  const go = (key) => navigation.navigate('Main', { screen: key });
  return (
    <View style={styles.shell}>
      <WebSidebar activeKey={activeKey} onNavigate={go} onNewProject={() => navigation.navigate('CreateProject')} />
      <View style={styles.shellContent}>
        {card ? (
          <View style={styles.cardOuter}>
            <View style={[styles.card, { maxWidth }]}>{children}</View>
          </View>
        ) : (
          <View style={[styles.pageInner, { maxWidth }]}>{children}</View>
        )}
      </View>
    </View>
  );
}

function AuthFrame({ children }) {
  const { t } = useLanguage();
  const { isWide } = useResponsive();
  const features = [
    { icon: 'counter', text: t('web_feature_count') },
    { icon: 'folder-multiple-outline', text: t('web_feature_projects') },
    { icon: 'chart-line', text: t('web_feature_stats') },
  ];
  return (
    <View style={styles.auth}>
      <View style={[styles.brandPanel, !isWide && styles.brandPanelNarrow]}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" viewBox="0 0 600 900">
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#e8378e" />
              <Stop offset="1" stopColor="#a3175c" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="600" height="900" fill="url(#g)" />
          <Circle cx="520" cy="120" r="150" stroke="#fff" strokeOpacity="0.08" strokeWidth="26" fill="none" />
          <Circle cx="520" cy="120" r="90" stroke="#fff" strokeOpacity="0.07" strokeWidth="14" fill="none" />
          <Circle cx="60" cy="820" r="210" stroke="#fff" strokeOpacity="0.07" strokeWidth="30" fill="none" />
          <Circle cx="60" cy="820" r="130" stroke="#fff" strokeOpacity="0.06" strokeWidth="12" fill="none" />
        </Svg>

        <View style={styles.brandTop}>
          <View style={styles.brandLogo}>
            <Image source={Mainlogo} style={{ width: 34, height: 34 }} resizeMode="contain" />
          </View>
          <Text style={styles.brandName}>SmartCrochet</Text>
        </View>

        <View style={styles.brandBody}>
          <Text style={styles.brandHeadline}>{t('web_auth_headline')}</Text>
          <Text style={styles.brandSub}>{t('web_auth_sub')}</Text>
          <View style={styles.features}>
            {features.map((f) => (
              <View key={f.icon} style={styles.feature}>
                <View style={styles.featureIcon}>
                  <MaterialCommunityIcons name={f.icon} size={20} color="#fff" />
                </View>
                <Text style={styles.featureText}>{f.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.brandFoot}>© {new Date().getFullYear()} SmartCrochet · Capstone Group 5</Text>
      </View>

      <View style={styles.formPanel}>
        <View style={styles.formInner}>{children}</View>
      </View>
    </View>
  );
}

export function withWebLayout(Screen, { variant = 'tab', maxWidth = 1160, activeKey = 'Projects' } = {}) {
  function WebLayoutScreen(props) {
    const { isDesktop } = useResponsive();
    if (!isDesktop) return <Screen {...props} />;
    if (variant === 'auth') return <AuthFrame><Screen {...props} /></AuthFrame>;
    if (variant === 'tab') return <PageFrame maxWidth={maxWidth}><Screen {...props} /></PageFrame>;
    return (
      <ShellFrame navigation={props.navigation} activeKey={activeKey} maxWidth={maxWidth} card={variant === 'card'}>
        <Screen {...props} />
      </ShellFrame>
    );
  }
  WebLayoutScreen.displayName = `withWebLayout(${Screen.displayName || Screen.name || 'Screen'})`;
  return WebLayoutScreen;
}

const styles = StyleSheet.create({
  pageOuter: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  pageInner: { flex: 1, width: '100%', alignSelf: 'center' },

  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  shellContent: { flex: 1, minWidth: 0 },
  cardOuter: { flex: 1, paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' },
  card: {
    flex: 1, width: '100%', backgroundColor: colors.surface, borderRadius: radius.xl,
    overflow: 'hidden', borderWidth: 1, borderColor: colors.border, ...shadow.md,
  },

  auth: { flex: 1, flexDirection: 'row', backgroundColor: colors.surface },
  brandPanel: { flex: 1.05, maxWidth: 640, overflow: 'hidden', paddingHorizontal: 56, paddingVertical: 44, justifyContent: 'space-between' },
  brandPanelNarrow: { paddingHorizontal: 40 },
  brandTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandLogo: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  brandName: { color: '#fff', fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  brandBody: { maxWidth: 440 },
  brandHeadline: { color: '#fff', fontSize: 38, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8 },
  brandSub: { color: 'rgba(255,255,255,0.82)', fontSize: 16, lineHeight: 24, marginTop: 14 },
  features: { marginTop: 32, gap: 14 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  featureText: { color: '#fff', fontSize: 15, fontWeight: '500', flex: 1 },
  brandFoot: { color: 'rgba(255,255,255,0.6)', fontSize: 12.5 },

  formPanel: { flex: 1, alignItems: 'center', backgroundColor: colors.surface },
  formInner: { flex: 1, width: '100%', maxWidth: 500 },
});
