import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'date-fns',
        'recharts',
        '@google/genai',
        'firebase/app',
        'firebase/auth',
        'firebase/analytics',
        'firebase/firestore',
        '@capacitor/core',
        '@capacitor/app',
        '@capacitor/cli',
        '@capawesome/capacitor-live-update',
        '@codetrix-studio/capacitor-google-auth',
        '@capacitor/preferences'
      ]
    }
  }
});