import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import {
    Alert,
    Linking,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { theme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import NotificationService from '../services/NotificationService';

const ProfileScreen = () => {
  const [userSettings, setUserSettings] = useState({
    gymTime: new Date(),
    weeklyDays: 4,
    sundayClosed: false,
    darkTheme: true,
    notificationsEnabled: true,
    remindBefore: 15,
  });

  const [showTimePicker, setShowTimePicker] = useState(false);
  const [user, setUser] = useState({ name: 'John Doe', email: 'john.doe@example.com', avatar_url: null });
  const [userId, setUserId] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const { signOut, loading } = useAuth();

  useEffect(() => {
    initializeProfile();
  }, []);

  if (loading) return null;

  const initializeProfile = async () => {
    try {
      // Get current user session
      const { data: { user: authUser } } = await supabase.auth.getUser();
      
      if (!authUser) {
        console.log('No user session found');
        return;
      }

      setUserId(authUser.id);
      setUser({
        name: authUser.user_metadata?.name || 'User',
        email: authUser.email || 'user@example.com',
        avatar_url: authUser.user_metadata?.avatar_url || null,
      });
      
      await loadUserSettings(authUser.id);
    } catch (error) {
      console.error('Error initializing profile:', error);
    } finally {
      setProfileLoading(false);
    }
  };

  const loadUserSettings = async (userId) => {
    try {
      const { data: settings, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (settings) {
        const loadedSettings = {
          gymTime: settings.gym_time ? new Date(`2000-01-01T${settings.gym_time}`) : new Date(2024, 0, 1, 9, 0),
          weeklyDays: settings.weekly_gym_days || 4,
          sundayClosed: settings.sunday_closed || false,
          darkTheme: true, // Default value since field doesn't exist in schema
          notificationsEnabled: true, // Default value since field doesn't exist in schema
          remindBefore: settings.remind_before || 15,
        };
        
        setUserSettings(loadedSettings);

        // Initialize and schedule gym reminder if notifications are enabled
        if (loadedSettings.notificationsEnabled) {
          console.log('🔔 Initializing gym reminder on profile load...');
          const reminderId = await NotificationService.scheduleGymReminder(
            loadedSettings.gymTime,
            loadedSettings.remindBefore
          );
          
          if (reminderId) {
            console.log('✅ Gym reminder initialized successfully');
          } else {
            console.warn('⚠️ Failed to initialize gym reminder');
          }
        }
      } else {
        // Create default settings if none exist
        await createDefaultSettings(userId);
      }
    } catch (error) {
      console.error('Error loading user settings:', error);
    }
  };

  const createDefaultSettings = async (userId) => {
    try {
      const defaultSettings = {
        user_id: userId,
        gym_time: '09:00:00',
        weekly_gym_days: 4,
        sunday_closed: false,
        remind_before: 15
      };

      const { error } = await supabase
        .from('user_settings')
        .insert(defaultSettings);

      if (error) throw error;
      
      setUserSettings({
        gymTime: new Date(2024, 0, 1, 9, 0),
        weeklyDays: 4,
        sundayClosed: false,
        darkTheme: true,
        notificationsEnabled: true,
        remindBefore: 15,
      });
    } catch (error) {
      console.error('Error creating default settings:', error);
    }
  };

  const handleTimeChange = (event, selectedDate) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setUserSettings(prev => ({ ...prev, gymTime: selectedDate }));
    }
  };

  const updateSetting = (key, value) => {
    setUserSettings(prev => ({ ...prev, [key]: value }));
  };

  const saveSettings = async () => {
    if (!userId) {
      return; // Silently return if no user ID
    }

    setSaving(true);
    try {
      const settingsData = {
        user_id: userId,
        gym_time: userSettings.gymTime.toTimeString().split(' ')[0],
        weekly_gym_days: userSettings.weeklyDays,
        sunday_closed: userSettings.sundayClosed,
        remind_before: userSettings.remindBefore
      };

      const { error } = await supabase
        .from('user_settings')
        .upsert(settingsData, {
          onConflict: 'user_id'
        });

      if (error) throw error;

      // Schedule gym reminder notification if notifications are enabled
      if (userSettings.notificationsEnabled) {
        console.log('🔔 Scheduling gym reminder notification...');
        const reminderId = await NotificationService.scheduleGymReminder(
          userSettings.gymTime, 
          userSettings.remindBefore
        );
        
        if (reminderId) {
          console.log('✅ Gym reminder scheduled successfully');
        } else {
          console.warn('⚠️ Failed to schedule gym reminder');
        }
      } else {
        // Cancel notifications if disabled
        await NotificationService.cancelGymReminder();
        console.log('🔕 Gym reminder cancelled (notifications disabled)');
      }

      Alert.alert('Success!', 'Your settings have been saved successfully.');
    } catch (error) {
      console.error('Error saving settings:', error);
      Alert.alert('Error', 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: async () => {
          try {
            await signOut();
            // Auth context will handle redirect automatically
          } catch (error) {
            console.error('Error signing out:', error);
            Alert.alert('Error', 'Failed to sign out. Please try again.');
          }
        }}
      ]
    );
  };

  const handleOpenURL = async (url) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'Unable to open this link.');
      }
    } catch (error) {
      console.error('Error opening URL:', error);
      Alert.alert('Error', 'Failed to open link.');
    }
  };

  const formatTime = (date) => {
    return date.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  const weeklyDaysOptions = [3, 4, 5, 6];
  const reminderOptions = [15, 30];

  if (profileLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={40} color={theme.colors.textMuted} />
          </View>
          <TouchableOpacity style={styles.editAvatarButton}>
            <Ionicons name="camera" size={16} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.userName}>{user.name}</Text>
        <Text style={styles.userEmail}>{user.email}</Text>
      </View>

      {/* Save Settings Button */}
      <View style={styles.saveButtonContainer}>
        <TouchableOpacity 
          style={[styles.saveButton, saving && styles.saveButtonDisabled]} 
          onPress={saveSettings}
          disabled={saving}
        >
          <Ionicons name="checkmark" size={20} color={theme.colors.text} />
          <Text style={styles.saveButtonText}>
            {saving ? 'Saving...' : 'Save Settings'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Gym Settings */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Gym Settings</Text>
        
        {/* Gym Time */}
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="time" size={20} color={theme.colors.primary} />
            <View style={styles.settingText}>
              <Text style={styles.settingLabel}>Preferred Gym Time</Text>
              <Text style={styles.settingValue}>{formatTime(userSettings.gymTime)}</Text>
            </View>
          </View>
          <TouchableOpacity 
            style={styles.settingButton}
            onPress={() => setShowTimePicker(true)}
          >
            <Text style={styles.buttonText}>Change</Text>
          </TouchableOpacity>
        </View>

        {/* Weekly Days */}
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="calendar" size={20} color={theme.colors.primary} />
            <View style={styles.settingText}>
              <Text style={styles.settingLabel}>Weekly Gym Days</Text>
              <Text style={styles.settingValue}>{userSettings.weeklyDays} days per week</Text>
            </View>
          </View>
        </View>
        <View style={styles.optionsContainer}>
          {weeklyDaysOptions.map(days => (
            <TouchableOpacity
              key={days}
              style={[
                styles.optionButton,
                userSettings.weeklyDays === days && styles.optionButtonSelected,
              ]}
              onPress={() => updateSetting('weeklyDays', days)}
            >
              <Text style={[
                styles.optionText,
                userSettings.weeklyDays === days && styles.optionTextSelected,
              ]}>
                {days}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sunday Closed */}
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="restaurant" size={20} color={theme.colors.primary} />
            <View style={styles.settingText}>
              <Text style={styles.settingLabel}>Gym Closed on Sunday</Text>
              <Text style={styles.settingValue}>
                {userSettings.sundayClosed ? 'Rest day enabled' : 'Gym open on Sunday'}
              </Text>
            </View>
          </View>
          <Switch
            value={userSettings.sundayClosed}
            onValueChange={(value) => updateSetting('sundayClosed', value)}
            trackColor={{ false: theme.colors.surface, true: theme.colors.primary + '30' }}
            thumbColor={userSettings.sundayClosed ? theme.colors.primary : theme.colors.textMuted}
          />
        </View>

        {/* Reminder Time */}
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="notifications" size={20} color={theme.colors.primary} />
            <View style={styles.settingText}>
              <Text style={styles.settingLabel}>Reminder Before Gym</Text>
              <Text style={styles.settingValue}>{userSettings.remindBefore} minutes before</Text>
            </View>
          </View>
        </View>
        <View style={styles.optionsContainer}>
          {reminderOptions.map(minutes => (
            <TouchableOpacity
              key={minutes}
              style={[
                styles.optionButton,
                userSettings.remindBefore === minutes && styles.optionButtonSelected,
              ]}
              onPress={() => updateSetting('remindBefore', minutes)}
            >
              <Text style={[
                styles.optionText,
                userSettings.remindBefore === minutes && styles.optionTextSelected,
              ]}>
                {minutes}m
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* App Settings */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>App Settings</Text>
        
        {/* Notifications */}
        <View style={styles.settingItem}>
          <View style={styles.settingInfo}>
            <Ionicons name="notifications" size={20} color={theme.colors.primary} />
            <View style={styles.settingText}>
              <Text style={styles.settingLabel}>Push Notifications</Text>
              <Text style={styles.settingValue}>
                {userSettings.notificationsEnabled ? 'Enabled' : 'Disabled'}
              </Text>
            </View>
          </View>
          <Switch
            value={userSettings.notificationsEnabled}
            onValueChange={(value) => updateSetting('notificationsEnabled', value)}
            trackColor={{ false: theme.colors.surface, true: theme.colors.primary + '30' }}
            thumbColor={userSettings.notificationsEnabled ? theme.colors.primary : theme.colors.textMuted}
          />
        </View>
      </View>

      {/* Account Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        
        <TouchableOpacity style={styles.actionButton} onPress={() => handleOpenURL('https://gautamb08.github.io/SweatCount-Policies/help.html')}>
          <Ionicons name="help-circle" size={20} color={theme.colors.primary} />
          <Text style={styles.actionText}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={() => handleOpenURL('https://gautamb08.github.io/SweatCount-Policies/privacy.html')}>
          <Ionicons name="shield-checkmark" size={20} color={theme.colors.primary} />
          <Text style={styles.actionText}>Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={() => handleOpenURL('https://gautamb08.github.io/SweatCount-Policies/terms.html')}>
          <Ionicons name="document-text" size={20} color={theme.colors.primary} />
          <Text style={styles.actionText}>Terms of Service</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionButton, styles.logoutButton]} onPress={handleLogout}>
          <Ionicons name="log-out" size={20} color={theme.colors.error} />
          <Text style={[styles.actionText, styles.logoutText]}>Sign Out</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* App Version */}
      <View style={styles.footer}>
        <Text style={styles.versionText}>Sweat Count v1.0.0</Text>
        <Text style={styles.footerText}>Built with for fitness enthusiasts</Text>
      </View>

      {/* Time Picker */}
      {showTimePicker && (
        <DateTimePicker
          value={userSettings.gymTime}
          mode="time"
          display="default"
          is24Hour={false}
          onChange={handleTimeChange}
        />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  saveButtonContainer: {
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.sm,
    ...theme.shadows.md,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  profileHeader: {
    alignItems: 'center',
    padding: theme.spacing.xl,
    paddingTop: theme.spacing.xxl,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: theme.spacing.md,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  userName: {
    ...theme.typography.h2,
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  userEmail: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  section: {
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.lg,
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    ...theme.shadows.sm,
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingText: {
    marginLeft: theme.spacing.md,
    flex: 1,
  },
  settingLabel: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  settingValue: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  settingButton: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
  },
  buttonText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  optionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  optionButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    marginHorizontal: theme.spacing.xs,
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  optionButtonSelected: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  optionText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  optionTextSelected: {
    color: theme.colors.primary,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    ...theme.shadows.sm,
  },
  actionText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginLeft: theme.spacing.md,
    flex: 1,
  },
  logoutButton: {
    backgroundColor: theme.colors.error + '10',
    borderWidth: 1,
    borderColor: theme.colors.error + '30',
  },
  logoutText: {
    color: theme.colors.error,
  },
  footer: {
    alignItems: 'center',
    padding: theme.spacing.xl,
    paddingTop: theme.spacing.lg,
  },
  versionText: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginBottom: theme.spacing.xs,
  },
  footerText: {
    ...theme.typography.small,
    color: theme.colors.textMuted,
  },
});

export default ProfileScreen;
