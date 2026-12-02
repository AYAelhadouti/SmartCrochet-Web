// src/components/PatternSection.js
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  Alert, Linking,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

function RowCard({ row, isActive, onPress, onDelete, onEdit }) {
  return (
    <View style={rowS.wrapper}>
      <TouchableOpacity
        style={[rowS.card, isActive && rowS.cardActive]}
        onPress={onPress}
        activeOpacity={0.8}
      >
        <View style={[rowS.badge, isActive && rowS.badgeActive]}>
          <Text style={[rowS.badgeText, isActive && rowS.badgeTextActive]}>R{row.rowNumber}</Text>
        </View>
        <View style={rowS.body}>
          <Text style={[rowS.badgeText, isActive && rowS.badgeTextActive, rowS.rawText]}>{row.content}</Text>
        </View>
      </TouchableOpacity>

      {isActive && (
        <View style={rowS.actions}>
          <TouchableOpacity style={rowS.editBtn} onPress={onEdit}>
            <MaterialCommunityIcons name="pencil-outline" size={13} color="#4F46E5" />
            <Text style={rowS.editText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={rowS.deleteBtn} onPress={onDelete}>
            <MaterialCommunityIcons name="trash-can-outline" size={13} color="#e15554" />
            <Text style={rowS.deleteText}>Remove</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const rowS = StyleSheet.create({
  wrapper: { marginBottom: 8 },
  card: { backgroundColor: '#FAFAFA', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden', flexDirection: 'row', alignItems: 'stretch' },
  cardActive: { borderColor: '#dc267f', backgroundColor: '#FFF0F6' },
  badge: { width: 44, minHeight: 44, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#E5E7EB', paddingVertical: 10 },
  badgeActive: { backgroundColor: '#dc267f', borderRightColor: '#dc267f' },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#6B7280', letterSpacing: 0.5 },
  badgeTextActive: { color: '#fff' },
  body: { flex: 1, paddingHorizontal: 10, paddingVertical: 10, justifyContent: 'center' },
  rawText: { lineHeight: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#EEF2FF', borderRadius: 6, borderWidth: 1, borderColor: '#C7D2FE' },
  editText: { fontSize: 12, color: '#4F46E5', fontWeight: '600' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#FEF2F2', borderRadius: 6, borderWidth: 1, borderColor: '#FECACA' },
  deleteText: { fontSize: 12, color: '#e15554', fontWeight: '600' },
});

// ─── Row Editor (Add or Edit) ─────────────────────────────────────────────────

function RowEditor({ existingRow, nextRowNumber = 1, onSave, onClose }) {
  const isEditing = !!existingRow;
  const rowNum = isEditing ? String(existingRow.rowNumber) : String(nextRowNumber);
  const [rowText, setRowText] = useState(isEditing ? existingRow.content : '');

  const handleSave = () => {
    const text = rowText.trim();
    if (!text) {
      Alert.alert('Required', 'Please enter the pattern text.');
      return;
    }
    onSave({
      id: isEditing ? existingRow.id : `row-${Date.now()}`,
      rowNumber: Number(rowNum),
      content: text,
    });
  };

  return (
    <View style={editorS.container}>
      <Text style={editorS.title}>{isEditing ? `Edit R${existingRow.rowNumber}` : `Row ${rowNum}`}</Text>
      <View style={editorS.row}>
        <View style={editorS.rowTextField}>
          <TextInput
            style={[editorS.input, editorS.multiInput]}
            value={rowText}
            onChangeText={setRowText}
            placeholder="e.g. (INC, 1SC) x 6 (18)"
            placeholderTextColor="#aaa"
            multiline
          />
        </View>
      </View>
      <View style={editorS.actions}>
        <TouchableOpacity style={editorS.cancelBtn} onPress={onClose}>
          <Text style={editorS.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={editorS.saveBtn} onPress={handleSave}>
          <MaterialCommunityIcons name={isEditing ? 'content-save' : 'plus'} size={16} color="#fff" />
          <Text style={editorS.saveText}>{isEditing ? 'Save' : 'Add Row'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const editorS = StyleSheet.create({
  container: { backgroundColor: '#FFF', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
  title: { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 10 },
  row: { flexDirection: 'row', gap: 8 },
  rowTextField: { flex: 1 },
  label: { fontSize: 11, fontWeight: '600', color: '#666', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#333', backgroundColor: '#FAFAFA' },
  multiInput: { minHeight: 60, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB' },
  cancelText: { fontSize: 13, color: '#555' },
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#dc267f', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  saveText: { fontSize: 13, fontWeight: '600', color: '#fff' },
});

// ─── URL Input ────────────────────────────────────────────────────────────────

function openPatternLink(url) {
  const trimmed = (url || '').trim();
  if (!trimmed) return;
  const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  Linking.openURL(href).catch(() => {
    Alert.alert('Error', 'Could not open this link.');
  });
}

function PatternLinkForm({ initialUrl, onSave, onClose }) {
  const [url, setUrl] = useState(initialUrl || '');
  return (
    <View style={urlS.container}>
      <Text style={urlS.label}>Pattern link</Text>
      <TextInput
        style={urlS.input}
        value={url}
        onChangeText={setUrl}
        placeholder="https://..."
        placeholderTextColor="#aaa"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Text style={urlS.hint}>Saved here or in Edit project. Tap the link to open it.</Text>
      <View style={urlS.actions}>
        <TouchableOpacity style={urlS.cancelBtn} onPress={onClose}>
          <Text style={urlS.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[urlS.saveBtn, !url.trim() && urlS.saveBtnDisabled]}
          onPress={() => url.trim() && onSave(url.trim())}
          disabled={!url.trim()}
        >
          <Text style={urlS.saveText}>Save link</Text>
        </TouchableOpacity>
        {!!(initialUrl || '').trim() && (
          <TouchableOpacity style={urlS.removeBtn} onPress={() => onSave('')}>
            <Text style={urlS.removeText}>Remove link</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const urlS = StyleSheet.create({
  container: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: '#333', backgroundColor: '#FAFAFA' },
  hint: { fontSize: 11, color: '#888', marginTop: 6, lineHeight: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB' },
  cancelText: { fontSize: 13, color: '#555' },
  saveBtn: { backgroundColor: '#dc267f', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  saveBtnDisabled: { backgroundColor: '#F9A8D4' },
  saveText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  removeBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#e15554' },
  removeText: { fontSize: 13, fontWeight: '600', color: '#e15554' },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF0F6', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, borderWidth: 1, borderColor: '#F9A8D4' },
  urlText: { flex: 1, fontSize: 13, color: '#dc267f', fontWeight: '600' },
});

// ─── Main PatternSection ──────────────────────────────────────────────────────

export default function PatternSection({ patternRows = [], onSaveRows, patternUrl = '', onSavePatternUrl }) {
  const [rows, setRows] = useState(patternRows);
  const [showAddRow, setShowAddRow] = useState(false);
  const [activeRowId, setActiveRowId] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  useEffect(() => { setRows(patternRows); }, [patternRows]);

  const saveRows = (newRows) => {
    setRows(newRows);
    if (onSaveRows) onSaveRows(newRows);
  };

  const handleSaveLink = (url) => {
    if (onSavePatternUrl) onSavePatternUrl(url);
    setShowUrlInput(false);
  };

  const handleAddRow = (row) => {
    const existing = rows.filter(r => r.rowNumber !== row.rowNumber);
    const merged = [...existing, row].sort((a, b) => a.rowNumber - b.rowNumber);
    saveRows(merged);
    setShowAddRow(false);
  };

  const handleSaveEdit = (updatedRow) => {
    const updated = rows.map(r => r.id === updatedRow.id ? updatedRow : r);
    saveRows(updated);
    setEditingRow(null);
    setActiveRowId(null);
  };

  const handleDeleteRow = (rowId, rowNumber) => {
    Alert.alert('Delete Row', `Remove R${rowNumber} from the pattern?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: () => {
          saveRows(rows.filter(r => r.id !== rowId));
          setActiveRowId(null);
        }
      },
    ]);
  };

  return (
    <View style={mainS.container}>
      <View style={mainS.header}>
        <View style={mainS.headerLeft}>
          <MaterialCommunityIcons name="book-open-variant" size={20} color="#dc267f" />
          <Text style={mainS.headerTitle}>Pattern</Text>
          {rows.length > 0 && (
            <View style={mainS.countBadge}>
              <Text style={mainS.countBadgeText}>{rows.length} rows</Text>
            </View>
          )}
        </View>
        <View style={mainS.headerActions}>
          {onSavePatternUrl ? (
            <TouchableOpacity
              style={[mainS.headerBtn, showUrlInput && mainS.headerBtnActive]}
              onPress={() => { setShowUrlInput(v => !v); setShowAddRow(false); setEditingRow(null); }}
            >
              <MaterialCommunityIcons name="link" size={16} color={showUrlInput ? '#fff' : '#dc267f'} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[mainS.headerBtn, showAddRow && mainS.headerBtnActive]}
            onPress={() => { setShowAddRow(v => !v); setShowUrlInput(false); setEditingRow(null); }}
          >
            <MaterialCommunityIcons name="plus" size={16} color={showAddRow ? '#fff' : '#dc267f'} />
          </TouchableOpacity>
        </View>
      </View>

      {!!patternUrl && !showUrlInput && (
        <TouchableOpacity style={urlS.openRow} onPress={() => openPatternLink(patternUrl)}>
          <MaterialCommunityIcons name="open-in-new" size={18} color="#dc267f" />
          <Text style={urlS.urlText}>Written Pattern</Text>
        </TouchableOpacity>
      )}

      {showUrlInput && onSavePatternUrl && (
        <PatternLinkForm
          initialUrl={patternUrl}
          onSave={handleSaveLink}
          onClose={() => setShowUrlInput(false)}
        />
      )}

      {showAddRow && (
        <RowEditor
          nextRowNumber={rows.reduce((max, row) => Math.max(max, Number(row.rowNumber) || 0), 0) + 1}
          onSave={handleAddRow}
          onClose={() => setShowAddRow(false)}
        />
      )}

      {editingRow && (
        <RowEditor
          existingRow={editingRow}
          onSave={handleSaveEdit}
          onClose={() => setEditingRow(null)}
        />
      )}

      {rows.length === 0 && !patternUrl.trim() ? (
        <View style={mainS.empty}>
          <MaterialCommunityIcons name="book-open-outline" size={36} color="#ddd" />
          <Text style={mainS.emptyText}>No pattern rows yet</Text>
          <Text style={mainS.emptyHint}>Add rows manually, or save a pattern link to open later</Text>
        </View>
      ) : (
        <View>
          {rows.map(row => (
            <RowCard
              key={row.id}
              row={row}
              isActive={activeRowId === row.id}
              onPress={() => { setActiveRowId(activeRowId === row.id ? null : row.id); setEditingRow(null); }}
              onEdit={() => { setEditingRow(row); setActiveRowId(null); }}
              onDelete={() => handleDeleteRow(row.id, row.rowNumber)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const mainS = StyleSheet.create({
  container: { backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 20, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#333' },
  countBadge: { backgroundColor: '#FCE7F3', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  countBadgeText: { fontSize: 11, fontWeight: '600', color: '#dc267f' },
  headerActions: { flexDirection: 'row', gap: 6 },
  headerBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: '#dc267f', alignItems: 'center', justifyContent: 'center' },
  headerBtnActive: { backgroundColor: '#dc267f' },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { fontSize: 14, color: '#aaa', marginTop: 8, fontWeight: '600' },
  emptyHint: { fontSize: 12, color: '#ccc', marginTop: 4 },
});