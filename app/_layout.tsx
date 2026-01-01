import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import GlobalOverlay from '../src/components/GlobalOverlay';
import { AppProvider } from '../src/contexts/AppContext';
import { AuthProvider } from '../src/contexts/AuthContext';
import { NetworkProvider } from '../src/contexts/NetworkContext';

// Keep the splash screen visible while we initialize the app
SplashScreen.preventAutoHideAsync();

export default function Layout() {
  useEffect(() => {
    // Hide splash screen when app is ready
    // This ensures the splash screen shows properly before transitioning
    const hideSplash = async () => {
      await SplashScreen.hideAsync();
    };

    // Small delay to ensure splash screen is visible
    const timer = setTimeout(hideSplash, 1000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NetworkProvider>
        <AuthProvider>
          <AppProvider>
            <Stack screenOptions={{ headerShown: false }} />
            <GlobalOverlay />
          </AppProvider>
        </AuthProvider>
      </NetworkProvider>
    </GestureHandlerRootView>
  );
}
