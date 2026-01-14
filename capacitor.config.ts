import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cheran.tracker',
  appName: 'Tracker',
  webDir: 'dist',
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ["google.com"]
    }
  },
  server: {
    url: 'https://tracker-ashen.vercel.app',
    cleartext: true
  }
};

export default config;