import type { CapacitorConfig } from '@capacitor/cli';

/** Capacitor-Hülle (Android-APK) um die Angular-App. Der Ordner android/ wird bei jedem Build neu erzeugt (siehe scripts/prepare-android.py). */
const config: CapacitorConfig = {
  appId: 'de.muli242.fitnesstrainer',
  appName: 'Fitness Trainer',
  webDir: 'dist/fitness-trainer/browser',
  backgroundColor: '#0f172a',
  server: { androidScheme: 'https' },
  plugins: { LocalNotifications: { smallIcon: 'ic_stat_ft', iconColor: '#22c55e' } },   // Statusleisten-Symbol (Vektor, erzeugt von scripts/prepare-android.py)
};
export default config;
