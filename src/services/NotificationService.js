import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, // Kept for backward compatibility if needed, but adding new ones
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

class NotificationService {
  constructor() {
    this.isInitialized = false;
  }

  // Initialize notification service and request permissions
  async initialize() {
    if (this.isInitialized) return true;

    try {
      console.log('🔔 Initializing NotificationService...');

      // Request permissions
      const { status } = await Notifications.requestPermissionsAsync();

      if (status !== 'granted') {
        console.warn('⚠️ Notification permissions not granted:', status);
        return false;
      }

      console.log('✅ Notification permissions granted');

      // Set up Android notification channels
      if (Platform.OS === 'android') {
        await this.setupNotificationChannels();
      }

      this.isInitialized = true;
      console.log('✅ NotificationService initialized successfully');
      return true;

    } catch (error) {
      console.error('❌ Error initializing NotificationService:', error);
      return false;
    }
  }

  // Set up Android notification channels
  async setupNotificationChannels() {
    try {
      // Gym reminders channel
      await Notifications.setNotificationChannelAsync('gym-reminders', {
        name: 'Gym Reminders',
        description: 'Notifications for your scheduled gym time',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        enableVibrate: true,
      });

      // Habit reminders channel
      await Notifications.setNotificationChannelAsync('habit-reminders', {
        name: 'Habit Reminders',
        description: 'Notifications for your daily habits',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: 'default',
        enableVibrate: true,
      });

      // Streak achievements channel
      await Notifications.setNotificationChannelAsync('streak-achievements', {
        name: 'Streak Achievements',
        description: 'Notifications for your streak milestones',
        importance: Notifications.AndroidImportance.LOW,
        sound: 'default',
        enableVibrate: false,
      });

      console.log('✅ Android notification channels set up');
    } catch (error) {
      console.error('❌ Error setting up notification channels:', error);
    }
  }

  // Schedule gym reminder notification
  async scheduleGymReminder(gymTime, remindBeforeMinutes = 15) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      console.log(`🔔 Scheduling gym reminder for: ${gymTime.toISOString()}, ${remindBeforeMinutes} minutes before`);

      // Cancel existing gym reminder
      await this.cancelGymReminder();

      // Extract hours and minutes from the gym time (Date object)
      const gymHour = gymTime.getHours();
      const gymMinute = gymTime.getMinutes();

      // Calculate trigger time (gymTime - remindBeforeMinutes)
      let triggerHour = gymHour;
      let triggerMinute = gymMinute - remindBeforeMinutes;

      // Handle minute overflow/underflow
      if (triggerMinute < 0) {
        triggerHour = triggerHour - 1;
        triggerMinute = 60 + triggerMinute;
      } else if (triggerMinute >= 60) {
        triggerHour = triggerHour + 1;
        triggerMinute = triggerMinute - 60;
      }

      if (triggerHour < 0) {
        triggerHour = 24 + triggerHour;
      } else if (triggerHour >= 24) {
        triggerHour = triggerHour - 24;
      }

      // Get current local time
      const now = new Date();
      console.log(`⏰ Current time (local): ${now.toString()}`);

      // Create trigger date for today at the calculated LOCAL time
      const triggerDate = new Date();
      triggerDate.setHours(triggerHour, triggerMinute, 0, 0);
      console.log(`⏰ Target trigger time (local): ${triggerDate.toString()}`);

      // Check if the trigger time has passed for today
      // If it has passed, schedule for tomorrow
      if (triggerDate <= now) {
        triggerDate.setDate(triggerDate.getDate() + 1);
        console.log(`⏰ Gym reminder time has passed today, scheduling for tomorrow: ${triggerDate.toString()}`);
      } else {
        console.log(`⏰ Gym reminder time is today, scheduling for: ${triggerDate.toString()}`);
      }

      // Calculate seconds from now until trigger time for logging
      const secondsUntilTrigger = Math.floor((triggerDate.getTime() - now.getTime()) / 1000);
      console.log(`⏰ Seconds until trigger: ${secondsUntilTrigger}`);

      // Use date trigger directly for precise scheduling
      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Gym Time Reminder! 💪',
          body: `Your gym session starts in ${remindBeforeMinutes} minutes. Time to get ready!`,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.HIGH,
          categoryId: 'gym-reminders',
          data: { isGymReminder: true, remindBeforeMinutes },
        },
        trigger: {
          type: 'timeInterval',
          seconds: Math.max(1, secondsUntilTrigger),
          repeats: false,
          channelId: 'gym-reminders',
        },
      });

      console.log(`✅ Gym reminder scheduled for ${triggerHour}:${triggerMinute.toString().padStart(2, '0')} local time on ${triggerDate.toISOString()} (ID: ${identifier})`);
      return identifier;

    } catch (error) {
      console.error('❌ Error scheduling gym reminder:', error);
      return null;
    }
  }

  // Schedule habit reminder notification
  async scheduleHabitReminder(habitName, reminderTime, habitId) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      console.log(`🔔 Scheduling habit reminder for: ${habitName}, time: ${reminderTime}, habitId: ${habitId}`);

      // Cancel existing habit reminder for this habit
      await this.cancelHabitReminder(habitId);

      // Validate reminderTime format
      if (!reminderTime) {
        console.error('❌ Reminder time is empty or undefined');
        return null;
      }

      const [hours, minutes] = reminderTime.split(':');
      const triggerHour = parseInt(hours);
      const triggerMinute = parseInt(minutes);

      if (isNaN(triggerHour) || isNaN(triggerMinute)) {
        console.error('❌ Invalid reminder time format:', reminderTime);
        return null;
      }

      // Get current local time
      const now = new Date();
      console.log(`⏰ Current time (local): ${now.toString()}`);

      // Create trigger date for today at the specified LOCAL time
      const triggerDate = new Date();
      triggerDate.setHours(triggerHour, triggerMinute, 0, 0);
      console.log(`⏰ Target trigger time (local): ${triggerDate.toString()}`);

      // Check if the trigger time has passed for today
      // If it has passed, schedule for tomorrow
      if (triggerDate <= now) {
        triggerDate.setDate(triggerDate.getDate() + 1);
        console.log(`⏰ Reminder time has passed today, scheduling for tomorrow: ${triggerDate.toString()}`);
      } else {
        console.log(`⏰ Reminder time is today, scheduling for: ${triggerDate.toString()}`);
      }

      // Calculate seconds from now until trigger time for verification
      const secondsUntilTrigger = Math.floor((triggerDate.getTime() - now.getTime()) / 1000);
      console.log(`⏰ Seconds until trigger: ${secondsUntilTrigger}`);

      // Ensure we have at least 30 seconds delay to prevent immediate triggering
      // but don't override the actual scheduled time
      if (secondsUntilTrigger < 30) {
        console.log(`⏰ Warning: Scheduled time is very soon (${secondsUntilTrigger}s), but using exact time as requested`);
      }

      // Use date-based trigger for precise scheduling
      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title: `Habit Reminder: ${habitName}`,
          body: `Time to complete your habit: ${habitName}`,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.DEFAULT,
          categoryId: 'habit-reminders',
          data: { habitId, isHabitReminder: true, reminderTime, scheduledAt: now.toISOString() },
        },
        // Use reliable daily trigger
        trigger: {
          type: 'daily',
          channelId: 'habit-reminders',
          hour: triggerHour,
          minute: triggerMinute,
        },
      });

      console.log(`✅ Habit reminder scheduled for ${habitName} at ${triggerHour}:${triggerMinute.toString().padStart(2, '0')} local time (ID: ${identifier})`);
      return identifier;

    } catch (error) {
      console.error('❌ Error scheduling habit reminder:', error);
      return null;
    }
  }

  // Schedule streak achievement notification
  async scheduleStreakAchievement(streakCount, delaySeconds = 2) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title: '🔥 Streak Milestone!',
          body: `Congratulations! You've reached a ${streakCount}-day streak!`,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.LOW,
          categoryId: 'streak-achievements',
        },
        trigger: {
          seconds: delaySeconds,
          repeats: false,
          channelId: 'streak-achievements',
        },
      });

      console.log(`✅ Streak achievement notification scheduled (ID: ${identifier})`);
      return identifier;

    } catch (error) {
      console.error('❌ Error scheduling streak achievement:', error);
      return null;
    }
  }

  // Cancel gym reminder
  async cancelGymReminder() {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      const gymReminders = scheduledNotifications.filter(
        notification => notification.content.categoryId === 'gym-reminders'
      );

      for (const reminder of gymReminders) {
        await Notifications.cancelScheduledNotificationAsync(reminder.identifier);
      }

      if (gymReminders.length > 0) {
        console.log(`✅ Cancelled ${gymReminders.length} gym reminder(s)`);
      }
    } catch (error) {
      console.error('❌ Error canceling gym reminder:', error);
    }
  }

  // Cancel habit reminder
  async cancelHabitReminder(habitId) {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      const habitReminders = scheduledNotifications.filter(
        notification =>
          notification.content.categoryId === 'habit-reminders' &&
          notification.content.data?.habitId === habitId
      );

      for (const reminder of habitReminders) {
        await Notifications.cancelScheduledNotificationAsync(reminder.identifier);
      }

      if (habitReminders.length > 0) {
        console.log(`✅ Cancelled ${habitReminders.length} habit reminder(s) for habit ${habitId}`);
      }
    } catch (error) {
      console.error('❌ Error canceling habit reminder:', error);
    }
  }

  // Cancel all notifications
  async cancelAllNotifications() {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      console.log('✅ All notifications cancelled');
    } catch (error) {
      console.error('❌ Error canceling all notifications:', error);
    }
  }

  // Get notification permissions status
  async getPermissionsStatus() {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      return status;
    } catch (error) {
      console.error('❌ Error getting permissions status:', error);
      return 'undetermined';
    }
  }

  // Get all scheduled notifications
  async getScheduledNotifications() {
    try {
      const notifications = await Notifications.getAllScheduledNotificationsAsync();
      return notifications;
    } catch (error) {
      console.error('❌ Error getting scheduled notifications:', error);
      return [];
    }
  }
}

// Export singleton instance
export default new NotificationService();
