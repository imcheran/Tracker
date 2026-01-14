import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cheran.tracker',
  appName: 'Tracker',
  webDir: 'dist',
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
      serverClientId: '965709257556-i7958klip6ut3mb5fgaffh2p55q3attn.apps.googleusercontent.com', 
      forceCodeForRefreshToken: true,
    },
  },
  server: {
    url: 'https://tracker-ashen.vercel.app',
    cleartext: true
  }
};

export default config;