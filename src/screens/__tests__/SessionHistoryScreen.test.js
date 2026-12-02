/**
 * Session history UI: load list, empty state, delete confirmation.
 */

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text, Alert, TouchableOpacity } from 'react-native';

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const RN = require('react-native');
  return {
    MaterialCommunityIcons: ({ name }) =>
      React.createElement(RN.Text, { testID: `icon-${name}` }, name),
  };
});

jest.mock('@react-navigation/native', () => {
  const ReactNav = require('react');
  return {
    useNavigation: () => ({
      goBack: jest.fn(),
    }),
    useRoute: jest.fn(() => ({
      params: { projectId: 10, projectName: 'Test Project' },
    })),
    useFocusEffect: (cb) => {
      ReactNav.useEffect(() => {
        const cleanup = cb();
        return typeof cleanup === 'function' ? cleanup : undefined;
      }, [cb]);
    },
  };
});

jest.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key) => key,
    language: 'en',
  }),
}));

jest.mock('../../components/LanguageToggle', () => 'LanguageToggle');

const mockGetProjectSessions = jest.fn();
const mockDeleteSession = jest.fn();

jest.mock('../../services/database/DatabaseService', () => ({
  __esModule: true,
  default: {
    getProjectSessions: (...args) => mockGetProjectSessions(...args),
    deleteSession: (...args) => mockDeleteSession(...args),
  },
}));

const { useRoute } = require('@react-navigation/native');
const SessionHistoryScreen = require('../SessionHistoryScreen').default;

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('SessionHistoryScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useRoute.mockReturnValue({
      params: { projectId: 10, projectName: 'Test Project' },
    });
  });

  test('calls getProjectSessions with project id and shows empty state', async () => {
    mockGetProjectSessions.mockResolvedValue([]);

    let tree;
    await act(async () => {
      tree = TestRenderer.create(<SessionHistoryScreen />);
    });
    await flushPromises();

    expect(mockGetProjectSessions).toHaveBeenCalledWith(10, 100);
    const json = tree.toJSON();
    const flat = JSON.stringify(json);
    expect(flat).toContain('session_empty_title');
    expect(flat).toContain('session_empty_hint');

    await act(async () => {
      tree.unmount();
    });
  });

  test('renders session rows with stitches and rows', async () => {
    mockGetProjectSessions.mockResolvedValue([
      {
        id: 1,
        scope_id: 10,
        start_time: '2026-01-15 18:00:00',
        end_time: '2026-01-15 19:30:00',
        total_stitches: 42,
        total_rows: 3,
        is_subproject: 0,
        subproject_name: null,
        project_name: 'Test Project',
      },
    ]);

    let tree;
    await act(async () => {
      tree = TestRenderer.create(<SessionHistoryScreen />);
    });
    await flushPromises();

    const json = tree.toJSON();
    const flat = JSON.stringify(json);
    expect(flat).toContain('session_stitches_label');
    expect(flat).toContain('session_rows_label');
    expect(flat).toContain('42');
    expect(flat).toContain('3');

    await act(async () => {
      tree.unmount();
    });
  });

  test('shows subproject name as title when session is for a part', async () => {
    mockGetProjectSessions.mockResolvedValue([
      {
        id: 2,
        scope_id: 99,
        start_time: '2026-01-15 18:00:00',
        end_time: null,
        total_stitches: 0,
        total_rows: 0,
        is_subproject: 1,
        subproject_name: 'Sleeve',
        project_name: 'Sweater',
      },
    ]);

    let tree;
    await act(async () => {
      tree = TestRenderer.create(<SessionHistoryScreen />);
    });
    await flushPromises();

    const flat = JSON.stringify(tree.toJSON());
    expect(flat).toContain('Sleeve');
    expect(flat).toContain('Sweater');
    expect(flat).toContain('session_in_progress');

    await act(async () => {
      tree.unmount();
    });
  });

  test('skips load when projectId is missing', async () => {
    useRoute.mockReturnValue({ params: {} });

    let tree;
    await act(async () => {
      tree = TestRenderer.create(<SessionHistoryScreen />);
    });
    await flushPromises();

    expect(mockGetProjectSessions).not.toHaveBeenCalled();
    const flat = JSON.stringify(tree.toJSON());
    expect(flat).toContain('session_empty_title');

    await act(async () => {
      tree.unmount();
    });
  });

  test('deleteSession and reload when user confirms delete', async () => {
    mockGetProjectSessions
      .mockResolvedValueOnce([
        {
          id: 77,
          scope_id: 10,
          start_time: '2026-01-15 18:00:00',
          end_time: '2026-01-15 19:00:00',
          total_stitches: 1,
          total_rows: 1,
          is_subproject: 0,
          subproject_name: null,
          project_name: 'P',
        },
      ])
      .mockResolvedValueOnce([]);

    mockDeleteSession.mockResolvedValue(undefined);

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const destructive = buttons.find((b) => b.style === 'destructive');
      if (destructive && destructive.onPress) {
        destructive.onPress();
      }
    });

    let tree;
    await act(async () => {
      tree = TestRenderer.create(<SessionHistoryScreen />);
    });
    await flushPromises();

    const trashBtn = tree.root
      .findAllByType(TouchableOpacity)
      .find((touch) => touch.findAllByProps({ testID: 'icon-trash-can-outline' }).length > 0);
    expect(trashBtn).toBeTruthy();

    await act(async () => {
      trashBtn.props.onPress();
    });
    await flushPromises();

    expect(alertSpy).toHaveBeenCalled();
    expect(mockDeleteSession).toHaveBeenCalledWith(77);
    expect(mockGetProjectSessions).toHaveBeenCalledTimes(2);

    alertSpy.mockRestore();
    await act(async () => {
      tree.unmount();
    });
  });
});
