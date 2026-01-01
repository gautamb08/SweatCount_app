import React, { createContext, useContext, useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';

const NetworkContext = createContext();

export const NetworkProvider = ({ children }) => {
  const [isConnected, setIsConnected] = useState(true);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let unsubscribe;

    const initializeNetworkCheck = async () => {
      try {
        console.log('🌐 Initializing network monitoring...');
        
        // Get initial network state
        const initialState = await NetInfo.fetch();
        setIsConnected(initialState.isConnected);
        setIsChecking(false);
        
        console.log('🌐 Initial network state:', initialState.isConnected ? 'Connected' : 'Disconnected');

        // Set up network state listener
        unsubscribe = NetInfo.addEventListener(state => {
          const connected = state.isConnected;
          console.log('🌐 Network state changed:', connected ? 'Connected' : 'Disconnected');
          setIsConnected(connected);
        });

      } catch (error) {
        console.error('❌ Error initializing network monitoring:', error);
        setIsConnected(false);
        setIsChecking(false);
      }
    };

    initializeNetworkCheck();

    // Cleanup subscription on unmount
    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  const retryConnection = async () => {
    try {
      console.log('🔄 Retrying network connection...');
      const state = await NetInfo.fetch();
      setIsConnected(state.isConnected);
      return state.isConnected;
    } catch (error) {
      console.error('❌ Error retrying network connection:', error);
      setIsConnected(false);
      return false;
    }
  };

  const value = {
    isConnected,
    isChecking,
    retryConnection,
  };

  return (
    <NetworkContext.Provider value={value}>
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return context;
};
