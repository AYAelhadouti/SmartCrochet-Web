jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(),
}));

jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: jest.fn(),
      getSession: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      verifyOtp: jest.fn(),
      startAutoRefresh: jest.fn(),
      stopAutoRefresh: jest.fn(),
    },
  },
  getRedirectUrl: jest.fn(),
}));

jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn(),
  },
  Platform: { OS: 'ios' },
}));

const React = require('react');
const TestRenderer = require('react-test-renderer');
const AsyncStorage = require('@react-native-async-storage/async-storage');
const Linking = require('expo-linking');
const { supabase } = require('../../lib/supabase');
const { AppState } = require('react-native');
const { AuthProvider, useAuth } = require('../AuthContext');

const flushPromises = async () => {
  await TestRenderer.act(async () => {
    await Promise.resolve();
  });
};

describe('AuthContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    Linking.getInitialURL.mockResolvedValue(null);
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
    supabase.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });
    AppState.addEventListener.mockReturnValue({ remove: jest.fn() });
    AsyncStorage.getItem.mockResolvedValue(null);
    AsyncStorage.setItem.mockResolvedValue(undefined);
    AsyncStorage.removeItem.mockResolvedValue(undefined);
    supabase.auth.signOut.mockResolvedValue({ error: null });
  });

  const renderAuthProvider = async () => {
    const captured = {};

    const Consumer = () => {
      captured.ctx = useAuth();
      return null;
    };

    await TestRenderer.act(async () => {
      TestRenderer.create(
        React.createElement(AuthProvider, null, React.createElement(Consumer))
      );
    });

    await flushPromises();
    return captured;
  };

  test('login marks unverified user and signs out session', async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {
        user: {
          id: 'u-1',
          email: 'user@example.com',
          email_confirmed_at: null,
          user_metadata: {},
        },
      },
      error: null,
    });

    const captured = await renderAuthProvider();
    let result;

    await TestRenderer.act(async () => {
      result = await captured.ctx.login('User@Example.com', 'secret');
    });
    await flushPromises();

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'secret',
    });
    expect(supabase.auth.signOut).toHaveBeenCalled();
    expect(result).toEqual(
      expect.objectContaining({
        success: false,
        requiresVerification: true,
        email: 'user@example.com',
      })
    );
    expect(captured.ctx.needsVerification).toBe(true);
    expect(captured.ctx.pendingEmail).toBe('user@example.com');
    expect(captured.ctx.pendingUserId).toBe('u-1');
  });

  test('verifyOTP stores user and clears pending verification state', async () => {
    supabase.auth.verifyOtp.mockResolvedValue({
      data: {
        user: {
          id: 'u-2',
          email: 'verify@example.com',
          created_at: '2026-01-01T00:00:00.000Z',
          user_metadata: { full_name: 'Verified User' },
        },
      },
      error: null,
    });

    const captured = await renderAuthProvider();
    let result;

    await TestRenderer.act(async () => {
      result = await captured.ctx.verifyOTP('Verify@Example.com', '12345678');
    });
    await flushPromises();

    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'verify@example.com',
      token: '12345678',
      type: 'signup',
    });
    expect(result).toEqual(
      expect.objectContaining({
        success: true,
        message: 'Email vérifié avec succès!',
      })
    );
    expect(captured.ctx.currentUser).toEqual(
      expect.objectContaining({
        id: 'u-2',
        email: 'verify@example.com',
        isVerified: true,
      })
    );
    expect(captured.ctx.needsVerification).toBe(false);
    expect(captured.ctx.pendingEmail).toBeNull();
    expect(captured.ctx.pendingUserId).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      '@smartcrochet_user',
      expect.any(String)
    );
  });
});
