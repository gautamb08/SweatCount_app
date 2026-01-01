import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { Pedometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
    Alert,
    Animated,
    Dimensions,
    Linking,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { theme } from '../../constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';

const { width: screenWidth } = Dimensions.get('window');
const cardWidth = screenWidth - 40;

const ActivityScreen = () => {
  const { user } = useAuth();
  
  // Step Counter State
  const [stepCount, setStepCount] = useState(0);
  const [isPedometerAvailable, setIsPedometerAvailable] = useState(false);
  const [stepGoal] = useState(6000);
  
  // Meditation Timer State
  const [meditationTime, setMeditationTime] = useState(180); // 3 minutes default
  const [timeLeft, setTimeLeft] = useState(180);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const timerRef = useRef(null);
  const progressAnimation = useRef(new Animated.Value(1)).current;
  
  // Meditation Sessions
  const meditationSessions = [
    { id: 1, name: 'Mind Refreshing', duration: '3 min', seconds: 180 },
    { id: 2, name: 'Deep Detox', duration: '5 min', seconds: 300 },
    { id: 3, name: 'Focus Builder', duration: '10 min', seconds: 600 },
    { id: 4, name: 'Calming Breath', duration: '4 min', seconds: 240 },
    { id: 5, name: 'Anti-Stress Session', duration: '8 min', seconds: 480 },
    { id: 6, name: 'Deep Relaxation', duration: '12 min', seconds: 720 },
  ];
  
  // Sound state
  const [sound, setSound] = useState();
  const [isMuted, setIsMuted] = useState(false);
  
  // Step Counter Functions
  const subscriptionRef = useRef(null);
  const lastStepCount = useRef(0);
  
  useEffect(() => {
    requestPermissionsAndSubscribe();
    return () => {
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
      }
    };
  }, []);

  const requestPermissionsAndSubscribe = async () => {
    try {
      console.log('🚶 Initializing pedometer...');
      
      // Request Activity Recognition permission (required for Android 10+)
      if (Platform.OS === 'android') {
        console.log('🚶 Requesting Activity Recognition permission...');
        
        try {
          const { status } = await Pedometer.requestPermissionsAsync();
          console.log('🚶 Activity Recognition permission status:', status);
          
          if (status !== 'granted') {
            Alert.alert(
              'Permission Required',
              'Activity Recognition permission is required for step counting. Please enable it in device settings.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() }
              ]
            );
            setIsPedometerAvailable(false);
            return;
          }
        } catch (permError) {
          console.error('🚶 Permission request failed:', permError);
          Alert.alert(
            'Permission Error',
            'Unable to request Activity Recognition permission. Step counting may not work properly.',
            [{ text: 'OK' }]
          );
        }
      }

      // Subscribe to pedometer
      await subscribeToPedometer();
    } catch (error) {
      console.error('🚶 Error requesting permissions:', error);
      setIsPedometerAvailable(false);
    }
  };

  const subscribeToPedometer = async () => {
    try {
      console.log('🚶 Checking pedometer availability...');
      
      // First check if pedometer is available
      const isAvailable = await Pedometer.isAvailableAsync();
      setIsPedometerAvailable(isAvailable);
      console.log('🚶 Pedometer available:', isAvailable);
      
      if (isAvailable) {
        // Start with step count 0 and use watchStepCount only
        console.log('🚶 Starting step detection with watchStepCount...');
        setStepCount(0);
        lastStepCount.current = 0;
        
        // Use watchStepCount for real-time step detection
        const subscription = Pedometer.watchStepCount(result => {
          console.log('🚶 watchStepCount update received:', result);
          
          if (result && typeof result.steps === 'number') {
            const currentSteps = result.steps;
            
            // watchStepCount returns steps since app start
            // We track the cumulative total
            if (currentSteps > lastStepCount.current) {
              const newSteps = currentSteps - lastStepCount.current;
              setStepCount(prev => prev + newSteps);
              lastStepCount.current = currentSteps;
              console.log('🚶 Steps increased by:', newSteps, 'Total:', stepCount + newSteps);
            }
          } else {
            console.log('🚶 Invalid step data from watchStepCount:', result);
          }
        });
        
        subscriptionRef.current = subscription;
        console.log('🚶 Step detection subscription started');
        
        // Check if watchStepCount is working after 15 seconds
        setTimeout(() => {
          if (stepCount === 0) {
            console.log('🚶 No steps detected yet - this may indicate permission or sensor issues');
            Alert.alert(
              'Step Detection Issue',
              'No steps detected. Please ensure:\n• Activity Recognition permission is granted\n• Phone is carried while walking\n• Motion sensors are enabled',
              [{ text: 'OK' }]
            );
          } else {
            console.log('🚶 Step detection is working');
          }
        }, 15000);
        
        return subscription;
        
      } else {
        console.log('🚶 Pedometer not available on this device');
        Alert.alert(
          'Pedometer Not Available',
          'Step counting is not available on this device. This may be due to hardware limitations.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('🚶 Error accessing pedometer:', error);
      setIsPedometerAvailable(false);
      Alert.alert(
        'Pedometer Error',
        'Unable to access step counter. Please check:\n• Activity Recognition permission is granted\n• Device has step sensor\n• Motion sensors are enabled',
        [{ text: 'OK' }]
      );
    }
  };

  const calculateCalories = () => {
    return Math.round(stepCount * 0.04);
  };

  const calculateDistance = () => {
    return (stepCount * 0.0008).toFixed(2);
  };

  // Manual step refresh function - now only shows status, no artificial steps
  const refreshStepCount = async () => {
    try {
      console.log('🚶 Manual step count refresh triggered');
      console.log('🚶 Current step count:', stepCount);
      
      // Provide haptic feedback
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      // Show current status without adding artificial steps
      Alert.alert(
        'Step Counter Status',
        `Current steps: ${stepCount.toLocaleString()}\n\nReal step detection is active.\n\nIf steps aren't increasing:\n• Walk with your phone\n• Check Activity Recognition permission\n• Ensure motion sensors are enabled`,
        [{ text: 'OK' }]
      );
      
    } catch (error) {
      console.error('🚶 Error in manual step refresh:', error);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  // Test function - now only shows sensor status, no artificial steps
  const simulateSteps = async () => {
    try {
      console.log('🚶 Checking sensor status...');
      
      // Provide haptic feedback
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      // Show sensor status without adding artificial steps
      Alert.alert(
        'Sensor Status',
        `Pedometer Available: ${isPedometerAvailable ? 'Yes' : 'No'}\nCurrent steps: ${stepCount.toLocaleString()}\n\nSensor is active and waiting for real steps.\nWalk with your phone to see steps increase.`,
        [{ text: 'OK' }]
      );
    } catch (error) {
      console.error('🚶 Error checking sensor status:', error);
    }
  };

  // Load sound for timer completion
  useEffect(() => {
    async function loadSound() {
      try {
        console.log('🔊 Loading sound...');
        
        // Ensure audio is enabled
        await Audio.setAudioModeAsync({
          staysActiveInBackground: true,
          playsInSilentModeIOS: true,
        });
        
        // Create and load the sound using expo-av API
        const { sound } = await Audio.Sound.createAsync(
          require('../../assets/sounds/beep.mp3')
        );
        
        console.log('✅ Sound loaded successfully');
        setSound(sound);
      } catch (error) {
        console.log('❌ Could not load sound', error);
      }
    }

    loadSound();

    return () => {
      if (sound) {
        sound.unloadAsync();
      }
    };
  }, []);

  const playCompletionSound = async () => {
    try {
      console.log('🔊 Playing completion sound...');
      if (sound) {
        await sound.setPositionAsync(0);
        await sound.playAsync();
        console.log('✅ Sound played successfully');
      } else {
        console.log('❌ No sound object available');
      }
      // Also trigger haptic feedback
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.log('❌ Could not play sound', error);
    }
  };

  // Meditation Timer Functions
  useEffect(() => {
    if (isTimerRunning && timeLeft > 0) {
      timerRef.current = setTimeout(() => {
        setTimeLeft(timeLeft - 1);
        updateProgress();
      }, 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      handleTimerComplete();
    }
    
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [isTimerRunning, timeLeft]);

  const updateProgress = () => {
    const progress = timeLeft / meditationTime;
    Animated.timing(progressAnimation, {
      toValue: progress,
      duration: 1000,
      useNativeDriver: true,
    }).start();
  };

  const handleTimerComplete = () => {
    setIsTimerRunning(false);
    playCompletionSound();
    Alert.alert('Session Complete', 'Great job! Your meditation session is complete.');
  };

  const startTimer = () => {
    setIsTimerRunning(true);
  };

  const pauseTimer = () => {
    setIsTimerRunning(false);
  };

  const resetTimer = () => {
    setIsTimerRunning(false);
    setTimeLeft(meditationTime);
    progressAnimation.setValue(1);
  };

  const setPresetTime = (seconds) => {
    setIsTimerRunning(false);
    setMeditationTime(seconds);
    setTimeLeft(seconds);
    progressAnimation.setValue(1);
  };

  const getStepProgress = () => {
    return Math.min((stepCount / stepGoal) * 100, 100);
  };

  const handleSessionPress = (session) => {
    setPresetTime(session.seconds);
    Alert.alert('Session Selected', `${session.name} (${session.duration}) timer is ready. Press Start to begin.`);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const CircularProgress = ({ size, progress, strokeWidth = 8, children }) => {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const strokeDashoffset = circumference - (progress / 100) * circumference;

    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute' }}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: strokeWidth,
              borderColor: theme.colors.border,
            }}
          />
        </View>
        <View style={{ position: 'absolute' }}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: strokeWidth,
              borderColor: '#00ff88',
              borderTopColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: 'transparent',
              transform: [{ rotate: '-90deg' }],
            }}
          />
        </View>
        {children}
      </View>
    );
  };

  const MeditationCircularProgress = ({ size, timeLeft, totalTime, children }) => {
    const progress = timeLeft / totalTime;
    const strokeWidth = 8;
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const strokeDashoffset = circumference - progress * circumference;

    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute' }}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: strokeWidth,
              borderColor: theme.colors.border,
            }}
          />
        </View>
        <Animated.View
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: strokeWidth,
            borderColor: '#00ff88',
            borderTopColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: 'transparent',
            transform: [
              { rotate: '-90deg' },
              {
                rotate: progressAnimation.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['180deg', '0deg'],
                }),
              },
            ],
          }}
        />
        {children}
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Step Counter Card */}
      <View style={[styles.card, styles.stepCounterCard]}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Step Counter</Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity 
              style={styles.testButton} 
              onPress={simulateSteps}
              activeOpacity={0.7}
            >
              <Ionicons name="information-circle" size={20} color="#ff6b6b" />
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.refreshButton} 
              onPress={refreshStepCount}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={20} color="#00ff88" />
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.stepCounterContainer}>
          <CircularProgress size={180} progress={getStepProgress()}>
            <View style={styles.stepInfo}>
              <Text style={styles.stepCount}>{stepCount.toLocaleString()}</Text>
              <Text style={styles.stepGoal}>/ {stepGoal.toLocaleString()}</Text>
              <Text style={styles.stepPercentage}>{Math.round(getStepProgress())}%</Text>
            </View>
          </CircularProgress>
          
          <View style={styles.stepStats}>
            <View style={styles.statItem}>
              <Ionicons name="flame" size={20} color="#ff6b6b" />
              <Text style={styles.statText}>{calculateCalories()} kcal</Text>
            </View>
            <View style={styles.statItem}>
              <Ionicons name="walk" size={20} color="#4ecdc4" />
              <Text style={styles.statText}>{calculateDistance()} km</Text>
            </View>
          </View>
        </View>
        
        {!isPedometerAvailable && (
          <Text style={styles.unavailableText}>Step counter not available on this device</Text>
        )}
      </View>

      {/* Meditation Timer Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Meditation Timer</Text>
        
        <View style={styles.timerContainer}>
          <MeditationCircularProgress size={180} timeLeft={timeLeft} totalTime={meditationTime}>
            <View style={styles.timerInfo}>
              <Text style={styles.timerText}>{formatTime(timeLeft)}</Text>
            </View>
          </MeditationCircularProgress>
          
          <View style={styles.timerControls}>
            <View style={styles.presetButtons}>
              {[60, 180, 300, 600, 900].map((seconds) => (
                <TouchableOpacity
                  key={seconds}
                  style={[
                    styles.presetButton,
                    meditationTime === seconds && styles.presetButtonActive,
                  ]}
                  onPress={() => setPresetTime(seconds)}
                >
                  <Text style={styles.presetButtonText}>
                    {seconds / 60}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            
            <View style={styles.controlButtons}>
              {!isTimerRunning ? (
                <TouchableOpacity style={styles.startButton} onPress={startTimer}>
                  <Ionicons name="play" size={20} color={theme.colors.text} />
                  <Text style={styles.controlButtonText}>Start</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.pauseButton} onPress={pauseTimer}>
                  <Ionicons name="pause" size={20} color={theme.colors.text} />
                  <Text style={styles.controlButtonText}>Pause</Text>
                </TouchableOpacity>
              )}
              
              <TouchableOpacity style={styles.resetButton} onPress={resetTimer}>
                <Ionicons name="refresh" size={20} color={theme.colors.text} />
                <Text style={styles.controlButtonText}>Reset</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* Meditation Sessions Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mind Sessions</Text>
        <View style={styles.sessionsContainer}>
          {meditationSessions.map((session) => (
            <TouchableOpacity
              key={session.id}
              style={styles.sessionCard}
              onPress={() => handleSessionPress(session)}
              activeOpacity={0.7}
            >
              <View style={styles.sessionInfo}>
                <Text style={styles.sessionName}>{session.name}</Text>
                <Text style={styles.sessionDuration}>{session.duration}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    padding: theme.spacing.md,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.lg,
    ...theme.shadows.md,
  },
  stepCounterCard: {
    marginTop: theme.spacing.lg,
  },
  cardTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.lg,
    flex: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.lg,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshButton: {
    backgroundColor: 'rgba(0, 255, 136, 0.1)',
    borderRadius: 20,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 136, 0.3)',
  },
  testButton: {
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderRadius: 20,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
  },
  stepCounterContainer: {
    alignItems: 'center',
  },
  stepInfo: {
    alignItems: 'center',
  },
  stepCount: {
    ...theme.typography.h1,
    color: theme.colors.text,
    fontSize: 36,
    fontWeight: 'bold',
  },
  stepGoal: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    fontSize: 16,
  },
  stepPercentage: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontSize: 14,
    marginTop: theme.spacing.xs,
  },
  stepStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: theme.spacing.lg,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
  },
  statText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginLeft: theme.spacing.xs,
    fontWeight: '600',
  },
  unavailableText: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    textAlign: 'center',
    marginTop: theme.spacing.md,
  },
  timerContainer: {
    alignItems: 'center',
  },
  timerInfo: {
    alignItems: 'center',
  },
  timerText: {
    ...theme.typography.h1,
    color: theme.colors.text,
    fontSize: 32,
    fontWeight: 'bold',
  },
  timerControls: {
    width: '100%',
    marginTop: theme.spacing.lg,
  },
  presetButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  presetButton: {
    backgroundColor: theme.colors.surface,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.sm,
    minWidth: 40,
    alignItems: 'center',
  },
  presetButtonActive: {
    backgroundColor: theme.colors.primary,
  },
  presetButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  controlButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.md,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
  },
  pauseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffa500',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
  },
  controlButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginLeft: theme.spacing.xs,
    fontWeight: '600',
  },
  sessionsContainer: {
    gap: theme.spacing.sm,
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sessionInfo: {
    flex: 1,
  },
  sessionName: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  sessionDuration: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
});

export default ActivityScreen;
