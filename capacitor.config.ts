import type { CapacitorConfig } from '@capacitor/cli'

// Android (and later iPhone) app shell around the same web app.
// Jirani for now holds all three roles (customer, shop, rider); separate
// store listings (Jirani, Jirani Duka, Jirani Rider) come later.
const config: CapacitorConfig = {
  appId: 'tech.gladtobuild.jirani',
  appName: 'Jirani',
  webDir: 'dist',
  android: {
    backgroundColor: '#0b7a47',
  },
}

export default config
