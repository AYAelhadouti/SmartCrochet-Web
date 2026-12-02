// src/contexts/ProjectContext.js
import React, { createContext, useState, useContext, useEffect } from 'react';
import { useAuth } from './AuthContext';
import databaseService from '../services/database/DatabaseService';
import useEventStore from '../analytics/eventStore';
import autoBackup from '../services/AutoBackup';

const ProjectContext = createContext();

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (!context) throw new Error('useProjects doit être utilisé dans ProjectProvider');
  return context;
};

export const ProjectProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [projects, setProjects] = useState([]);
  const [subprojects, setSubprojects] = useState([]); // all of the user's parts (for the dashboard)
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => { loadProjects(); }, [currentUser]);

  // Automatic cloud backup while signed in: every change is uploaded a few
  // seconds later. On an empty device the cloud copy is restored first.
  useEffect(() => {
    if (!currentUser?.id) return undefined;
    autoBackup.start(currentUser.id, {
      onRestored: () => loadProjects({ silent: true }),
    });
    return () => autoBackup.stop();
  }, [currentUser?.id]);

  const loadProjects = async ({ silent = false } = {}) => {
    try {
      if (!silent) setIsLoading(true);
      if (!currentUser) { setProjects([]); setSubprojects([]); setIsLoading(false); return; }
      await databaseService.checkDatabaseStatus();
      const result = await databaseService.getUserProjects(currentUser.id);
      setProjects(result.success ? (result.projects || []) : []);
      refreshSubprojects(); // dashboard only; never blocks or breaks the project list
    } catch (e) { console.error('Erreur loadProjects:', e); setProjects([]); }
    finally { setIsLoading(false); }
  };

  // Projects
  const getProjectById = async (projectId) => {
    try { const raw = await databaseService.getProjectById(projectId); return raw?.project ?? raw ?? null; }
    catch (e) { console.error(e); return null; }
  };

  const createProject = async (projectData) => {
    try {
      if (!currentUser) return { success: false, message: 'Non connecté' };
      const result = await databaseService.createProject(currentUser.id, projectData);
      if (result.success && result.project) { setProjects(prev => [result.project, ...prev]); return { success: true, project: result.project }; }
      return { success: false, message: result.message };
    } catch (e) { return { success: false, message: e.message }; }
  };

  const updateProject = async (projectId, updates) => {
    try {
      const result = await databaseService.updateProject(projectId, updates);
      if (result.success) {
        const raw = await databaseService.getProjectById(projectId);
        const fresh = raw?.project ?? raw ?? null;
        if (fresh) {
          setProjects(prev => prev.map(p => p.id === projectId ? fresh : p));
          if (selectedProject?.id === projectId) setSelectedProject(fresh);
          return { success: true, project: fresh };
        }
      }
      return { success: false, message: result.message || 'Error updating project' };
    } catch (e) { console.error(e); return { success: false, message: e.message }; }
  };

  const deleteProject = async (projectId) => {
    try {
      const result = await databaseService.deleteProject(projectId);
      if (result.success) {
        setProjects(prev => prev.filter(p => p.id !== projectId));
        setSubprojects(prev => prev.filter(s => s.project_id !== projectId));
        if (selectedProject?.id === projectId) setSelectedProject(null);
        useEventStore.getState().forgetProject(projectId); // remove its stitch history from the dashboard
      }
      return result;
    } catch (e) { return { success: false, message: e.message }; }
  };

  // Subprojects
  const getSubprojects = async (projectId) => {
    try { return await databaseService.getSubprojectsByProjectId(projectId); }
    catch (e) { return { success: false, subprojects: [] }; }
  };

  const getSubprojectById = async (subprojectId) => {
    try { const raw = await databaseService.getSubprojectById(subprojectId); return raw?.subproject ?? raw ?? null; }
    catch (e) { return null; }
  };

  const refreshSubprojects = async () => {
    if (!currentUser) return;
    try {
      const subs = await databaseService.getUserSubprojects(currentUser.id);
      if (subs?.success) setSubprojects(subs.subprojects || []);
    } catch (e) { /* dashboard only */ }
  };

  const createSubproject = async (projectId, subprojectData) => {
    try { const r = await databaseService.createSubproject(projectId, subprojectData); if (r?.success) refreshSubprojects(); return r; }
    catch (e) { return { success: false, message: e.message }; }
  };

  const updateSubproject = async (subprojectId, updates) => {
    try {
      const result = await databaseService.updateSubproject(subprojectId, updates);
      if (result.success) {
        const raw = await databaseService.getSubprojectById(subprojectId);
        const fresh = raw?.subproject ?? raw ?? null;
        if (fresh) setSubprojects(prev => prev.map(s => s.id === subprojectId ? fresh : s));
        return { success: true, subproject: fresh };
      }
      return { success: false, message: result.message || 'Error updating subproject' };
    } catch (e) { return { success: false, message: e.message }; }
  };

  const deleteSubproject = async (subprojectId) => {
    try {
      const r = await databaseService.deleteSubproject(subprojectId);
      if (r?.success) {
        setSubprojects(prev => prev.filter(s => s.id !== subprojectId));
        useEventStore.getState().forgetSubproject(subprojectId);
      }
      return r;
    }
    catch (e) { return { success: false, message: e.message }; }
  };

  // Sessions
  const startSession = async (projectId) => { try { return await databaseService.startSession(projectId); } catch (e) { return { success: false }; } };
  const endSession = async (sessionId, totalStitches, totalRows, notes = '') => { try { const r = await databaseService.endSession(sessionId, totalStitches, totalRows, notes); if (r.success) await loadProjects(); return r; } catch (e) { return { success: false }; } };
  const addStitchToSession = async (sessionId, stitchCount = 1, rowCount = 0, stitchType = 'sc') => { try { return await databaseService.addStitch(sessionId, stitchCount, rowCount, stitchType); } catch (e) { return { success: false }; } };
  const getProjectSessions = async (projectId, limit = 50) => {
    try {
      const sessions = await databaseService.getProjectSessions(projectId, limit);
      return { success: true, sessions: sessions || [] };
    } catch (e) {
      return { success: false, sessions: [] };
    }
  };
  const deleteSession = async (sessionId) => {
    try {
      await databaseService.deleteSession(sessionId);
      useEventStore.getState().forgetSession(sessionId); // keep the dashboard in step with the history
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  };
  const getProjectProgressHistory = async (projectId, days = 30) => { try { return await databaseService.getProjectProgressHistory(projectId, days); } catch (e) { return { success: false }; } };
  const getUserStatistics = async () => { if (!currentUser) return { success: false }; try { return await databaseService.getUserStatistics(currentUser.id); } catch (e) { return { success: false }; } };

  const value = {
    projects, subprojects, isLoading, selectedProject, setSelectedProject, loadProjects,
    getProjectById, createProject, updateProject, deleteProject,
    getSubprojects, getSubprojectById, createSubproject, updateSubproject, deleteSubproject,
    startSession, endSession, addStitchToSession, getProjectSessions, deleteSession, getProjectProgressHistory, getUserStatistics,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
};