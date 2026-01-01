import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
    Alert,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import { theme } from '../constants/theme';
import { useAppContext } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { fetchCalendarMonth } from '../lib/dbHelpers';
import { supabase } from '../lib/supabase';

const CalendarScreen = () => {
  const [markedDates, setMarkedDates] = useState({});
  const [selectedDate, setSelectedDate] = useState('');
  const [monthlyStats, setMonthlyStats] = useState({
    completed: 0,
    missed: 0,
    percentage: 0,
  });
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showDateModal, setShowDateModal] = useState(false);
  const [dateInfo, setDateInfo] = useState(null);
  const [userId, setUserId] = useState(null);
  const [userSettings, setUserSettings] = useState({ weeklyDays: 5 });
  const { user, loading } = useAuth();
  const { shouldRefresh } = useAppContext();

  useEffect(() => {
    if (user) {
      loadCalendarData(user.id);
    }
  }, [user]);

  useEffect(() => {
    if (shouldRefresh && user) {
      loadCalendarData(user.id);
    }
  }, [shouldRefresh, user]);

  if (loading) return null;

  // Function to backfill missed dates for past days
  const backfillMissedDates = async (userId, progressData) => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    // Get the earliest date in progress data or start from current month
    const dates = Object.keys(progressData);
    if (dates.length === 0) return progressData;
    
    const earliestDate = new Date(Math.min(...dates.map(d => new Date(d).getTime())));
    const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startDate = earliestDate < currentMonth ? currentMonth : earliestDate;
    
    // Iterate through all days from start date to yesterday
    const backfilledData = { ...progressData };
    const currentDate = new Date(startDate);
    
    while (currentDate < today) {
      const dateStr = currentDate.toISOString().split('T')[0];
      
      // If no record exists for this past date, mark as missed
      if (!backfilledData[dateStr]) {
        backfilledData[dateStr] = 'missed';
        
        // Save the missed record to database
        try {
          const { error } = await supabase
            .from('user_progress')
            .upsert({
              user_id: userId,
              date: dateStr,
              status: 'missed',
              attendance_marked: false,
              completed: false,
              missed: true,
              streak_incremented: false
            }, { onConflict: 'user_id,date' });
          
          if (error) {
            console.warn('⚠️ Failed to backfill missed date:', dateStr, error);
          } else {
            console.log('✅ Backfilled missed date:', dateStr);
          }
        } catch (error) {
          console.warn('⚠️ Error backfilling missed date:', dateStr, error);
        }
      }
      
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return backfilledData;
  };

  const loadCalendarData = async (userId) => {
    try {
      setCalendarLoading(true);
      console.log('📅 Loading calendar data for user:', userId);

      // Fetch user settings
      const { data: settingsData, error: settingsError } = await supabase
        .from('user_settings')
        .select('weekly_gym_days')
        .eq('user_id', userId)
        .single();

      if (settingsError && settingsError.code !== 'PGRST116') {
        console.error('🔥 Supabase error loading settings:', settingsError.message, settingsError.details);
        throw settingsError;
      }

      const weeklyDays = settingsData?.weekly_gym_days || 5;
      console.log('✅ User settings loaded:', { weeklyDays });

      // Use fetchCalendarMonth helper to get user_progress data
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1; // JavaScript months are 0-indexed
      
      let progressData = await fetchCalendarMonth(userId, year, month);
      console.log('✅ User progress loaded:', Object.keys(progressData).length, 'records');

      // Backfill missed dates for past days
      progressData = await backfillMissedDates(userId, progressData);
      console.log('✅ After backfill:', Object.keys(progressData).length, 'records');

      // Process marked dates from user_progress
      const marked = {};
      let completed = 0;
      let missed = 0;

      Object.entries(progressData).forEach(([date, status]) => {
        marked[date] = {
          selected: true,
          selectedColor: status === 'completed' ? theme.colors.primary : theme.colors.error,
          customStyles: {
            container: {
              backgroundColor: status === 'completed' ? theme.colors.primary + '20' : theme.colors.error + '20',
              borderRadius: 8,
            },
            text: {
              color: status === 'completed' ? theme.colors.primary : theme.colors.error,
              fontWeight: 'bold',
            },
          },
        };

        if (status === 'completed') {
          completed++;
        } else {
          missed++;
        }
      });

      setMarkedDates(marked);

      // Calculate monthly stats based on actual progress data
      const total = completed + missed;
      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

      setMonthlyStats({
        completed,
        missed,
        percentage: completionRate,
      });

    } catch (error) {
      console.error('🔥 Calendar error:', error.message, error.details);
      Alert.alert('Error', error.message || 'Failed to load calendar data. Please try again.');
    } finally {
      setCalendarLoading(false);
    }
  };

  const onDayPress = async (day) => {
    const dateStr = day.dateString;
    setSelectedDate(dateStr);
    
    try {
      // Check if this is today's date
      const today = new Date().toISOString().split('T')[0];
      const isToday = dateStr === today;

      // Get user_progress status for selected date using fetchCalendarMonth for efficiency
      const year = new Date(dateStr).getFullYear();
      const month = new Date(dateStr).getMonth() + 1;
      const progressData = await fetchCalendarMonth(user.id, year, month);
      
      let status = progressData[dateStr] || null;

      setDateInfo({ status, date: dateStr, isToday });
      setShowDateModal(true);

    } catch (error) {
      console.error('Error fetching date info:', error);
      const today = new Date().toISOString().split('T')[0];
      setDateInfo({ status: null, date: dateStr, isToday: dateStr === today });
      setShowDateModal(true);
    }
  };

  const closeModal = () => {
    setShowDateModal(false);
    setDateInfo(null);
  };


  if (calendarLoading) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <Text style={styles.loadingText}>Loading your progress...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Progress Calendar</Text>
        <Text style={styles.subtitle}>Track your consistency</Text>
      </View>

      {/* Monthly Stats */}
      <View style={[styles.card, styles.statsCard]}>
        <Text style={styles.statsTitle}>Monthly Attendance</Text>
        <Text style={styles.statsPercentage}>{monthlyStats.percentage}%</Text>
        <View style={styles.statsDetails}>
          <View style={styles.statItem}>
            <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} />
            <Text style={styles.statText}>{monthlyStats.completed} completed</Text>
          </View>
          <View style={styles.statItem}>
            <Ionicons name="close-circle" size={16} color={theme.colors.error} />
            <Text style={styles.statText}>{monthlyStats.missed} missed</Text>
          </View>
        </View>
      </View>

      {/* Calendar */}
      <View style={styles.calendarContainer}>
        <Calendar
          onDayPress={onDayPress}
          markedDates={markedDates}
          theme={{
            backgroundColor: theme.colors.background,
            calendarBackground: theme.colors.card,
            textSectionTitleColor: theme.colors.text,
            dayTextColor: theme.colors.text,
            todayTextColor: theme.colors.primary,
            selectedDayTextColor: theme.colors.text,
            selectedDayBackgroundColor: theme.colors.primary,
            monthTextColor: theme.colors.text,
            arrowColor: theme.colors.primary,
            textDisabledColor: theme.colors.textMuted,
            dotColor: theme.colors.primary,
          }}
          style={styles.calendar}
        />
      </View>

      {/* Legend */}
      <View style={styles.legendContainer}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.success }]} />
          <Text style={styles.legendText}>Completed</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.error }]} />
          <Text style={styles.legendText}>Missed</Text>
        </View>
      </View>

      {/* Date Modal */}
      <Modal
        visible={showDateModal}
        transparent={true}
        animationType="slide"
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {dateInfo?.date ? new Date(dateInfo.date).toLocaleDateString('en-US', { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                }) : 'Select a date'}
              </Text>
              <TouchableOpacity onPress={closeModal}>
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {dateInfo?.status === 'completed' && (
                <View style={styles.statusContainer}>
                  <Ionicons name="checkmark-circle" size={48} color={theme.colors.success} />
                  <Text style={styles.statusText}>✅ You completed your workout</Text>
                </View>
              )}

              {dateInfo?.status === 'missed' && (
                <View style={styles.statusContainer}>
                  <Ionicons name="close-circle" size={48} color={theme.colors.error} />
                  <Text style={styles.statusText}>❌ You missed your workout</Text>
                </View>
              )}

              {!dateInfo?.status && (
                <View style={styles.statusContainer}>
                  <Ionicons name="information-circle" size={48} color={theme.colors.textMuted} />
                  <Text style={styles.statusText}>No workout recorded</Text>
                  <Text style={styles.statusSubtext}>Tap a date to view your workout status.</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>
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
  },
  header: {
    padding: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text,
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
  statsCard: {
    marginBottom: theme.spacing.lg,
  },
  statsTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  statsPercentage: {
    ...theme.typography.h1,
    color: theme.colors.primary,
    fontWeight: 'bold',
    marginBottom: theme.spacing.md,
  },
  statsDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginLeft: theme.spacing.xs,
  },
  calendarContainer: {
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.lg,
  },
  calendar: {
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  legendContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.xl,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: theme.spacing.md,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: theme.spacing.xs,
  },
  legendText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
    marginHorizontal: theme.spacing.lg,
    width: '90%',
    maxWidth: 400,
    ...theme.shadows.lg,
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
    flex: 1,
  },
  modalBody: {
    alignItems: 'center',
  },
  statusContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  statusText: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    textAlign: 'center',
  },
  statusSubtext: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  actionButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: theme.spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  completedButton: {
    backgroundColor: theme.colors.success,
  },
  missedButton: {
    backgroundColor: theme.colors.error,
  },
  actionButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
});

export default CalendarScreen;
