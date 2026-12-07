import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronRight, Download, Loader2, Mic, Pause, Play, Trash2 } from 'lucide-react';
import {
  deleteSurah,
  downloadSurah,
  getDownloadedSurahs,
  getOfflineAudioBytes,
  getOfflineSurahUrl,
  isOfflineAudioSupported,
} from '../../../services/offlineQuranAudioService';

const formatMb = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

const iconButtonStyle = {
  background: 'none',
  border: 'none',
  padding: '8px',
  color: 'var(--brand-ink)',
  cursor: 'pointer',
  display: 'flex',
};

function ReciterBrowser({
  activeItem,
  activeReciter,
  getSurahAudioUrl,
  onPlaySurah,
  onSelectReciter,
  playingIndex,
  reciters = [],
  surahs = []
}) {
  const { t } = useTranslation();
  const offline = isOfflineAudioSupported();
  const reciterId = activeReciter?.id;
  const [busy, setBusy] = useState(() => new Set());
  const [failed, setFailed] = useState(null);
  // Bumped after each download/delete so the manifest is read again.
  const [manifestVersion, setManifestVersion] = useState(0);
  const refresh = useCallback(() => setManifestVersion((value) => value + 1), []);

  const downloaded = useMemo(
    () => (manifestVersion >= 0 && reciterId ? getDownloadedSurahs(reciterId) : new Set()),
    [manifestVersion, reciterId]
  );
  const usedBytes = useMemo(() => (manifestVersion >= 0 ? getOfflineAudioBytes() : 0), [manifestVersion]);

  const setBusyFor = (number, on) => setBusy((prev) => {
    const next = new Set(prev);
    if (on) next.add(number); else next.delete(number);
    return next;
  });

  const handleDownload = async (event, surah, url) => {
    event.stopPropagation();
    if (busy.has(surah.number)) return;
    setFailed(null);
    setBusyFor(surah.number, true);
    const ok = await downloadSurah(reciterId, surah.number, url);
    setBusyFor(surah.number, false);
    if (!ok) setFailed(surah.number);
    refresh();
  };

  const handleDelete = async (event, surah) => {
    event.stopPropagation();
    await deleteSurah(reciterId, surah.number);
    refresh();
  };

  const handlePlay = async (event, surah, url, index) => {
    event?.stopPropagation?.();
    const localUrl = downloaded.has(surah.number) ? await getOfflineSurahUrl(reciterId, surah.number) : null;
    if (downloaded.has(surah.number) && !localUrl) refresh();
    onPlaySurah?.(localUrl || url, index, event);
  };

  if (!activeItem) {
    return null;
  }

  if (activeReciter) {
    return (
      <div className="reveal-stagger">
        <div className="settings-group">
          <div className="settings-group-title premium-text">{activeReciter.name} - {t('library.reciters.hatimSet', 'Hatim Seti')}</div>
          {offline && (
            <p style={{ color: 'var(--ink-muted)', fontSize: '0.85rem', margin: '0 0 12px' }}>
              {t('library.reciters.offlineHint', 'İndirdiğin sureler internetsiz çalar.')}
              {usedBytes > 0 ? ` ${t('library.reciters.offlineUsed', 'Kullanılan alan: {{size}}', { size: formatMb(usedBytes) })}` : ''}
            </p>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {surahs.map((surah, index) => {
              const audioUrl = getSurahAudioUrl?.(surah.number, activeReciter.id);
              const isPlaying = playingIndex === index;
              const isDownloaded = downloaded.has(surah.number);
              const isBusy = busy.has(surah.number);

              return (
                <div
                  key={surah.number}
                  className="settings-card reveal-stagger premium-glass hover-lift"
                  style={{
                    padding: '12px 16px',
                    cursor: 'pointer',
                    background: isPlaying ? 'color-mix(in srgb, var(--brand-ink) 5%, transparent)' : '',
                    borderColor: isPlaying ? 'var(--brand-ink)' : ''
                  }}
                  onClick={(event) => handlePlay(event, surah, audioUrl, index)}
                >
                  <div className="settings-card-left">
                    <div
                      className="settings-icon-box"
                      style={{
                        background: isPlaying ? 'var(--brand-ink)' : 'var(--paper-sunken)',
                        color: isPlaying ? 'var(--on-primary)' : 'var(--brand-ink)',
                        width: '44px',
                        height: '44px',
                        borderRadius: '50%'
                      }}
                    >
                      {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                    </div>
                    <div className="settings-user-info">
                      <div className="settings-label" style={{ color: isPlaying ? 'var(--brand-ink)' : '' }}>
                        {surah.number}. {surah.name}
                      </div>
                      <div className="settings-desc">
                        {surah.nameTranslation} • {t('library.reciters.ayahCount', '{{count}} Ayet', { count: surah.ayahCount })}
                        {isDownloaded ? ` • ${t('library.reciters.offlineReady', 'Çevrimdışı')}` : ''}
                        {failed === surah.number ? ` • ${t('library.reciters.downloadFailed', 'İndirilemedi, tekrar dene')}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {isPlaying ? (
                      <div className="audio-wave">
                        <span></span><span></span><span></span>
                      </div>
                    ) : null}
                    {offline && (isBusy ? (
                      <span style={iconButtonStyle} aria-label={t('library.reciters.downloading', 'İndiriliyor')}>
                        <Loader2 size={20} className="spin" />
                      </span>
                    ) : isDownloaded ? (
                      <>
                        <CheckCircle2 size={18} color="var(--brand-ink)" aria-hidden="true" />
                        <button
                          type="button"
                          style={iconButtonStyle}
                          aria-label={t('library.reciters.deleteDownload', 'İndirmeyi sil')}
                          onClick={(event) => handleDelete(event, surah)}
                        >
                          <Trash2 size={18} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        style={iconButtonStyle}
                        aria-label={t('library.reciters.download', 'İndir')}
                        onClick={(event) => handleDownload(event, surah, audioUrl)}
                      >
                        <Download size={20} />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="reveal-stagger">
      <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem', marginBottom: '20px', fontWeight: '600' }}>
        {activeItem.description}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {reciters.map((reciter) => (
          <div
            key={reciter.id}
            className="settings-card reveal-stagger premium-glass hover-lift"
            style={{ padding: '16px', cursor: 'pointer' }}
            onClick={() => onSelectReciter?.(reciter)}
          >
            <div className="settings-card-left">
              <div
                className="settings-icon-box"
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'var(--paper-sunken)',
                  color: 'var(--brand-ink)'
                }}
              >
                <Mic size={20} />
              </div>
              <div className="settings-user-info">
                <div className="settings-label">{reciter.name}</div>
                <div className="settings-desc">{reciter.country}</div>
              </div>
            </div>
            <ChevronRight size={18} color="var(--ink-muted)" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default ReciterBrowser;
