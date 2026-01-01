import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import React, { useEffect, useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { theme } from '../constants/theme';
import { supabase } from '../lib/supabase';
import { logSupabaseConfig, testAuthFlow, validateSupabaseConnection } from '../utils/supabaseDebug';

const SignInScreen = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [networkChecked, setNetworkChecked] = useState(false);

  useEffect(() => {
    // Check network connectivity first
    const checkNetworkAndValidate = async () => {
      console.log('🚀 SignInScreen mounted');
      
      // Check network connectivity
      const netInfoState = await NetInfo.fetch();
      setIsConnected(netInfoState.isConnected);
      setNetworkChecked(true);
      
      console.log('📶 Network status:', netInfoState.isConnected ? 'Connected' : 'Disconnected');
      
      if (!netInfoState.isConnected) {
        Alert.alert(
          'No Internet Connection',
          'Please check your internet connection and try again. Authentication requires an active network connection.',
          [
            { text: 'Retry', onPress: checkNetworkAndValidate },
            { text: 'OK', style: 'cancel' }
          ]
        );
        return;
      }
      
      // Log configuration
      logSupabaseConfig();
      
      // Test connection with better error handling
      try {
        const connectionTest = await validateSupabaseConnection();
        if (!connectionTest.success) {
          console.error('❌ Connection validation failed:', connectionTest.error);
          
          // Check if it's a network error vs configuration error
          const isNetworkError = connectionTest.error?.includes('Network request failed') || 
                                connectionTest.error?.includes('fetch') ||
                                connectionTest.error?.includes('timeout');
          
          if (isNetworkError) {
            Alert.alert(
              'Network Connection Required',
              'Unable to reach authentication servers. Please check your internet connection and try again.',
              [
                { text: 'Retry', onPress: checkNetworkAndValidate },
                { text: 'Continue Offline', style: 'cancel' }
              ]
            );
          } else {
            Alert.alert(
              'Connection Error',
              'Unable to connect to the server. Please try again later.',
              [{ text: 'OK' }]
            );
          }
          return;
        }
        
        // Test auth flow (suppress no session errors during app startup)
        const authTest = await testAuthFlow(true);
        if (!authTest.success && authTest.error !== 'No session') {
          console.error('❌ Auth validation failed:', authTest.error);
        }
        
        console.log('✅ Authentication system is ready');
      } catch (error) {
        console.error('❌ Validation error:', error);
        // Don't show alert on mount for unexpected errors, just log them
      }
    };
    
    // Set up network listener using the correct NetInfo API
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
      console.log('📶 Network status changed:', state.isConnected ? 'Connected' : 'Disconnected');
    });
    
    checkNetworkAndValidate();
    
    return () => {
      unsubscribe();
    };
  }, []);

  const handleAuth = async () => {
    if (!email.trim() || !password.trim() || (isSignUp && !name.trim())) {
      Alert.alert('Error', isSignUp ? 'Please fill in all fields including your name' : 'Please fill in all fields');
      return;
    }

    // Check network connectivity before attempting auth
    if (!isConnected) {
      Alert.alert(
        'No Internet Connection',
        'Please check your internet connection and try again. Authentication requires an active network connection.',
        [{ text: 'OK' }]
      );
      return;
    }

    setLoading(true);
    try {
      console.log('🔐 Auth attempt:', { email: email.trim(), isSignUp });
      
      if (isSignUp) {
        // Sign up
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              name: name.trim()
            }
          }
        });

        console.log('📝 Signup response:', { data, error });

        if (error) throw error;

        if (data.user && !data.session) {
          // User created but email confirmation required
          Alert.alert(
            'Account Created',
            'Your account has been created successfully! Please check your email to confirm your account before signing in.',
            [{ text: 'OK' }]
          );
        } else if (data.user && data.session) {
          // User created and signed in (no email confirmation required)
          console.log('✅ Auto-login after signup successful');
          Alert.alert(
            'Welcome!',
            'Your account has been created successfully!',
            [{ text: 'OK' }]
          );
        }
      } else {
        // Sign in
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        console.log('🔑 Signin response:', { data, error });

        if (error) throw error;
        
        if (data.session) {
          console.log('✅ Sign in successful');
        }
      }
    } catch (error) {
      console.error('❌ Auth Error:', error);
      
      let errorMessage = error.message || 'Authentication failed. Please try again.';
      
      // Handle specific error cases
      if (error.message?.includes('Invalid login credentials')) {
        errorMessage = 'Incorrect email or password.';
      } else if (error.message?.includes('User not found')) {
        errorMessage = 'No account found with this email.';
      } else if (error.message?.includes('Email not confirmed')) {
        errorMessage = 'Please confirm your email before logging in. Check your inbox for the confirmation link.';
      } else if (error.message?.includes('User already registered')) {
        errorMessage = 'An account with this email already exists. Try signing in instead.';
      } else if (error.message?.includes('weak password')) {
        errorMessage = 'Password should be at least 6 characters long.';
      } else if (error.message?.includes('signup_disabled')) {
        errorMessage = 'Sign up is currently disabled. Please contact support.';
      } else if (error.message?.includes('rate_limit')) {
        errorMessage = 'Too many attempts. Please wait a moment and try again.';
      } else if (error.message?.includes('network') || error.message?.includes('fetch') || 
                 error.message?.includes('Network request failed') ||
                 error.name === 'AuthRetryableFetchError') {
        errorMessage = 'Network connection failed. Please check your internet connection and try again.';
      } else {
        errorMessage = 'Something went wrong. Please try again.';
      }
      
      Alert.alert('Authentication Error', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      Alert.alert(
        'Email Required',
        'Please enter your email address to reset your password.',
        [{ text: 'OK' }]
      );
      return;
    }

    // Check network connectivity
    if (!isConnected) {
      Alert.alert(
        'No Internet Connection',
        'Please check your internet connection and try again.',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      console.log('🔑 Sending password reset email to:', email.trim());
      
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: 'sweatcount://reset-password',
      });

      if (error) {
        console.error('❌ Password reset error:', error);
        Alert.alert(
          'Reset Failed',
          'Unable to send password reset email. Please check your email address and try again.',
          [{ text: 'OK' }]
        );
      } else {
        console.log('✅ Password reset email sent successfully');
        Alert.alert(
          'Reset Email Sent',
          'Password reset instructions have been sent to your email. Please check your inbox and follow the link to reset your password.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('❌ Unexpected error during password reset:', error);
      Alert.alert(
        'Reset Failed',
        'An unexpected error occurred. Please try again later.',
        [{ text: 'OK' }]
      );
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="fitness" size={60} color={theme.colors.primary} />
          </View>
          <Text style={styles.title}>Sweat Count</Text>
          <Text style={styles.subtitle}>
            {isSignUp ? 'Create your account' : 'Welcome back!'}
          </Text>
          
          {/* Network Status Indicator */}
          {networkChecked && !isConnected && (
            <View style={styles.networkStatus}>
              <Ionicons name="wifi-off" size={16} color="#ff6b6b" />
              <Text style={styles.networkStatusText}>No internet connection</Text>
            </View>
          )}
        </View>

        <View style={styles.form}>
          {isSignUp && (
            <View style={styles.inputGroup}>
              <Ionicons name="person" size={20} color={theme.colors.primary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Name"
                placeholderTextColor={theme.colors.textMuted}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.inputGroup}>
            <Ionicons name="mail" size={20} color={theme.colors.primary} style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              placeholder="Email"
              placeholderTextColor={theme.colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          </View>

          <View style={styles.inputGroup}>
            <Ionicons name="lock-closed" size={20} color={theme.colors.primary} style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              placeholder="Password"
              placeholderTextColor={theme.colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
            />
          </View>

          <TouchableOpacity 
            style={[styles.authButton, loading && styles.authButtonDisabled]} 
            onPress={handleAuth}
            disabled={loading}
          >
            <Ionicons 
              name={isSignUp ? "person-add" : "log-in"} 
              size={20} 
              color={theme.colors.text} 
            />
            <Text style={styles.authButtonText}>
              {loading ? 'Please wait...' : (isSignUp ? 'Sign Up' : 'Sign In')}
            </Text>
          </TouchableOpacity>

          {/* Forgot Password - Only show for Sign In */}
          {!isSignUp && (
            <TouchableOpacity 
              style={styles.forgotPasswordButton}
              onPress={handleForgotPassword}
            >
              <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity 
            style={styles.switchButton}
            onPress={() => setIsSignUp(!isSignUp)}
          >
            <Text style={styles.switchText}>
              {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Track your fitness journey</Text>
          <Text style={styles.footerSubtext}>Build consistency, achieve your goals</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  header: {
    alignItems: 'center',
    marginBottom: theme.spacing.xxl,
  },
  logoContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.lg,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    ...theme.shadows.lg,
  },
  title: {
    ...theme.typography.h1,
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  form: {
    marginBottom: theme.spacing.xl,
  },
  inputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  inputIcon: {
    padding: theme.spacing.md,
  },
  textInput: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 16,
    paddingVertical: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  forgotPasswordButton: {
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  forgotPasswordText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  authButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.md,
    gap: theme.spacing.sm,
    ...theme.shadows.md,
  },
  authButtonDisabled: {
    opacity: 0.6,
  },
  authButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  switchButton: {
    alignItems: 'center',
  },
  switchText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
  },
  footer: {
    alignItems: 'center',
  },
  footerText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  footerSubtext: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  networkStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.sm,
    marginTop: theme.spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
  },
  networkStatusText: {
    ...theme.typography.caption,
    color: '#ff6b6b',
    marginLeft: theme.spacing.xs,
    fontWeight: '500',
  },
});

export default SignInScreen;
