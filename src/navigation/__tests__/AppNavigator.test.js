const capturedScreens = [];
const navigatorProps = [];

jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: ({ children, ...props }) => {
      navigatorProps.push(props);
      return children;
    },
    Screen: (props) => {
      capturedScreens.push(props);
      return null;
    },
  }),
}), { virtual: true });

jest.mock('../../screens/LoginScreen', () => 'LoginScreen', { virtual: true });
jest.mock('../../screens/RegisterScreen', () => 'RegisterScreen', { virtual: true });
jest.mock('../../screens/OTPVerificationScreen', () => 'OTPVerificationScreen', { virtual: true });
jest.mock('../../screens/ForgotPasswordScreen', () => 'ForgotPasswordScreen', { virtual: true });
jest.mock('../MainTabNavigator', () => 'MainTabNavigator', { virtual: true });
jest.mock('../../screens/OnboardingScreen', () => 'OnboardingScreen', { virtual: true });
jest.mock('../../screens/ProjectDetailsScreen', () => 'ProjectDetailsScreen', { virtual: true });
jest.mock('../../screens/ProjectDetailScreen', () => 'ProjectDetailScreen', { virtual: true });
jest.mock('../../screens/EditProjectScreen', () => 'EditProjectScreen', { virtual: true });
jest.mock('../../screens/Createsubprojectscreen', () => 'CreateSubprojectScreen', { virtual: true });
jest.mock('../../screens/Subprojectdetailscreen', () => 'SubprojectDetailScreen', { virtual: true });
jest.mock('../../screens/CounterScreen', () => 'CounterScreen', { virtual: true });
jest.mock('../../screens/SessionHistoryScreen', () => 'SessionHistoryScreen', { virtual: true });

const React = require('react');
const TestRenderer = require('react-test-renderer');
const AppNavigator = require('../AppNavigator').default;

describe('AppNavigator', () => {
  beforeEach(() => {
    capturedScreens.length = 0;
    navigatorProps.length = 0;
  });

  test('auth stack: routes, Login as initial screen, OTP options', async () => {
    await TestRenderer.act(async () => {
      TestRenderer.create(React.createElement(AppNavigator));
    });

    const routeNames = capturedScreens.map((s) => s.name);
    expect(routeNames).toEqual(
      expect.arrayContaining(['Login', 'Register', 'OTPVerification', 'ForgotPassword', 'Main'])
    );
    expect(routeNames).not.toContain('EmailVerification');

    expect(navigatorProps[0]).toEqual(
      expect.objectContaining({
        initialRouteName: 'Login',
      })
    );

    const otpScreen = capturedScreens.find((s) => s.name === 'OTPVerification');
    expect(otpScreen.options).toEqual(
      expect.objectContaining({
        headerShown: false,
        animation: 'slide_from_bottom',
      })
    );
  });
});
