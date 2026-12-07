// Keep a small touch-safe separation only. The native banner is already
// physically anchored above the system navigation area; an oversized CSS
// reserve leaves a conspicuous empty band on Pixel-class devices.
export const BOTTOM_BANNER_SAFETY_GUTTER_PX = 14;

/**
 * Native AdMob reports the rendered banner height after it loads. Reserve that
 * exact height plus a small gap so the web bottom navigation remains above it.
 */
export const getBottomBannerReservationPx = (nativeBannerHeightPx: number, insetOffsetPx = 0): number => {
  if (!Number.isFinite(nativeBannerHeightPx) || nativeBannerHeightPx <= 0) {
    return 0;
  }

  // insetOffsetPx: how far Android 15+ lifts the banner above the WebView bottom (see NativeAdBridge.getBannerInsetOffset).
  const offset = Number.isFinite(insetOffsetPx) && insetOffsetPx > 0 ? Math.ceil(insetOffsetPx) : 0;
  return Math.ceil(nativeBannerHeightPx) + offset + BOTTOM_BANNER_SAFETY_GUTTER_PX;
};

export const syncBottomBannerReservation = (nativeBannerHeightPx: number, insetOffsetPx = 0): void => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.style.setProperty(
    "--ad-height",
    `${getBottomBannerReservationPx(nativeBannerHeightPx, insetOffsetPx)}px`,
  );
};

// Worship screens stay ad-free for everyone; "pro" is here because the native banner would cover the paywall's terms and restore button.
const AD_FREE_TABS = new Set(["quran", "prayers"]);
const AD_FREE_FEATURES = new Set([
  "quran", "wordByWord", "quranMemorize", "tajweedTutor", "hatimCoach",
  "prayers", "qibla", "prayerTeacher", "nafilePrayers",
  "zikirmatik", "tespihat", "adhkar", "esmaUlHusna", "duaTracker",
  "pro",
]);

export const isAdFreeScreen = (activeTab?: string | null, activeFeature?: string | null): boolean =>
  activeFeature ? AD_FREE_FEATURES.has(activeFeature) : AD_FREE_TABS.has(activeTab ?? "");
