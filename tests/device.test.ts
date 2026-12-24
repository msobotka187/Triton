import { expect, test } from 'vitest';
import { isHandheld } from '../src/device';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';

test('tells tablets and phones from computers', () => {
  expect(isHandheld({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(true);
  expect(isHandheld({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', maxTouchPoints: 5 })).toBe(true);
  expect(isHandheld({ userAgent: MAC, maxTouchPoints: 5 })).toBe(true); // an iPad
  expect(isHandheld({ userAgent: MAC, maxTouchPoints: 0 })).toBe(false);
  expect(isHandheld({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/141', maxTouchPoints: 10 })).toBe(false);
});
