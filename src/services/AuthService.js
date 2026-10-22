import AsyncStorage from '@react-native-async-storage/async-storage';

class AuthService {
  USERS_KEY = '@smartcrochet_users';
  CURRENT_USER_KEY = '@smartcrochet_current_user';

  isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  getUsers = async () => {
    try {
      const usersJson = await AsyncStorage.getItem(this.USERS_KEY);
      return usersJson ? JSON.parse(usersJson) : [];
    } catch (error) {
      console.error('Erreur récupération utilisateurs:', error);
      return [];
    }
  };

  checkEmailExists = async (email) => {
    const users = await this.getUsers();
    return users.some(user => user.email === email.toLowerCase());
  };

  register = async (userData) => {
    try {
      const { name, email, password } = userData;

      if (!name || !email || !password) {
        return { success: false, message: 'Tous les champs sont requis' };
      }

      if (!this.isValidEmail(email)) {
        return { success: false, message: 'Email invalide' };
      }

      if (password.length < 6) {
        return { success: false, message: 'Le mot de passe doit avoir au moins 6 caractères' };
      }

      const emailExists = await this.checkEmailExists(email);
      if (emailExists) {
        return { success: false, message: 'Cet email est déjà utilisé' };
      }

      const users = await this.getUsers();

      const newUser = {
        id: Date.now().toString(),
        name: name.trim(),
        email: email.toLowerCase().trim(),
        password: password, 
        createdAt: new Date().toISOString(),
        projects: [],
        totalStitches: 0,
        totalHours: 0
      };

      users.push(newUser);

      await AsyncStorage.setItem(this.USERS_KEY, JSON.stringify(users));
      
      await AsyncStorage.setItem(this.CURRENT_USER_KEY, JSON.stringify(newUser));

      console.log('Utilisateur enregistré:', newUser.email);
      console.log('Total utilisateurs:', users.length);

      return { 
        success: true, 
        message: 'Compte créé avec succès!',
        user: newUser 
      };

    } catch (error) {
      console.error('Erreur inscription:', error);
      return { success: false, message: 'Erreur lors de l\'inscription' };
    }
  };

  login = async (email, password) => {
    try {
      const users = await this.getUsers();
      
      const user = users.find(u => 
        u.email === email.toLowerCase().trim() && 
        u.password === password
      );

      if (!user) {
        return { 
          success: false, 
          message: 'Email ou mot de passe incorrect' 
        };
      }

      await AsyncStorage.setItem(this.CURRENT_USER_KEY, JSON.stringify(user));

      console.log('Connexion réussie pour:', user.email);

      return { 
        success: true, 
        message: 'Connexion réussie!',
        user 
      };

    } catch (error) {
      console.error('Erreur connexion:', error);
      return { success: false, message: 'Erreur lors de la connexion' };
    }
  };

  logout = async () => {
    try {
      await AsyncStorage.removeItem(this.CURRENT_USER_KEY);
      console.log('Déconnexion réussie');
      return { success: true };
    } catch (error) {
      console.error('Erreur déconnexion:', error);
      return { success: false };
    }
  };

  getCurrentUser = async () => {
    try {
      const userJson = await AsyncStorage.getItem(this.CURRENT_USER_KEY);
      const user = userJson ? JSON.parse(userJson) : null;
      return user;
    } catch (error) {
      console.error('Erreur récupération utilisateur:', error);
      return null;
    }
  };

  updateProfile = async (userId, updates) => {
    try {
      const users = await this.getUsers();
      const userIndex = users.findIndex(u => u.id === userId);

      if (userIndex === -1) {
        return { success: false, message: 'Utilisateur non trouvé' };
      }

      users[userIndex] = { ...users[userIndex], ...updates };

      await AsyncStorage.setItem(this.USERS_KEY, JSON.stringify(users));

      const currentUser = await this.getCurrentUser();
      if (currentUser && currentUser.id === userId) {
        await AsyncStorage.setItem(this.CURRENT_USER_KEY, JSON.stringify(users[userIndex]));
      }

      return { 
        success: true, 
        message: 'Profil mis à jour',
        user: users[userIndex]
      };

    } catch (error) {
      console.error('Erreur mise à jour profil:', error);
      return { success: false, message: 'Erreur mise à jour profil' };
    }
  };
}

const authService = new AuthService();
export default authService;