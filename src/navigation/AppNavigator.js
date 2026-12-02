// AppNavigator.js - Version finale corrigée

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import OTPVerificationScreen from '../screens/OTPVerificationScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import MainTabNavigator from './MainTabNavigator';
import OnboardingScreen from '../screens/OnboardingScreen';
import ProjectDetailsScreen from '../screens/ProjectDetailsScreen';
import ProjectDetailScreen from '../screens/ProjectDetailScreen';
import EditProjectScreen from '../screens/EditProjectScreen';
import CreateSubprojectScreen from '../screens/Createsubprojectscreen';
import SubprojectDetailScreen from '../screens/Subprojectdetailscreen';
import CounterScreen from '../screens/CounterScreen';
import SessionHistoryScreen from '../screens/SessionHistoryScreen';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{
        headerStyle: {
          backgroundColor: '#fff',
        },
        headerTintColor: '#333',
        headerTitleStyle: {
          fontWeight: '600',
        },
        animation: 'slide_from_right',
      }}
    >
      {/* Auth screens */}
      <Stack.Screen 
        name="Login" 
        component={LoginScreen} 
        options={{ headerShown: false }}
      />
      
      <Stack.Screen 
        name="Register" 
        component={RegisterScreen} 
        options={{ headerShown: false }}
      />
      
      <Stack.Screen 
        name="OTPVerification" 
        component={OTPVerificationScreen} 
        options={{ 
          headerShown: false,
          animation: 'slide_from_bottom',
        }}
      />
      
      <Stack.Screen 
        name="ForgotPassword" 
        component={ForgotPasswordScreen} 
        options={{ 
          title: 'Mot de passe oublié',
          headerBackTitle: 'Retour',
          headerBackVisible: true,
        }}
      />
      
      {/* Onboarding */}
      <Stack.Screen 
        name="Onboarding" 
        component={OnboardingScreen} 
        options={{ 
          headerShown: false,
          gestureEnabled: false,
        }}
      />
      
      {/* Main app */}
      <Stack.Screen 
        name="Main" 
        component={MainTabNavigator} 
        options={{ 
          headerShown: false,
          gestureEnabled: false,
        }}
      />
      
      {/* Project screens */}
      <Stack.Screen 
        name="ProjectDetails" 
        component={ProjectDetailsScreen} 
        options={{ 
          title: 'Détails du projet',
          headerBackTitle: 'Retour',
          headerBackVisible: true,
        }}
      />

      <Stack.Screen 
        name="ProjectDetail" 
        component={ProjectDetailScreen} 
        options={{ headerShown: false }}
      />
      
      <Stack.Screen 
        name="EditProject" 
        component={EditProjectScreen} 
        options={{ 
          title: 'Modifier le projet',
          headerBackTitle: 'Annuler',
          presentation: 'modal',
          animation: 'slide_from_bottom',
        }}
      />

      {/* Subproject screens */}
      <Stack.Screen 
        name="CreateSubproject" 
        component={CreateSubprojectScreen} 
        options={{ 
          headerShown: false,
          animation: 'slide_from_bottom',
          presentation: 'modal',
        }}
      />

      <Stack.Screen 
        name="SubprojectDetail" 
        component={SubprojectDetailScreen} 
        options={{ headerShown: false }}
      />

      {/* Counter screen */}
      <Stack.Screen 
        name="Counter" 
        component={CounterScreen} 
        options={{ headerShown: false }}
      />

      <Stack.Screen
        name="SessionHistory"
        component={SessionHistoryScreen}
        options={{ headerShown: false }}
      />

    </Stack.Navigator>
  );
}