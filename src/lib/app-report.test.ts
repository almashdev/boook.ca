import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorReport } from '@almash/kit/src/native-app/report-error.ts';
import { fromPhoneApp } from './app-report.ts';

test('REQ-112: what the phone app sends is known as its report, a page view or a browser error is not', () => {
  const r = errorReport(new Error('x is not a function'), { path: '/account', version: '1.0.0', platform: 'android' }, new Set())!;
  assert.equal(fromPhoneApp({ k: 'client_error', ...r }), true);
  assert.equal(fromPhoneApp({ k: 'page_view', ...r }), false);
  assert.equal(fromPhoneApp({ k: 'client_error', message: 'x is undefined', path: '/' }), false);
  assert.equal(fromPhoneApp(null), false);
});
