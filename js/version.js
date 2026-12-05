/* Single app version. sw.js keeps its own literal (a classic service worker cannot import an ES module):
   its VERSION must be 'agcm-v' + APP_VERSION. scripts/check-release.mjs fails the release if they differ. */
export const APP_VERSION = '1.10.0';
