import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, SafeAreaView, StatusBar,
  Alert, ScrollView, ActivityIndicator, Image,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import LanguageToggle from '../components/LanguageToggle';
import Mainlogo from '../../assets/Mainlogo.png';
import { useResponsive } from '../web/useResponsive';

export default function LoginScreen({ navigation }) {
  const { login, needsVerification, pendingEmail, resendVerificationEmail } = useAuth();
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (pendingEmail) setEmail(pendingEmail);
  }, [pendingEmail]);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('login_error_title'), t('login_error_fields'));
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      Alert.alert(t('login_error_title'), t('login_error_email'));
      return;
    }
    setIsLoading(true);
    try {
      const result = await login(email, password);
      if (result.success) {
        Alert.alert('✓', t('login_success'));
      } else if (result.requiresVerification) {
        Alert.alert(
          t('login_unverified_title'),
          t('login_unverified_msg'),
          [
            { text: t('login_resend'), onPress: () => handleResendVerification(result.email || email) },
            { text: t('login_verify_now'), onPress: () => navigation.navigate('EmailVerification', { email: result.email || email }) },
            { text: t('login_ok'), style: 'cancel' },
          ]
        );
      } else {
        Alert.alert(t('login_error_title'), result.message || t('login_error_occurred'));
      }
    } catch (error) {
      Alert.alert(t('login_error_title'), t('login_error_occurred'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async (emailToResend) => {
    if (!emailToResend) { Alert.alert(t('login_error_title'), 'Email not specified'); return; }
    setResending(true);
    try {
      const result = await resendVerificationEmail(emailToResend);
      if (result.success) {
        Alert.alert(t('login_resend_title'), t('login_resend_msg'), [
          { text: t('login_ok'), onPress: () => navigation.navigate('EmailVerification', { email: emailToResend }) }
        ]);
      } else {
        Alert.alert(t('login_error_title'), result.message || t('login_resend_error'));
      }
    } catch {
      Alert.alert(t('login_error_title'), t('login_resend_error'));
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = () => {
    Alert.prompt(
      t('login_forgot_title'),
      t('login_forgot_msg'),
      [
        { text: t('login_forgot_cancel'), style: 'cancel' },
        {
          text: t('login_forgot_send'),
          onPress: async (e) => {
            if (!e || !e.includes('@')) { Alert.alert(t('login_error_title'), t('login_forgot_invalid')); return; }
            Alert.alert(t('login_forgot_info'), t('login_forgot_coming'));
          }
        }
      ],
      'plain-text',
      email
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <ScrollView contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]}>
          <View style={styles.langRow}>
            <LanguageToggle />
          </View>

          {!isDesktop && <View style={styles.header}>
            <Image source={Mainlogo} style={styles.logoImage} resizeMode="contain" />
            <Text style={styles.title}>{t('login_title')}</Text>
            <Text style={styles.subtitle}>{t('login_subtitle')}</Text>
          </View>}

          <View style={[styles.form, isDesktop && styles.formDesktop]}>
            <Text style={[styles.formTitle, isDesktop && styles.formTitleDesktop]}>{t('login_form_title')}</Text>
            {isDesktop && <Text style={styles.formSubtitleDesktop}>{t('login_subtitle')}</Text>}

            <View style={styles.inputContainer}>
              <MaterialCommunityIcons name="email" size={24} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={t('login_email_placeholder')}
                placeholderTextColor="#999"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isLoading}
              />
            </View>

            <View style={styles.inputContainer}>
              <MaterialCommunityIcons name="lock" size={24} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={t('login_password_placeholder')}
                placeholderTextColor="#999"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                editable={!isLoading}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.passwordToggle} disabled={isLoading}>
                <MaterialCommunityIcons name={showPassword ? 'eye-off' : 'eye'} size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.forgotPassword} onPress={handleForgotPassword} disabled={isLoading}>
              <Text style={styles.forgotPasswordText}>{t('login_forgot_password')}</Text>
            </TouchableOpacity>

            {needsVerification && pendingEmail && (
              <View style={styles.verificationBanner}>
                <MaterialCommunityIcons name="email-alert" size={20} color="#dc267f" />
                <Text style={styles.verificationText}>
                  {t('login_verification_banner')}
                  <Text style={styles.resendLink} onPress={() => handleResendVerification(pendingEmail)}>
                    {t('login_resend_link')}
                  </Text>
                </Text>
              </View>
            )}

            <TouchableOpacity style={[styles.loginButton, isLoading && styles.loginButtonDisabled]} onPress={handleLogin} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <MaterialCommunityIcons name="login" size={20} color="#fff" />
                  <Text style={styles.loginButtonText}>{t('login_sign_in_btn')}</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.separator}>
              <View style={styles.separatorLine} />
              <Text style={styles.separatorText}>{t('login_or')}</Text>
              <View style={styles.separatorLine} />
            </View>

            <TouchableOpacity style={styles.registerButton} onPress={() => navigation.navigate('Register')} disabled={isLoading}>
              <MaterialCommunityIcons name="account-plus" size={20} color="#dc267f" />
              <Text style={styles.registerButtonText}>{t('login_create_account')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {resending && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#dc267f" />
          <Text style={styles.loadingText}>{t('login_loading_email')}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 40, justifyContent: 'center' },
  langRow: { alignItems: 'flex-end', marginBottom: 8 },
  scrollContentDesktop: { paddingHorizontal: 48, paddingVertical: 48 },
  formDesktop: { padding: 0, shadowOpacity: 0, elevation: 0, borderRadius: 0, marginTop: 24 },
  formTitleDesktop: { fontSize: 32, textAlign: 'left', marginBottom: 6, letterSpacing: -0.5 },
  formSubtitleDesktop: { fontSize: 15, color: '#6b6472', marginBottom: 32 },
  header: { alignItems: 'center', marginBottom: 50 },
  logoImage: { width: 120, height: 120 },
  title: { fontSize: 36, fontWeight: 'bold', color: '#333', marginTop: 20 },
  subtitle: { fontSize: 16, color: '#666', marginTop: 8, textAlign: 'center' },
  form: { backgroundColor: '#fff', borderRadius: 20, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 3 },
  formTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 24, textAlign: 'center' },
  inputContainer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#ddd', borderRadius: 12, marginBottom: 16, backgroundColor: '#f9f9f9' },
  inputIcon: { marginLeft: 16, marginRight: 12 },
  input: { flex: 1, height: 56, fontSize: 16, color: '#333', paddingRight: 16 },
  passwordToggle: { padding: 16 },
  forgotPassword: { alignSelf: 'flex-end', marginBottom: 24 },
  forgotPasswordText: { color: '#dc267f', fontSize: 14, fontWeight: '500' },
  verificationBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF3E0', padding: 12, borderRadius: 8, marginBottom: 16, gap: 8 },
  verificationText: { flex: 1, fontSize: 14, color: '#E65100' },
  resendLink: { color: '#dc267f', fontWeight: 'bold', textDecorationLine: 'underline' },
  loginButton: { backgroundColor: '#dc267f', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 12, marginBottom: 16, gap: 12 },
  loginButtonDisabled: { backgroundColor: '#b39ddb' },
  loginButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  separator: { flexDirection: 'row', alignItems: 'center', marginVertical: 24 },
  separatorLine: { flex: 1, height: 1, backgroundColor: '#eee' },
  separatorText: { marginHorizontal: 16, color: '#999', fontSize: 14 },
  registerButton: { borderWidth: 2, borderColor: '#dc267f', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 12, marginBottom: 16, gap: 12 },
  registerButtonText: { color: '#dc267f', fontSize: 18, fontWeight: 'bold' },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.9)', justifyContent: 'center', alignItems: 'center', zIndex: 1000 },
  loadingText: { marginTop: 12, fontSize: 16, color: '#dc267f', fontWeight: '500' },
});
