# Supabase Authentication Setup Guide

## 🔧 Configuration Steps

### 1. Create Supabase Project
1. Go to [supabase.com](https://supabase.com)
2. Create a new project
3. Note your Project URL and Anonymous Key

### 2. Configure Environment Variables
1. Copy `.env.example` to `.env`
2. Fill in your actual Supabase values:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

### 3. Enable Email Authentication
1. Go to your Supabase Dashboard
2. Navigate to **Authentication** → **Settings**
3. Under **Auth providers**, enable **Email**
4. Configure email confirmation settings:
   - **Confirm email**: Toggle based on your needs
   - If enabled, users must confirm email before signing in
   - If disabled, users can sign in immediately

### 4. Database Setup
Run these SQL commands in your Supabase SQL Editor:

```sql
-- Create user_habits table
CREATE TABLE IF NOT EXISTS user_habits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  reminder_time TEXT,
  color TEXT DEFAULT '#00ff88',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create daily_checkins table
CREATE TABLE IF NOT EXISTS daily_checkins (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  habit_id UUID REFERENCES user_habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'missed')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, habit_id, date)
);

-- Create streaks table
CREATE TABLE IF NOT EXISTS streaks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  streak_days INTEGER DEFAULT 0,
  best_streak INTEGER DEFAULT 0,
  consistency_percent INTEGER DEFAULT 0,
  last_reset TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create user_settings table
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  weekly_gym_days INTEGER DEFAULT 5,
  gym_time TEXT DEFAULT '09:00',
  sunday_closed BOOLEAN DEFAULT false,
  notifications_enabled BOOLEAN DEFAULT true,
  remind_before INTEGER DEFAULT 15,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Set up Row Level Security (RLS)
ALTER TABLE user_habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view their own habits" ON user_habits FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own habits" ON user_habits FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own habits" ON user_habits FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own habits" ON user_habits FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own checkins" ON daily_checkins FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own checkins" ON daily_checkins FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own checkins" ON daily_checkins FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own streaks" ON streaks FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own streaks" ON streaks FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own streaks" ON streaks FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own settings" ON user_settings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own settings" ON user_settings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own settings" ON user_settings FOR UPDATE USING (auth.uid() = user_id);
```

### 5. Test the Configuration

The app includes built-in debugging tools:
- Console logs show detailed authentication flow
- Connection validation runs on app start
- Error messages are specific and actionable

## 🐛 Common Issues & Solutions

### Issue: "Authentication failed. Please try again."
**Causes:**
1. Wrong Supabase URL or keys
2. Email provider not enabled
3. Network connectivity issues
4. Invalid credentials

**Solutions:**
1. Check console logs for detailed error messages
2. Verify URL and keys in `.env` file
3. Ensure Email provider is enabled in Supabase Dashboard
4. Test with valid email/password

### Issue: "Email not confirmed"
**Causes:**
1. Email confirmation is required but not completed
2. Confirmation email not received

**Solutions:**
1. Check email inbox (including spam folder)
2. Disable email confirmation in Supabase Dashboard for testing
3. Use test email services like Mailtrap for development

### Issue: "Network error"
**Causes:**
1. No internet connection
2. Firewall blocking Supabase
3. Incorrect URL

**Solutions:**
1. Check internet connection
2. Verify Supabase URL is correct
3. Test connectivity in browser

## 🔍 Debugging

Enable console logging to see detailed authentication flow:
- Look for 🔐, 📝, 🔑, ✅, ❌ emojis in console
- Check for specific error messages
- Verify session persistence on app reload

## ✅ Success Criteria

- ✅ User can sign up successfully
- ✅ Email confirmation works (if enabled)
- ✅ User can sign in with valid credentials
- ✅ Session persists on app reload
- ✅ Meaningful error messages shown
- ✅ No generic "Authentication failed" unless truly needed

## 🚀 Next Steps

1. Set up your actual Supabase project
2. Configure environment variables
3. Run the database setup SQL
4. Test the authentication flow
5. Deploy to production with real Supabase credentials
