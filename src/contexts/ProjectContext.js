import React, { createContext, useState, useContext, useEffect } from 'react';
import { useAuth } from './AuthContext';
import databaseService from '../services/database/DatabaseService';

const ProjectContext = createContext();

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (!context) throw new Error('useProjects doit être utilisé dans ProjectProvider');
  return context;
};

export const ProjectProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => { loadProjects(); }, [currentUser]);

  const loadProjects = async () => {
    try {
      setIsLoading(true);
      if (!currentUser) { setProjects([]); setIsLoading(false); return; }
      await databaseService.checkDatabaseStatus();
      const result = await databaseService.getUserProjects(currentUser.id);
      setProjects(result.success ? (result.projects || []) : []);
    } catch (e) { console.error('Erreur loadProjects:', e); setProjects([]); }
    finally { setIsLoading(false); }
  };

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
      if (result.success) { setProjects(prev => prev.filter(p => p.id !== projectId)); if (selectedProject?.id === projectId) setSelectedProject(null); }
      return result;
    } catch (e) { return { success: false, message: e.message }; }
  };

  const getSubprojects = async (projectId) => {
    try { return await databaseService.getSubprojectsByProjectId(projectId); }
    catch (e) { return { success: false, subprojects: [] }; }
  };

  const getSubprojectById = async (subprojectId) => {
    try { const raw = await databaseService.getSubprojectById(subprojectId); return raw?.subproject ?? raw ?? null; }
    catch (e) { return null; }
  };

  const createSubproject = async (projectId, subprojectData) => {
    try { return await databaseService.createSubproject(projectId, subprojectData); }
    catch (e) { return { success: false, message: e.message }; }
  };

  const updateSubproject = async (subprojectId, updates) => {
    try {
      const result = await databaseService.updateSubproject(subprojectId, updates);
      if (result.success) {
        const raw = await databaseService.getSubprojectById(subprojectId);
        const fresh = raw?.subproject ?? raw ?? null;
        return { success: true, subproject: fresh };
      }
      return { success: false, message: result.message || 'Error updating subproject' };
    } catch (e) { return { success: false, message: e.message }; }
  };

  const deleteSubproject = async (subprojectId) => {
    try { return await databaseService.deleteSubproject(subprojectId); }
    catch (e) { return { success: false, message: e.message }; }
  };

  const startSession = async (projectId) => { try { return await databaseService.startSession(projectId); } catch (e) { return { success: false }; } };
  const endSession = async (sessionId, totalStitches, totalRows, notes = '') => { try { const r = await databaseService.endSession(sessionId, totalStitches, totalRows, notes); if (r.success) await loadProjects(); return r; } catch (e) { return { success: false }; } };
  const addStitchToSession = async (sessionId, stitchCount = 1, rowCount = 0, stitchType = 'sc') => { try { return await databaseService.addStitch(sessionId, stitchCount, rowCount, stitchType); } catch (e) { return { success: false }; } };
  const getProjectSessions = async (projectId, limit = 50) => { try { return await databaseService.getProjectSessions(projectId, limit); } catch (e) { return { success: false }; } };
  const getProjectProgressHistory = async (projectId, days = 30) => { try { return await databaseService.getProjectProgressHistory(projectId, days); } catch (e) { return { success: false }; } };
  const getUserStatistics = async () => { if (!currentUser) return { success: false }; try { return await databaseService.getUserStatistics(currentUser.id); } catch (e) { return { success: false }; } };

  const value = {
    projects, isLoading, selectedProject, setSelectedProject, loadProjects,
    getProjectById, createProject, updateProject, deleteProject,
    getSubprojects, getSubprojectById, createSubproject, updateSubproject, deleteSubproject,
    startSession, endSession, addStitchToSession, getProjectSessions, getProjectProgressHistory, getUserStatistics,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
};