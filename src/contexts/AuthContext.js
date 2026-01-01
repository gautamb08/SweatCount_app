import React, { createContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [globalLoading, setGlobalLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      let retryCount = 0;
      const maxRetries = 3;
      
      try {
        while (retryCount < maxRetries) {
          try {
            console.log(`🔐 Initializing auth session... (attempt ${retryCount + 1}/${maxRetries})`);
            setGlobalLoading(true);
            
            // Get initial session with timeout
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
            
            const { data: { session }, error } = await supabase.auth.getSession();
            
            clearTimeout(timeoutId);
            
            if (error) {
              console.error(`❌ Session retrieval error (attempt ${retryCount + 1}):`, error.message);
              if (retryCount === maxRetries - 1) {
                setUser(null);
                break;
              }
              retryCount++;
              await new Promise(resolve => setTimeout(resolve, 2000));
              continue;
            }
            
            console.log('✅ Session found:', session ? 'Active' : 'None');
            setUser(session?.user ?? null);
            break; // Success, exit retry loop
            
          } catch (error) {
            console.error(`❌ Auth initialization error (attempt ${retryCount + 1}):`, error.message);
            
            if (error.name === 'AbortError') {
              console.log('⏰ Auth session timeout');
            }
            
            if (retryCount === maxRetries - 1) {
              setUser(null);
              break;
            }
            retryCount++;
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }

        // Set up auth state change listener
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
          async (event, session) => {
            console.log('🔄 Auth state changed:', event, session ? 'Session exists' : 'No session');
            
            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
              setUser(session?.user ?? null);
            } else if (event === 'SIGNED_OUT') {
              setUser(null);
            } else if (event === 'USER_UPDATED') {
              setUser(session?.user ?? null);
            }
          }
        );

        setSessionChecked(true);

        // Cleanup subscription on unmount
        return () => {
          if (subscription) {
            subscription.unsubscribe();
          }
        };
        
      } catch (error) {
        console.error('❌ AuthContext initialization error:', error.message);
        setUser(null);
        setSessionChecked(true);
      } finally {
        setLoading(false);
        setGlobalLoading(false);
      }
    };

    initAuth();
  }, []);

  const signOut = async () => {
    try {
      console.log('🔓 Signing out...');
      setGlobalLoading(true);
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        // Only throw error if it's not a "no session" error
        if (!error.message?.includes('no session') && !error.message?.includes('not found')) {
          console.error('❌ SignOut error:', error.message);
          throw error;
        }
      }
      
      console.log('✅ Signed out successfully');
      // User will be redirected automatically by onAuthStateChange listener
    } catch (error) {
      console.error('❌ SignOut error:', error.message);
      // Don't throw for no-session cases, handle gracefully
      if (!error.message?.includes('no session') && !error.message?.includes('not found')) {
        throw error;
      }
    } finally {
      setGlobalLoading(false);
    }
  };

  const value = { 
    user, 
    setUser, 
    loading, 
    sessionChecked,
    globalLoading,
    setGlobalLoading,
    signOut 
  };
  
  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = React.useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};


