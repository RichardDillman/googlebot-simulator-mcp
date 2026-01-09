/**
 * Input types for the simulate_googlebot tool
 */
export interface SimulateGooglebotInput {
  /** Single URL or array of URLs to test */
  urls: string | string[];

  /** Pattern to match analytics/tracking events */
  eventPattern: EventPattern;

  /** Optional configuration */
  options?: SimulationOptions;
}

export interface EventPattern {
  /** Glob pattern to match request URLs (e.g., "**\/serp-event-producer/send") */
  urlPattern?: string;

  /** String that must be present in request body */
  bodyContains?: string;
}

export interface SimulationOptions {
  /** Googlebot user-agent variant */
  userAgent?: 'desktop' | 'mobile';

  /** Milliseconds to wait after page idle before capturing (default: 5000) */
  idleTimeout?: number;

  /** Maximum total wait time in milliseconds (default: 10000) */
  maxWaitTime?: number;

  /** Whether to capture screenshot at idle state (default: true) */
  captureScreenshot?: boolean;

  /** Output directory for screenshots (default: current working directory) */
  screenshotDir?: string;
}

/**
 * Output types for the simulate_googlebot tool
 */
export interface SimulateGooglebotOutput {
  results: PageResult[];
  summary: ResultSummary;
}

export interface PageResult {
  /** The URL that was tested */
  url: string;

  /** Whether the expected event was fired */
  success: boolean;

  /** All captured events matching the pattern */
  eventsFired: CapturedEvent[];

  /** Timing information */
  timing: TimingInfo;

  /** Path to screenshot file (if captured) */
  screenshot?: string;

  /** Any errors encountered */
  errors: string[];

  /** Number of requestIdleCallback invocations observed */
  idleCallbacksObserved: number;

  /** The rendered HTML at idle state */
  renderedHtml?: string;
}

export interface CapturedEvent {
  /** Unix timestamp when event was captured */
  timestamp: number;

  /** Request URL */
  url: string;

  /** HTTP method */
  method: string;

  /** Parsed request payload */
  payload: Record<string, unknown>;

  /** Whether this event matched the specified pattern */
  matchedPattern: boolean;

  /** Response status code (if available) */
  responseStatus?: number;
}

export interface TimingInfo {
  /** When navigation started (Unix timestamp) */
  navigationStart: number;

  /** When DOMContentLoaded fired */
  domContentLoaded: number;

  /** When page was considered idle */
  idleDetected: number;

  /** Total time from navigation to idle (ms) */
  totalTime: number;

  /** Time for first requestIdleCallback (ms from navigation) */
  firstIdleCallback?: number;
}

export interface ResultSummary {
  /** Total URLs tested */
  totalUrls: number;

  /** URLs where expected event was detected */
  passed: number;

  /** URLs where expected event was NOT detected */
  failed: number;

  /** Total events captured across all URLs */
  totalEventsCaptured: number;
}

/**
 * Internal types
 */
export interface GooglebotProfile {
  userAgent: string;
  viewport: {
    width: number;
    height: number;
  };
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export interface IdleCallbackInfo {
  timestamp: number;
  timeRemaining: number;
  didTimeout: boolean;
}

// Extend Window interface for our injected properties
declare global {
  interface Window {
    __idleCallbacks: IdleCallbackInfo[];
    __googlebotSimulator: {
      ready: boolean;
      errors: string[];
    };
  }
}
