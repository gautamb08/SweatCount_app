import { supabase } from './supabase';

// Helper to ensure array safety
export const safeArray = (x) => Array.isArray(x) ? x : [];

// Helper to get local habits state safely
export const getLocalHabitsOrState = (habits) => {
  return safeArray(habits);
};

// Upsert user_progress for calendar history with attendance tracking
export const upsertUserProgressForToday = async (userId, status, isTaskCompletion = false) => {
  const today = new Date().toISOString().split('T')[0];

  // Check if record already exists to preserve streak_incremented flag
  const { data: existingRecord, error: fetchError } = await supabase
    .from('user_progress')
    .select('streak_incremented')
    .eq('user_id', userId)
    .eq('date', today)
    .single();

  if (fetchError && fetchError.code !== 'PGRST116') {
    console.error('❌ Error fetching existing progress:', fetchError);
    return false;
  }

  // Preserve existing streak_incremented value, default to false for new records
  const streakIncremented = existingRecord?.streak_incremented || false;

  const { error } = await supabase
    .from('user_progress')
    .upsert({ 
      user_id: userId, 
      date: today, 
      status,
      attendance_marked: isTaskCompletion, // Only true when task is completed
      completed: status === 'completed',
      missed: status === 'missed',
      streak_incremented: streakIncremented
    }, { onConflict: 'user_id,date' })
    .select();

  if (error) {
    console.error('❌ Error upserting user_progress:', error);
    return false;
  }
  return true;
};

// Validate weekly streak based on user settings
export const validateWeeklyStreak = async (userId) => {
  try {
    // Get user settings
    const { data: settings, error: settingsError } = await supabase
      .from('user_settings')
      .select('weekly_gym_days, sunday_closed')
      .eq('user_id', userId)
      .single();

    if (settingsError) throw settingsError;

    const weeklyDays = settings?.weekly_gym_days || 4;
    const sundayClosed = settings?.sunday_closed || false;

    // Get current week's data (Monday to Sunday)
    const today = new Date();
    const currentDay = today.getDay(); // 0 = Sunday, 1 = Monday, ...
    const monday = new Date(today);
    monday.setDate(today.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const { data: weekData, error: weekError } = await supabase
      .from('user_progress')
      .select('date, completed, missed')
      .eq('user_id', userId)
      .gte('date', monday.toISOString().split('T')[0])
      .lte('date', sunday.toISOString().split('T')[0]);

    if (weekError) throw weekError;

    // Count completed days (excluding Sunday if closed)
    let completedDays = 0;
    weekData?.forEach(day => {
      const dayOfWeek = new Date(day.date).getDay();
      if (dayOfWeek === 0 && sundayClosed) return; // Skip Sunday if closed
      if (day.completed) completedDays++;
    });

    // Validate streak
    const meetsWeeklyTarget = completedDays >= weeklyDays;
    
    if (!meetsWeeklyTarget) {
      // Reset streak to 0
      const { error: resetError } = await supabase
        .from('user_settings')
        .update({ current_streak: 0 })
        .eq('user_id', userId);
      
      if (resetError) throw resetError;
      
      console.log(`📊 Weekly validation: ${completedDays}/${weeklyDays} days - Streak reset to 0`);
      return { streakReset: true, completedDays, weeklyDays };
    }
    
    console.log(`📊 Weekly validation: ${completedDays}/${weeklyDays} days - Streak maintained`);
    return { streakReset: false, completedDays, weeklyDays };
    
  } catch (error) {
    console.error('❌ Error validating weekly streak:', error);
    return { streakReset: false, error };
  }
};

// Enhanced streak increment with attendance validation
export const maybeIncrementStreak = async (userId) => {
  const today = new Date().toISOString().split('T')[0];
  console.log('🔍 Checking streak increment conditions for:', today);

  try {
    // Check today's progress record
    const { data: progress, error: progressError } = await supabase
      .from('user_progress')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (progressError) {
      console.error('❌ Progress fetch error:', progressError);
      return false;
    }

    if (!progress) {
      console.log('⚠️ No progress record found for today');
      return false;
    }

    // Check if already incremented today
    if (progress.streak_incremented) {
      console.log('🔁 Streak already incremented today');
      return false;
    }

    // Check if attendance exists
    if (!progress.attendance_marked) {
      console.log('⚠️ Attendance missing, streak not incremented');
      return false;
    }

    // Get current streak from user_settings
    const { data: settings, error: settingsError } = await supabase
      .from('user_settings')
      .select('current_streak, best_streak')
      .eq('user_id', userId)
      .single();

    // Handle missing user_settings record for new users
    if (settingsError && settingsError.code === 'PGRST116') {
      console.log('⚙️ Creating missing user_settings record for new user');
      
      // Create default user_settings record
      const { error: insertError } = await supabase
        .from('user_settings')
        .insert({
          user_id: userId,
          current_streak: 0,
          best_streak: 0,
          weekly_gym_days: 5,
          sunday_closed: false,
          gym_time: '09:00:00',
          remind_before: 15,
          last_streak_date: null
        });

      if (insertError) {
        console.error('❌ Failed to create user_settings record:', insertError);
        return false;
      }

      console.log('🔁 Retrying streak increment after initialization');
      
      // Retry fetching settings after creation
      const { data: retrySettings, error: retryError } = await supabase
        .from('user_settings')
        .select('current_streak, best_streak')
        .eq('user_id', userId)
        .single();

      if (retryError) {
        console.error('❌ Settings fetch error after retry:', retryError);
        return false;
      }

      // Use the newly created settings
      settings = retrySettings;
      settingsError = null;
    } else if (settingsError) {
      console.error('❌ Settings fetch error:', settingsError);
      return false;
    }

    // Increment streak
    try {
      // Create mutable clone of settings object
      const mutableSettings = { ...settings };
      
      mutableSettings.current_streak = (mutableSettings.current_streak || 0) + 1;
      mutableSettings.best_streak = Math.max(mutableSettings.best_streak || 0, mutableSettings.current_streak);
      mutableSettings.last_streak_date = today;

      console.log('✅ Streak incrementing with settings:', mutableSettings);
      console.log('📈 Incrementing streak from', settings.current_streak || 0, 'to', mutableSettings.current_streak);

      // Update user_settings with new streak
      const { error: updateError } = await supabase
        .from('user_settings')
        .update({
          current_streak: mutableSettings.current_streak,
          best_streak: mutableSettings.best_streak,
          last_streak_date: mutableSettings.last_streak_date
        })
        .eq('user_id', userId);

      if (updateError) {
        console.error('❌ Streak update error:', updateError);
        return false;
      }

      // Mark today's progress as streak incremented
      const { error: markError } = await supabase
        .from('user_progress')
        .update({ streak_incremented: true })
        .eq('user_id', userId)
        .eq('date', today);

      if (markError) {
        console.error('❌ Mark increment error:', markError);
        return false;
      }

      console.log('✅ Streak incremented successfully to', mutableSettings.current_streak);
      return {
        newStreak: mutableSettings.current_streak,
        bestStreak: mutableSettings.best_streak,
        lastStreakDate: mutableSettings.last_streak_date
      };

    } catch (error) {
      console.error('❌ Mutation error:', error.message);
      return false;
    }

  } catch (error) {
    console.error('❌ Unexpected error in maybeIncrementStreak:', error);
    return false;
  }
};


// Mark day as missed for attendance tracking
export const markDayAsMissed = async (userId) => {
  const today = new Date().toISOString().split('T')[0];
  
  try {
    const { error } = await supabase
      .from('user_progress')
      .upsert({ 
        user_id: userId, 
        date: today, 
        status: 'missed',
        attendance_marked: false,
        completed: false,
        missed: true,
        streak_incremented: false
      }, { onConflict: 'user_id,date' });

    if (error) throw error;
    console.log('📅 Day marked as missed');
    return true;
  } catch (error) {
    console.error('❌ Error marking day as missed:', error);
    return false;
  }
};

// Fetch calendar data for a month with attendance tracking
export const fetchCalendarMonth = async (userId, year, month) => {
  const from = `${year}-${String(month).padStart(2,'0')}-01`;
  const toDate = new Date(year, month, 0); // last day of month
  const to = toDate.toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('user_progress')
    .select('date, status, completed, missed, attendance_marked')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to);

  if (error) {
    console.error('❌ Fetch calendar error:', error);
    return {};
  }

  // convert to map keyed by date with attendance status
  const markers = {};
  data.forEach(r => {
    let attendanceStatus = r.status;
    
    // If attendance was marked, prioritize that
    if (r.attendance_marked) {
      attendanceStatus = 'completed';
    }
    
    markers[r.date] = attendanceStatus; // 'completed' or 'missed'
  });
  
  return markers;
};
