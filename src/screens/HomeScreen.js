// src/screens/HomeScreen.js 
import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, StatusBar,
  TouchableOpacity, ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useProjects } from '../contexts/ProjectContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import { useResponsive } from '../web/useResponsive';
import { colors } from '../web/theme';
import { Button, Card, Grid, HoverCard, PageHeader, SectionTitle } from '../web/ui';
import ProjectCard from '../web/ProjectCard';

export default function HomeScreen({ navigation }) {
  const { currentUser } = useAuth();
  const { projects, loadProjects } = useProjects();
  const { t } = useLanguage();
  const [recentProjects, setRecentProjects] = useState([]);
  const { isDesktop } = useResponsive();

  useEffect(() => {
    if (currentUser) loadProjects();
  }, [currentUser]);

  useEffect(() => {
    const sorted = [...projects].sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at || 0);
      const dateB = new Date(b.updated_at || b.created_at || 0);
      return dateB - dateA;
    });
    setRecentProjects(sorted.slice(0, 3));
  }, [projects]);

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed': return '#4CAF50';
      case 'in_progress': return '#2196F3';
      case 'paused': return '#FF9800';
      default: return '#9E9E9E';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'completed': return t('home_status_completed');
      case 'in_progress': return t('home_status_in_progress');
      case 'paused': return t('home_status_paused');
      default: return t('home_status_in_progress');
    }
  };

  if (isDesktop && currentUser) {
    return (
      <ScrollView style={styles.desktopScroll} contentContainerStyle={styles.desktopPage}>
        <PageHeader
          title={`${t('home_hello')}, ${currentUser.name || ''}!`}
          subtitle={t('home_subtitle')}
          right={<Button label={t('home_new_project')} icon="plus" onPress={() => navigation.navigate('CreateProject')} />}
        />

        {recentProjects.length > 0 ? (
          <>
            <SectionTitle
              title={t('home_recent_projects')}
              right={<Button small variant="secondary" label={t('home_view_all')} icon="arrow-right" onPress={() => navigation.navigate('Projects')} />}
            />
            <Grid
              data={recentProjects}
              keyExtractor={(p) => String(p.id)}
              renderItem={(project) => (
                <ProjectCard
                  project={project}
                  onOpen={() => navigation.navigate('ProjectDetail', { projectId: project.id })}
                  onEdit={() => navigation.navigate('EditProject', { projectId: project.id })}
                />
              )}
            />
          </>
        ) : (
          <Card style={styles.desktopEmpty}>
            <View style={styles.desktopEmptyIcon}>
              <MaterialCommunityIcons name="folder-plus-outline" size={34} color={colors.primary} />
            </View>
            <Text style={styles.desktopEmptyTitle}>{t('home_no_projects')}</Text>
            <Button label={t('home_create_first')} onPress={() => navigation.navigate('CreateProject')} style={{ marginTop: 18 }} />
          </Card>
        )}

        <View style={styles.desktopActions}>
          <HoverCard style={styles.desktopAction} onPress={() => navigation.navigate('CreateProject')}>
            <MaterialCommunityIcons name="folder-plus" size={28} color={colors.primary} />
            <Text style={styles.desktopActionText}>{t('home_new_project')}</Text>
          </HoverCard>
          <HoverCard style={styles.desktopAction} onPress={() => navigation.navigate('Profile')}>
            <MaterialCommunityIcons name="account" size={28} color={colors.primary} />
            <Text style={styles.desktopActionText}>{t('home_my_profile')}</Text>
          </HoverCard>
        </View>
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#dc267f" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t('home_title')}</Text>
          <View style={styles.headerRight}>
            <LanguageToggle dark style={styles.langToggle} />
            {currentUser && (
              <TouchableOpacity style={styles.profileButton} onPress={() => navigation.navigate('Profile')}>
                <MaterialCommunityIcons name="account" size={24} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.content}>
          {currentUser ? (
            <>
              <Text style={styles.welcome}>{t('home_hello')}, {currentUser.name}!</Text>

              {recentProjects.length > 0 ? (
                <View style={styles.recentSection}>
                  <TouchableOpacity style={styles.recentHeader} onPress={() => navigation.navigate('Projects')} activeOpacity={0.8}>
                    <View style={styles.recentTitleRow}>
                      <MaterialCommunityIcons name="history" size={22} color="#dc267f" />
                      <Text style={styles.recentTitle}>{t('home_recent_projects')}</Text>
                    </View>
                    <View style={styles.goToButton}>
                      <Text style={styles.goToButtonText}>{t('home_view_all')}</Text>
                      <MaterialCommunityIcons name="chevron-right" size={18} color="#fff" />
                    </View>
                  </TouchableOpacity>

                  <View style={styles.projectList}>
                    {recentProjects.map((project) => (
                      <TouchableOpacity
                        key={project.id}
                        style={styles.projectCard}
                        onPress={() => navigation.navigate('ProjectDetail', { projectId: project.id })}
                        activeOpacity={0.7}
                      >
                        <View style={styles.projectCardLeft}>
                          <View style={styles.projectIconBg}>
                            <MaterialCommunityIcons name="folder" size={20} color="#dc267f" />
                          </View>
                          <View style={styles.projectInfo}>
                            <Text style={styles.projectName} numberOfLines={1}>
                              {project.name || 'Unnamed Project'}
                            </Text>
                            <View style={styles.projectMeta}>
                              <View style={[styles.statusDot, { backgroundColor: getStatusColor(project.status) }]} />
                              <Text style={styles.projectStatus}>{getStatusLabel(project.status)}</Text>
                            </View>
                          </View>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={20} color="#ccc" />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={styles.quickActions}>
                <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('CreateProject')}>
                  <MaterialCommunityIcons name="folder-plus" size={32} color="#dc267f" />
                  <Text style={styles.actionText}>{t('home_new_project')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionButton} onPress={() => navigation.navigate('Profile')}>
                  <MaterialCommunityIcons name="account" size={32} color="#dc267f" />
                  <Text style={styles.actionText}>{t('home_my_profile')}</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.notLoggedIn}>
              <Text style={styles.notLoggedInTitle}>{t('home_not_logged_title')}</Text>
              <Text style={styles.notLoggedInText}>{t('home_not_logged_text')}</Text>
              <TouchableOpacity style={styles.loginButton} onPress={() => navigation.navigate('Login')}>
                <Text style={styles.loginButtonText}>{t('home_sign_in')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.registerButton} onPress={() => navigation.navigate('Register')}>
                <Text style={styles.registerButtonText}>{t('home_create_account')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  desktopScroll: { flex: 1 },
  desktopPage: { paddingHorizontal: 40, paddingTop: 36, paddingBottom: 48 },
  desktopEmpty: { alignItems: 'center', paddingVertical: 48 },
  desktopEmptyIcon: { width: 68, height: 68, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  desktopEmptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  desktopActions: { flexDirection: 'row', gap: 16, marginTop: 28 },
  desktopAction: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20 },
  desktopActionText: { fontSize: 15, fontWeight: '600', color: colors.text },

  container: { flex: 1, backgroundColor: '#F8F9FA' },
  scrollContent: { flexGrow: 1 },
  header: {
    backgroundColor: '#dc267f', flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  langToggle: { marginRight: 4 },
  profileButton: { padding: 8 },
  content: { flex: 1, padding: 20 },
  welcome: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 20 },
  quickActions: { flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap', marginBottom: 25, gap: 16 },
  actionButton: {
    alignItems: 'center', backgroundColor: '#fff', padding: 20, borderRadius: 12, minWidth: 100,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2,
    flex: 1, marginHorizontal: 4,
  },
  actionText: { marginTop: 8, fontSize: 14, color: '#333', fontWeight: '500' },
  recentSection: { marginBottom: 30 },
  recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  recentTitleRow: { flexDirection: 'row', alignItems: 'center' },
  recentTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginLeft: 6 },
  goToButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dc267f', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  goToButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  projectList: { gap: 10 },
  projectCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 14, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2, marginBottom: 8,
  },
  projectCardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  projectIconBg: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#fce4ec', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  projectInfo: { flex: 1 },
  projectName: { fontSize: 15, fontWeight: '600', color: '#333', marginBottom: 4 },
  projectMeta: { flexDirection: 'row', alignItems: 'center' },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  projectStatus: { fontSize: 12, color: '#888' },
  notLoggedIn: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  notLoggedInTitle: { fontSize: 32, fontWeight: 'bold', color: '#333', marginTop: 20, marginBottom: 16 },
  notLoggedInText: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30, paddingHorizontal: 20, lineHeight: 24 },
  loginButton: { backgroundColor: '#dc267f', paddingHorizontal: 32, paddingVertical: 16, borderRadius: 12, marginBottom: 16, width: '80%', alignItems: 'center' },
  loginButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  registerButton: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#dc267f', paddingHorizontal: 32, paddingVertical: 16, borderRadius: 12, width: '80%', alignItems: 'center' },
  registerButtonText: { color: '#dc267f', fontSize: 18, fontWeight: 'bold' },
});
