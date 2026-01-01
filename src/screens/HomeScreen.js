import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Animated,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { theme } from '../constants/theme';
import { useAppContext } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { getLocalHabitsOrState, maybeIncrementStreak, safeArray, upsertUserProgressForToday } from '../lib/dbHelpers';
import { supabase } from '../lib/supabase';
import NotificationService from '../services/NotificationService';

const HomeScreen = () => {
  const [habits, setHabits] = useState([]);
  const [quote, setQuote] = useState({
    text: "The only bad workout is the one that didn't happen.",
    author: "Unknown"
  });
  const [habitsLoading, setHabitsLoading] = useState(true);
  const [showAddHabitModal, setShowAddHabitModal] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [streak, setStreak] = useState(0);
  const [consistency, setConsistency] = useState(0);
  const [newHabit, setNewHabit] = useState({
    name: '',
    reminder_time: new Date(),
    color: theme?.colors?.primary || '#00ff88',
  });
  const [pulseAnim] = useState(new Animated.Value(1));
  const [habitAnimations, setHabitAnimations] = useState({});

  const { user, loading } = useAuth();
  const { triggerRefresh } = useAppContext();

  // Set random quote on mount
  useEffect(() => {
    const randomQuote = motivationalQuotes[Math.floor(Math.random() * motivationalQuotes.length)];
    setQuote(randomQuote);
  }, [motivationalQuotes]);

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  useEffect(() => {
    if (user) {
      loadUserData(user.id);
    }
  }, [user, loadUserData]);

  // Motivational quotes for daily motivation
  const motivationalQuotes = useMemo(() => [
    { text: "The only bad workout is the one that didn't happen.", author: "Unknown" },
    { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
    { text: "Your body can stand almost anything. It's your mind you have to convince.", author: "Unknown" },
    { text: "Don't stop when you're tired. Stop when you're done.", author: "Wesley Snipes" },
    { text: "The pain you feel today will be the strength you feel tomorrow.", author: "Arnold Schwarzenegger" },
    { text: "Champions train, losers complain.", author: "Unknown" },
    { text: "The hard days are what make you stronger.", author: "Aly Raisman" },
    { text: "Success starts with self-discipline.", author: "Unknown" }
  ], []);

  const loadUserData = useCallback(async (userId) => {
    try {
      // Check if user session is still valid
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (!session) {
        console.warn("No active session yet — waiting for login...");
        return;
      }
      
      if (sessionError) {
        console.error("Session validation error:", sessionError);
        return;
      }

      setHabitsLoading(true);

      // Fetch user's habits
      const { data: habitsData, error: habitsError } = await supabase
        .from('user_habits')
        .select('*')
        .eq('user_id', userId)
        .eq('active', true);

      if (habitsError) throw habitsError;

      // Fetch today's check-ins
      const today = new Date().toISOString().split('T')[0];
      const { data: checkinsData, error: checkinsError } = await supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', userId)
        .eq('date', today);

      if (checkinsError) throw checkinsError;

      // Combine habits with their completion status
      const habitsWithStatus = habitsData.map(habit => {
        const checkin = checkinsData.find(c => c.habit_id === habit.id);
        return {
          ...habit,
          completed: checkin ? checkin.status === 'completed' : false
        };
      });

      setHabits(habitsWithStatus);

      // Initialize notifications for existing habits
      console.log('🔔 Initializing habit reminders for existing habits...');
      for (const habit of habitsWithStatus) {
        if (habit.reminder_time) {
          const reminderId = await NotificationService.scheduleHabitReminder(
            habit.name,
            habit.reminder_time,
            habit.id
          );
          
          if (reminderId) {
            console.log(`✅ Habit reminder initialized for ${habit.name}`);
          } else {
            console.warn(`⚠️ Failed to initialize habit reminder for ${habit.name}`);
          }
        }
      }

      // Load user streak data
      const { data: streakData, error: streakError } = await supabase
        .from('user_settings')
        .select('current_streak, consistency')
        .eq('user_id', userId)
        .single();

      if (streakError && streakError.code !== 'PGRST116') {
        console.error('Streak fetch error:', streakError);
      } else if (streakData) {
        setStreak(streakData.current_streak || 0);
        setConsistency(streakData.consistency || 0);
      }

      // Set motivational quote if streak >= 5
      if (streak >= 5) {
        const randomQuote = motivationalQuotes[Math.floor(Math.random() * motivationalQuotes.length)];
        setQuote(randomQuote);
      }

    } catch (error) {
      console.error('Error loading user data:', error);
      Alert.alert('Error', 'Failed to load your data. Please try again.');
    } finally {
      setHabitsLoading(false);
    }
  }, [motivationalQuotes, streak]);

  if (loading) return null;

  // Dynamic greeting based on time of day
  const getDynamicGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return "Good Morning!";
    if (hour >= 12 && hour < 18) return "Good Afternoon!";
    return "Good Evening!";
  };

  // Format time from database (HH:mm:ss) to display format (HH:mm AM/PM)
  const formatHabitTime = (timeString) => {
    if (!timeString) return 'No time set';
    
    // Parse the time string from database (HH:mm:ss format)
    const [hours, minutes] = timeString.split(':').map(Number);
    
    // Create a date object with today's date and the parsed time
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    
    // Format to 12-hour format with AM/PM
    return date.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
  };

  const calculateConsistency = (habitsList) => {
    const safeHabits = habitsList || [];
    const totalHabits = safeHabits.length;
    const completed = safeHabits.filter(h => h.completed).length;
    return totalHabits > 0 ? Math.round((completed / totalHabits) * 100) : 0;
  };

  const updateStreakAndConsistency = async (newStreak, habitsList) => {
    if (!user) return;
    
    const consistency = calculateConsistency(habitsList);
    
    try {
      const { error } = await supabase
        .from('user_settings')
        .update({
          current_streak: newStreak,
          consistency: consistency
        })
        .eq('user_id', user.id);
      
      if (error) throw error;
      
      setStreak(newStreak);
      setConsistency(consistency);
      
      // Trigger refresh for other screens
      triggerRefresh();
      
    } catch (error) {
      console.error("Supabase streak update failed", error);
      Alert.alert("Error", "Unable to update streak. Please try again.");
    }
  };

  const toggleHabit = async (habitId) => {
    if (!user) return;

    const habit = safeArray(habits).find(h => h.id === habitId);
    if (!habit) return;

    const newIsCompleted = !habit.completed;
    
    // 1) Optimistic update
    setHabits(prev => prev.map(h => h.id === habitId ? {...h, completed: newIsCompleted} : h));
    
    try {
      // 2) Save habit state to Supabase
      const today = new Date().toISOString().split('T')[0];
      
      // Check if a record exists for today
      const { data: existingCheckin, error: checkError } = await supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', user.id)
        .eq('habit_id', habitId)
        .eq('date', today)
        .single();

      if (checkError && checkError.code !== 'PGRST116') {
        throw checkError;
      }

      let error;
      if (existingCheckin) {
        // Update existing record
        const { error: updateError } = await supabase
          .from('daily_checkins')
          .update({
            status: newIsCompleted ? 'completed' : 'missed'
          })
          .eq('user_id', user.id)
          .eq('habit_id', habitId)
          .eq('date', today);
        error = updateError;
      } else {
        // Insert new record
        const { error: insertError } = await supabase
          .from('daily_checkins')
          .insert({
            user_id: user.id,
            habit_id: habitId,
            date: today,
            status: newIsCompleted ? 'completed' : 'missed'
          });
        error = insertError;
      }

      if (error) throw error;

      // 3) Check if this is the first habit completion today and increment streak if needed
      if (newIsCompleted) {
        // Check if streak has already been incremented today
        const { data: todayProgress, error: progressError } = await supabase
          .from('user_progress')
          .select('streak_incremented')
          .eq('user_id', user.id)
          .eq('date', today)
          .single();

        if (!progressError && todayProgress && !todayProgress.streak_incremented) {
          // First completion of the day, increment streak
          const streakResult = await maybeIncrementStreak(user.id);
          if (streakResult) {
            // Update local UI with new streak
            setStreak(streakResult.newStreak);
            // Trigger refresh for other screens
            triggerRefresh();
          }
        }
        
        // Mark attendance for task completion
        await upsertUserProgressForToday(user.id, 'completed', true);
      }

      // 4) Check if all habits are completed for the celebration message
      const local = getLocalHabitsOrState(habits);
      const updatedLocal = local.map(h => h.id === habitId ? {...h, completed: newIsCompleted} : h);
      const allDone = updatedLocal.every(h => !!h.completed); // coerce booleans

      if (allDone && newIsCompleted) {
        Alert.alert('🎉 All Done!', 'You\'ve completed all your habits for today! 💪');
      }
      
    } catch (err) {
      console.error('❌ Error toggling habit:', err);
      // revert optimistic update
      setHabits(prev => prev.map(h => h.id === habitId ? {...h, completed: !newIsCompleted} : h));
      Alert.alert('Update Failed', 'Failed to update habit. Please try again.');
    }
  };

  const deleteHabit = async (habitId) => {
    if (!user) return;

    try {
      // Check if user session is still valid
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (!session) {
        console.warn("No active session — cannot delete habit");
        Alert.alert('Error', 'Please sign in to delete habits');
        return;
      }
      
      if (sessionError) {
        console.error("Session validation error:", sessionError);
        return;
      }

      Alert.alert(
        'Delete Habit',
        'Are you sure you want to delete this habit? This action cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Delete', 
            style: 'destructive',
            onPress: async () => {
              try {
                // First delete related daily_checkins to avoid constraint errors
                const { error: checkinError } = await supabase
                  .from('daily_checkins')
                  .delete()
                  .eq('habit_id', habitId.toString())
                  .eq('user_id', user.id);

                if (checkinError) {
                  console.warn('Warning: Could not delete related checkins:', checkinError);
                  // Continue with habit deletion even if checkins fail
                }

                // Delete the habit from Supabase
                const { error } = await supabase
                  .from('user_habits')
                  .delete()
                  .eq('id', habitId)
                  .eq('user_id', user.id);

                if (error) throw error;

                // Remove from local state immediately
                setHabits(prev => prev.filter(h => h.id !== habitId));
                
                console.log('✅ Habit and related checkins deleted successfully');
              } catch (error) {
                console.error('❌ Error deleting habit:', error);
                Alert.alert('Error', 'Failed to delete habit. Please try again.');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('❌ Error in delete habit:', error);
    }
  };

  const handleTimeChange = (event, selectedDate) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setNewHabit(prev => ({ ...prev, reminder_time: selectedDate }));
    }
  };

  const addNewHabit = async () => {
    if (!newHabit.name.trim()) {
      Alert.alert('Error', 'Please enter a habit name');
      return;
    }

    try {
      // Check if user session is still valid before proceeding
      if (user) {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (!session) {
          console.warn("No active session — cannot add habit");
          Alert.alert('Error', 'Please sign in to add habits');
          return;
        }
        
        if (sessionError) {
          console.error("Session validation error:", sessionError);
          Alert.alert('Error', 'Authentication error. Please try again.');
          return;
        }
      }

      if (user) {
        // Authenticated mode - save to Supabase
        const { data, error } = await supabase
          .from('user_habits')
          .insert([{
            user_id: user.id,
            name: newHabit.name.trim(),
            frequency: 'daily', // Default frequency
            reminder_time: newHabit.reminder_time.toLocaleTimeString('en-GB', { 
              hour12: false,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            }),
            color: newHabit.color,
            active: true
          }])
          .select()
          .single();

        if (error) {
          console.error('❌ Supabase habit insert error:', error);
          Alert.alert('Error', 'Failed to add habit. Please try again.');
          return;
        }

        if (!data) {
          console.error('❌ No data returned from Supabase');
          Alert.alert('Error', 'Failed to add habit. Please try again.');
          return;
        }

        // Schedule habit reminder notification
        console.log('🔔 Scheduling habit reminder notification...');
        const reminderId = await NotificationService.scheduleHabitReminder(
          data.name,
          data.reminder_time,
          data.id
        );
        
        if (reminderId) {
          console.log('✅ Habit reminder scheduled successfully');
        } else {
          console.warn('⚠️ Failed to schedule habit reminder');
        }

        // Add to local state with Supabase ID
        setHabits(prev => [...prev, { ...data, completed: false }]);
        
        console.log('✅ Habit saved to Supabase:', data);
      }
      
      // Reset form and close modal
      setNewHabit({
        name: '',
        reminder_time: new Date(),
        color: '#00ff88'
      });
      setShowAddHabitModal(false);
      
      Alert.alert('Success', 'Habit added successfully!');
      
    } catch (error) {
      console.error('❌ Error adding habit:', error);
      Alert.alert('Error', 'Failed to add habit. Please try again.');
    }
  };

  if (habitsLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <Text style={styles.loadingText}>Loading your habits...</Text>
      </View>
    );
  }

  if (!user) {
    return null; // Will be redirected by auth context
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.greeting}>{getDynamicGreeting()}</Text>
          <Text style={styles.subtitle}>Keep up the great work! 💪</Text>
        </View>

        {/* Streak Card */}
        <Animated.View style={[
          styles.card, 
          styles.streakCard,
          {
            shadowColor: theme.colors.primary,
            shadowOpacity: 0.3,
            shadowRadius: 10,
            elevation: 8,
          }
        ]}>
          <View style={styles.streakHeader}>
            <Text style={styles.streakTitle}>Current Streak</Text>
            <Ionicons name="flame" size={24} color={theme.colors.warning} />
          </View>
          <Text style={styles.streakNumber}>{streak} Days</Text>
          <Text style={styles.consistencyText}>{consistency}% Consistency</Text>
          
          </Animated.View>

        {/* Today's Habits */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Today&apos;s Habits</Text>
            <TouchableOpacity 
              style={[
                styles.fab,
                {
                  shadowColor: theme.colors.primary,
                  shadowOpacity: 0.4,
                  shadowRadius: 8,
                  elevation: 8,
                }
              ]}
              onPress={() => setShowAddHabitModal(true)}
            >
              <Ionicons name="add" size={18} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          {habits?.map(habit => {
            const animValue = habitAnimations[habit.id] || new Animated.Value(1);
            return (
            <Animated.View key={habit.id} style={{ opacity: animValue }}>
              <TouchableOpacity
                style={[
                  styles.habitItem, 
                  { 
                    backgroundColor: habit.completed ? theme.colors.primary + '20' : theme.colors.card,
                    borderColor: habit.completed ? theme.colors.primary : theme.colors.border,
                    borderLeftWidth: 4,
                    borderLeftColor: habit.color || theme.colors.primary,
                  }
                ]}
                onPress={() => toggleHabit(habit.id)}
              >
                <View style={styles.habitContent}>
                  <View style={styles.habitInfo}>
                    <Text style={[
                      styles.habitName,
                      habit.completed && styles.habitNameCompleted
                    ]}>
                      {habit.name}
                    </Text>
                    <Text style={styles.habitTime}>
                      {formatHabitTime(habit.reminder_time)}
                    </Text>
                  </View>
                  <View style={styles.habitActions}>
                    <View style={[
                      styles.checkbox,
                      { backgroundColor: habit.completed ? theme.colors.primary : theme.colors.surface }
                    ]}>
                      {habit.completed && (
                        <Ionicons name="checkmark" size={16} color={theme.colors.text} />
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => deleteHabit(habit.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="trash-outline" size={18} color={theme.colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
            </TouchableOpacity>
            </Animated.View>
            );
          })}
          
          {habits.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="fitness" size={48} color={theme.colors.textMuted} />
              <Text style={styles.emptyText}>No habits yet</Text>
              <Text style={styles.emptySubtext}>Tap the + button to add your first habit</Text>
            </View>
          )}
        </View>

        {/* Motivational Quote */}
        <View style={styles.section}>
          <Animated.View style={[
            styles.card, 
            styles.streakCard,
            styles.quoteCard, // Custom padding for quote card
            {
              shadowColor: '#00ff8c',
              shadowOpacity: 0.3,
              shadowRadius: 10,
              elevation: 8,
            }
          ]}>
            <Text style={styles.quoteStreakNumber}>&quot;{quote.text}&quot;</Text>
            <Text style={styles.quoteConsistencyText}>- {quote.author}</Text>
          </Animated.View>
        </View>


        {/* Time Picker */}
        {showTimePicker && (
          <DateTimePicker
            value={newHabit.reminder_time}
            mode="time"
            display="default"
            is24Hour={false}
            onChange={handleTimeChange}
          />
        )}
      </ScrollView>

      {/* Add Habit Modal */}
      <Modal
        visible={showAddHabitModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAddHabitModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Habit</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowAddHabitModal(false)}
              >
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Habit Name</Text>
              <TextInput
                style={styles.textInput}
                value={newHabit.name}
                onChangeText={(text) => setNewHabit(prev => ({ ...prev, name: text }))}
                placeholder="e.g., Morning Workout"
                placeholderTextColor={theme.colors.textMuted}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Reminder Time</Text>
              <TouchableOpacity 
                style={styles.timeInput}
                onPress={() => setShowTimePicker(true)}
              >
                <Text style={styles.timeText}>
                  {newHabit.reminder_time.toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit',
                    hour12: true 
                  })}
                </Text>
                <Ionicons name="time" size={20} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Color</Text>
              <View style={styles.colorPicker}>
                {['#00ff88', '#ff6b6b', '#4ecdc4', '#45b7d1', '#f9ca24'].map(color => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorOption,
                      { backgroundColor: color },
                      newHabit.color === color && styles.colorOptionSelected
                    ]}
                    onPress={() => setNewHabit(prev => ({ ...prev, color }))}
                  />
                ))}
              </View>
            </View>

            <TouchableOpacity 
              style={styles.addButton}
              onPress={addNewHabit}
              disabled={!newHabit.name.trim()}
            >
              <Ionicons name="add-circle" size={20} color={theme.colors.text} />
              <Text style={styles.addButtonText}>Add Habit</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  scrollView: {
    flex: 1,
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  header: {
    padding: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
  },
  greeting: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: theme.spacing.xs,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  card: {
    marginHorizontal: theme.spacing.lg,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    ...theme.shadows.md,
  },
  streakCard: {
    marginBottom: theme.spacing.lg,
  },
  streakHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  quoteHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  streakTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  streakNumber: {
    ...theme.typography.h1,
    color: theme.colors.primary,
    fontWeight: 'bold',
    marginBottom: theme.spacing.xs,
  },
  quoteStreakNumber: {
    ...theme.typography.h1,
    fontSize: 20,
    color: theme.colors.text,
    fontWeight: 'bold',
    marginBottom: theme.spacing.xs,
    fontStyle: 'italic',
    textAlign: 'center', // Center align text
    lineHeight: 26,
  },
  consistencyText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  quoteConsistencyText: {
    ...theme.typography.caption,
    color: '#aaa',
    fontSize: 14,
    marginBottom: theme.spacing.md,
    textAlign: 'center', // Center align text
  },
  section: {
    paddingHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.lg,
    marginTop: 0, // Removed negative margin for balanced spacing
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.xs, // Reduced further for balanced spacing
  },
  habitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderLeftWidth: 4,
    ...theme.shadows.sm,
  },
  habitContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  habitInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  habitName: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  habitNameCompleted: {
    textDecorationLine: 'line-through',
    color: theme.colors.textMuted,
  },
  habitTime: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxCompleted: {
    borderColor: theme.colors.primary,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xxl,
  },
  emptyText: {
    ...theme.typography.h3,
    color: '#999',
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    textAlign: 'center',
  },
  emptySubtext: {
    ...theme.typography.body,
    color: '#888',
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  quoteCard: {
    paddingHorizontal: 12, // Reduced padding
    paddingVertical: 20,
    alignItems: 'center', // Center align content
    marginBottom: theme.spacing.lg,
    backgroundColor: theme.colors.card,
    padding: theme.spacing.lg,
    borderRadius: theme.borderRadius.lg,
    marginHorizontal: theme.spacing.lg,
    borderWidth: 1,
    borderColor: '#00ff8c30',
    shadowColor: '#00ff8c',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8,
  },
  quoteIcon: {
    marginBottom: theme.spacing.sm,
  },
  quoteText: {
    ...theme.typography.h3,
    fontSize: 18,
    color: theme.colors.text,
    textAlign: 'center',
    fontStyle: 'italic',
    marginVertical: theme.spacing.sm,
    lineHeight: 26,
    paddingHorizontal: theme.spacing.sm,
  },
  quoteAuthor: {
    ...theme.typography.caption,
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  // Floating Action Button
  fab: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#00ff8c',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10, // Spacing from the text
    ...theme.shadows.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm, // Reduced from md to sm
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#121212',
    margin: theme.spacing.lg,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
    width: '90%',
    maxHeight: '80%',
    ...theme.shadows.lg,
  },
  modalContent: {
    backgroundColor: '#121212',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  modalTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.xs,
  },
  formGroup: {
    marginBottom: theme.spacing.lg,
  },
  formLabel: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
    fontWeight: '600',
  },
  textInput: {
    backgroundColor: theme.colors.surface,
    color: theme.colors.text,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    fontSize: 16,
  },
  colorPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  colorOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOptionSelected: {
    borderColor: theme.colors.text,
    borderWidth: 3,
  },
  addButton: {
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
  addButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  // Time input styles
  timeInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  timeText: {
    ...theme.typography.body,
    color: theme.colors.text,
  },
  // New styles for enhanced habit items
  habitActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteButton: {
    padding: theme.spacing.sm,
    marginLeft: theme.spacing.sm,
  },
});

export default HomeScreen;
