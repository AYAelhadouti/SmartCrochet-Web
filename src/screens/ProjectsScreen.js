import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, FlatList, Alert, Animated, TextInput, Pressable,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useProjects } from '../contexts/ProjectContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { useResponsive } from '../web/useResponsive';
import { colors, radius } from '../web/theme';
import { Button, Card, Grid, PageHeader } from '../web/ui';
import ProjectCard from '../web/ProjectCard';

const ProjectItem = ({ item, onPress, onDelete, t }) => {
  const navigation = useNavigation();
  const swipeableRef = useRef(null);
  const [isSwiped, setIsSwiped] = useState(false);

  const renderRightActions = (progress, dragX) => {
    const scale = dragX.interpolate({ inputRange: [-100, 0], outputRange: [1, 0], extrapolate: 'clamp' });
    return (
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => {
          swipeableRef.current?.close();
          Alert.alert(t('projects_delete_title'), `${t('projects_delete_msg')} "${item.name}" ?`, [
            { text: t('projects_delete_cancel'), style: 'cancel' },
            { text: t('projects_delete_confirm'), style: 'destructive', onPress: () => onDelete(item.id) },
          ]);
        }}
      >
        <Animated.View style={{ transform: [{ scale }] }}>
          <MaterialCommunityIcons name="trash-can" size={24} color="#FFF" />
        </Animated.View>
      </TouchableOpacity>
    );
  };

  const CardContent = () => (
    <>
      <View style={styles.projectHeader}>
        <MaterialCommunityIcons name="folder" size={24} color="#dc267f" />
        <Text style={styles.projectName} numberOfLines={1}>{item.name}</Text>
        <View style={[styles.statusBadge, { backgroundColor: item.status === 'active' ? '#4CAF50' : '#FF9800' }]}>
          <Text style={styles.statusText}>{item.status === 'active' ? t('projects_status_active') : t('projects_status_done')}</Text>
        </View>
      </View>
      {item.description && <Text style={styles.projectDescription} numberOfLines={2}>{item.description}</Text>}
      <View style={styles.projectStats}>
        <View style={styles.statItem}><MaterialCommunityIcons name="needle" size={16} color="#666" /><Text style={styles.statText}>{item.stitches || 0} {t('counter_stitches').toLowerCase()}</Text></View>
        <View style={styles.statItem}><MaterialCommunityIcons name="format-line-spacing" size={16} color="#666" /><Text style={styles.statText}>{item.rows || 0} {t('counter_rows').toLowerCase()}</Text></View>
        <View style={styles.statItem}><MaterialCommunityIcons name="calendar" size={16} color="#666" /><Text style={styles.statText}>{(item.created_at || item.createdAt) ? new Date(item.created_at || item.createdAt).toLocaleDateString('fr-FR') : 'N/A'}</Text></View>
      </View>
    </>
  );

  try {
    return (
      <Swipeable ref={swipeableRef} renderRightActions={renderRightActions} rightThreshold={40} onSwipeableWillOpen={() => setIsSwiped(true)} onSwipeableWillClose={() => setIsSwiped(false)}>
        <View style={styles.projectCard}>
          <TouchableOpacity onPress={onPress} style={styles.projectTouchable}
            onLongPress={() => Alert.alert(t('projects_options'), `${t('projects_options_msg')} "${item.name}" ?`, [
              { text: t('projects_delete_cancel'), style: 'cancel' },
              { text: t('projects_delete_confirm'), style: 'destructive', onPress: () => onDelete(item.id) },
              { text: t('projects_edit'), onPress: () => navigation.navigate('EditProject', { projectId: item.id }) },
            ])}
          >
            <CardContent />
          </TouchableOpacity>
        </View>
      </Swipeable>
    );
  } catch {
    return (
      <View style={styles.projectCard}>
        <TouchableOpacity onPress={onPress} style={styles.projectTouchable}><CardContent /></TouchableOpacity>
        <TouchableOpacity style={styles.deleteButtonSmall} onPress={() => Alert.alert(t('projects_delete_title'), `${t('projects_delete_msg')} "${item.name}" ?`, [
          { text: t('projects_delete_cancel'), style: 'cancel' },
          { text: t('projects_delete_confirm'), style: 'destructive', onPress: () => onDelete(item.id) },
        ])}>
          <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FF6B6B" />
        </TouchableOpacity>
      </View>
    );
  }
};

export default function ProjectsScreen() {
  const navigation = useNavigation();
  const { projects, isLoading, deleteProject } = useProjects();
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const handleDeleteProject = async (projectId) => {
    try {
      const result = await deleteProject(projectId);
      if (result.success) Alert.alert('✓', 'Project deleted successfully!');
      else Alert.alert('Error', result.message || 'Unable to delete the project');
    } catch { Alert.alert('Error', 'An error occurred during deletion'); }
  };

  const renderProjectItem = ({ item }) => (
    <ProjectItem
      item={item}
      t={t}
      onPress={() => navigation.navigate('ProjectDetail', { projectId: item.id, projectName: item.name, description: item.description, status: item.status })}
      onDelete={handleDeleteProject}
    />
  );

  if (isDesktop) {
    const q = query.trim().toLowerCase();
    const filtered = projects.filter((p) => {
      const isDone = p.status === 'completed' || p.status === 'done';
      if (statusFilter === 'active' && isDone) return false;
      if (statusFilter === 'done' && !isDone) return false;
      if (!q) return true;
      return `${p.name || ''} ${p.description || ''}`.toLowerCase().includes(q);
    });
    const counts = {
      all: projects.length,
      active: projects.filter((p) => !(p.status === 'completed' || p.status === 'done')).length,
      done: projects.filter((p) => p.status === 'completed' || p.status === 'done').length,
    };
    const confirmDelete = (item) => Alert.alert(
      t('projects_delete_title'),
      `${t('projects_delete_msg')} "${item.name}" ?`,
      [
        { text: t('projects_delete_cancel'), style: 'cancel' },
        { text: t('projects_delete_confirm'), style: 'destructive', onPress: () => handleDeleteProject(item.id) },
      ],
    );

    return (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.desktopPage}>
        <PageHeader
          title={t('projects_title')}
          subtitle={`${projects.length} ${t('home_stats_projects').toLowerCase()}`}
          right={<Button label={t('projects_new')} icon="plus" onPress={() => navigation.navigate('CreateProject')} />}
        />

        {projects.length > 0 && (
          <View style={styles.toolbar}>
            <View style={styles.search}>
              <MaterialCommunityIcons name="magnify" size={20} color={colors.textFaint} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder={t('web_search_projects')}
                placeholderTextColor={colors.textFaint}
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Clear search">
                  <MaterialCommunityIcons name="close-circle" size={18} color={colors.textFaint} />
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.segment}>
              {[
                { key: 'all', label: t('web_filter_all') },
                { key: 'active', label: t('projects_status_active') },
                { key: 'done', label: t('projects_status_done') },
              ].map((f) => {
                const on = statusFilter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setStatusFilter(f.key)}
                    style={({ hovered }) => [styles.segmentBtn, on && styles.segmentBtnOn, hovered && !on && styles.segmentBtnHover]}
                  >
                    <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{f.label}</Text>
                    <View style={[styles.segmentCount, on && styles.segmentCountOn]}>
                      <Text style={[styles.segmentCountText, on && styles.segmentCountTextOn]}>{counts[f.key]}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {isLoading ? (
          <Card><Text style={styles.loadingText}>{t('projects_loading')}</Text></Card>
        ) : projects.length === 0 ? (
          <Card style={styles.desktopEmpty}>
            <View style={styles.desktopEmptyIcon}>
              <MaterialCommunityIcons name="folder-open-outline" size={34} color={colors.primary} />
            </View>
            <Text style={styles.desktopEmptyTitle}>{t('projects_no_projects')}</Text>
            <Text style={styles.desktopEmptyText}>{t('projects_create_first')}</Text>
            <Button label={t('projects_new')} icon="plus" onPress={() => navigation.navigate('CreateProject')} style={{ marginTop: 18 }} />
          </Card>
        ) : filtered.length === 0 ? (
          <Card style={styles.desktopEmpty}>
            <MaterialCommunityIcons name="text-search" size={36} color={colors.textFaint} />
            <Text style={[styles.desktopEmptyText, { marginTop: 10 }]}>{t('web_no_results')}</Text>
          </Card>
        ) : (
          <Grid
            data={filtered}
            keyExtractor={(p) => String(p.id)}
            renderItem={(item) => (
              <ProjectCard
                project={item}
                onOpen={() => navigation.navigate('ProjectDetail', { projectId: item.id, projectName: item.name, description: item.description, status: item.status })}
                onEdit={() => navigation.navigate('EditProject', { projectId: item.id })}
                onDelete={() => confirmDelete(item)}
              />
            )}
          />
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('projects_title')}</Text>
        <View style={styles.headerRight}>
          <LanguageToggle style={{ marginRight: 8 }} />
          <TouchableOpacity style={styles.addButton} onPress={() => navigation.navigate('CreateProject')}>
            <MaterialCommunityIcons name="plus" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('projects_title')} ({projects.length})</Text>
            <TouchableOpacity style={styles.filterButton} onPress={() => alert('Filter')}>
              <MaterialCommunityIcons name="filter" size={20} color="#dc267f" />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <MaterialCommunityIcons name="loading" size={40} color="#dc267f" />
              <Text style={styles.loadingText}>{t('projects_loading')}</Text>
            </View>
          ) : projects.length === 0 ? (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="folder-open" size={80} color="#ddd" />
              <Text style={styles.emptyTitle}>{t('projects_no_projects')}</Text>
              <Text style={styles.emptyText}>{t('projects_create_first')}</Text>
              <TouchableOpacity style={styles.createButton} onPress={() => navigation.navigate('CreateProject')}>
                <MaterialCommunityIcons name="plus" size={20} color="#fff" />
                <Text style={styles.createButtonText}>{t('projects_new')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={projects}
              renderItem={renderProjectItem}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              contentContainerStyle={styles.listContainer}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>

        {projects.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Global Statistics</Text>
            <View style={styles.statsCard}>
              <View style={styles.statRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{projects.reduce((total, p) => total + (p.stitches || 0), 0)}</Text>
                  <Text style={styles.statLabel}>Total {t('counter_stitches').toLowerCase()}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{projects.reduce((total, p) => total + (p.rows || 0), 0)}</Text>
                  <Text style={styles.statLabel}>Total {t('counter_rows').toLowerCase()}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{projects.filter(p => p.status === 'active').length}</Text>
                  <Text style={styles.statLabel}>{t('home_stats_active')}</Text>
                </View>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <TouchableOpacity style={styles.floatingButton} onPress={() => navigation.navigate('CreateProject')}>
        <MaterialCommunityIcons name="plus" size={28} color="#FFF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  desktopPage: { paddingHorizontal: 40, paddingTop: 36, paddingBottom: 48 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 22 },
  search: {
    flex: 1, maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 10, height: 42,
    paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
  },
  searchInput: { flex: 1, height: 40, fontSize: 15, color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 3 },
  segmentBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 14, borderRadius: 9 },
  segmentBtnOn: { backgroundColor: colors.primarySoft },
  segmentBtnHover: { backgroundColor: colors.surfaceAlt },
  segmentText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segmentTextOn: { color: colors.primary },
  segmentCount: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  segmentCountOn: { backgroundColor: colors.primary },
  segmentCountText: { fontSize: 11.5, fontWeight: '700', color: colors.textMuted },
  segmentCountTextOn: { color: '#fff' },
  desktopEmpty: { alignItems: 'center', paddingVertical: 48 },
  desktopEmptyIcon: { width: 68, height: 68, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  desktopEmptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  desktopEmptyText: { fontSize: 14, color: colors.textMuted, marginTop: 6, textAlign: 'center' },

  container: { flex: 1, backgroundColor: '#F5F5F5' },
  scrollContent: { padding: 16, paddingBottom: 80 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#EEE' },
  backButton: { padding: 8 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', flex: 1, marginLeft: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  addButton: { backgroundColor: '#dc267f', width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  filterButton: { padding: 8 },
  loadingContainer: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  loadingText: { marginTop: 12, fontSize: 16, color: '#666' },
  emptyContainer: { backgroundColor: '#FFF', borderRadius: 12, padding: 40, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  emptyTitle: { fontSize: 24, fontWeight: 'bold', color: '#999', marginTop: 20, marginBottom: 12 },
  emptyText: { fontSize: 16, color: '#AAA', textAlign: 'center', marginBottom: 30, lineHeight: 24 },
  createButton: { backgroundColor: '#dc267f', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, gap: 8 },
  createButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  listContainer: { paddingBottom: 8 },
  projectCard: { backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, position: 'relative' },
  projectTouchable: { flex: 1 },
  projectHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  projectName: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#333', marginLeft: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  projectDescription: { fontSize: 14, color: '#666', lineHeight: 20, marginBottom: 12 },
  projectStats: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#F0F0F0', paddingTop: 12 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statText: { fontSize: 12, color: '#666' },
  deleteButton: { backgroundColor: '#FF6B6B', justifyContent: 'center', alignItems: 'center', width: 80, height: '100%', borderRadius: 12, marginLeft: 8 },
  deleteButtonSmall: { position: 'absolute', top: 16, right: 16, padding: 8 },
  statsCard: { backgroundColor: '#FFF', borderRadius: 12, padding: 20, elevation: 2 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statBox: { alignItems: 'center', flex: 1 },
  statNumber: { fontSize: 24, fontWeight: 'bold', color: '#dc267f', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#666', textAlign: 'center' },
  floatingButton: { position: 'absolute', right: 20, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: '#dc267f', justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
});
