// User types
export const User = {
  id: 'string',
  name: 'string',
  email: 'string',
  avatar_url: 'string',
  created_at: 'string'
};

// User settings
export const UserSettings = {
  user_id: 'string',
  gym_time: 'string', // HH:MM format
  remind_before: 'number', // minutes (15 or 30)
  weekly_days: 'number', // 3-6 days per week
  sunday_closed: 'boolean',
  dark_theme: 'boolean',
  notifications_enabled: 'boolean'
};

// Habit types
export const Habit = {
  id: 'string',
  user_id: 'string',
  name: 'string',
  frequency: 'number', // days per week
  reminder_time: 'string', // HH:MM format
  color: 'string',
  icon: 'string',
  active: 'boolean',
  created_at: 'string'
};

// Daily check-in
export const DailyCheckin = {
  id: 'string',
  user_id: 'string',
  habit_id: 'string',
  date: 'string', // YYYY-MM-DD format
  status: 'completed|missed|pending',
  created_at: 'string'
};

// Streak tracking
export const Streak = {
  id: 'string',
  user_id: 'string',
  habit_id: 'string',
  streak_days: 'number',
  best_streak: 'number',
  consistency_percent: 'number',
  last_reset: 'string',
  updated_at: 'string'
};

// Calendar day status
export const CalendarDay = {
  date: 'string',
  status: 'completed|missed|pending',
  habits: 'array'
};

// Motivational quotes
export const MotivationalQuote = {
  id: 'string',
  text: 'string',
  author: 'string'
};

// Navigation types
export const RootTabParamList = {
  Home: 'undefined',
  Calendar: 'undefined',
  Activity: 'undefined',
  Profile: 'undefined'
};

export const RootStackParamList = {
  Onboarding: 'undefined',
  Main: 'undefined',
  AddHabit: 'undefined',
  EditHabit: 'object',
  Settings: 'undefined'
};

// Theme context
export const ThemeContextType = {
  isDark: 'boolean',
  toggleTheme: 'function'
};
