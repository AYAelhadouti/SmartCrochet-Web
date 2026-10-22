import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, shadow } from './theme';

let listener = null;
const pending = [];

function enqueue(dialog) {
  pending.push(dialog);
  if (listener) listener([...pending]);
}

function dequeue() {
  pending.shift();
  if (listener) listener([...pending]);
}

export function installWebDialogs() {
  if (Platform.OS !== 'web' || Alert.__webDialogsInstalled) return;
  Alert.__webDialogsInstalled = true;

  Alert.alert = (title, message, buttons, options) => {
    enqueue({
      title: title ?? '',
      message: message ?? '',
      buttons: Array.isArray(buttons) && buttons.length ? buttons : [{ text: 'OK' }],
      cancelable: options?.cancelable !== false,
      onDismiss: options?.onDismiss,
    });
  };

  Alert.prompt = (title, message, callbackOrButtons, type = 'plain-text', defaultValue = '') => {
    const buttons =
      typeof callbackOrButtons === 'function'
        ? [{ text: 'Cancel', style: 'cancel' }, { text: 'OK', onPress: callbackOrButtons }]
        : Array.isArray(callbackOrButtons) && callbackOrButtons.length
          ? callbackOrButtons
          : [{ text: 'OK' }];
    enqueue({
      title: title ?? '',
      message: message ?? '',
      buttons,
      prompt: true,
      secure: type === 'secure-text',
      defaultValue: defaultValue ?? '',
      cancelable: true,
    });
  };
}

function toneFor(dialog) {
  const t = String(dialog.title).toLowerCase();
  if (dialog.buttons.some((b) => b.style === 'destructive')) return 'danger';
  if (t === '✓' || /succ|done|sent|envoy|created|créé|updated/.test(t)) return 'success';
  if (/error|erreur|required|requis|invalid|parse/.test(t)) return 'error';
  return 'info';
}

const TONES = {
  danger: { icon: 'alert-outline', fg: colors.danger, bg: colors.dangerSoft },
  error: { icon: 'alert-circle-outline', fg: colors.danger, bg: colors.dangerSoft },
  success: { icon: 'check-circle-outline', fg: colors.success, bg: colors.successSoft },
  info: { icon: 'information-outline', fg: colors.primary, bg: colors.primarySoft },
};

export function WebDialogHost() {
  const [queue, setQueue] = useState([]);
  const [value, setValue] = useState('');
  const current = queue[0];
  const currentRef = useRef(null);
  currentRef.current = current;

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    listener = setQueue;
    setQueue([...pending]);
    return () => { listener = null; };
  }, []);

  useEffect(() => {
    if (current?.prompt) setValue(current.defaultValue || '');
  }, [current]);

  const press = (button) => {
    const dialog = currentRef.current;
    dequeue();
    if (button?.onPress) {
      setTimeout(() => button.onPress(dialog?.prompt ? value : undefined), 0);
    }
  };

  const dismiss = () => {
    const dialog = currentRef.current;
    if (!dialog) return;
    const cancel = dialog.buttons.find((b) => b.style === 'cancel');
    if (cancel) return press(cancel);
    if (!dialog.cancelable) return undefined;
    dequeue();
    dialog.onDismiss?.();
    return undefined;
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || !current) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
      if (e.key === 'Enter') {
        e.preventDefault();
        const primary = [...current.buttons].reverse().find((b) => b.style !== 'cancel') || current.buttons[0];
        press(primary);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (Platform.OS !== 'web' || !current) return null;

  const tone = TONES[toneFor(current)];
  const ordered = [
    ...current.buttons.filter((b) => b.style === 'cancel'),
    ...current.buttons.filter((b) => b.style !== 'cancel'),
  ];
  const title = current.title === '✓' ? '' : current.title;

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Close dialog" />
      <View style={styles.card} accessibilityRole="alert">
        <View style={[styles.iconWrap, { backgroundColor: tone.bg }]}>
          <MaterialCommunityIcons name={tone.icon} size={26} color={tone.fg} />
        </View>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {current.message ? <Text style={styles.message}>{current.message}</Text> : null}

        {current.prompt ? (
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={setValue}
            autoFocus
            secureTextEntry={current.secure}
            autoCapitalize="none"
          />
        ) : null}

        <View style={[styles.actions, ordered.length > 2 && styles.actionsStacked]}>
          {ordered.map((b, i) => {
            const isPrimary = i === ordered.length - 1 && b.style !== 'cancel';
            const isDanger = b.style === 'destructive';
            return (
              <Pressable
                key={`${b.text}-${i}`}
                onPress={() => press(b)}
                style={({ hovered, pressed }) => [
                  styles.btn,
                  ordered.length > 2 && styles.btnStacked,
                  isDanger ? styles.btnDanger : isPrimary ? styles.btnPrimary : styles.btnGhost,
                  hovered && (isDanger || isPrimary ? styles.btnSolidHover : styles.btnGhostHover),
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={[styles.btnText, (isDanger || isPrimary) && styles.btnTextSolid]}>{b.text}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10000,
    backgroundColor: 'rgba(24,18,30,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16,
  },
  card: {
    width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.xl,
    paddingHorizontal: 24, paddingTop: 24, paddingBottom: 20, alignItems: 'center', ...shadow.lg,
  },
  iconWrap: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 6 },
  message: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  input: {
    alignSelf: 'stretch', marginTop: 16, height: 46, borderWidth: 1, borderColor: colors.borderStrong,
    borderRadius: radius.md, paddingHorizontal: 14, fontSize: 15, color: colors.text, backgroundColor: colors.surfaceAlt,
  },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: 10, marginTop: 22 },
  actionsStacked: { flexDirection: 'column-reverse' },
  btn: { flex: 1, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnStacked: { flex: 0 },
  btnPrimary: { backgroundColor: colors.primary },
  btnDanger: { backgroundColor: colors.danger },
  btnGhost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  btnGhostHover: { backgroundColor: colors.surfaceAlt },
  btnSolidHover: { opacity: 0.9 },
  btnText: { fontSize: 15, fontWeight: '600', color: colors.text },
  btnTextSolid: { color: '#fff' },
});
