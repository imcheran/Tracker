import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cheran.tracker',
  appName: 'Tracker',
  webDir: 'dist',
  server: {
    url: 'https://tracker-ashen.vercel.app',
    cleartext: true
  }
};

export default config;