import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

function parsePatternRow(rawLine, index) {
  const line = rawLine.trim();
  const rowMatch = line.match(/^(?:R(?:ow|nd|ound)?\.?\s*)(\d+)\s*[:\-]?\s*/i);
  if (!rowMatch) return null;

  const rowNumber = parseInt(rowMatch[1]);
  const content = line.slice(rowMatch[0].length).trim();
  const groups = [];

  let totalMatch = content.match(/[=(]\s*(\d+)\s*stitches?/i);
  const total = totalMatch ? parseInt(totalMatch[1]) : null;
  const body = totalMatch ? content.slice(0, totalMatch.index).trim() : content;
  const segments = splitRespectingParens(body);

  for (const seg of segments) {
    const s = seg.trim().replace(/^,+|,+$/g, '').trim();
    if (!s) continue;
    const repeatMatch = s.match(/^\((.+)\)\s*[xX×]\s*(\d+)$/);
    if (repeatMatch) {
      const innerSegs = splitRespectingParens(repeatMatch[1]);
      const reps = parseInt(repeatMatch[2]);
      const innerGroups = [];
      for (const inner of innerSegs) {
        const parsed = parseStitchSegment(inner.trim());
        if (parsed) innerGroups.push(parsed);
      }
      if (innerGroups.length > 0) {
        groups.push({ type: 'repeat', stitches: innerGroups, repetitions: reps });
      }
      continue;
    }
    const parsed = parseStitchSegment(s);
    if (parsed) groups.push({ type: 'single', ...parsed });
  }

  return { id: `row-${index}-${rowNumber}`, rowNumber, content, groups, total };
}

function splitRespectingParens(str) {
  const parts = [];
  let depth = 0, current = '';
  for (const ch of str) {
    if (ch === '(') { depth++; current += ch; }
    else if (ch === ')') { depth--; current += ch; }
    else if (ch === ',' && depth === 0) { parts.push(current); current = ''; }
    else { current += ch; }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function parseStitchSegment(seg) {
  const s = seg.trim();
  if (!s) return null;
  if (/magic\s*ring/i.test(s)) return { stitch: 'Magic Ring', count: null, modifier: null };
  if (/^increase$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'increase' };
  if (/^decrease$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'decrease' };
  if (/^sc\s*increase$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'increase' };
  if (/^sc\s*decrease$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'decrease' };
  if (/^inc$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'increase' };
  if (/^dec$/i.test(s)) return { stitch: 'SC', count: 1, modifier: 'decrease' };
  const countFirst = s.match(/^(\d+)\s*([A-Z]{2,4})$/i);
  if (countFirst) return { stitch: countFirst[2].toUpperCase(), count: parseInt(countFirst[1]), modifier: null };
  const stitchFirst = s.match(/^([A-Z]{2,4})\s*(\d+)?$/i);
  if (stitchFirst) return { stitch: stitchFirst[1].toUpperCase(), count: stitchFirst[2] ? parseInt(stitchFirst[2]) : 1, modifier: null };
  return { stitch: s, count: null, modifier: null };
}

function StitchChip({ stitch, count, modifier }) {
  const isIncrease = modifier === 'increase';
  const isDecrease = modifier === 'decrease';
  const isMagic = stitch === 'Magic Ring';
  return (
    <View style={[chipS.chip, isIncrease && chipS.inc, isDecrease && chipS.dec, isMagic && chipS.magic]}>
      {count !== null && (
        <Text style={[chipS.count, isIncrease && chipS.tInc, isDecrease && chipS.tDec, isMagic && chipS.tMagic]}>
          {count}
        </Text>
      )}
      <Text style={[chipS.stitch, isIncrease && chipS.tInc, isDecrease && chipS.tDec, isMagic && chipS.tMagic]}>
        {isMagic ? '✦ Magic Ring' : stitch}
      </Text>
      {isIncrease && <MaterialCommunityIcons name="arrow-up-bold" size={11} color="#27A37E" style={{ marginLeft: 2 }} />}
      {isDecrease && <MaterialCommunityIcons name="arrow-down-bold" size={11} color="#e15554" style={{ marginLeft: 2 }} />}
    </View>
  );
}

const chipS = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EEF2FF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginRight: 4, marginBottom: 4, borderWidth: 1, borderColor: '#C7D2FE' },
  inc: { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7' },
  dec: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  magic: { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' },
  count: { fontSize: 13, fontWeight: 'bold', color: '#4F46E5', marginRight: 2 },
  stitch: { fontSize: 12, fontWeight: '600', color: '#4F46E5' },
  tInc: { color: '#27A37E' },
  tDec: { color: '#e15554' },
  tMagic: { color: '#D97706' },
});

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
          {row.groups.length > 0 ? (
            <View style={rowS.groups}>
              {row.groups.map((group, gi) => {
                if (group.type === 'repeat') {
                  return (
                    <View key={gi} style={rowS.repeatGroup}>
                      <View style={rowS.repeatInner}>
                        {group.stitches.map((s, si) => <StitchChip key={si} {...s} />)}
                      </View>
                      <View style={rowS.repBadge}>
                        <Text style={rowS.repText}>× {group.repetitions}</Text>
                      </View>
                    </View>
                  );
                }
                return <StitchChip key={gi} stitch={group.stitch} count={group.count} modifier={group.modifier} />;
              })}
            </View>
          ) : (
            <Text style={rowS.rawText}>{row.content}</Text>
          )}
          {row.total !== null && (
            <View style={rowS.totalBadge}>
              <Text style={rowS.totalText}>= {row.total} st</Text>
            </View>
          )}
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
  card: { backgroundColor: '#FAFAFA', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-start' },
  cardActive: { borderColor: '#dc267f', backgroundColor: '#FFF0F6' },
  badge: { width: 44, minHeight: 44, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: '#E5E7EB', paddingVertical: 10 },
  badgeActive: { backgroundColor: '#dc267f', borderRightColor: '#dc267f' },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#6B7280', letterSpacing: 0.5 },
  badgeTextActive: { color: '#fff' },
  body: { flex: 1, padding: 10 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  repeatGroup: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F3FF', borderRadius: 8, borderWidth: 1, borderColor: '#DDD6FE', paddingHorizontal: 6, paddingVertical: 4, marginRight: 4, marginBottom: 4 },
  repeatInner: { flexDirection: 'row', flexWrap: 'wrap' },
  repBadge: { backgroundColor: '#7C3AED', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 4 },
  repText: { fontSize: 11, fontWeight: 'bold', color: '#fff' },
  totalBadge: { marginTop: 6, alignSelf: 'flex-start', backgroundColor: '#FEF3C7', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: '#FDE68A' },
  totalText: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  rawText: { fontSize: 13, color: '#555', lineHeight: 18 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#EEF2FF', borderRadius: 6, borderWidth: 1, borderColor: '#C7D2FE' },
  editText: { fontSize: 12, color: '#4F46E5', fontWeight: '600' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#FEF2F2', borderRadius: 6, borderWidth: 1, borderColor: '#FECACA' },
  deleteText: { fontSize: 12, color: '#e15554', fontWeight: '600' },
});

function RowEditor({ existingRow, onSave, onClose }) {
  const isEditing = !!existingRow;
  const [rowNum, setRowNum] = useState(isEditing ? String(existingRow.rowNumber) : '');
  const [rowText, setRowText] = useState(isEditing ? existingRow.content : '');

  const handleSave = () => {
    if (!rowNum || !rowText.trim()) {
      Alert.alert('Required', 'Please fill in both the row number and the pattern text.');
      return;
    }
    const raw = `R${rowNum}: ${rowText.trim()}`;
    const parsed = parsePatternRow(raw, Date.now());
    if (parsed) {
      if (isEditing) parsed.id = existingRow.id;
      onSave(parsed);
    } else {
      Alert.alert('Parse Error', 'Could not parse this row. Try: "6SC" or "(Increase, 2SC) x 6 = 18 stitches"');
    }
  };

  return (
    <View style={editorS.container}>
      <Text style={editorS.title}>{isEditing ? `Edit R${existingRow.rowNumber}` : 'Add Row Manually'}</Text>
      <View style={editorS.row}>
        <View style={editorS.rowNumField}>
          <Text style={editorS.label}>Row #</Text>
          <TextInput
            style={editorS.input}
            value={rowNum}
            onChangeText={setRowNum}
            keyboardType="numeric"
            placeholder="1"
            placeholderTextColor="#aaa"
            maxLength={3}
            editable={!isEditing}
          />
        </View>
        <View style={editorS.rowTextField}>
          <Text style={editorS.label}>Pattern</Text>
          <TextInput
            style={[editorS.input, editorS.multiInput]}
            value={rowText}
            onChangeText={setRowText}
            placeholder="e.g. (Increase, 2SC) x 6 = 18 stitches"
            placeholderTextColor="#aaa"
            multiline
          />
        </View>
      </View>
      <View style={editorS.hint}>
        <MaterialCommunityIcons name="information-outline" size={14} color="#888" />
        <Text style={editorS.hintText}>
          Use: SC, DC, Increase, Decrease, Magic Ring, (stitch) x N, = total stitches
        </Text>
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
  rowNumField: { width: 64 },
  rowTextField: { flex: 1 },
  label: { fontSize: 11, fontWeight: '600', color: '#666', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#333', backgroundColor: '#FAFAFA' },
  multiInput: { minHeight: 60, textAlignVertical: 'top' },
  hint: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 8, gap: 4 },
  hintText: { fontSize: 11, color: '#888', flex: 1, lineHeight: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB' },
  cancelText: { fontSize: 13, color: '#555' },
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#dc267f', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  saveText: { fontSize: 13, fontWeight: '600', color: '#fff' },
});

function UrlInput({ onFetch, isLoading }) {
  const [url, setUrl] = useState('');
  return (
    <View style={urlS.container}>
      <Text style={urlS.label}>Paste pattern URL</Text>
      <View style={urlS.row}>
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
        <TouchableOpacity
          style={[urlS.btn, (!url.trim() || isLoading) && urlS.btnDisabled]}
          onPress={() => onFetch(url.trim())}
          disabled={!url.trim() || isLoading}
        >
          {isLoading
            ? <ActivityIndicator size="small" color="#fff" />
            : <MaterialCommunityIcons name="download" size={20} color="#fff" />}
        </TouchableOpacity>
      </View>
      <Text style={urlS.hint}>Only the first variation found on the page will be imported.</Text>
    </View>
  );
}

const urlS = StyleSheet.create({
  container: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: 6 },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: '#333', backgroundColor: '#FAFAFA' },
  btn: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#dc267f', alignItems: 'center', justifyContent: 'center' },
  btnDisabled: { backgroundColor: '#F9A8D4' },
  hint: { fontSize: 11, color: '#888', marginTop: 5 },
});

export default function PatternSection({ patternRows = [], onSaveRows }) {
  const [rows, setRows] = useState(patternRows);
  const [isFetching, setIsFetching] = useState(false);
  const [showAddRow, setShowAddRow] = useState(false);
  const [activeRowId, setActiveRowId] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  useEffect(() => { setRows(patternRows); }, [patternRows]);

  const saveRows = (newRows) => {
    setRows(newRows);
    if (onSaveRows) onSaveRows(newRows);
  };

  const handleFetchUrl = async (url) => {
    setIsFetching(true);
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const html = await response.text();

      let text = html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#8211;/g, '-')
        .replace(/&#8212;/g, '-')
        .replace(/&#8230;/g, '...');

      text = text
        .replace(/<li[^>]*>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<p[^>]*>/gi, '\n')
        .replace(/<div[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '');

      const lines = text
        .split('\n')
        .map(l => l.replace(/[ \t]+/g, ' ').trim())
        .filter(Boolean);

      const allParsed = [];
      for (let i = 0; i < lines.length; i++) {
        if (/^(?:Round|R(?:ow|nd|ound)?\.?\s*)\d+/i.test(lines[i])) {
          const row = parsePatternRow(lines[i], i);
          if (row) allParsed.push(row);
        }
      }

      if (allParsed.length === 0) {
        Alert.alert('No rows found', 'Could not extract pattern rows. Try adding rows manually.');
        return;
      }

      const seen = new Set();
      const firstSeq = [];
      for (const row of allParsed) {
        if (!seen.has(row.rowNumber)) {
          seen.add(row.rowNumber);
          firstSeq.push(row);
        }
      }
      firstSeq.sort((a, b) => a.rowNumber - b.rowNumber);

      const final = firstSeq.map((r, i) => ({ ...r, id: `fetched-${i}-r${r.rowNumber}` }));
      saveRows(final);
      Alert.alert('Done', `${final.length} row(s) imported!`);
      setShowUrlInput(false);
    } catch (e) {
      Alert.alert('Error', 'Could not fetch the URL. Check your connection or try adding rows manually.');
      console.error(e);
    } finally {
      setIsFetching(false);
    }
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
          <TouchableOpacity
            style={[mainS.headerBtn, showUrlInput && mainS.headerBtnActive]}
            onPress={() => { setShowUrlInput(v => !v); setShowAddRow(false); setEditingRow(null); }}
          >
            <MaterialCommunityIcons name="link" size={16} color={showUrlInput ? '#fff' : '#dc267f'} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[mainS.headerBtn, showAddRow && mainS.headerBtnActive]}
            onPress={() => { setShowAddRow(v => !v); setShowUrlInput(false); setEditingRow(null); }}
          >
            <MaterialCommunityIcons name="plus" size={16} color={showAddRow ? '#fff' : '#dc267f'} />
          </TouchableOpacity>
        </View>
      </View>

      {showUrlInput && <UrlInput onFetch={handleFetchUrl} isLoading={isFetching} />}

      {showAddRow && (
        <RowEditor onSave={handleAddRow} onClose={() => setShowAddRow(false)} />
      )}

      {editingRow && (
        <RowEditor
          existingRow={editingRow}
          onSave={handleSaveEdit}
          onClose={() => setEditingRow(null)}
        />
      )}

      {rows.length === 0 ? (
        <View style={mainS.empty}>
          <MaterialCommunityIcons name="book-open-outline" size={36} color="#ddd" />
          <Text style={mainS.emptyText}>No pattern rows yet</Text>
          <Text style={mainS.emptyHint}>Import from a URL or add rows manually</Text>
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