import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');

/** Once a native stack is on the screen, its top screen decides the clock's colour on an iPhone (react-native-screens takes the
 *  question over from the app's first view), so a StatusBar with a colour of its own does nothing there. Who sets one tells the stack. */
test('a clock colour is also said to the native stack', () => {
  const app = read('../App.tsx');
  const own = app.match(/<StatusBar style=(?!"auto")/g) ?? [];
  assert.ok(own.length > 0);
  assert.match(app, /<S\.Navigator screenOptions=\{\{[^}]*statusBarStyle: [^}]*'inverted'/);
  assert.match(read('../node_modules/react-native-screens/ios/UIViewController+RNScreens.mm'), /childViewControllerForStatusBarStyle/, 'react-native-screens no longer takes the clock over: this can go');
});
