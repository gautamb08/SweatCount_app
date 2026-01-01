import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// ✅ Add correct Supabase credentials
const SUPABASE_URL = 'https://xrpejqmypkfyffrqbyju.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhycGVqcW15cGtmeWZmcnFieWp1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIyMjQ4NDIsImV4cCI6MjA3NzgwMDg0Mn0.11vE21cBGehUBt8VPdzPmVq9n3k8N211vUZPiUA7dMs';

// ✅ Warn if missing
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('🚨 Missing Supabase credentials — app cannot connect to database.');
}

// ✅ Initialize Supabase client with AsyncStorage for session persistence and better timeout handling
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    headers: {
      'Accept': 'application/json',
    },
  },
  db: {
    schema: 'public',
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
