import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  SafeAreaView, StatusBar, Alert, Linking, Modal,
  TextInput, ActivityIndicator, Image, KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useAuth } from '../contexts/AuthContext';
import { useProjects } from '../contexts/ProjectContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import * as Sharing from 'expo-sharing';
import { useResponsive } from '../web/useResponsive';
import { PageHeader } from '../web/ui';

export default function ProfileScreen({ navigation }) {
  const { currentUser, logout, updateProfile } = useAuth();
  const { projects } = useProjects();
  const { t, language } = useLanguage();
  const { isDesktop } = useResponsive();
  const isWeb = Platform.OS === 'web';

  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const openEditModal = () => {
    setEditName(currentUser?.name || '');
    setEditAvatar(currentUser?.avatarUri || null);
    setEditVisible(true);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission required',
        'Please allow access to your photo library to change your profile picture.'
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      if (Platform.OS === 'web') { setEditAvatar(result.assets[0].uri); return; }
      const base64 = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      setEditAvatar(`data:image/jpeg;base64,${base64}`);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission required',
        'Please allow camera access to take a profile photo.'
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      const base64 = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      setEditAvatar(`data:image/jpeg;base64,${base64}`);
    }
  };

  const handlePhotoOptions = () => {
    if (Platform.OS === 'web') { pickImage(); return; }
    Alert.alert(
      'Profile Photo',
      'Choose an option',
      [
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Library', onPress: pickImage },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Error', 'Name cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      const result = await updateProfile({
        name: editName.trim(),
        avatarUri: editAvatar,
      });
      if (result.success) {
        setEditVisible(false);
        Alert.alert('✓', 'Profile updated successfully!');
      } else {
        Alert.alert('Error', result.message || 'Could not save changes.');
      }
    } catch (e) {
      Alert.alert('Error', 'Something went wrong.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('profile_sign_out_title'),
      t('profile_sign_out_confirm'),
      [
        { text: t('profile_cancel'), style: 'cancel' },
        {
          text: t('profile_sign_out'),
          style: 'destructive',
          onPress: async () => {
            const result = await logout();
            if (result.success) {
              Alert.alert(t('profile_signed_out'), t('profile_signed_out_msg'));
            }
          },
        },
      ]
    );
  };

  const handleContactUs = () => {
    Linking.openURL('mailto:elhadoutiiaya@gmail.com');
  };

  const shareDb = async () => {
    try {
      const dbPath = FileSystem.documentDirectory + 'SQLite/SmartCrochetDB';
      const copyPath = FileSystem.cacheDirectory + 'SmartCrochetDB.db';
      await FileSystem.copyAsync({ from: dbPath, to: copyPath });
      await Sharing.shareAsync(copyPath, {
        mimeType: 'application/octet-stream',
        dialogTitle: 'Save SmartCrochetDB.db',
        UTI: 'public.database',
      });
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return t('profile_not_available');
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
      return t('profile_invalid_date');
    }
  };

  const calculateStats = () => {
    if (!projects || projects.length === 0)
      return { totalProjects: 0, totalStitches: 0, completedProjects: 0 };
    return {
      totalProjects: projects.length,
      totalStitches: projects.reduce((sum, p) => sum + (p.stitches || 0), 0),
      completedProjects: projects.filter(p => p.status === 'completed').length,
    };
  };

  const stats = calculateStats();
  const avatarUri = currentUser?.avatarUri || null;

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />
        <View style={styles.errorContainer}>
          <MaterialCommunityIcons name="alert-circle" size={64} color="#F44336" />
          <Text style={styles.errorText}>{t('profile_user_not_signed')}</Text>
          <TouchableOpacity style={styles.loginButton} onPress={() => navigation?.navigate('Login')}>
            <Text style={styles.loginButtonText}>{t('profile_sign_in')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, isDesktop && { backgroundColor: 'transparent' }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      {!isDesktop && (
        <View style={styles.topBar}>
          <LanguageToggle />
        </View>
      )}

      <ScrollView contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollDesktop]}>
        {isDesktop && <PageHeader title={t('tab_profile')} subtitle={currentUser.email} />}
        <View style={isDesktop ? styles.desktopRow : null}>
          <View style={isDesktop ? styles.desktopLeft : null}>
            <View style={styles.profileHeader}>
              <View style={styles.avatarContainer}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatar}>
                    <MaterialCommunityIcons name="account" size={60} color="#dc267f" />
                  </View>
                )}
                <TouchableOpacity style={styles.editAvatarButton} onPress={openEditModal}>
                  <MaterialCommunityIcons name="pencil" size={20} color="#fff" />
                </TouchableOpacity>
              </View>
              <Text style={styles.userName}>{currentUser.name || 'User'}</Text>
              <Text style={styles.userEmail}>{currentUser.email || t('profile_email_not_available')}</Text>
              <View style={styles.statsContainer}>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{stats.totalProjects}</Text>
                  <Text style={styles.statLabel}>{t('profile_projects')}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{stats.totalStitches}</Text>
                  <Text style={styles.statLabel}>{t('profile_stitches')}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{stats.completedProjects}</Text>
                  <Text style={styles.statLabel}>{t('profile_completed')}</Text>
                </View>
              </View>
            </View>

            {!isDesktop && (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('profile_my_account')}</Text>
                  <TouchableOpacity style={styles.menuItem} onPress={openEditModal}>
                    <MaterialCommunityIcons name="account-edit" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_edit_profile')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('ForgotPassword')}>
                    <MaterialCommunityIcons name="lock" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_change_password')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('profile_my_projects')}</Text>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Projects')}>
                    <MaterialCommunityIcons name="folder" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_view_projects')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Analytics')}>
                    <MaterialCommunityIcons name="chart-bar" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_detailed_stats')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                </View>

              </>
            )}
            <View style={styles.accountInfo}>
              <Text style={styles.infoTitle}>{t('profile_account_info')}</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('profile_member_since')}</Text>
                <Text style={styles.infoValue}>{formatDate(currentUser.createdAt || currentUser.created_at)}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('profile_email_verified')}</Text>
                <View style={styles.verifiedBadge}>
                  <MaterialCommunityIcons name="check-circle" size={16} color="#4CAF50" />
                  <Text style={styles.verifiedText}>{t('profile_yes')}</Text>
                </View>
              </View>
            </View>

            {isDesktop && (
              <>
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                  <MaterialCommunityIcons name="logout" size={24} color="#F44336" />
                  <Text style={styles.logoutText}>{t('profile_sign_out')}</Text>
                </TouchableOpacity>

              </>
            )}
          </View>
          <View style={isDesktop ? styles.desktopRight : null}>
            {isDesktop && (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('profile_my_account')}</Text>
                  <TouchableOpacity style={styles.menuItem} onPress={openEditModal}>
                    <MaterialCommunityIcons name="account-edit" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_edit_profile')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('ForgotPassword')}>
                    <MaterialCommunityIcons name="lock" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_change_password')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('profile_my_projects')}</Text>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Projects')}>
                    <MaterialCommunityIcons name="folder" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_view_projects')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Analytics')}>
                    <MaterialCommunityIcons name="chart-bar" size={24} color="#666" />
                    <Text style={styles.menuText}>{t('profile_detailed_stats')}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
                  </TouchableOpacity>
                </View>

              </>
            )}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('profile_help')}</Text>
              <TouchableOpacity style={styles.menuItem} onPress={handleContactUs}>
                <MaterialCommunityIcons name="email" size={24} color="#666" />
                <Text style={styles.menuText}>{t('profile_contact')}</Text>
                <MaterialCommunityIcons name="chevron-right" size={24} color="#999" />
              </TouchableOpacity>
            </View>

            {!isWeb && <TouchableOpacity style={styles.exportButton} onPress={shareDb}>
              <MaterialCommunityIcons name="database-export" size={24} color="#fff" />
              <Text style={styles.exportButtonText}>Export SQLite Database</Text>
            </TouchableOpacity>}

            {!isDesktop && (
              <>
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                  <MaterialCommunityIcons name="logout" size={24} color="#F44336" />
                  <Text style={styles.logoutText}>{t('profile_sign_out')}</Text>
                </TouchableOpacity>

              </>
            )}
            <View style={styles.footer}>
              <Text style={styles.version}>{t('profile_version')}</Text>
              <TouchableOpacity onPress={() => Alert.alert(t('profile_legal'), t('profile_feature_soon'))}>
                <Text style={styles.legalLink}>{t('profile_legal')}</Text>
              </TouchableOpacity>
            </View>

          </View>
        </View>
      </ScrollView>

      <Modal
        visible={editVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEditVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.modalOverlay, isDesktop && styles.modalOverlayDesktop]}
        >
          <View style={[styles.modalSheet, isDesktop && styles.modalSheetDesktop]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('profile_edit_profile')}</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)} disabled={isSaving}>
                <MaterialCommunityIcons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.modalAvatarWrapper} onPress={handlePhotoOptions} disabled={isSaving}>
              {editAvatar ? (
                <Image source={{ uri: editAvatar }} style={styles.modalAvatarImage} />
              ) : (
                <View style={styles.modalAvatarPlaceholder}>
                  <MaterialCommunityIcons name="account" size={60} color="#dc267f" />
                </View>
              )}
              <View style={styles.modalCameraButton}>
                <MaterialCommunityIcons name="camera" size={18} color="#fff" />
              </View>
            </TouchableOpacity>
            <Text style={styles.modalAvatarHint}>{isWeb ? 'Click to change photo' : 'Tap to change photo'}</Text>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>Display Name</Text>
              <View style={styles.modalInputRow}>
                <MaterialCommunityIcons name="account" size={20} color="#999" style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.modalInput}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Enter your name"
                  placeholderTextColor="#bbb"
                  autoCorrect={false}
                  editable={!isSaving}
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.modalSaveButton, isSaving && styles.modalSaveButtonDisabled]}
              onPress={handleSaveProfile}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <MaterialCommunityIcons name="content-save" size={20} color="#fff" />
                  <Text style={styles.modalSaveText}>Save Changes</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setEditVisible(false)}
              disabled={isSaving}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  scrollContent: { padding: 16, paddingBottom: 40 },
  scrollDesktop: { paddingHorizontal: 40, paddingTop: 36, paddingBottom: 48 },
  desktopRow: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  desktopLeft: { width: 340 },
  desktopRight: { flex: 1, minWidth: 0 },
  modalOverlayDesktop: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalSheetDesktop: { width: '100%', maxWidth: 440, borderRadius: 24, paddingBottom: 24 },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errorText: { fontSize: 18, color: '#333', marginTop: 16, marginBottom: 24 },
  loginButton: { backgroundColor: '#dc267f', paddingHorizontal: 32, paddingVertical: 12, borderRadius: 8 },
  loginButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  profileHeader: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 20, padding: 24, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  avatarContainer: { position: 'relative', marginBottom: 16 },
  avatarImage: { width: 100, height: 100, borderRadius: 50 },
  avatar: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#F3E5F5', justifyContent: 'center', alignItems: 'center' },
  editAvatarButton: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#dc267f', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#fff' },
  userName: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 4 },
  userEmail: { fontSize: 16, color: '#666', marginBottom: 24 },
  statsContainer: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', paddingHorizontal: 20 },
  statItem: { alignItems: 'center', flex: 1 },
  statNumber: { fontSize: 24, fontWeight: 'bold', color: '#dc267f' },
  statLabel: { fontSize: 14, color: '#666', marginTop: 4 },
  statDivider: { width: 1, height: 40, backgroundColor: '#eee' },

  section: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 16 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  menuText: { flex: 1, fontSize: 16, color: '#333', marginLeft: 16 },
  accountInfo: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  infoTitle: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 16 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  infoLabel: { fontSize: 14, color: '#666' },
  infoValue: { fontSize: 14, color: '#333', fontWeight: '500' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: 14, color: '#4CAF50', fontWeight: '500' },
  exportButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#6c757d', borderRadius: 16, padding: 20, marginBottom: 16, gap: 12, elevation: 2 },
  exportButtonText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2, gap: 12 },
  logoutText: { fontSize: 18, fontWeight: '600', color: '#F44336' },
  footer: { alignItems: 'center', padding: 20 },
  version: { color: '#999', fontSize: 12, marginBottom: 8 },
  legalLink: { color: '#dc267f', fontSize: 12, textDecorationLine: 'underline' },

  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  modalAvatarWrapper: { alignSelf: 'center', position: 'relative', marginBottom: 8 },
  modalAvatarImage: { width: 110, height: 110, borderRadius: 55 },
  modalAvatarPlaceholder: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#F3E5F5', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#eee' },
  modalCameraButton: { position: 'absolute', bottom: 4, right: 4, backgroundColor: '#dc267f', width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
  modalAvatarHint: { textAlign: 'center', fontSize: 12, color: '#999', marginBottom: 24 },
  modalInputGroup: { marginBottom: 24 },
  modalLabel: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 10 },
  modalInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#ddd', borderRadius: 12, paddingHorizontal: 14, backgroundColor: '#f9f9f9' },
  modalInput: { flex: 1, height: 52, fontSize: 16, color: '#333' },
  modalSaveButton: { backgroundColor: '#dc267f', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: 12, gap: 10, marginBottom: 12 },
  modalSaveButtonDisabled: { opacity: 0.6 },
  modalSaveText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  modalCancelButton: { alignItems: 'center', paddingVertical: 12 },
  modalCancelText: { fontSize: 16, color: '#999' },
});