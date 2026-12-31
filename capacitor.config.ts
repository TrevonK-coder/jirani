import type { CapacitorConfig } from '@capacitor/cli'

// Android (and later iPhone) app shell around the same web app.
// Jirani for now holds all three roles (customer, shop, rider); separate
// store listings (Jirani, Jirani Duka, Jirani Rider) come later.
const config: CapacitorConfig = {
  appId: 'tech.gladtobuild.jirani',
  appName: 'Jirani',
  // Only a small starter page is packed in the app; it opens the live site (see app-shell/index.html).
  webDir: 'app-shell',
  android: {
    backgroundColor: '#0b7a47',
  },
}

export default config
