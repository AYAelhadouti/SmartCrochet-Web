import React from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View, ActivityIndicator, StyleSheet, Text, Platform, TouchableOpacity } from 'react-native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ProjectProvider } from './src/contexts/ProjectContext';
import { LanguageProvider, useLanguage } from './src/contexts/LanguageContext';
import { PaperProvider } from 'react-native-paper';
import paperTheme from './src/theme/paperTheme';
import { useSingleTab, OtherTabScreen } from './src/web/singleTab';
import useStore from './src/store/useStore';
import './src/lib/polyfills';
import { setupWeb } from './src/web/setupWeb';
import { WebDialogHost } from './src/web/WebDialog';
import WebSidebar from './src/web/WebSidebar';
import { withWebLayout } from './src/web/WebLayout';
import { useResponsive } from './src/web/useResponsive';
import { colors } from './src/web/theme';

import LoginScreenBase from './src/screens/LoginScreen';
import RegisterScreenBase from './src/screens/RegisterScreen';
import OTPVerificationScreenBase from './src/screens/OTPVerificationScreen';
import HomeScreenBase from './src/screens/HomeScreen';
import ProfileScreenBase from './src/screens/ProfileScreen';
import ProjectsScreenBase from './src/screens/ProjectsScreen';
import PatternScreen from './src/screens/PatternScreen';
import AnalyticsScreenBase from './src/screens/AnalyticsScreen';
import CreateProjectScreenBase from './src/screens/CreateProjectScreen';
import EditProjectScreenBase from './src/screens/EditProjectScreen';
import ProjectDetailScreenBase from './src/screens/ProjectDetailScreen';
import CreateSubprojectScreenBase from './src/screens/Createsubprojectscreen';
import SubprojectDetailScreenBase from './src/screens/Subprojectdetailscreen';
import CounterScreenBase from './src/screens/CounterScreen';
import SessionHistoryScreenBase from './src/screens/SessionHistoryScreen';
import ForgotPasswordScreenBase from './src/screens/Forgotpasswordscreen';

const LoginScreen = withWebLayout(LoginScreenBase, { variant: 'auth' });
const RegisterScreen = withWebLayout(RegisterScreenBase, { variant: 'auth' });
const OTPVerificationScreen = withWebLayout(OTPVerificationScreenBase, { variant: 'auth' });
const HomeScreen = withWebLayout(HomeScreenBase, { variant: 'tab', maxWidth: 1160 });
const ProjectsScreen = withWebLayout(ProjectsScreenBase, { variant: 'tab', maxWidth: 1160 });
const AnalyticsScreen = withWebLayout(AnalyticsScreenBase, { variant: 'tab', maxWidth: 1160 });
const ProfileScreen = withWebLayout(ProfileScreenBase, { variant: 'tab', maxWidth: 1040 });
const ProjectDetailScreen = withWebLayout(ProjectDetailScreenBase, { variant: 'shell', activeKey: 'Projects', maxWidth: 1160 });
const SubprojectDetailScreen = withWebLayout(SubprojectDetailScreenBase, { variant: 'shell', activeKey: 'Projects', maxWidth: 900 });
const CounterScreen = withWebLayout(CounterScreenBase, { variant: 'shell', activeKey: 'Projects', maxWidth: 1080 });
const SessionHistoryScreen = withWebLayout(SessionHistoryScreenBase, { variant: 'shell', activeKey: 'Projects', maxWidth: 1000 });
const CreateProjectScreen = withWebLayout(CreateProjectScreenBase, { variant: 'card', activeKey: 'Projects', maxWidth: 720 });
const EditProjectScreen = withWebLayout(EditProjectScreenBase, { variant: 'card', activeKey: 'Projects', maxWidth: 720 });
const CreateSubprojectScreen = withWebLayout(CreateSubprojectScreenBase, { variant: 'card', activeKey: 'Projects', maxWidth: 640 });
const ForgotPasswordScreen = withWebLayout(ForgotPasswordScreenBase, { variant: 'card', activeKey: 'Profile', maxWidth: 560 });

setupWeb();

const omit = () => undefined;
const linking = {
  prefixes: [],
  config: {
    screens: {
      Login: 'login',
      Register: 'register',
      OTPVerification: 'verify',
      ForgotPassword: 'account/password',
      Main: {
        path: '',
        screens: { Home: '', Projects: 'projects', Analytics: 'stats', Profile: 'profile' },
      },
      CreateProject: 'projects/new',
      ProjectDetail: {
        path: 'projects/:projectId',
        parse: { projectId: Number },
        stringify: { projectName: omit, description: omit, status: omit },
      },
      EditProject: {
        path: 'projects/:projectId/edit',
        parse: { projectId: Number },
        stringify: { projectData: omit },
      },
      CreateSubproject: { path: 'projects/:projectId/parts/new', parse: { projectId: Number } },
      SubprojectDetail: { path: 'parts/:subprojectId', parse: { subprojectId: Number } },
      Counter: {
        path: 'counter/:type/:id',
        parse: { id: Number, sessionId: Number, projectId: Number },
        stringify: { name: omit, stitches: omit, rows: omit },
      },
      SessionHistory: {
        path: 'projects/:projectId/sessions',
        parse: { projectId: Number },
        stringify: { projectName: omit },
      },
    },
  },
};

const PAGE_TITLES = {
  Home: 'tab_home', Projects: 'projects_title', Analytics: 'analytics_title', Profile: 'tab_profile',
  CreateProject: 'create_project_title', EditProject: 'edit_project_title', Login: 'login_form_title',
  Register: 'register_title', OTPVerification: 'otp_title', SessionHistory: 'session_history_title',
};

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

const TAB_LABELS = {
  en: { Home: 'Home', Projects: 'Projects', Pattern: 'Pattern', Analytics: 'Stats', Profile: 'Profile' },
  fr: { Home: 'Accueil', Projects: 'Projets', Pattern: 'Modèles', Analytics: 'Stats', Profile: 'Profil' },
};

function LoadingScreen() {
  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#dc267f" />
      <Text style={styles.loadingText}>Loading...</Text>
    </View>
  );
}

function DesktopTabBar({ state, navigation }) {
  return (
    <WebSidebar
      activeKey={state.routes[state.index]?.name}
      onNavigate={(key) => navigation.navigate(key)}
      onNewProject={() => navigation.navigate('CreateProject')}
    />
  );
}

function MainTabs() {
  const { language } = useLanguage();
  const labels = TAB_LABELS[language] || TAB_LABELS.en;
  const { isDesktop } = useResponsive();

  return (
    <Tab.Navigator
      tabBar={isDesktop ? (props) => <DesktopTabBar {...props} /> : undefined}
      screenOptions={({ route }) => ({
        tabBarPosition: isDesktop ? 'left' : 'bottom',
        ...(isDesktop ? { sceneStyle: { backgroundColor: colors.bg } } : null),
        tabBarIcon: ({ color, size }) => {
          let iconName;
          if (route.name === 'Home') iconName = 'home';
          else if (route.name === 'Projects') iconName = 'folder-multiple';
          else if (route.name === 'Analytics') iconName = 'chart-line';
          else if (route.name === 'Profile') iconName = 'account';
          return <MaterialCommunityIcons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#dc267f',
        tabBarInactiveTintColor: '#999',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: '#eee',
          height: 60,
          paddingBottom: 8,
          paddingTop: 8,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: labels.Home }} />
      <Tab.Screen name="Projects" component={ProjectsScreen} options={{ tabBarLabel: labels.Projects }} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} options={{ tabBarLabel: labels.Analytics }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: labels.Profile }} />
    </Tab.Navigator>
  );
}

const TAB_ROUTES = ['Home', 'Projects', 'Analytics', 'Profile'];

function ActiveSessionBar({ routeName }) {
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();
  const activeSession = useStore((state) => state.activeSession);
  if (!activeSession || routeName === 'Counter') return null;

  const aboveTabs = !isDesktop && TAB_ROUTES.includes(routeName);

  return (
    <TouchableOpacity
      style={[styles.sessionBar, aboveTabs && styles.sessionBarAboveTabs, isDesktop && styles.sessionBarDesktop]}
      activeOpacity={0.85}
      onPress={() => {
        if (!navigationRef.isReady()) return;
        navigationRef.navigate('Counter', {
          type: activeSession.type,
          id: activeSession.id,
          name: activeSession.name,
          stitches: activeSession.stitches || 0,
          rows: activeSession.rows || 0,
          sessionId: activeSession.sessionId,
          ...(activeSession.projectId != null ? { projectId: activeSession.projectId } : {}),
        });
      }}
    >
      <View style={styles.sessionBarIcon}>
        <MaterialCommunityIcons name="play-circle" size={22} color="#fff" />
      </View>
      <View style={styles.sessionBarText}>
        <Text style={styles.sessionBarTitle}>{t('session_bar_title')}</Text>
        <Text style={styles.sessionBarName} numberOfLines={1}>
          {activeSession.name || ''}
        </Text>
      </View>
      <Text style={styles.sessionBarReturn}>{t('session_bar_return')}</Text>
    </TouchableOpacity>
  );
}

function AppNavigation() {
  const { currentUser, isLoading } = useAuth();
  const { t } = useLanguage();
  const [routeName, setRouteName] = React.useState(null);

  React.useEffect(() => {
    if (!currentUser) useStore.getState().clearActiveSession();
  }, [currentUser]);

  if (isLoading) return <LoadingScreen />;

  const syncRouteName = () => {
    const route = navigationRef.getCurrentRoute();
    setRouteName(route?.name ?? null);
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={syncRouteName}
      onStateChange={syncRouteName}
      linking={Platform.OS === 'web' ? linking : undefined}
      documentTitle={{
        formatter: (options, route) => {
          const key = PAGE_TITLES[route?.name];
          const name = key ? t(key) : route?.params?.name || route?.params?.projectName;
          return name && name !== 'SmartCrochet' ? `${name} · SmartCrochet` : 'SmartCrochet';
        },
      }}
    >
      <View style={styles.navRoot}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: Platform.OS === 'web' ? colors.bg : '#fff' },
        }}
      >
        {!currentUser ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="OTPVerification" component={OTPVerificationScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} options={{ gestureEnabled: false }} />
            <Stack.Screen name="CreateProject" component={CreateProjectScreen} options={{ presentation: 'modal' }} />
            <Stack.Screen name="EditProject" component={EditProjectScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="CreateSubproject" component={CreateSubprojectScreen} options={{ presentation: 'modal' }} />
            <Stack.Screen name="SubprojectDetail" component={SubprojectDetailScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="Counter" component={CounterScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="SessionHistory" component={SessionHistoryScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        )}
      </Stack.Navigator>
      {currentUser ? <ActiveSessionBar routeName={routeName} /> : null}
      </View>
    </NavigationContainer>
  );
}

export default function App() {
  const tab = useSingleTab(); // web: only one tab can use the database
  if (tab === 'other') return <OtherTabScreen />;
  return (
    <PaperProvider theme={paperTheme}>
    <LanguageProvider>
      <AuthProvider>
        <ProjectProvider>
          <AppNavigation />
          <WebDialogHost />
        </ProjectProvider>
      </AuthProvider>
    </LanguageProvider>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  navRoot: { flex: 1 },
  sessionBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dc267f',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  sessionBarAboveTabs: { bottom: 76 },
  sessionBarDesktop: { left: 'auto', right: 28, bottom: 28, width: 380, cursor: 'pointer' },
  sessionBarIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionBarText: { flex: 1 },
  sessionBarTitle: { color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  sessionBarName: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 1 },
  sessionBarReturn: { color: '#fff', fontSize: 13, fontWeight: '700' },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
});