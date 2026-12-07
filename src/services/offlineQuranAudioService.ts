import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { getItem, setItem } from './storageService';
import { logger } from '../utils/logger';

// Downloaded surah recitations for the Pro "hatim sets", kept in the app's private Data directory.
// The manifest lists what finished downloading, so rows don't need a file stat each.
const MANIFEST_KEY = 'huzur_offline_quran_audio';
const ROOT = 'quran-audio';

type Manifest = Record<string, { bytes: number; at: number }>;

const keyOf = (reciterId: string, surahNumber: number): string => `${reciterId}/${surahNumber}`;
const pathOf = (reciterId: string, surahNumber: number): string => `${ROOT}/${reciterId}/${surahNumber}.mp3`;

const readManifest = (): Manifest => {
  const value = getItem<Manifest>(MANIFEST_KEY, {});
  return value && typeof value === 'object' ? value : {};
};

export const isOfflineAudioSupported = (): boolean => Capacitor.isNativePlatform();

export const isSurahDownloaded = (reciterId: string, surahNumber: number): boolean =>
  Boolean(readManifest()[keyOf(reciterId, surahNumber)]);

export const getDownloadedSurahs = (reciterId: string): Set<number> => {
  const prefix = `${reciterId}/`;
  return new Set(
    Object.keys(readManifest())
      .filter((key) => key.startsWith(prefix))
      .map((key) => Number(key.slice(prefix.length)))
  );
};

export const getOfflineAudioBytes = (): number =>
  Object.values(readManifest()).reduce((sum, entry) => sum + (Number(entry?.bytes) || 0), 0);

/** Local playable URL for a downloaded surah, or null (then stream). Drops stale manifest rows. */
export const getOfflineSurahUrl = async (reciterId: string, surahNumber: number): Promise<string | null> => {
  if (!isOfflineAudioSupported() || !isSurahDownloaded(reciterId, surahNumber)) return null;
  try {
    const { uri } = await Filesystem.getUri({ path: pathOf(reciterId, surahNumber), directory: Directory.Data });
    await Filesystem.stat({ path: pathOf(reciterId, surahNumber), directory: Directory.Data });
    return Capacitor.convertFileSrc(uri);
  } catch {
    const manifest = readManifest();
    delete manifest[keyOf(reciterId, surahNumber)];
    setItem(MANIFEST_KEY, manifest);
    return null;
  }
};

export const downloadSurah = async (reciterId: string, surahNumber: number, url: string): Promise<boolean> => {
  if (!isOfflineAudioSupported() || !url) return false;
  const path = pathOf(reciterId, surahNumber);
  try {
    // shortcut: Filesystem.downloadFile is deprecated since 7.1 but works in 8.x; move to @capacitor/file-transfer before Capacitor 9.
    await Filesystem.downloadFile({ url, path, directory: Directory.Data, recursive: true });
    const { size } = await Filesystem.stat({ path, directory: Directory.Data });
    // A tiny file is an error page, not a recitation.
    if (!size || size < 10_000) {
      await Filesystem.deleteFile({ path, directory: Directory.Data }).catch(() => undefined);
      return false;
    }
    const manifest = readManifest();
    manifest[keyOf(reciterId, surahNumber)] = { bytes: size, at: Date.now() };
    setItem(MANIFEST_KEY, manifest);
    return true;
  } catch (error) {
    logger.warn('[OfflineQuranAudio] download failed', error);
    await Filesystem.deleteFile({ path, directory: Directory.Data }).catch(() => undefined);
    return false;
  }
};

export const deleteSurah = async (reciterId: string, surahNumber: number): Promise<void> => {
  const manifest = readManifest();
  delete manifest[keyOf(reciterId, surahNumber)];
  setItem(MANIFEST_KEY, manifest);
  await Filesystem.deleteFile({ path: pathOf(reciterId, surahNumber), directory: Directory.Data }).catch(() => undefined);
};
