import AsyncStorage from '@react-native-async-storage/async-storage';

class ProjectService {
  PROJECTS_KEY = '@smartcrochet_projects';

  getAllProjects = async () => {
    try {
      const projectsJson = await AsyncStorage.getItem(this.PROJECTS_KEY);
      return projectsJson ? JSON.parse(projectsJson) : [];
    } catch (error) {
      console.error(' Erreur récupération projets:', error);
      return [];
    }
  };

  getUserProjects = async (userId) => {
    try {
      const allProjects = await this.getAllProjects();
      return allProjects.filter(project => project.userId === userId);
    } catch (error) {
      console.error('Erreur récupération projets utilisateur:', error);
      return [];
    }
  };

  createProject = async (projectData) => {
    try {
      const allProjects = await this.getAllProjects();
      
      const projectId = Date.now().toString();
      const newProject = {
        ...projectData,
        id: projectId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      allProjects.push(newProject);

      await AsyncStorage.setItem(this.PROJECTS_KEY, JSON.stringify(allProjects));

      console.log('Projet créé:', newProject.name);
      console.log('Total projets:', allProjects.length);

      return { 
        success: true, 
        message: 'Project created successfully!',
        project: newProject 
      };

    } catch (error) {
      console.error('Erreur création projet:', error);
      return { success: false, message: 'Error creating project' };
    }
  };

  updateProject = async (projectId, updates) => {
    try {
      const allProjects = await this.getAllProjects();
      const projectIndex = allProjects.findIndex(p => p.id === projectId);

      if (projectIndex === -1) {
        return { success: false, message: 'Project not found' };
      }

      allProjects[projectIndex] = {
        ...allProjects[projectIndex],
        ...updates,
        updatedAt: new Date().toISOString()
      };

      await AsyncStorage.setItem(this.PROJECTS_KEY, JSON.stringify(allProjects));

      return { 
        success: true, 
        message: 'Project updated',
        project: allProjects[projectIndex]
      };

    } catch (error) {
      console.error('Erreur mise à jour projet:', error);
      return { success: false, message: 'Error updating project' };
    }
  };

  deleteProject = async (projectId) => {
    try {
      const allProjects = await this.getAllProjects();
      const filteredProjects = allProjects.filter(p => p.id !== projectId);

      await AsyncStorage.setItem(this.PROJECTS_KEY, JSON.stringify(filteredProjects));

      console.log('Projet supprimé:', projectId);
      console.log('Projets restants:', filteredProjects.length);

      return { 
        success: true, 
        message: 'Project deleted successfully'
      };

    } catch (error) {
      console.error('Erreur suppression projet:', error);
      return { success: false, message: 'Error deleting project' };
    }
  };

  getProjectById = async (projectId) => {
    try {
      const allProjects = await this.getAllProjects();
      return allProjects.find(p => p.id === projectId) || null;
    } catch (error) {
      console.error('Erreur récupération projet:', error);
      return null;
    }
  };

  addSessionToProject = async (projectId, sessionData) => {
    try {
      const project = await this.getProjectById(projectId);
      if (!project) {
        return { success: false, message: 'Project not found' };
      }

      const updatedSessions = [...(project.sessions || []), sessionData];
      return await this.updateProject(projectId, { sessions: updatedSessions });
    } catch (error) {
      console.error('Erreur ajout session:', error);
      return { success: false, message: 'Error adding session' };
    }
  };

  getProjectStats = async (projectId) => {
    try {
      const project = await this.getProjectById(projectId);
      if (!project) {
        return null;
      }

      const sessions = project.sessions || [];
      const totalTime = sessions.reduce((sum, session) => {
        if (session.startTime && session.endTime) {
          const start = new Date(session.startTime);
          const end = new Date(session.endTime);
          return sum + (end - start);
        }
        return sum;
      }, 0);

      const averageStitchesPerMinute = sessions.length > 0 
        ? (project.stitches || 0) / (totalTime / 60000) 
        : 0;

      return {
        totalStitches: project.stitches || 0,
        totalRows: project.rows || 0,
        totalSessions: sessions.length,
        totalTime,
        averageStitchesPerMinute,
        completionPercentage: project.targetStitches 
          ? Math.min(100, ((project.stitches || 0) / project.targetStitches) * 100)
          : 0
      };
    } catch (error) {
      console.error('Erreur calcul statistiques:', error);
      return null;
    }
  };
}

const projectService = new ProjectService();
export default projectService;