import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { theme } from '../constants/theme';

const LoadingScreen = () => {
  return (
    <View style={{ 
      flex: 1, 
      backgroundColor: theme.colors.background,
      justifyContent: 'center',
      alignItems: 'center'
    }}>
      <ActivityIndicator 
        size="large" 
        color={theme.colors.primary} 
      />
    </View>
  );
};

export default LoadingScreen;
