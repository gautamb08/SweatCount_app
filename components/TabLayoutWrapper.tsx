// Tab Layout Wrapper with Fixed Banner Ad
// Shows banner ad above tab bar on all screens

import React from 'react';
import { View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AdPlaceholder from '../src/components/AdPlaceholder';

interface TabLayoutWrapperProps {
  children: React.ReactNode;
}

const TabLayoutWrapper: React.FC<TabLayoutWrapperProps> = ({ children }) => {
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1 }}>
      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {children}
      </View>
      
      {/* Fixed Banner Ad - Above Tab Bar */}
      <View style={{
        position: 'absolute',
        bottom: 60 + insets.bottom, // Position above tab bar
        left: 0,
        right: 0,
        backgroundColor: '#1a1a1a', // Match tab bar background
        paddingBottom: 8,
        paddingTop: 8,
      } as ViewStyle}>
        <AdPlaceholder type="banner" />
      </View>
    </View>
  );
};

export default TabLayoutWrapper;
