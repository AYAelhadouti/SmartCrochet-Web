// The web app keeps its data in a browser database that only ONE tab can open
// at a time. A second tab can't read or save anything (and can't sync), so it
// shows a short message instead of the app.
// Uses the Web Locks API: the first tab holds the lock until it is closed.
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const LOCK_NAME = 'smartcrochet-app';

// 'ok' | 'other' (another tab has the app open)
export function useSingleTab() {
  const [state, setState] = useState('ok');
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.locks) return undefined;
    let release;
    let cancelled = false;
    navigator.locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
      if (cancelled) return undefined;
      if (!lock) { setState('other'); return undefined; }
      setState('ok');
      return new Promise((resolve) => { release = resolve; }); // hold until this tab closes
    }).catch(() => {});
    return () => { cancelled = true; if (release) release(); };
  }, []);
  return state;
}

export function OtherTabScreen() {
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <MaterialCommunityIcons name="tab" size={36} color="#dc267f" />
        <Text style={styles.title}>SmartCrochet is open in another tab</Text>
        <Text style={styles.body}>
          Your projects can only be open in one tab at a time. Use the other tab, or close it and reload this one.
        </Text>
        <Text style={[styles.body, styles.fr]}>
          SmartCrochet est déjà ouvert dans un autre onglet. Utilisez l'autre onglet, ou fermez-le puis rechargez celui-ci.
        </Text>
        <Pressable style={styles.btn} onPress={() => window.location.reload()}>
          <Text style={styles.btnText}>Reload / Recharger</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f6f4f7', padding: 24 },
  card: { maxWidth: 460, backgroundColor: '#fff', borderRadius: 18, padding: 28, alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#ece8ee' },
  title: { fontSize: 20, fontWeight: '800', color: '#1f1b24', textAlign: 'center' },
  body: { fontSize: 15, color: '#6b6472', textAlign: 'center', lineHeight: 22 },
  fr: { fontStyle: 'italic' },
  btn: { marginTop: 8, backgroundColor: '#dc267f', borderRadius: 12, paddingHorizontal: 22, height: 44, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
