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
import { Button, Card, Grid, PageHeader, SectionTitle, StatTile } from '../web/ui';
import ProjectCard from '../web/ProjectCard';

export default function HomeScreen({ navigation }) {
  const { currentUser } = useAuth();
  const { projects, loadProjects, isLoading } = useProjects();
  const { t } = useLanguage();
  const [recentProjects, setRecentProjects] = useState([]);
  const [sortedProjects, setSortedProjects] = useState([]);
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
    setSortedProjects(sorted);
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
    const totalStitches = projects.reduce((total, p) => total + (p.stitches || 0), 0);
    const totalRows = projects.reduce((total, p) => total + (p.rows || 0), 0);
    const activeCount = projects.filter((p) => p.status === 'active').length;
    const openProject = (project) => navigation.navigate('ProjectDetail', { projectId: project.id });

    return (
      <ScrollView style={styles.desktopScroll} contentContainerStyle={styles.desktopPage}>
        <PageHeader
          title={`${t('home_hello')}, ${currentUser.name || ''}!`}
          subtitle={t('home_subtitle')}
          right={<Button label={t('home_new_project')} icon="plus" onPress={() => navigation.navigate('CreateProject')} />}
        />

        <View style={styles.desktopStats}>
          <View style={styles.desktopStat}><StatTile icon="folder-multiple-outline" value={projects.length} label={t('home_stats_projects')} /></View>
          <View style={styles.desktopStat}><StatTile icon="needle" value={totalStitches.toLocaleString()} label={t('home_stats_stitches')} tint={colors.info} soft={colors.infoSoft} /></View>
          <View style={styles.desktopStat}><StatTile icon="format-line-spacing" value={totalRows.toLocaleString()} label={t('counter_rows')} tint={colors.warning} soft={colors.warningSoft} /></View>
          <View style={styles.desktopStat}><StatTile icon="progress-clock" value={activeCount} label={t('home_stats_active')} tint={colors.success} soft={colors.successSoft} /></View>
        </View>

        <SectionTitle
          title={t('home_recent_projects')}
          right={sortedProjects.length > 0 ? (
            <Button small variant="secondary" label={t('home_view_all')} icon="arrow-right" onPress={() => navigation.navigate('Projects')} />
          ) : null}
        />

        {isLoading ? (
          <Card><Text style={styles.emptyText}>{t('home_loading')}</Text></Card>
        ) : sortedProjects.length === 0 ? (
          <Card style={styles.desktopEmpty}>
            <View style={styles.desktopEmptyIcon}>
              <MaterialCommunityIcons name="folder-plus-outline" size={34} color={colors.primary} />
            </View>
            <Text style={styles.desktopEmptyTitle}>{t('home_no_projects')}</Text>
            <Text style={styles.desktopEmptyText}>{t('home_not_logged_text')}</Text>
            <Button label={t('home_create_first')} onPress={() => navigation.navigate('CreateProject')} style={{ marginTop: 18 }} />
          </Card>
        ) : (
          <Grid
            data={sortedProjects.slice(0, 6)}
            keyExtractor={(p) => String(p.id)}
            renderItem={(project) => (
              <ProjectCard
                project={project}
                onOpen={() => openProject(project)}
                onEdit={() => navigation.navigate('EditProject', { projectId: project.id })}
              />
            )}
          />
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#dc267f" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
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
              <Text style={styles.subtitle}>{t('home_subtitle')}</Text>
              
              <View style={styles.statsCard}>
                <Text style={styles.statsTitle}>{t('home_stats_title')}</Text>
                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    <Text style={styles.statNumber}>{projects.length}</Text>
                    <Text style={styles.statLabel}>{t('home_stats_projects')}</Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statNumber}>
                      {projects.reduce((total, p) => total + (p.stitches || 0), 0)}
                    </Text>
                    <Text style={styles.statLabel}>{t('home_stats_stitches')}</Text>
                  </View>
                  <View style={styles.stat}>
                    <Text style={styles.statNumber}>
                      {projects.filter(p => p.status === 'active').length}
                    </Text>
                    <Text style={styles.statLabel}>{t('home_stats_active')}</Text>
                  </View>
                </View>
              </View>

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

                {isLoading ? (
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>{t('home_loading')}</Text>
                  </View>
                ) : recentProjects.length === 0 ? (
                  <View style={styles.emptyState}>
                    <MaterialCommunityIcons name="folder-open-outline" size={40} color="#ccc" />
                    <Text style={styles.emptyText}>{t('home_no_projects')}</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('CreateProject')}>
                      <Text style={styles.emptyLink}>{t('home_create_first')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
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
                )}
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
  desktopStats: { flexDirection: 'row', gap: 16, marginBottom: 36 },
  desktopStat: { flex: 1, minWidth: 0 },
  desktopEmpty: { alignItems: 'center', paddingVertical: 48 },
  desktopEmptyIcon: { width: 68, height: 68, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  desktopEmptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  desktopEmptyText: { fontSize: 14, color: colors.textMuted, marginTop: 6, textAlign: 'center', maxWidth: 360 },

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
  welcome: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#666', marginBottom: 30 },
  statsCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 30,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 2,
  },
  statsTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 16 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 28, fontWeight: 'bold', color: '#dc267f' },
  statLabel: { fontSize: 14, color: '#666', marginTop: 4 },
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
  emptyState: { alignItems: 'center', paddingVertical: 24, backgroundColor: '#fff', borderRadius: 12 },
  emptyText: { fontSize: 14, color: '#aaa', marginTop: 8 },
  emptyLink: { fontSize: 14, color: '#dc267f', fontWeight: '600', marginTop: 8 },
  notLoggedIn: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  notLoggedInTitle: { fontSize: 32, fontWeight: 'bold', color: '#333', marginTop: 20, marginBottom: 16 },
  notLoggedInText: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30, paddingHorizontal: 20, lineHeight: 24 },
  loginButton: { backgroundColor: '#dc267f', paddingHorizontal: 32, paddingVertical: 16, borderRadius: 12, marginBottom: 16, width: '80%', alignItems: 'center' },
  loginButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  registerButton: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#dc267f', paddingHorizontal: 32, paddingVertical: 16, borderRadius: 12, width: '80%', alignItems: 'center' },
  registerButtonText: { color: '#dc267f', fontSize: 18, fontWeight: 'bold' },
});
