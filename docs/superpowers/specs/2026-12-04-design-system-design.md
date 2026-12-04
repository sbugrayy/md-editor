# Mdot — Görsel Kimlik ve Arayüz Tasarımı (Aşama 1)

Tarih: 2026-12-04
Durum: Onaylandı (kararlar aşağıda)

## 1. Amaç

Mdot'u basit bir dosya açıcıdan, profesyonel bir masaüstü Markdown uygulaması gibi hissettiren bir arayüze
taşımak: koyu öncelikli, sade, tutarlı. Linear'ın temizliği, Raycast'in sadeliği, Obsidian'ın kenar çubuğu, Typora'nın
dikkat dağıtmayan yazımı ve VS Code'un geliştirici odaklı düzeni ilham kaynağı; hiçbiri kopyalanmadı.
Mevcut özellikler (aç, kaydet, sürükle-bırak, Markdown işleme, canlı düzenleme) olduğu gibi korunuyor.

## 2. Kullanıcının kararları

| Konu | Karar |
|---|---|
| Logo | Mevcut belge sayfası + "Md." aynen kalıyor (şeffaf arka plan) |
| Kapsam | Önce görünüm (bu PR), sonra çalışma alanı (sekmeler, dosya gezgini, bölünmüş görünüm) |
| Tema | Sistemi izle; koyu tasarım birincil, açık tema aynı tokenlardan türetilir |
| Yazı tipleri | Gömülü: Inter (arayüz) ve JetBrains Mono (editör); sadece Latin ve Latin-ext |

## 3. Analiz: önceki durum ve sorunlar

- Tek belge, tek pencere; `main.ts` tek dosyada tüm durumu tutuyor. Düğmeler `position: fixed` ile belgenin
  üstünde yüzüyordu (`Edit`, `Source`, ☰).
- Renkler iki yerde (app.css ve markdown.css) açık/koyu için ayrı ayrı tanımlıydı; boyut ve süre değerleri dağınıktı.
- Başlangıç ekranı: tek düğme ve bağlantılar; sürüklerken görsel geri bildirim yok; yeni belge oluşturulamıyordu.
- Araç çubuğu, durum çubuğu, ayarlar ve satır numaraları yoktu.

## 4. Tasarım sistemi

- **Tokenlar:** `src/styles/tokens.css` tek kaynak. Yüzeyler (`--bg`, `--surface`, `--surface-2/3`), kenarlıklar,
  metin (`--text`, `--text-2`, `--muted`), marka (`--primary` #2383E2, `--accent` #58A6FF), durumlar (`--hover`,
  `--active`, `--selected`, `--focus`, `--disabled-*`), gölgeler, aralık, yarıçap, süre ve z-index ölçekleri.
- **Tema:** `<html data-theme="dark|light">`. `public/theme-init.js` ilk boyamadan önce çalışır (yanıp sönme yok);
  `src/theme.ts` seçimi (`system|dark|light`) çözer ve sistem değişimini izler.
- **Kontrast:** Beyaz yazılı düğmeler `--primary-solid` (#1F6FC4, 5:1) kullanır; ana marka rengi dolgu ve ikonlarda.
- **Yazı tipleri:** `src/styles/fonts.css`; yalnızca Latin ve Latin-ext (Türkçe dahil), ~190 KB.
- **İkonlar:** `src/ui/icons.ts`; Lucide'den yalnızca kullanılan 30 ikon, tek boyut (16) ve çizgi kalınlığı (1.75).
- **Hareket:** kısa geçişler (120–180 ms), `prefers-reduced-motion`'da kapanır; sadece `opacity`/`transform`.

## 4.1 Bileşenler

Üst çubuk (dosya adı, kaydedilmemiş noktası, arama, kaynak, düzenle/önizle, ayarlar), biçimlendirme araç çubuğu
(yalnızca düzenlerken), anahat paneli, durum çubuğu (kelime/karakter/satır, uzantı, kayıt durumu), ayarlar
açılır paneli (tema, yazı boyutu, hakkında), sürükle-bırak uyarısı, yeni karşılama ekranı.

## 5. Teknik kararlar

- Mevcut kimlikler (`#toggle`, `#source`, `#outline`, `#editor`…) korundu; testler çalışmaya devam etti.
- Yeni `Platform` yöntemleri: `createDocument` (kaydet penceresi + Rust `create_document`, mevcut dosyayı asla
  kesmez) ve `onFileDrag` (Tauri sürükleme olayları).
- Biçim komutları saf fonksiyonlar (`src/editor/format.ts`) ve birim testli; araç çubuğu `LiveEditor.runCommand`'ı çağırır.
- Yeni bağımlılıklar: `lucide`, `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`, `@lezer/highlight`.

## 6. Aşama 2 (ayrı PR): çalışma alanı

Sekmeler, dosya gezgini (klasör ağacı, yeni dosya/klasör) ve bölünmüş canlı önizleme. Bunlar tek belge/pencere
modelini değiştirdiği için önce `main.ts` bir "belge denetleyicisi"ne ayrılacak:

1. Çok belgeli durum: her sekme kendi `DocState`, kaydırma konumu ve geri alma geçmişine sahip.
2. Dosya gezgini için güvenli Rust komutları: yalnızca kullanıcının seçtiği klasör altında listeleme/oluşturma.
3. Bölünmüş görünüm: kaynak editörü + `renderMarkdown` önizlemesi, ayarlanabilir ayırıcı, kaydırma eşleme.
