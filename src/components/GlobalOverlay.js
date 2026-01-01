import React from 'react';
import { View } from 'react-native';
import LoadingOverlay from './LoadingOverlay';
import NoInternetScreen from './NoInternetScreen';
import { useNetwork } from '../contexts/NetworkContext';
import { useAuth } from '../contexts/AuthContext';

const GlobalOverlay = ({ 
  loadingVisible = false, 
  loadingText = 'Loading...', 
  showNoInternet = false 
}) => {
  const { isConnected, retryConnection } = useNetwork();
  const { globalLoading } = useAuth();

  // Show loading if global loading is active or manual loading is requested
  const shouldShowLoading = globalLoading || loadingVisible;
  
  // Show no internet screen if disconnected and not explicitly hidden
  const shouldShowNoInternet = !isConnected && !showNoInternet;

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}>
      <LoadingOverlay visible={shouldShowLoading} text={loadingText} />
      <NoInternetScreen 
        visible={shouldShowNoInternet} 
        onRetry={retryConnection} 
      />
    </View>
  );
};

export default GlobalOverlay;
