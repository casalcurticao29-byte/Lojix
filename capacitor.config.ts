// Configuração pronta para empacotamento Android via Capacitor:
// npx cap init LOJIX com.lojix.app --web-dir=dist
// npx cap add android && npm run build && npx cap sync android
export const capacitorConfig = {
  appId: 'com.lojix.app',
  appName: 'LOJIX',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#02103A',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default capacitorConfig;
