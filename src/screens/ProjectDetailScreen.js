import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useProjects } from '../contexts/ProjectContext';
import PatternSection from '../components/PatternSection';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import { useResponsive } from '../web/useResponsive';
import { Button, PageHeader } from '../web/ui';

export default function ProjectDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { getProjectById, updateProject, getSubprojects, deleteSubproject } = useProjects();

  const [project, setProject] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [subprojects, setSubprojects] = useState([]);
  const [subprojectsLoading, setSubprojectsLoading] = useState(false);

  const [patternRows, setPatternRows] = useState([]);

  const projectId = route.params?.project?.id || route.params?.projectId;
  const { isDesktop } = useResponsive();

  const loadProject = async () => {
    setIsLoading(true);
    try {
      if (!projectId) { Alert.alert('Error', 'Project ID missing'); navigation.goBack(); return; }
      const found = await getProjectById(projectId);
      if (found) {
        setProject(found);
        try { setPatternRows(JSON.parse(found.pattern_rows || '[]')); }
        catch { setPatternRows([]); }
      } else {
        Alert.alert('Error', 'Project not found'); navigation.goBack();
      }
    } catch (e) {
      Alert.alert('Error', 'Unable to load project');
    } finally {
      setIsLoading(false);
    }
  };

  const loadSubprojects = async () => {
    if (!projectId) return;
    setSubprojectsLoading(true);
    try {
      const result = await getSubprojects(projectId);
      if (result.success) setSubprojects(result.subprojects || []);
    } catch (e) { console.error(e); }
    finally { setSubprojectsLoading(false); }
  };

  useEffect(() => { loadProject(); }, [projectId]);
  useFocusEffect(useCallback(() => { loadProject(); loadSubprojects(); }, [projectId]));

  const handleSavePatternRows = async (rows) => {
    setPatternRows(rows);
    if (project) {
      await updateProject(project.id, { patternRows: JSON.stringify(rows) });
    }
  };

  const handleDeleteSubproject = (sub) => {
    Alert.alert('Delete Part', `Delete "${sub.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          const result = await deleteSubproject(sub.id);
          if (result.success) setSubprojects(prev => prev.filter(s => s.id !== sub.id));
          else Alert.alert('Error', result.message || 'Could not delete.');
        }
      }
    ]);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#dc267f" />
          <Text style={styles.loadingText}>Loading project...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!project) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <MaterialCommunityIcons name="alert-circle" size={60} color="#FF9800" />
          <Text style={styles.errorText}>Project not found</Text>
          <TouchableOpacity style={styles.backButtonLarge} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const targetStitches = project.target_stitches || 0;
  const progressPercentage = targetStitches > 0
    ? Math.min(100, Math.round(((project.stitches || 0) / targetStitches) * 100)) : 0;

  return (
    <SafeAreaView style={[styles.container, isDesktop && { backgroundColor: 'transparent' }]}>

      {isDesktop ? (
        <View style={styles.desktopHeader}>
          <PageHeader
            title={project.name || 'Project name'}
            subtitle={project.description || null}
            onBack={() => navigation.goBack()}
            style={{ marginBottom: 0 }}
            right={(
              <>
                <Button
                  variant="secondary"
                  icon="pencil-outline"
                  label="Edit"
                  onPress={() => navigation.navigate('EditProject', { projectId: project.id, projectData: project })}
                />
                <Button
                  icon="play-circle"
                  label="Start Session"
                  onPress={() => navigation.navigate('Counter', {
                    type: 'project', id: project.id, name: project.name,
                    stitches: project.stitches || 0, rows: project.rows || 0,
                  })}
                />
              </>
            )}
          />
        </View>
      ) : (
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{project.name || 'Project name'}</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.iconButton}
            onPress={() => navigation.navigate('EditProject', { projectId: project.id, projectData: project })}>
            <MaterialCommunityIcons name="pencil" size={22} color="#dc267f" />
          </TouchableOpacity>
        </View>
      </View>
      )}

      <ScrollView style={[styles.content, isDesktop && styles.contentDesktop]} contentContainerStyle={{ paddingBottom: 40 }}>

        {isDesktop ? (
          <View style={styles.desktopRow}>
            <View style={styles.desktopMain}>
              <PatternSection
                patternRows={patternRows}
                onSaveRows={handleSavePatternRows}
              />

              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>
                    Parts{subprojects.length > 0 ? ` (${subprojects.length})` : ''}
                  </Text>
                  <TouchableOpacity
                    style={styles.addPartButton}
                    onPress={() => navigation.navigate('CreateSubproject', { projectId: project.id, projectName: project.name })}>
                    <MaterialCommunityIcons name="plus" size={16} color="#fff" />
                    <Text style={styles.addPartButtonText}>Add Part</Text>
                  </TouchableOpacity>
                </View>

                {subprojectsLoading ? (
                  <ActivityIndicator color="#dc267f" style={{ marginVertical: 16 }} />
                ) : subprojects.length === 0 ? (
                  <View style={styles.emptySubprojects}>
                    <MaterialCommunityIcons name="puzzle-outline" size={40} color="#ccc" />
                    <Text style={styles.emptySubprojectsText}>No parts yet</Text>
                    <Text style={styles.emptySubprojectsHint}>Break your project into parts, e.g. Arms, Head, Body...</Text>
                  </View>
                ) : (
                  subprojects.map(sub => {
                    const subProgress = sub.target_stitches > 0
                      ? Math.min(100, Math.round((sub.stitches / sub.target_stitches) * 100)) : null;
                    return (
                      <TouchableOpacity
                        key={sub.id} style={styles.subprojectCard}
                        onPress={() => navigation.navigate('SubprojectDetail', { subprojectId: sub.id })}>
                        <View style={styles.subprojectCardLeft}>
                          <MaterialCommunityIcons name="puzzle" size={22} color="#dc267f" />
                          <View style={styles.subprojectInfo}>
                            <Text style={styles.subprojectName}>{sub.name}</Text>
                            <Text style={styles.subprojectStats}>
                              {sub.stitches} stitches · {sub.rows} rows{subProgress !== null ? ` · ${subProgress}%` : ''}
                            </Text>
                            {subProgress !== null && (
                              <View style={styles.miniProgressBg}>
                                <View style={[styles.miniProgressFill, { width: `${subProgress}%` }]} />
                              </View>
                            )}
                          </View>
                        </View>
                        <View style={styles.subprojectCardRight}>
                          <TouchableOpacity
                            style={styles.deleteSubBtn}
                            onPress={() => handleDeleteSubproject(sub)}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <MaterialCommunityIcons name="trash-can-outline" size={18} color="#e15554" />
                          </TouchableOpacity>
                          <MaterialCommunityIcons name="chevron-right" size={22} color="#ccc" />
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>

            </View>
            <View style={styles.desktopSide}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={[styles.statusBadge, { backgroundColor: project.status === 'active' ? '#4CAF50' : '#FF9800' }]}>
                    <Text style={styles.statusText}>{project.status === 'active' ? 'Active' : 'Completed'}</Text>
                  </View>
                  <Text style={styles.projectId}>ID: {project.id || 'N/A'}</Text>
                </View>
                <Text style={styles.projectName}>{project.name || 'Project name'}</Text>
                {project.description ? (
                  <View style={styles.descriptionSection}>
                    <Text style={styles.cardSectionTitle}>Description</Text>
                    <Text style={styles.description}>{project.description}</Text>
                  </View>
                ) : null}
                <View style={styles.detailsGrid}>
                  <View style={styles.detailItem}>
                    <MaterialCommunityIcons name="calendar" size={20} color="#666" />
                    <Text style={styles.detailLabel}>Created</Text>
                    <Text style={styles.detailValue}>
                      {project.created_at ? new Date(project.created_at).toLocaleDateString('fr-FR') : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.detailItem}>
                    <MaterialCommunityIcons name="progress-clock" size={20} color="#666" />
                    <Text style={styles.detailLabel}>Progress</Text>
                    <Text style={styles.detailValue}>{progressPercentage}%</Text>
                  </View>
                </View>
                <View style={styles.projectStatsSection}>
                  <Text style={styles.cardSectionTitle}>Statistics</Text>
                  <View style={styles.statsRow}>
                    <View style={styles.statBox}>
                      <Text style={styles.statNumber}>{project.stitches || 0}</Text>
                      <Text style={styles.statLabel}>Stitches</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statNumber}>{project.rows || 0}</Text>
                      <Text style={styles.statLabel}>Rows</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statNumber}>{project.target_stitches || '∞'}</Text>
                      <Text style={styles.statLabel}>Target</Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Notes</Text>
                </View>
                <View style={styles.notesCard}>
                  {project.notes
                    ? <Text style={styles.notesText}>{project.notes}</Text>
                    : <>
                        <Text style={styles.noDataText}>No notes yet</Text>
                        <Text style={styles.hintText}>Add important notes about your project</Text>
                      </>
                  }
                </View>
              </View>

            </View>
          </View>
        ) : (
          <>
            <TouchableOpacity
              style={styles.startSessionButton}
              onPress={() => navigation.navigate('Counter', {
                type: 'project',
                id: project.id,
                name: project.name,
                stitches: project.stitches || 0,
                rows: project.rows || 0,
              })}
            >
              <MaterialCommunityIcons name="play-circle" size={26} color="#fff" />
              <Text style={styles.startSessionText}>Start Session</Text>
            </TouchableOpacity>

            <PatternSection
              patternRows={patternRows}
              onSaveRows={handleSavePatternRows}
            />

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  Parts{subprojects.length > 0 ? ` (${subprojects.length})` : ''}
                </Text>
                <TouchableOpacity
                  style={styles.addPartButton}
                  onPress={() => navigation.navigate('CreateSubproject', { projectId: project.id, projectName: project.name })}>
                  <MaterialCommunityIcons name="plus" size={16} color="#fff" />
                  <Text style={styles.addPartButtonText}>Add Part</Text>
                </TouchableOpacity>
              </View>

              {subprojectsLoading ? (
                <ActivityIndicator color="#dc267f" style={{ marginVertical: 16 }} />
              ) : subprojects.length === 0 ? (
                <View style={styles.emptySubprojects}>
                  <MaterialCommunityIcons name="puzzle-outline" size={40} color="#ccc" />
                  <Text style={styles.emptySubprojectsText}>No parts yet</Text>
                  <Text style={styles.emptySubprojectsHint}>Break your project into parts, e.g. Arms, Head, Body...</Text>
                </View>
              ) : (
                subprojects.map(sub => {
                  const subProgress = sub.target_stitches > 0
                    ? Math.min(100, Math.round((sub.stitches / sub.target_stitches) * 100)) : null;
                  return (
                    <TouchableOpacity
                      key={sub.id} style={styles.subprojectCard}
                      onPress={() => navigation.navigate('SubprojectDetail', { subprojectId: sub.id })}>
                      <View style={styles.subprojectCardLeft}>
                        <MaterialCommunityIcons name="puzzle" size={22} color="#dc267f" />
                        <View style={styles.subprojectInfo}>
                          <Text style={styles.subprojectName}>{sub.name}</Text>
                          <Text style={styles.subprojectStats}>
                            {sub.stitches} stitches · {sub.rows} rows{subProgress !== null ? ` · ${subProgress}%` : ''}
                          </Text>
                          {subProgress !== null && (
                            <View style={styles.miniProgressBg}>
                              <View style={[styles.miniProgressFill, { width: `${subProgress}%` }]} />
                            </View>
                          )}
                        </View>
                      </View>
                      <View style={styles.subprojectCardRight}>
                        <TouchableOpacity
                          style={styles.deleteSubBtn}
                          onPress={() => handleDeleteSubproject(sub)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                          <MaterialCommunityIcons name="trash-can-outline" size={18} color="#e15554" />
                        </TouchableOpacity>
                        <MaterialCommunityIcons name="chevron-right" size={22} color="#ccc" />
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={[styles.statusBadge, { backgroundColor: project.status === 'active' ? '#4CAF50' : '#FF9800' }]}>
                  <Text style={styles.statusText}>{project.status === 'active' ? 'Active' : 'Completed'}</Text>
                </View>
                <Text style={styles.projectId}>ID: {project.id || 'N/A'}</Text>
              </View>
              <Text style={styles.projectName}>{project.name || 'Project name'}</Text>
              {project.description ? (
                <View style={styles.descriptionSection}>
                  <Text style={styles.cardSectionTitle}>Description</Text>
                  <Text style={styles.description}>{project.description}</Text>
                </View>
              ) : null}
              <View style={styles.detailsGrid}>
                <View style={styles.detailItem}>
                  <MaterialCommunityIcons name="calendar" size={20} color="#666" />
                  <Text style={styles.detailLabel}>Created</Text>
                  <Text style={styles.detailValue}>
                    {project.created_at ? new Date(project.created_at).toLocaleDateString('fr-FR') : 'N/A'}
                  </Text>
                </View>
                <View style={styles.detailItem}>
                  <MaterialCommunityIcons name="progress-clock" size={20} color="#666" />
                  <Text style={styles.detailLabel}>Progress</Text>
                  <Text style={styles.detailValue}>{progressPercentage}%</Text>
                </View>
              </View>
              <View style={styles.projectStatsSection}>
                <Text style={styles.cardSectionTitle}>Statistics</Text>
                <View style={styles.statsRow}>
                  <View style={styles.statBox}>
                    <Text style={styles.statNumber}>{project.stitches || 0}</Text>
                    <Text style={styles.statLabel}>Stitches</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNumber}>{project.rows || 0}</Text>
                    <Text style={styles.statLabel}>Rows</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNumber}>{project.target_stitches || '∞'}</Text>
                    <Text style={styles.statLabel}>Target</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Notes</Text>
              </View>
              <View style={styles.notesCard}>
                {project.notes
                  ? <Text style={styles.notesText}>{project.notes}</Text>
                  : <>
                      <Text style={styles.noDataText}>No notes yet</Text>
                      <Text style={styles.hintText}>Add important notes about your project</Text>
                    </>
                }
              </View>
            </View>

          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  desktopHeader: { paddingHorizontal: 40, paddingTop: 32, paddingBottom: 20 },
  contentDesktop: { paddingHorizontal: 40, paddingTop: 4 },
  desktopRow: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  desktopMain: { flex: 1.6, minWidth: 0 },
  desktopSide: { flex: 1, minWidth: 300 },

  container: { flex: 1, backgroundColor: '#F5F5F5' },
  startSessionButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#dc267f', borderRadius: 14, paddingVertical: 14,
    marginBottom: 20, gap: 10,
    shadowColor: '#dc267f', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  startSessionText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 16, fontSize: 16, color: '#666' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errorText: { fontSize: 20, color: '#FF9800', marginTop: 16, marginBottom: 24 },
  backButtonLarge: { backgroundColor: '#dc267f', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  backButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#EEE', elevation: 2,
  },
  backButton: { padding: 8 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#333', textAlign: 'center', marginHorizontal: 8 },
  headerRight: { width: 48, alignItems: 'flex-end', justifyContent: 'center' },
  iconButton: { padding: 8 },
  content: { flex: 1, padding: 16 },
  counterSection: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 2,
  },
  stitchCounterSection: { marginTop: 0 },
  counterTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 20, textAlign: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  bottomRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 0, marginBottom: 20, paddingHorizontal: 16,
  },
  controlButton: {
    alignItems: 'center', justifyContent: 'center', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 8, width: '30%', minHeight: 100,
  },
  addButton: { backgroundColor: '#27A37E' },
  removeButton: { backgroundColor: '#e15554' },
  addStitchButton: { backgroundColor: '#27A37E' },
  removeStitchButton: { backgroundColor: '#e15554' },
  pauseButton: { backgroundColor: '#5DA9E9' },
  pauseButtonActive: { backgroundColor: '#27A37E' },
  resetAllButton: { backgroundColor: '#FDCA40' },
  disabledButton: { backgroundColor: '#e0e0e0' },
  pausedButton: { backgroundColor: '#e0e0e0' },
  totalContainer: { alignItems: 'center', justifyContent: 'center', width: '35%', paddingVertical: 10 },
  totalLabel: { fontSize: 12, color: '#666', fontWeight: '600', textTransform: 'uppercase', textAlign: 'center' },
  totalNumber: { fontSize: 48, fontWeight: 'bold', color: '#dc267f', marginVertical: 5 },
  pausedNumber: { color: '#ccc' },
  editHint: { fontSize: 10, color: '#999', fontStyle: 'italic', marginTop: 5 },
  editContainer: { alignItems: 'center', justifyContent: 'center', marginVertical: 5 },
  editInput: {
    fontSize: 40, fontWeight: 'bold', color: '#dc267f',
    borderWidth: 2, borderColor: '#dc267f', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5, textAlign: 'center', minWidth: 100, backgroundColor: '#fff',
  },
  editButtons: { flexDirection: 'row', marginTop: 8, gap: 10 },
  saveButton: { backgroundColor: '#27A37E', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  cancelButton: { backgroundColor: '#F44336', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  cancelButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center', marginTop: 6 },
  pausedButtonText: { color: '#aaa' },
  disabledText: { color: '#aaa' },
  pauseIndicatorContainer: { width: '35%', alignItems: 'center', justifyContent: 'center' },
  pausedIndicator: { paddingHorizontal: 15, paddingVertical: 6, backgroundColor: '#FF9800', borderRadius: 15 },
  pausedText: { color: '#fff', fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  counterInfo: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 20, elevation: 2, alignItems: 'center',
  },
  infoText: { fontSize: 14, color: '#666', marginBottom: 5 },
  infoTextSmall: { fontSize: 12, color: '#999', marginTop: 10, fontStyle: 'italic' },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#333' },
  addPartButton: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#dc267f', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  addPartButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  emptySubprojects: { backgroundColor: '#FFF', borderRadius: 12, padding: 28, alignItems: 'center', elevation: 1 },
  emptySubprojectsText: { fontSize: 15, color: '#999', marginTop: 10, fontWeight: '600' },
  emptySubprojectsHint: { fontSize: 12, color: '#ccc', marginTop: 6, textAlign: 'center' },
  subprojectCard: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', elevation: 2,
  },
  subprojectCardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  subprojectInfo: { marginLeft: 12, flex: 1 },
  subprojectName: { fontSize: 15, fontWeight: '600', color: '#333' },
  subprojectStats: { fontSize: 12, color: '#888', marginTop: 2 },
  miniProgressBg: { height: 4, backgroundColor: '#F0F0F0', borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  miniProgressFill: { height: 4, backgroundColor: '#dc267f', borderRadius: 2 },
  subprojectCardRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deleteSubBtn: { padding: 4 },
  card: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 20, marginBottom: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  statusText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  projectId: { fontSize: 12, color: '#666' },
  projectName: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 16 },
  descriptionSection: { marginBottom: 20, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  cardSectionTitle: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 12 },
  description: { fontSize: 14, color: '#666', lineHeight: 20 },
  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 },
  detailItem: { width: '48%', backgroundColor: '#F8F9FA', borderRadius: 8, padding: 12, marginBottom: 12, alignItems: 'center' },
  detailLabel: { fontSize: 12, color: '#666', marginTop: 6, marginBottom: 4 },
  detailValue: { fontSize: 14, fontWeight: '600', color: '#333' },
  projectStatsSection: { paddingTop: 20, borderTopWidth: 1, borderTopColor: '#F0F0F0' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  statBox: { alignItems: 'center' },
  statNumber: { fontSize: 28, fontWeight: 'bold', color: '#dc267f' },
  statLabel: { fontSize: 14, color: '#666', marginTop: 4 },
  notesCard: {
    backgroundColor: '#FFF', borderRadius: 8, padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  notesText: { fontSize: 14, color: '#333', lineHeight: 20 },
  noDataText: { fontSize: 16, color: '#999', marginBottom: 8, textAlign: 'center' },
  hintText: { fontSize: 12, color: '#CCC', textAlign: 'center' },
});