import { supabase } from '../lib/supabase';

export const validateSupabaseConnection = async (retryCount = 2) => {
  console.log('🔍 Validating Supabase connection...');
  
  for (let attempt = 1; attempt <= retryCount; attempt++) {
    try {
      console.log(`🔄 Connection attempt ${attempt}/${retryCount}`);
      
      // Use a simpler health check - just try to get the session
      const { data, error } = await supabase.auth.getSession();
      
      if (error && error.name !== 'AuthRetryableFetchError') {
        console.error(`❌ Supabase connection test failed (attempt ${attempt}):`, error);
        if (attempt === retryCount) {
          return {
            success: false,
            error: error.message,
            details: error
          };
        }
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      
      // If we get here, either the connection works or it's a network error
      if (error?.name === 'AuthRetryableFetchError' || error?.message?.includes('Network request failed')) {
        console.error(`❌ Network error detected (attempt ${attempt}):`, error);
        if (attempt === retryCount) {
          return {
            success: false,
            error: 'Network request failed - please check your internet connection',
            details: error
          };
        }
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }
      
      console.log('✅ Supabase connection successful');
      return {
        success: true,
        message: 'Connection to Supabase is working'
      };
      
    } catch (error) {
      console.error(`❌ Unexpected error during Supabase validation (attempt ${attempt}):`, error);
      
      if (error.name === 'AbortError') {
        console.log('⏰ Connection timeout');
      }
      
      if (attempt === retryCount) {
        return {
          success: false,
          error: error.message || 'Unknown connection error',
          details: error
        };
      }
      
      // Wait before retry
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
};

export const testAuthFlow = async (suppressNoSessionError = false) => {
  console.log('🧪 Testing auth flow...');
  
  try {
    // Check current session
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error || !session) {
      // Only log auth validation error if not suppressing "no session" errors during app startup
      if (!suppressNoSessionError || error) {
        console.error('❌ Auth validation failed:', error?.message || 'No session found');
      }
      return { success: false, error: error?.message || 'No session' };
    }
    
    console.log('📱 Current session status:', {
      hasSession: !!session,
      hasUser: !!session?.user,
      userId: session?.user?.id
    });
    
    return {
      success: true,
      session: {
        hasSession: !!session,
        hasUser: !!session?.user,
        userId: session?.user?.id
      }
    };
    
  } catch (error) {
    console.error('❌ Unexpected error during auth test:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

export const logSupabaseConfig = () => {
  console.log('⚙️ Supabase Configuration:');
  console.log('📍 URL:', process.env.EXPO_PUBLIC_SUPABASE_URL || 'Not configured');
  console.log('🔑 Anon Key:', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ? 'Configured' : 'Not configured');
  
  // Log the actual URL and key from supabase.js (for debugging)
  console.log('📍 Actual URL:', supabase.supabaseUrl);
  console.log('🔑 Key Status:', supabase.supabaseKey ? 'Set' : 'Not set');
};
