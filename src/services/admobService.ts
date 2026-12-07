import {
    AdMob,
    BannerAdSize,
    BannerAdPosition,
    BannerAdPluginEvents,
    RewardAdPluginEvents,
    MaxAdContentRating
} from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';
import { logger } from '../utils/logger';
import crashlyticsReporter from '../utils/crashlyticsReporter';
import {
    getAdRuntime,
    getBannerAdUnitId,
    getRewardedAdUnitId,
    isRewardedConfigured
} from './adEnvironmentService';
import { ANALYTICS_EVENTS, logEvent } from './analyticsService';
import { syncBottomBannerReservation } from './bannerLayout';
import { NativeAdBridge } from '../plugins/NativeAdBridgePlugin';

type AdRuntime = {
    isDebugBuild: boolean;
    useTestAds: boolean;
};

type AdMobServiceType = {
    initialize: () => Promise<boolean>;
    showRectangleBanner: () => Promise<void>;
    showMediumRectangle: () => Promise<void>;
    hideBanner: () => Promise<void>;
    stopAds: () => Promise<void>;
};

type RewardedAdResult = {
    success: boolean;
    reward?: {
        amount: number;
        type: string;
    };
    error?: string;
};

type BannerAdOptions = {
    adId: string;
    adSize: BannerAdSize;
    position: BannerAdPosition;
    margin: number;
    isTesting: boolean;
};

type RewardAdItem = {
    amount?: number;
    type?: string;
};

type PluginListenerHandle = {
    remove: () => Promise<void> | void;
};

let isInitialized = false;
let initializePromise: Promise<boolean> | null = null;
let listenersRegistered = false;
let bannerInsetOffset = 0;
let privacyOptionsRequired = false;
const adListenerHandles: PluginListenerHandle[] = [];
export const AD_PRIVACY_OPTIONS_STATUS_EVENT = 'huzur:ad-privacy-options-status';
// Keep the bottom banner height predictable. Adaptive banners can render taller
// on some devices and overlap the web bottom navigation reservation.
const BOTTOM_BANNER_MARGIN = 0;

const isNativePlatform = (): boolean => Capacitor.getPlatform() !== 'web';

const canRequestAdsFromConsent = (consentInfo: { canRequestAds?: boolean } | undefined): boolean =>
    consentInfo?.canRequestAds === true;

const updatePrivacyOptionsStatus = (consentInfo: { privacyOptionsRequirementStatus?: string } | undefined): void => {
    privacyOptionsRequired = consentInfo?.privacyOptionsRequirementStatus === 'REQUIRED';
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AD_PRIVACY_OPTIONS_STATUS_EVENT, {
            detail: { required: privacyOptionsRequired }
        }));
    }
};

const adLog = async (...args: unknown[]): Promise<void> => {
    const runtime = await getAdRuntime();
    if (runtime.isDebugBuild) {
        console.info(...args);
    } else {
        logger.log(...args);
    }
};

const adWarn = async (...args: unknown[]): Promise<void> => {
    const runtime = await getAdRuntime();
    if (runtime.isDebugBuild) {
        console.warn(...args);
    } else {
        logger.warn(...args);
    }
};

const registerAdListeners = async (): Promise<void> => {
    if (listenersRegistered || !isNativePlatform()) {
        return;
    }

    listenersRegistered = true;

    adListenerHandles.push(await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (info: { height?: number } | undefined) => {
        const height = Number(info?.height ?? 0);
        syncBottomBannerReservation(height, bannerInsetOffset);
        if (height <= 0) return;
        // The navigation bar inset can change (gesture vs. 3-button), so re-read it with each banner size.
        void NativeAdBridge.getBannerInsetOffset()
            .then(({ offset }) => Number(offset) || 0, () => 0)
            .then((offset) => {
                if (offset === bannerInsetOffset) return;
                bannerInsetOffset = offset;
                syncBottomBannerReservation(height, offset);
            });
    }));

    adListenerHandles.push(await AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
        void adLog('[AdMob] banner loaded');
        logEvent(ANALYTICS_EVENTS.AD_BANNER_LOADED, { surface: 'banner' });
        void crashlyticsReporter.logCrash('[AdMob] banner_loaded');
    }));

    adListenerHandles.push(await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (info: { code?: number } | undefined) => {
        void adWarn('[AdMob] banner failed to load', info);
        logEvent(ANALYTICS_EVENTS.AD_BANNER_FAILED, {
            surface: 'banner',
            error_code: info?.code ?? 'unknown'
        });
        void crashlyticsReporter.logCrash(`[AdMob] banner_failed code=${info?.code ?? 'unknown'}`);
    }));

    adListenerHandles.push(await AdMob.addListener(BannerAdPluginEvents.AdImpression, () => {
        void adLog('[AdMob] banner impression');
        logEvent(ANALYTICS_EVENTS.AD_BANNER_IMPRESSION, { surface: 'banner' });
    }));

    adListenerHandles.push(await AdMob.addListener(RewardAdPluginEvents.Loaded, () => {
        void adLog('[AdMob] rewarded loaded');
        logEvent(ANALYTICS_EVENTS.AD_REWARDED_LOADED, { surface: 'streak_recovery' });
    }));

    adListenerHandles.push(await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (info: { code?: number } | undefined) => {
        void adWarn('[AdMob] rewarded failed to load', info);
        logEvent(ANALYTICS_EVENTS.AD_REWARDED_FAILED, {
            surface: 'streak_recovery',
            error_code: info?.code ?? 'unknown'
        });
        void crashlyticsReporter.logCrash(`[AdMob] rewarded_failed code=${info?.code ?? 'unknown'}`);
    }));
};

const removeAdListeners = async (): Promise<void> => {
    const handles = adListenerHandles.splice(0, adListenerHandles.length);
    await Promise.all(handles.map(async (handle) => {
        try {
            await handle.remove();
        } catch (error) {
            await adWarn('[AdMob] listener remove failed', error);
        }
    }));
    listenersRegistered = false;
};

export const ensureAdMobReady = async (): Promise<boolean> => {
    if (!isNativePlatform()) {
        return false;
    }

    if (isInitialized) {
        return true;
    }

    if (!initializePromise) {
        initializePromise = (async () => {
            try {
                const runtime = await getAdRuntime();

                // The plugin applies the request configuration only inside initialize();
                // a separate setRequestConfiguration call is private natively and was rejected.
                await AdMob.initialize({
                    initializeForTesting: runtime.useTestAds,
                    maxAdContentRating: MaxAdContentRating.General,
                    tagForChildDirectedTreatment: false,
                    tagForUnderAgeOfConsent: false,
                });

                let consentInfo = await AdMob.requestConsentInfo();
                updatePrivacyOptionsStatus(consentInfo);
                if (consentInfo.isConsentFormAvailable && consentInfo.status === 'REQUIRED') {
                    consentInfo = await AdMob.showConsentForm();
                    updatePrivacyOptionsStatus(consentInfo);
                }

                if (!canRequestAdsFromConsent(consentInfo)) {
                    await adWarn('[AdMob] UMP does not currently allow ad requests');
                    return false;
                }

                await registerAdListeners();
                isInitialized = true;
                await adLog(`[AdMob] initialized useTestAds=${runtime.useTestAds}`);
                void crashlyticsReporter.logCrash(`[AdMob] initialized useTestAds=${runtime.useTestAds}`);
                return true;
            } catch (error) {
                await adWarn('[AdMob] UMP or SDK initialization failed', error);
                void crashlyticsReporter.logExceptionWithContext(error as Error, {
                    surface: 'admob_init'
                });
                return false;
            } finally {
                initializePromise = null;
            }
        })();
    }

    return initializePromise;
};

export const adMobService: AdMobServiceType = {
    initialize: async () => {
        if (!isNativePlatform()) {
            logger.log('AdMob: Web platform - skipped');
            return false;
        }

        return await ensureAdMobReady();
    },

    showRectangleBanner: async () => {
        if (!isNativePlatform()) return;

        try {
            if (!AdMob) {
                await adWarn('[AdMob] plugin not available for banner');
                return;
            }
            if (!(await ensureAdMobReady())) {
                return;
            }
            const runtime = await getAdRuntime();
            const bannerId = await getBannerAdUnitId();
            await AdMob.showBanner({
                adId: bannerId,
                adSize: BannerAdSize.BANNER,
                position: BannerAdPosition.BOTTOM_CENTER,
                margin: BOTTOM_BANNER_MARGIN,
                isTesting: runtime.useTestAds
            });
            await adLog(`[AdMob] banner requested id=${bannerId} test=${runtime.useTestAds} margin=${BOTTOM_BANNER_MARGIN}`);
        } catch (e) {
            await adWarn('[AdMob] show banner failed', e);
        }
    },

    showMediumRectangle: async () => {
        if (!isNativePlatform()) return;

        try {
            if (!AdMob) {
                await adWarn('[AdMob] plugin not available for medium rectangle');
                return;
            }
            if (!(await ensureAdMobReady())) {
                return;
            }
            const runtime = await getAdRuntime();
            const bannerId = await getBannerAdUnitId();
            await AdMob.showBanner({
                adId: bannerId,
                adSize: BannerAdSize.MEDIUM_RECTANGLE,
                position: BannerAdPosition.CENTER,
                margin: 0,
                isTesting: runtime.useTestAds
            });
            await adLog(`[AdMob] medium rectangle requested id=${bannerId} test=${runtime.useTestAds}`);
        } catch (e) {
            await adWarn('[AdMob] show medium rectangle failed', e);
        }
    },

    hideBanner: async () => {
        if (!isNativePlatform()) return;

        try {
            await AdMob.hideBanner();
            await AdMob.removeBanner();
            syncBottomBannerReservation(0);
            await adLog('[AdMob] banner hidden and removed');
        } catch (e) {
            await adWarn('[AdMob] hide banner failed', e);
        }
    },

    stopAds: async () => {
        if (!isNativePlatform()) return;

        await adLog('[AdMob] stopping all ads');
        try {
            await AdMob.hideBanner();
        } catch (e) {
            await adWarn('[AdMob] hide banner during stop failed', e);
        }

        try {
            await AdMob.removeBanner();
        } catch (e) {
            await adWarn('[AdMob] remove banner during stop failed', e);
        }
        try {
            const { nativeAdService } = await import('./nativeAdService');
            await nativeAdService.destroy();
        } catch (e) {
            await adWarn('[AdMob] destroy native ad during stop failed', e);
        }
        await removeAdListeners();
        isInitialized = false;
        initializePromise = null;
        await adLog('[AdMob] ads stopped for pro user');
    }
};

export const showRewardedAd = async (): Promise<RewardedAdResult> => {
    if (!isNativePlatform()) {
        logger.log('AdMob: Rewarded ads require a native platform');
        return { success: false, error: 'Rewarded ads require native platform' };
    }

    try {
        if (!AdMob) {
            await adWarn('[AdMob] plugin not available for rewarded');
            return { success: false, error: 'Plugin not available' };
        }
        if (!(await isRewardedConfigured())) {
            await adWarn('[AdMob] rewarded unit is not configured');
            return { success: false, error: 'Rewarded ad unit is not configured' };
        }
        if (!(await ensureAdMobReady())) {
            return { success: false, error: 'AdMob could not initialize' };
        }

        const runtime = await getAdRuntime();
        const rewardedId = await getRewardedAdUnitId();
        logEvent(ANALYTICS_EVENTS.AD_REWARDED_REQUESTED, {
            surface: 'streak_recovery',
            use_test_ads: runtime.useTestAds
        });

        await AdMob.prepareRewardVideoAd({
            adId: rewardedId,
            isTesting: runtime.useTestAds
        });

        await adLog(`[AdMob] rewarded requested id=${rewardedId} test=${runtime.useTestAds}`);

        let rewardedItem: RewardAdItem | null = null;
        const rewardedListener = await AdMob.addListener(RewardAdPluginEvents.Rewarded, (item: RewardAdItem) => {
            rewardedItem = item;
        });

        try {
            const immediateReward = await AdMob.showRewardVideoAd();
            if (!rewardedItem && (immediateReward as RewardAdItem)?.amount) {
                rewardedItem = immediateReward as RewardAdItem;
            }
        } finally {
            rewardedListener.remove();
        }

        const amount = Number(rewardedItem?.amount || 0);
        const type = rewardedItem?.type || 'streak_recovery';

        if (amount > 0) {
            await adLog('[AdMob] reward granted', { type, amount });
            logEvent(ANALYTICS_EVENTS.AD_REWARDED_GRANTED, {
                surface: 'streak_recovery',
                reward_type: type,
                reward_amount: amount,
                use_test_ads: runtime.useTestAds
            });
            void crashlyticsReporter.logCrash(`[AdMob] rewarded_success type=${type} amount=${amount}`);
            return { success: true, reward: { type, amount } };
        }

        logEvent(ANALYTICS_EVENTS.AD_REWARDED_NOT_GRANTED, {
            surface: 'streak_recovery',
            reason: 'reward_not_granted',
            use_test_ads: runtime.useTestAds
        });
        return { success: false, error: 'Reward not granted' };
    } catch (error) {
        await adWarn('[AdMob] rewarded ad failed', error);
        logEvent(ANALYTICS_EVENTS.AD_REWARDED_FAILED, {
            surface: 'streak_recovery',
            error_message: (error as Error)?.message || 'Rewarded ad failed'
        });
        void crashlyticsReporter.logExceptionWithContext(error as Error, {
            surface: 'rewarded_ad'
        });
        return { success: false, error: (error as Error)?.message || 'Rewarded ad failed' };
    }
};

export const isAdPrivacyOptionsRequired = (): boolean => privacyOptionsRequired;

export const showAdPrivacyOptions = async (): Promise<boolean> => {
    if (!isNativePlatform() || !privacyOptionsRequired) {
        return false;
    }

    try {
        await AdMob.showPrivacyOptionsForm();
        const consentInfo = await AdMob.requestConsentInfo();
        updatePrivacyOptionsStatus(consentInfo);

        if (!canRequestAdsFromConsent(consentInfo)) {
            await adMobService.stopAds();
            return false;
        }

        await ensureAdMobReady();
        return true;
    } catch (error) {
        await adWarn('[AdMob] privacy options form failed', error);
        return false;
    }
};

export default adMobService;
