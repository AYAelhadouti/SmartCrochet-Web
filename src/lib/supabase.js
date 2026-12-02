import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';


const supabaseUrl = 'https://rvxrjqewpqlygbssunsb.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2eHJqcWV3cHFseWdic3N1bnNiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MDk5MzIyMCwiZXhwIjoyMDg2NTY5MjIwfQ.WzooFw3AN9tzbt4i9dZ1ewp2ChphtHm56NGCaf3b224'; 

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
  global: {
    headers: {
      'X-Client-Info': 'expo-ios',
    },
  },
});

export const getRedirectUrl = () => {
  if (__DEV__) {
    return Linking.createURL('verify-email');
  }
  return 'crochetcounter://verify-email';
};