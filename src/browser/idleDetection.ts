import type { Page } from 'playwright';
import type { IdleCallbackInfo, TimingInfo } from '../types.js';

/**
 * Script to inject into page for tracking requestIdleCallback usage
 * This helps us understand when the page considers itself "idle"
 */
export const IDLE_TRACKING_SCRIPT = `
(function() {
  // Initialize tracking
  window.__idleCallbacks = [];
  window.__googlebotSimulator = { ready: false, errors: [] };

  // Store original function
  const originalRIC = window.requestIdleCallback;

  if (originalRIC) {
    // Override requestIdleCallback to track calls
    window.requestIdleCallback = function(callback, options) {
      const id = originalRIC(function(deadline) {
        try {
          window.__idleCallbacks.push({
            timestamp: Date.now(),
            timeRemaining: deadline.timeRemaining(),
            didTimeout: deadline.didTimeout
          });
        } catch (e) {
          window.__googlebotSimulator.errors.push('Error tracking idle callback: ' + e.message);
        }
        callback(deadline);
      }, options);
      return id;
    };
  }

  // Mark ready once page is interactive
  if (document.readyState === 'complete') {
    window.__googlebotSimulator.ready = true;
  } else {
    window.addEventListener('load', function() {
      window.__googlebotSimulator.ready = true;
    });
  }
})();
`;

/**
 * Inject idle tracking script into page before any other scripts run
 */
export async function injectIdleTracking(page: Page): Promise<void> {
  await page.addInitScript(IDLE_TRACKING_SCRIPT);
}

/**
 * Wait for page to reach idle state, simulating Googlebot's behavior
 *
 * Googlebot is believed to use a combination of:
 * 1. Network idle (no pending requests)
 * 2. Main thread idle (requestIdleCallback)
 * 3. A maximum timeout
 */
export async function waitForIdle(
  page: Page,
  options: {
    idleTimeout?: number;
    maxWaitTime?: number;
  } = {}
): Promise<{ timing: Partial<TimingInfo>; idleCallbacks: IdleCallbackInfo[] }> {
  const { idleTimeout = 5000, maxWaitTime = 10000 } = options;

  const navigationStart = Date.now();
  let domContentLoaded = 0;
  let idleDetected = 0;

  // Wait for DOMContentLoaded
  try {
    await page.waitForLoadState('domcontentloaded', { timeout: maxWaitTime });
    domContentLoaded = Date.now();
  } catch {
    // Continue even if timeout - capture what we can
  }

  // Wait for load event
  try {
    await page.waitForLoadState('load', { timeout: maxWaitTime - (Date.now() - navigationStart) });
  } catch {
    // Continue even if timeout
  }

  // Wait for network to be mostly idle
  try {
    await page.waitForLoadState('networkidle', {
      timeout: Math.max(1000, maxWaitTime - (Date.now() - navigationStart)),
    });
  } catch {
    // Network may never fully idle, continue
  }

  // Additional wait to allow requestIdleCallback to fire
  // This simulates Googlebot waiting for the main thread to be idle
  const remainingTime = Math.max(0, idleTimeout - (Date.now() - navigationStart));
  if (remainingTime > 0) {
    await page.waitForTimeout(Math.min(remainingTime, idleTimeout));
  }

  idleDetected = Date.now();

  // Retrieve idle callback data from page
  const idleCallbacks: IdleCallbackInfo[] = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((window as any).__idleCallbacks as any[]) || [];
  });

  const timing: Partial<TimingInfo> = {
    navigationStart,
    domContentLoaded: domContentLoaded || navigationStart,
    idleDetected,
    totalTime: idleDetected - navigationStart,
  };

  // Calculate first idle callback time if any occurred
  if (idleCallbacks.length > 0) {
    timing.firstIdleCallback = idleCallbacks[0].timestamp - navigationStart;
  }

  return { timing, idleCallbacks };
}

/**
 * Get detailed performance timing from the page using Navigation Timing API
 */
export async function getPerformanceTiming(page: Page): Promise<Record<string, number>> {
  return await page.evaluate(() => {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (entries.length === 0) {
      return {
        redirectTime: 0,
        dnsLookup: 0,
        tcpConnection: 0,
        serverResponse: 0,
        domInteractive: 0,
        domContentLoaded: 0,
        domComplete: 0,
        loadEvent: 0,
        totalTime: 0,
      };
    }

    const timing = entries[0];

    return {
      // Navigation timing
      redirectTime: timing.redirectEnd - timing.redirectStart,
      dnsLookup: timing.domainLookupEnd - timing.domainLookupStart,
      tcpConnection: timing.connectEnd - timing.connectStart,
      serverResponse: timing.responseEnd - timing.requestStart,

      // DOM timing
      domInteractive: timing.domInteractive,
      domContentLoaded: timing.domContentLoadedEventEnd,
      domComplete: timing.domComplete,

      // Load timing
      loadEvent: timing.loadEventEnd,

      // Total time
      totalTime: timing.loadEventEnd,
    };
  });
}
