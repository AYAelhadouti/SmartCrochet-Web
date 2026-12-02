jest.mock('../AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../services/AutoBackup', () => ({
  __esModule: true,
  default: { start: jest.fn(), stop: jest.fn() },
}));

jest.mock('../../services/database/DatabaseService', () => ({
  checkDatabaseStatus: jest.fn(),
  getUserProjects: jest.fn(),
  createProject: jest.fn(),
  updateProject: jest.fn(),
  getProjectById: jest.fn(),
  deleteProject: jest.fn(),
}));

const React = require('react');
const TestRenderer = require('react-test-renderer');
const { useAuth } = require('../AuthContext');
const databaseService = require('../../services/database/DatabaseService');
const { ProjectProvider, useProjects } = require('../ProjectContext');

const flushPromises = async () => {
  await TestRenderer.act(async () => {
    await Promise.resolve();
  });
};

describe('ProjectContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ currentUser: { id: 7 } });
    databaseService.checkDatabaseStatus.mockResolvedValue({ success: true });
    databaseService.getUserProjects.mockResolvedValue({
      success: true,
      projects: [{ id: 1, name: 'A' }],
    });
    databaseService.createProject.mockResolvedValue({
      success: true,
      project: { id: 2, name: 'New' },
    });
    databaseService.updateProject.mockResolvedValue({ success: true });
    databaseService.getProjectById.mockResolvedValue({ id: 1, name: 'Updated' });
    databaseService.deleteProject.mockResolvedValue({ success: true, changes: 1 });
  });

  const renderProvider = async () => {
    const captured = {};
    const Consumer = () => {
      captured.ctx = useProjects();
      return null;
    };

    await TestRenderer.act(async () => {
      TestRenderer.create(
        React.createElement(ProjectProvider, null, React.createElement(Consumer))
      );
    });
    await flushPromises();
    return captured;
  };

  test('loadProjects clears projects when there is no current user', async () => {
    useAuth.mockReturnValue({ currentUser: null });
    const captured = await renderProvider();

    expect(databaseService.getUserProjects).not.toHaveBeenCalled();
    expect(captured.ctx.projects).toEqual([]);
    expect(captured.ctx.isLoading).toBe(false);
  });

  test('createProject prepends newly created project', async () => {
    const captured = await renderProvider();

    await TestRenderer.act(async () => {
      await captured.ctx.createProject({ name: 'New' });
    });
    await flushPromises();

    expect(databaseService.createProject).toHaveBeenCalledWith(7, { name: 'New' });
    expect(captured.ctx.projects.map((p) => p.id)).toEqual([2, 1]);
  });

  test('updateProject refreshes selected project and list item', async () => {
    const captured = await renderProvider();

    await TestRenderer.act(async () => {
      captured.ctx.setSelectedProject({ id: 1, name: 'A' });
    });

    let result;
    await TestRenderer.act(async () => {
      result = await captured.ctx.updateProject(1, { name: 'Updated' });
    });
    await flushPromises();

    expect(databaseService.updateProject).toHaveBeenCalledWith(1, { name: 'Updated' });
    expect(databaseService.getProjectById).toHaveBeenCalledWith(1);
    expect(result).toEqual({ success: true, project: { id: 1, name: 'Updated' } });
    expect(captured.ctx.selectedProject).toEqual({ id: 1, name: 'Updated' });
    expect(captured.ctx.projects).toEqual([{ id: 1, name: 'Updated' }]);
  });

  test('deleteProject removes project from state and clears selected project', async () => {
    const captured = await renderProvider();

    await TestRenderer.act(async () => {
      captured.ctx.setSelectedProject({ id: 1, name: 'A' });
    });

    await TestRenderer.act(async () => {
      await captured.ctx.deleteProject(1);
    });
    await flushPromises();

    expect(databaseService.deleteProject).toHaveBeenCalledWith(1);
    expect(captured.ctx.projects).toEqual([]);
    expect(captured.ctx.selectedProject).toBeNull();
  });
});
