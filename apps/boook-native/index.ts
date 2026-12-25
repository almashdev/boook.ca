import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import { glance } from './src/glance';
import { siteOrigin } from './src/session';

// an error never closes the app, and each one reaches the site's own error list (kit native-app, REQ-112)
// The widget check (.github/workflows/widget-shots.yml) builds against its saved site, so reports go there. Its shared step also
// insists on this line, and rewrites it: https://boook.ca/api/client-error
startErrorReports({ url: `${siteOrigin}/api/track`, version: Constants.expoConfig?.version ?? '0' });
// an alert that arrives while the app is closed also renews the widget and the card (REQ-120)
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(App);
