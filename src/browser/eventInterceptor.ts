import type { Page, Route, Request } from 'playwright';
import type { EventPattern, CapturedEvent } from '../types.js';

/**
 * Set up network interception to capture analytics/tracking events
 */
export async function setupEventInterceptor(
  page: Page,
  pattern: EventPattern
): Promise<{ getCapturedEvents: () => CapturedEvent[] }> {
  const capturedEvents: CapturedEvent[] = [];

  await page.route('**/*', async (route: Route) => {
    const request = route.request();

    // Check if request matches our pattern
    const matches = await matchesPattern(request, pattern);

    if (matches) {
      const event = await captureEvent(request);
      event.matchedPattern = true;
      capturedEvents.push(event);
    }

    // Continue the request (don't block it)
    await route.continue();
  });

  return {
    getCapturedEvents: () => [...capturedEvents],
  };
}

/**
 * Check if a request matches the specified pattern
 */
async function matchesPattern(request: Request, pattern: EventPattern): Promise<boolean> {
  const url = request.url();
  const method = request.method();

  // Only capture POST/PUT/PATCH requests (typical for analytics)
  if (!['POST', 'PUT', 'PATCH'].includes(method)) {
    return false;
  }

  // Check URL pattern
  if (pattern.urlPattern) {
    const urlMatches = matchGlobPattern(url, pattern.urlPattern);
    if (!urlMatches) {
      return false;
    }
  }

  // Check body content
  if (pattern.bodyContains) {
    try {
      const postData = request.postData();
      if (!postData) {
        return false;
      }

      if (!postData.includes(pattern.bodyContains)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  // If no patterns specified, don't match anything
  if (!pattern.urlPattern && !pattern.bodyContains) {
    return false;
  }

  return true;
}

/**
 * Simple glob pattern matching for URLs
 * Supports ** for multi-segment wildcard and * for single-segment
 */
function matchGlobPattern(url: string, pattern: string): boolean {
  // Escape regex special chars except * and **
  let regex = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '{{DOUBLE_STAR}}')
    .replace(/\*/g, '[^/]*')
    .replace(/{{DOUBLE_STAR}}/g, '.*');

  // Make pattern match anywhere in URL
  if (!regex.startsWith('.*')) {
    regex = '.*' + regex;
  }

  return new RegExp(regex, 'i').test(url);
}

/**
 * Capture event data from a request
 */
async function captureEvent(request: Request): Promise<CapturedEvent> {
  let payload: Record<string, unknown> = {};

  try {
    const postData = request.postData();
    if (postData) {
      // Try to parse as JSON
      try {
        payload = JSON.parse(postData);
      } catch {
        // If not JSON, store as raw string
        payload = { _raw: postData };
      }
    }
  } catch {
    payload = { _error: 'Could not read request body' };
  }

  return {
    timestamp: Date.now(),
    url: request.url(),
    method: request.method(),
    payload,
    matchedPattern: false,
  };
}

/**
 * Enhanced interceptor that also captures response status
 */
export async function setupEventInterceptorWithResponse(
  page: Page,
  pattern: EventPattern
): Promise<{ getCapturedEvents: () => CapturedEvent[] }> {
  const capturedEvents: CapturedEvent[] = [];

  // Listen for responses to capture status codes
  page.on('response', async (response) => {
    const request = response.request();
    const matches = await matchesPattern(request, pattern);

    if (matches) {
      const event = await captureEvent(request);
      event.matchedPattern = true;
      event.responseStatus = response.status();
      capturedEvents.push(event);
    }
  });

  return {
    getCapturedEvents: () => [...capturedEvents],
  };
}
