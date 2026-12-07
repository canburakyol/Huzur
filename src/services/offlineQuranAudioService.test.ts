import { beforeEach, describe, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({
  downloadFile: vi.fn().mockResolvedValue({ path: 'x' }),
  stat: vi.fn().mockResolvedValue({ size: 5_000_000 }),
  deleteFile: vi.fn().mockResolvedValue(undefined),
  getUri: vi.fn().mockResolvedValue({ uri: 'file:///data/quran-audio/ar.alafasy/1.mp3' }),
}));

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('./storageService', () => ({
  getItem: (key: string, fallback: unknown) => (store.has(key) ? structuredClone(store.get(key)) : fallback),
  setItem: (key: string, value: unknown) => { store.set(key, structuredClone(value)); return true; },
}));

vi.mock('@capacitor/filesystem', () => ({ Filesystem: fs, Directory: { Data: 'DATA' } }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, convertFileSrc: (uri: string) => `local:${uri}` },
}));

const svc = await import('./offlineQuranAudioService');

describe('offlineQuranAudioService', () => {
  beforeEach(() => {
    store.clear();
    vi.clearAllMocks();
    fs.stat.mockResolvedValue({ size: 5_000_000 });
  });

  it('records a finished download and serves it from local storage', async () => {
    expect(await svc.downloadSurah('ar.alafasy', 1, 'https://cdn/1.mp3')).toBe(true);
    expect(svc.getDownloadedSurahs('ar.alafasy')).toEqual(new Set([1]));
    expect(svc.getOfflineAudioBytes()).toBe(5_000_000);
    expect(await svc.getOfflineSurahUrl('ar.alafasy', 1)).toBe('local:file:///data/quran-audio/ar.alafasy/1.mp3');
  });

  it('rejects a tiny response as an error page and keeps nothing', async () => {
    fs.stat.mockResolvedValue({ size: 512 });
    expect(await svc.downloadSurah('ar.alafasy', 2, 'https://cdn/2.mp3')).toBe(false);
    expect(fs.deleteFile).toHaveBeenCalled();
    expect(svc.isSurahDownloaded('ar.alafasy', 2)).toBe(false);
  });

  it('falls back to streaming and forgets a file that disappeared', async () => {
    await svc.downloadSurah('ar.alafasy', 3, 'https://cdn/3.mp3');
    fs.stat.mockRejectedValueOnce(new Error('missing'));
    expect(await svc.getOfflineSurahUrl('ar.alafasy', 3)).toBeNull();
    expect(svc.isSurahDownloaded('ar.alafasy', 3)).toBe(false);
  });

  it('deletes a download', async () => {
    await svc.downloadSurah('ar.alafasy', 4, 'https://cdn/4.mp3');
    await svc.deleteSurah('ar.alafasy', 4);
    expect(svc.isSurahDownloaded('ar.alafasy', 4)).toBe(false);
  });
});
