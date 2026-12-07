// Adhan recordings bundled in android/app/src/main/res/raw/<id>.mp3 (lower-case, letters, digits, _).
// The adhan picker in notification settings stays hidden while this list is empty.
// Add an entry only together with its file and its license note in LicensesCredits.
export type AdhanSound = { id: string; labelKey: string; fallback: string };

// Neither file contains the Fajr line, so there is no "_fajr" variant: at Fajr the user gets the plain notification.
export const ADHAN_SOUNDS: AdhanSound[] = [
  { id: 'adhan_classic', labelKey: 'settings.adhanSounds.classic', fallback: 'Klasik' },
  { id: 'adhan_madinah', labelKey: 'settings.adhanSounds.madinah', fallback: 'Medine (Mescid-i Nebevi)' },
];

export const isKnownAdhanSound = (id: string | null | undefined): boolean =>
  Boolean(id) && ADHAN_SOUNDS.some((sound) => sound.id === id);
