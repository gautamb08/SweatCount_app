import NetInfo from '@react-native-community/netinfo';

export const checkNetworkConnectivity = async () => {
  try {
    const state = await NetInfo.fetch();
    return {
      isConnected: state.isConnected,
      isInternetReachable: state.isInternetReachable,
      type: state.type,
      details: state
    };
  } catch (error) {
    console.error('❌ Error checking network connectivity:', error);
    return {
      isConnected: false,
      isInternetReachable: false,
      type: 'unknown',
      error: error.message
    };
  }
};

export const waitForNetwork = (timeout = 30000) => {
  return new Promise((resolve) => {
    let resolved = false;
    
    const checkConnection = async () => {
      if (resolved) return;
      
      const state = await NetInfo.fetch();
      if (state.isConnected && state.isInternetReachable) {
        resolved = true;
        resolve(true);
        return;
      }
    };
    
    // Check immediately
    checkConnection();
    
    // Set up listener
    const unsubscribe = NetInfo.addEventListener(state => {
      if (!resolved && state.isConnected && state.isInternetReachable) {
        resolved = true;
        unsubscribe();
        resolve(true);
      }
    });
    
    // Timeout after specified duration
    setTimeout(() => {
      if (!resolved) {
        resolved = true;
        unsubscribe();
        resolve(false);
      }
    }, timeout);
  });
};

export const testBasicConnectivity = async () => {
  try {
    // Try to fetch a simple, reliable endpoint
    const response = await fetch('https://httpbin.org/get', {
      method: 'GET',
      timeout: 5000,
      headers: {
        'Accept': 'application/json',
      }
    });
    
    return {
      success: response.ok,
      status: response.status,
      message: response.ok ? 'Basic connectivity working' : 'HTTP error'
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      message: 'Basic connectivity test failed'
    };
  }
};
