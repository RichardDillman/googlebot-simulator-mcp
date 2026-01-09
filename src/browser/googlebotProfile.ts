import type { GooglebotProfile } from '../types.js';

/**
 * Current Googlebot user-agent strings
 * Updated to reflect the latest Chrome version Google uses
 * @see https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers
 */

// Chrome version that Googlebot currently uses (as of late 2024)
const CHROME_VERSION = '131.0.6778.69';

export const GOOGLEBOT_PROFILES: Record<'desktop' | 'mobile', GooglebotProfile> = {
  desktop: {
    userAgent: `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/${CHROME_VERSION} Safari/537.36`,
    viewport: {
      width: 1920,
      height: 1080,
    },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
  mobile: {
    userAgent: `Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)`,
    viewport: {
      width: 412,
      height: 823,
    },
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
  },
};

/**
 * Alternative Googlebot user-agents for specific testing scenarios
 */
export const GOOGLEBOT_VARIANTS = {
  // Simple Googlebot (text-only, no rendering)
  simple: 'Googlebot/2.1 (+http://www.google.com/bot.html)',

  // Google Inspection Tool (Search Console)
  inspectionTool: `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Google-InspectionTool/1.0) Chrome/${CHROME_VERSION} Safari/537.36`,

  // AdsBot (for ad landing page quality)
  adsBot: 'AdsBot-Google (+http://www.google.com/adsbot.html)',

  // Googlebot-Image
  image: 'Googlebot-Image/1.0',

  // Googlebot-Video
  video: 'Googlebot-Video/1.0',
};

/**
 * Get the appropriate Googlebot profile
 */
export function getGooglebotProfile(variant: 'desktop' | 'mobile'): GooglebotProfile {
  return GOOGLEBOT_PROFILES[variant];
}

/**
 * Check if a user-agent string is recognized as Googlebot
 */
export function isGooglebot(userAgent: string): boolean {
  const googlePatterns = [
    /googlebot/i,
    /google-inspectiontool/i,
    /adsbot-google/i,
    /googlebot-image/i,
    /googlebot-video/i,
  ];

  return googlePatterns.some((pattern) => pattern.test(userAgent));
}
