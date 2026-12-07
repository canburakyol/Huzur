# Huzur — Reklam ve Pro planı

Hazırlandı: 2026-12-07. Hedef: Ramazan'a (8 Şubat 2027) Pro'yu satılabilir hâle getirmek.

## Şu anki durum (koddan ve Play Console'dan)

- Reklam: AdMob banner, ana sayfada native kart, ödüllü video (seri kurtarma, Destek ekranı). Geçiş reklamı (interstitial) yok.
- Pro (RevenueCat, `pro_access`): reklamsız kullanım, 114 surede kelime kelime meal ve ezber, kütüphanenin Pro bölümleri.
- Fiyat: aylık 35 TL, yıllık 369 TL (ABD 6 $, Almanya 7 €). Eski `base-yearly` planı pasif.
- **Satın alma gerçek cihazda hiç denenmedi** (YOL-HARITASI.md, adım 4).
- Ücretsiz deneme var mı belli değil: Play API teklif listesini okuyamadı. Play Console'dan bakılmalı.

## Araştırmadan çıkanlar

- **Muslim Pro gelirinin %85'i reklamdan, %15'i abonelikten geliyor** (kurucu röportajı, 2019). Premium'da şunlar var: reklamsız, çevrimdışı Kur'an sesi, hafız ve ezan sesi seçimi, temalar, tesbih ve kıble görünümleri, widget'ta tüm vakitler. 7 günlük deneme sunuyor.
- Praycreen yalnızca ücretliydi; kurulumların ~%2.5'i ödüyordu. Sonra reklamlı ücretsiz sürüm ekledi: kullanıcı başına günde ~0.05 $.
- AskMuslim 5 ay reklamsız kaldı, sonra reklamları geri açtı.
- RevenueCat 2026 rakamları:
  - Ücretsiz + Pro modelinde (freemium) kurulumların 35 gün içinde ödemeye dönme oranı medyanda %2.1. Ödeme yapmadan girilemeyen modelde (zorunlu ödeme duvarı) %10.7.
  - Denemelerin %80–89'u ilk gün başlıyor.
  - 17 gün ve üstü denemeler %42.5 oranında ödemeye dönüyor; 4 gün ve altı denemeler %25.5.
  - Orta Doğu ve "diğer" bölgelerde denemeden ödemeye geçiş ~%20–23. Kuzey Amerika'da %34.
- Türkiye'ye özgü: Diyanet'in kendi uygulamaları ücretsiz ve reklamsız. Temel ibadet araçlarını Pro'ya kilitlemek, kullanıcıyı oraya gönderir.

## Karar: AdMob'u şimdi tamamen kaldırma

Üç gerekçe:

1. Satın alma akışı doğrulanmadı. Reklamı kaldırıp satın alma bozuk çıkarsa gelir sıfıra iner.
2. Bu kategoride reklam, ödemeyen %97–98'lik kesimden gelen tek gelir. Büyük oyuncular da reklamdan tamamen çıkmıyor.
3. Elimizde iki rakam yok: son 30 günün AdMob kazancı ve RevenueCat abonelik geliri. Karar bu iki rakama göre verilmeli.

Bunun yerine **ibadet ekranlarını reklamsız yap**: Kur'an okuyucu, namaz ve vakit ekranları, zikirmatik, dua. Ana sayfadaki native kart kalsın. Ödüllü video da kalsın, çünkü kullanıcı kendisi seçiyor.

"Reklamsız ibadet" mesajı ücretsiz kullanıcıya da verilebilir. Pro'nun değeri reklamsızlıktan değil, özelliklerden gelmeli.

Tam kaldırma ölçütü: aylık Pro geliri aylık AdMob gelirini geçtiğinde ya da AdMob kazancı kullanıcı başına çok düşük kaldığında reklam tamamen kaldırılır.

## Pro'ya eklenecekler (mevcut koda dayanıyor)

Ücretsiz kalacaklar: vakitler, ezan bildirimi, kıble, Kur'an metni ve meali, temel dualar, zikirmatik, grup hatim.

Grup hatim ücretsiz kalıyor: zaten ücretsizdi (geri almak kullanıcıyı kızdırır), davet kodu uygulamayı yayıyor, kilit ancak sunucu tarafında güvenli uygulanabilir.

| Özellik | Mevcut kod | Neden |
|---|---|---|
| Ezan sesi seçimi (birden fazla müezzin) | `config/adhanSounds`, native AdhanForegroundService | Muslim Pro'nun en bilinen Pro özelliği; her gün 5 kez duyuluyor |
| Kur'an sesini çevrimdışı indirme, hafız seçimi | ReciterBrowser, QuranRadio | Ramazan'da mukabele ve teravih |
| Ramazan paketi: kişisel hatim planı, oruç ve kaza istatistikleri, haftalık rapor | FastingTracker, WeeklyReportModal | Mevsimsel satın alma anı |
| Widget özelleştirme (tüm vakitler, tema) | PrayerWidget, ZikirWidget | Günlük görünürlük |
| Asistan: ücretsizde günlük sınır, Pro'da sınırsız | AssistantShell, PremiumMomentCard | Sunucu maliyeti var; sınırı maliyete göre koy |
| Temalar | design palette | Ucuz; tek başına satmaz |

## Satış akışı

1. **Satın alma testi** (blokaj): satın al, iptal et, geri yükle, reklamsız açılıyor mu kontrol et.
2. **Yıllık plana 7 günlük ücretsiz deneme** ekle (Play Console teklifi). Paywall'da yıllık plan önerilen seçenek olsun. Sonra 14 günle karşılaştırmalı test yap.
3. **Onboarding sonunda kapatılabilir paywall göster.** Denemelerin çoğu ilk gün başlıyor; şu an ilk gün sorulmuyor.
4. **Ramazan kampanyası**: 1–10 Şubat arası yıllık planda indirim teklifi. Ramazan bildirimi ve TikTok postları bu kampanyaya bağlansın.
5. **Ömür boyu (tek seferlik) ürün test et.** Türkiye'de abonelikten kaçınma yaygın; Muslim Pro'da da vardı.
6. Ölç: paywall görüntüleme → deneme başlatma → ödeme; AdMob gelirini RevenueCat geliriyle karşılaştır.

## Takvim

- **Miraç sürümü (yayın ~28 Aralık, Miraç 4 Ocak)**:
  - bildirim düzeltmesi (yapıldı);
  - satın alma testi;
  - ibadet ekranlarından reklam kaldırma (yapıldı);
  - yıllık plana deneme.
- **Ramazan sürümü (yayın ~25 Ocak)**:
  - ezan sesi seçimi (yapıldı: 2 açık lisanslı kayıt; Türk usulü kayıt izinli kaynak bulununca eklenecek);
  - çevrimdışı Kur'an sesi (yapıldı: ReciterBrowser'da sure indirme);
  - onboarding paywall'ı (yapıldı: Pro olmayan herkese bir kez; `config/premiumMoments` ile kapatılır);
  - Ramazan teklifi.
- **Ramazan sonrası (Mart)**: rakamlara bakıp reklamın tamamen kaldırılmasına karar ver.
