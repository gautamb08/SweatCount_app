import { Redirect } from 'expo-router';
import { useAuth } from '@/src/contexts/AuthContext';
import SignInScreen from '@/src/screens/SignInScreen';
import LoadingScreen from '@/src/components/LoadingScreen';

export default function SignInPage() {
  const { user, loading, sessionChecked } = useAuth();

  // Show loading screen while checking session
  if (loading || !sessionChecked) {
    return <LoadingScreen />;
  }

  // Redirect to main app if user is authenticated
  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  // Show sign in screen if not authenticated
  return <SignInScreen />;
}
