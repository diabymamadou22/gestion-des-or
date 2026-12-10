import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectPlatformInfo,
  getAppleStatusBarStyle,
  getThemeColorHex,
  parseAppLaunchParams,
  shouldUseDesktopShell,
} from './pwaHelpers.ts';

test('detectPlatformInfo identifies iPhone Safari and standalone mode', () => {
  const browser = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    navigatorPlatform: 'iPhone',
    maxTouchPoints: 5,
    matchMediaStandalone: false,
    navigatorStandalone: false,
  });
  assert.equal(browser.platform, 'ios');
  assert.equal(browser.isIOS, true);
  assert.equal(browser.isAndroid, false);
  assert.equal(browser.isStandalone, false);
  assert.equal(browser.isIosNonSafari, false);

  const standalone = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    navigatorPlatform: 'iPhone',
    maxTouchPoints: 5,
    navigatorStandalone: true,
  });
  assert.equal(standalone.isStandalone, true);
});

test('detectPlatformInfo identifies iPadOS desktop UA and iOS Chrome/WhatsApp', () => {
  const ipad = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    navigatorPlatform: 'MacIntel',
    maxTouchPoints: 5,
  });
  assert.equal(ipad.platform, 'ios');
  assert.equal(ipad.isIOS, true);

  const iosChrome = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
    navigatorPlatform: 'iPhone',
    maxTouchPoints: 5,
  });
  assert.equal(iosChrome.isIOS, true);
  assert.equal(iosChrome.isIosNonSafari, true);

  const iosWhatsapp = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) WhatsApp/2.24.10 Mobile/15E148',
    navigatorPlatform: 'iPhone',
    maxTouchPoints: 5,
  });
  assert.equal(iosWhatsapp.isInAppBrowser, true);
  assert.equal(iosWhatsapp.isIosNonSafari, true);
});

test('detectPlatformInfo identifies Android Chrome, TWA, and Desktop', () => {
  const android = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    navigatorPlatform: 'Linux armv8l',
    maxTouchPoints: 5,
    matchMediaStandalone: true,
  });
  assert.equal(android.platform, 'android');
  assert.equal(android.isAndroid, true);
  assert.equal(android.isStandalone, true);
  assert.equal(android.isIosNonSafari, false);

  const desktop = detectPlatformInfo({
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    navigatorPlatform: 'Linux x86_64',
    maxTouchPoints: 0,
  });
  assert.equal(desktop.platform, 'desktop');
  assert.equal(desktop.isStandalone, false);
});

test('parseAppLaunchParams extracts valid PWA shortcut tabs and actions safely', () => {
  assert.deepEqual(parseAppLaunchParams('?action=buy'), { initialTransactionType: 'buy' });
  assert.deepEqual(parseAppLaunchParams('?action=sell'), { initialTransactionType: 'sell' });
  assert.deepEqual(parseAppLaunchParams('?tab=cash'), { initialTab: 'cash' });
  assert.deepEqual(parseAppLaunchParams('?tab=invalid&action=hack'), {});
  assert.deepEqual(parseAppLaunchParams(''), {});
});

test('shouldUseDesktopShell keeps desktop computers in sidebar mode and phones in mobile mode', () => {
  assert.equal(shouldUseDesktopShell({ viewportWidth: 1280, platform: 'desktop' }), true);
  assert.equal(shouldUseDesktopShell({ viewportWidth: 700, platform: 'desktop' }), true);
  assert.equal(shouldUseDesktopShell({ viewportWidth: 540, platform: 'desktop' }), true);
  assert.equal(shouldUseDesktopShell({ viewportWidth: 390, platform: 'ios' }), false);
  assert.equal(shouldUseDesktopShell({ viewportWidth: 412, platform: 'android' }), false);
  assert.equal(shouldUseDesktopShell({ viewportWidth: 820, platform: 'ios' }), true);
});

test('theme color helpers return header-matched hex codes and iOS bar styles', () => {
  assert.equal(getThemeColorHex('daylight'), '#ffffff');
  assert.equal(getThemeColorHex('dark'), '#0f172b');
  assert.equal(getAppleStatusBarStyle('daylight'), 'default');
  assert.equal(getAppleStatusBarStyle('dark'), 'black-translucent');
});
