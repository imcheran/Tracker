import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cheran.tracker',
  appName: 'Tracker',
  webDir: 'dist',
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
      // IMPORTANT: Replace this with your Web Client ID from Google Cloud Console
      serverClientId: 'REPLACE_WITH_YOUR_WEB_CLIENT_ID.apps.googleusercontent.com', 
      forceCodeForRefreshToken: true,
    },
  },
  server: {
    url: 'https://tracker-ashen.vercel.app',
    cleartext: true
  }
};

export default config;