import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.ainotes',
  appName: 'AiNotes',
  webDir: 'dist/ai-notes-app/browser',
  ios: {
    contentInset: 'automatic',
    limitsNavigationsToAppBoundDomains: false
  },
  server: {
    cleartext: true
  }
};

export default config;
