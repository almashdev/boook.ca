// expo-notifications and @react-native-firebase/messaging both set the default notification colour.
// Tell the manifest merger that the app value (the brand colour) wins.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withFirebaseManifestMerge(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = manifest.application[0];
    for (const m of app['meta-data'] || []) {
      if (m.$['android:name'] === 'com.google.firebase.messaging.default_notification_color') {
        m.$['tools:replace'] = 'android:resource';
      }
    }
    return cfg;
  });
};
