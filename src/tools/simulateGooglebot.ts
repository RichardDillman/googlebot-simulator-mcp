import { chromium, Browser, BrowserContext, Page } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';
import type {
  SimulateGooglebotInput,
  SimulateGooglebotOutput,
  PageResult,
  CapturedEvent,
  TimingInfo,
  IdleCallbackInfo,
} from '../types.js';
import { getGooglebotProfile } from '../browser/googlebotProfile.js';
import { injectIdleTracking, waitForIdle } from '../browser/idleDetection.js';
import { setupEventInterceptorWithResponse } from '../browser/eventInterceptor.js';

/**
 * Main tool implementation: Simulate Googlebot crawling a page
 */
export async function simulateGooglebot(
  input: SimulateGooglebotInput
): Promise<SimulateGooglebotOutput> {
  const urls = Array.isArray(input.urls) ? input.urls : [input.urls];
  const options = {
    userAgent: input.options?.userAgent ?? 'desktop',
    idleTimeout: input.options?.idleTimeout ?? 5000,
    maxWaitTime: input.options?.maxWaitTime ?? 10000,
    captureScreenshot: input.options?.captureScreenshot ?? true,
    screenshotDir: input.options?.screenshotDir ?? process.cwd(),
  };

  const results: PageResult[] = [];
  let browser: Browser | null = null;

  try {
    // Launch browser
    browser = await chromium.launch({
      headless: true,
    });

    // Process each URL
    for (const url of urls) {
      const result = await processUrl(browser, url, input.eventPattern, options);
      results.push(result);
    }
  } finally {
    if (browser) {
      await browser.close();
    }
  }

  // Calculate summary
  const passed = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;
  const totalEventsCaptured = results.reduce((sum, r) => sum + r.eventsFired.length, 0);

  return {
    results,
    summary: {
      totalUrls: urls.length,
      passed,
      failed,
      totalEventsCaptured,
    },
  };
}

/**
 * Process a single URL
 */
async function processUrl(
  browser: Browser,
  url: string,
  eventPattern: SimulateGooglebotInput['eventPattern'],
  options: {
    userAgent: 'desktop' | 'mobile';
    idleTimeout: number;
    maxWaitTime: number;
    captureScreenshot: boolean;
    screenshotDir: string;
  }
): Promise<PageResult> {
  const errors: string[] = [];
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let capturedEvents: CapturedEvent[] = [];
  let timing: Partial<TimingInfo> = {};
  let idleCallbacks: IdleCallbackInfo[] = [];
  let screenshotPath: string | undefined;
  let renderedHtml: string | undefined;

  try {
    // Get Googlebot profile
    const profile = getGooglebotProfile(options.userAgent);

    // Create context with Googlebot settings
    context = await browser.newContext({
      userAgent: profile.userAgent,
      viewport: profile.viewport,
      deviceScaleFactor: profile.deviceScaleFactor,
      isMobile: profile.isMobile,
      hasTouch: profile.hasTouch,
      // Disable some features that Googlebot wouldn't have
      javaScriptEnabled: true,
      bypassCSP: false,
      // Googlebot doesn't accept cookies by default
      ignoreHTTPSErrors: true,
    });

    // Create page
    page = await context.newPage();

    // Inject idle tracking before navigation
    await injectIdleTracking(page);

    // Set up event interception
    const interceptor = await setupEventInterceptorWithResponse(page, eventPattern);

    // Navigate to URL
    const navigationStart = Date.now();
    try {
      await page.goto(url, {
        waitUntil: 'commit', // Start as soon as possible, like Googlebot
        timeout: options.maxWaitTime,
      });
    } catch (e) {
      errors.push(`Navigation error: ${e instanceof Error ? e.message : String(e)}`);
    }

    // Wait for idle state (simulating Googlebot's behavior)
    const idleResult = await waitForIdle(page, {
      idleTimeout: options.idleTimeout,
      maxWaitTime: options.maxWaitTime,
    });

    timing = idleResult.timing;
    idleCallbacks = idleResult.idleCallbacks;

    // Get captured events
    capturedEvents = interceptor.getCapturedEvents();

    // Capture screenshot if requested
    if (options.captureScreenshot) {
      try {
        const urlSlug = new URL(url).pathname.replace(/\//g, '_') || 'home';
        const timestamp = Date.now();
        const filename = `googlebot_${options.userAgent}_${urlSlug}_${timestamp}.png`;
        screenshotPath = path.join(options.screenshotDir, filename);

        await page.screenshot({
          path: screenshotPath,
          fullPage: true,
        });
      } catch (e) {
        errors.push(`Screenshot error: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    // Capture rendered HTML
    try {
      renderedHtml = await page.content();
    } catch (e) {
      errors.push(`HTML capture error: ${e instanceof Error ? e.message : String(e)}`);
    }
  } catch (e) {
    errors.push(`Processing error: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    if (context) {
      await context.close();
    }
  }

  // Determine success: at least one event matched the pattern
  const matchedEvents = capturedEvents.filter((e) => e.matchedPattern);
  const success = matchedEvents.length > 0;

  return {
    url,
    success,
    eventsFired: capturedEvents,
    timing: {
      navigationStart: timing.navigationStart ?? 0,
      domContentLoaded: timing.domContentLoaded ?? 0,
      idleDetected: timing.idleDetected ?? 0,
      totalTime: timing.totalTime ?? 0,
      firstIdleCallback: timing.firstIdleCallback,
    },
    screenshot: screenshotPath,
    errors,
    idleCallbacksObserved: idleCallbacks.length,
    renderedHtml: renderedHtml?.substring(0, 10000), // Truncate for output
  };
}

/**
 * Validate input parameters
 */
export function validateInput(input: unknown): input is SimulateGooglebotInput {
  if (typeof input !== 'object' || input === null) {
    return false;
  }

  const obj = input as Record<string, unknown>;

  // Check urls
  if (!obj.urls) {
    return false;
  }
  if (typeof obj.urls !== 'string' && !Array.isArray(obj.urls)) {
    return false;
  }
  if (Array.isArray(obj.urls) && !obj.urls.every((u) => typeof u === 'string')) {
    return false;
  }

  // Check eventPattern
  if (!obj.eventPattern || typeof obj.eventPattern !== 'object') {
    return false;
  }
  const pattern = obj.eventPattern as Record<string, unknown>;
  if (!pattern.urlPattern && !pattern.bodyContains) {
    return false; // At least one pattern required
  }

  return true;
}

/**
 * Get validation error message
 */
export function getValidationError(input: unknown): string {
  if (typeof input !== 'object' || input === null) {
    return 'Input must be an object';
  }

  const obj = input as Record<string, unknown>;

  if (!obj.urls) {
    return 'urls is required';
  }
  if (typeof obj.urls !== 'string' && !Array.isArray(obj.urls)) {
    return 'urls must be a string or array of strings';
  }

  if (!obj.eventPattern || typeof obj.eventPattern !== 'object') {
    return 'eventPattern is required and must be an object';
  }

  const pattern = obj.eventPattern as Record<string, unknown>;
  if (!pattern.urlPattern && !pattern.bodyContains) {
    return 'eventPattern must have at least urlPattern or bodyContains';
  }

  return 'Unknown validation error';
}
