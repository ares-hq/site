import * as SplashScreen from 'expo-splash-screen';
import LandingPage from '@/components/welcome';

SplashScreen.preventAutoHideAsync();

export default function Index() {
  return <LandingPage />;
}
