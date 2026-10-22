import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View, ActivityIndicator, StyleSheet, Text, Platform } from 'react-native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { ProjectProvider } from './src/contexts/ProjectContext';
import { LanguageProvider, useLanguage } from './src/contexts/LanguageContext';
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
        parse: { id: Number },
        stringify: { name: omit, stitches: omit, rows: omit },
      },
    },
  },
};

const PAGE_TITLES = {
  Home: 'tab_home', Projects: 'projects_title', Analytics: 'analytics_title', Profile: 'tab_profile',
  CreateProject: 'create_project_title', EditProject: 'edit_project_title', Login: 'login_form_title',
  Register: 'register_title', OTPVerification: 'otp_title',
};

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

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

function AppNavigation() {
  const { currentUser, isLoading } = useAuth();
  const { t } = useLanguage();

  if (isLoading) return <LoadingScreen />;

  return (
    <NavigationContainer
      linking={Platform.OS === 'web' ? linking : undefined}
      documentTitle={{
        formatter: (options, route) => {
          const key = PAGE_TITLES[route?.name];
          const name = key ? t(key) : route?.params?.name || route?.params?.projectName;
          return name && name !== 'SmartCrochet' ? `${name} · SmartCrochet` : 'SmartCrochet';
        },
      }}
    >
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
            <Stack.Screen name="EditProject" component={EditProjectScreen} options={{ presentation: 'modal' }} />
            <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="CreateSubproject" component={CreateSubprojectScreen} options={{ presentation: 'modal' }} />
            <Stack.Screen name="SubprojectDetail" component={SubprojectDetailScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="Counter" component={CounterScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <ProjectProvider>
          <AppNavigation />
          <WebDialogHost />
        </ProjectProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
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