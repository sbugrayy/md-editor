# md-editor — Okuma Özellikleri Tasarımı (v0.2)

Tarih: 2026-12-01
Durum: Onay bekliyor
Önceki tasarım: `2026-12-01-md-editor-design.md` (bu dokümanda değişmeyen her şey orada geçerli)

## 1. Amaç

v0.1 Windows'ta denendi ve sorunsuz çalıştı. Bu tur, asıl kullanım olan **uzun belgeleri
okumayı** kolaylaştırıyor: belgede gezinme, arama, okunabilirlik. Birkaç küçük eksik de
kapanıyor. Kullanıcı aşağıdaki 8 maddenin hepsini istedi.

## 2. Hedefler

1. **Başlık paneli (outline):** Belgenin başlıkları solda bir liste halinde duruyor.
2. **Belgede arama:** `Ctrl/Cmd+F` ile açılan arama çubuğu.
3. **Yazı boyutu:** `Ctrl/Cmd +`, `Ctrl/Cmd -`, `Ctrl/Cmd 0`.
4. **Pencere boyutunu ve konumunu hatırlama.**
5. **Dosya diskte değişince otomatik yenileme.**
6. **Kod bloklarında "Kopyala" butonu.**
7. **Açılış ekranında son açılan dosyalar.**
8. **Türkçe arayüz:** Sistem diline göre otomatik seçiliyor.
9. **Ertelenen küçük düzeltmeler:**
   - Mac'te kısayol ipuçlarında `Cmd` yazması.
   - Diyagramların açık/koyu tema değişimine anında uyması.
   - Karışık satır sonlarının (CRLF/LF) korunması.

## 3. Hedef olmayanlar (bu turda yok)

- Panelde H4 ve altı başlıklar, başlıkları katlama/açma, sürükleyerek panel genişliği ayarlama.
- Aramada büyük/küçük harf ve "tam kelime" seçenekleri, düzenli ifade (regex), bul-değiştir.
- Menülerin (macOS uygulama menüsü) ve sistem diyaloglarının tamamen Türkçeleşmesi. Uygulamanın
  kendi metinleri ve onay diyaloglarındaki butonlar Türkçe olacak; macOS menüsü İngilizce kalıyor.
- Arayüz dilini elle seçme ayarı. Sadece otomatik seçim var.
- Ayarlar penceresi.

## 4. Başarısızlık sayılacak durumlar

- Herhangi bir kurulum dosyasının 10 MB'ı aşması. Bütçe kurulum başına 10 MB; şu an ~4,5 MB.
- **Kaydedilmemiş bir değişikliğin otomatik yenileme yüzünden sessizce kaybolması.**
- Dosya değişmediği halde "dosya değişti" uyarısı çıkması. Örneğin uygulamanın kendi kaydından sonra.
- Arama ya da panelin uzun belgelerde okumayı belirgin şekilde yavaşlatması.

## 5. Davranış

### 5.1 Başlık paneli

```
┌─────────────────┬──────────────────────────────┐
│ ☰  Outline      │                     [ Edit ] │
│ Kurulum         │  # Kurulum                   │
│   Windows       │  …                           │
│   macOS    ◀──  │  ## macOS  (okunan bölüm)    │
│   Linux         │                              │
│ Kullanım        │                              │
└─────────────────┴──────────────────────────────┘
```

- H1–H3 başlıkları seviyesine göre girintili gösteriliyor. Uzun başlıklar tek satırda `…` ile
  kısaltılıyor, tamamı ipucunda görünüyor.
- **Okuma modu:** Başlığa tıklayınca belge o başlığa kayıyor. Kaydırdıkça ekranın üst kısmındaki
  bölümün başlığı vurgulanıyor.
- **Düzenleme modu:** Panel düzenlenen metne göre güncelleniyor. Başlığa tıklayınca imleç o satıra
  gidiyor ve satır görünür hale geliyor.
- Panel `Ctrl/Cmd+B` ile ya da sol üstteki `☰` butonuyla açılıp kapanıyor. Açık/kapalı tercihi
  hatırlanıyor; varsayılan açık.
- Belgede 2'den az başlık varsa panel gösterilmiyor.
- Pencere 720 px'ten darsa panel varsayılan olarak kapalı. Açılırsa belgenin üzerine binen bir
  katman olarak açılıyor ve bir başlık seçilince kapanıyor.
- Panel genişliği sabit: 240 px.

### 5.2 Belgede arama

- `Ctrl/Cmd+F` sağ üstte küçük bir arama çubuğu açıyor: yazı alanı, `3 / 12` sayacı, ↑ ↓ ve ✕.
- Aramada büyük/küçük harf ayrımı yok. Türkçe karakterler doğru eşleşiyor (`İ`/`i`, `I`/`ı`).
- `Enter` sonraki, `Shift+Enter` önceki eşleşmeye gidiyor. `Esc` aramayı kapatıyor.
- **Okuma modu:** Bütün eşleşmeler vurgulanıyor, aktif eşleşme farklı renkte. Sadece metin içinde
  aranıyor; kod blokları dahil, diyagramlar ve formüller hariç.
- **Düzenleme modu:** Ham metinde aranıyor, aktif eşleşme metin alanında seçili hale geliyor.
- Belge yeniden çizildiğinde (mod değişimi, yenileme) arama açıksa sonuçlar yeniden hesaplanıyor.

### 5.3 Yazı boyutu

- `Ctrl/Cmd +` ve `Ctrl/Cmd -` adım adım büyütüp küçültüyor, `Ctrl/Cmd 0` sıfırlıyor.
  Adımlar: %70, 80, 90, 100, 110, 125, 150, 175, 200.
- Sadece belge ve düzenleyici büyüyor; butonlar, panel ve arama çubuğu aynı kalıyor.
- Seçilen boyut bütün pencereler için hatırlanıyor.

### 5.4 Pencere boyutu ve konumu

- Bir pencere kapanırken (veya taşınıp boyutlandırıldıktan sonra) boyutu ve konumu kaydediliyor.
- Yeni pencere son kaydedilen boyut ve konumla açılıyor.
- Aynı konumda zaten bir pencere varsa yenisi 30 px sağa-aşağı kaydırılıyor.
- Kaydedilen konum hiçbir ekranda görünmüyorsa (ör. ikinci monitör çıkarıldı), pencere ana ekranda
  ortalanıyor ve ekrana sığacak şekilde küçültülüyor.
- Tam ekran veya ekranı kaplayan pencere durumu hatırlanmıyor.

### 5.5 Dosya değişince yenileme

- Açık dosya 2 saniyede bir ve pencere öne geldiğinde kontrol ediliyor (değişiklik zamanı ve boyut).
- **Kaydedilmemiş değişiklik yoksa:** Belge sessizce yeniden yükleniyor; okuma konumu korunuyor.
- **Kaydedilmemiş değişiklik varsa:** Bir kez soruluyor: "Dosya diskte değişti. Diskteki
  sürümü yükle (değişikliklerin kaybolur) / Benim sürümümü koru".
  "Koru" denirse aynı değişiklik için tekrar sorulmuyor; bir sonraki kayıt diskteki dosyanın
  üzerine yazıyor.
- **Dosya silindiyse ya da taşındıysa:** Belge açık kalıyor, uyarı verilmiyor. Kaydet denirse
  dosya aynı yolda yeniden oluşturuluyor.
- Uygulamanın kendi kaydı "değişti" olarak algılanmıyor.

### 5.6 Kod kopyalama

- Kod bloğunun sağ üst köşesinde, fare üzerine gelince görünen bir **Copy / Kopyala** butonu var.
  Tıklayınca kod panoya kopyalanıyor ve buton 1,5 saniye "Copied / Kopyalandı" yazıyor.
- Diyagram ve front matter bloklarında bu buton yok.

### 5.7 Son açılan dosyalar

- Açılış ekranında "Open a Markdown file" butonunun altında son 8 dosya listeleniyor: dosya adı,
  altında soluk renkte klasör yolu.
- Tıklayınca o dosya bu pencerede açılıyor. Dosya artık yoksa hata mesajı çıkıyor ve dosya
  listeden siliyor.
- Liste, açılan her dosyayla güncelleniyor; en son açılan en üstte, aynı dosya iki kez yazılmıyor.

### 5.8 Türkçe arayüz

- Sistem dili Türkçe ise (`tr` ile başlıyorsa) bütün uygulama metinleri Türkçe, değilse İngilizce.
- Kapsam: butonlar, ipuçları, açılış ekranı, arama çubuğu, hata ve onay mesajları, diyalog
  butonları ("Kaydet / Kaydetme / İptal").
- macOS uygulama menüsü İngilizce kalıyor (bkz. bölüm 3).

### 5.9 Küçük düzeltmeler

- Kısayol ipuçları Mac'te `Cmd`, diğer sistemlerde `Ctrl` gösteriyor.
- Sistem teması değişince diyagramlar yeni temayla yeniden çiziliyor.
- **Karışık satır sonları:** Dosyada hem CRLF hem LF varsa, kaydederken değişmeyen satırlar
  kendi satır sonlarını koruyor. Değişen ya da eklenen satırlar dosyada çoğunlukta olan biçimi
  alıyor.

## 6. Kısıtlar

- Kurulum başına 10 MB bütçesi. Yeni JS/Rust kütüphanesi eklenmiyor (bkz. bölüm 7).
- Var olan güvenlik kuralları korunuyor: CSP, HTML temizleme, uygulama dışına gidememe, sadece
  açılan dosyalara yazma.
- Bütün metinler `src/strings.ts` içinde. Bu tur İngilizce ve Türkçe olmak üzere iki dil olacak.

## 7. Yaklaşım kararları (Claude'un kararları)

Kullanıcı "nasıl" kısmını Claude'a bıraktı. Seçilenler ve neden:

| Konu | Seçilen | Alternatif | Neden |
|---|---|---|---|
| Dosya değişikliğini izleme | Ön uçtan 2 sn'de bir + pencere öne gelince Rust'a "değişiklik zamanı ve boyut" sorusu | Rust `notify` kütüphanesi ile anlık izleme | Ek kütüphane yok, ağ sürücülerinde de güvenilir. 2 sn gecikme okuma için fark edilmez. |
| Pencere konumu | Rust tarafında küçük bir JSON dosyası (uygulama ayar klasörü), pencere oluşturulurken uygulanıyor | `tauri-plugin-window-state` | Eklenti pencereleri isimle hatırlıyor, bizim pencere isimleri her açılışta değişiyor; ayrıca pencere ekrana çizilmeden önce doğru boyutta olmalı. |
| Tercihler (panel açık mı, yazı boyutu, son dosyalar) | Web görüntüleyicinin `localStorage`'ı | Rust tarafında ayar dosyası | Bütün pencereler aynı kaynağı paylaşıyor, ek kod gerektirmiyor. Okunamazsa varsayılanlar kullanılıyor. |
| Arama | Kendi arama kodumuz (metin düğümlerinde arayıp `<mark>` ile işaretleme) | Web görüntüleyicinin yerleşik araması | macOS ve Linux'ta yerleşik arama yok, Windows'ta da kısayolları kapattık. |
| Türkçe | `strings.ts` içinde `en` ve `tr` sözlükleri, `navigator.language` ile seçim | i18n kütüphanesi | 2 dil ve ~40 metin için kütüphane gereksiz. |
| Panoya kopyalama | `navigator.clipboard`, olmazsa `execCommand('copy')` | Tauri clipboard eklentisi | Ek eklenti ve izin gerekmiyor. |
| Karışık satır sonları | Değişmeyen baş ve son satırları eşleştirip orijinal satır sonlarını koruma | Satır satır tam fark (diff) algoritması | Tipik düzenleme tek bölgede olur; basit ve test edilebilir. |

## 8. Kurucuya bırakılanlar

- Panel, arama çubuğu ve kopyala butonunun tam görünümü: mevcut sade, GitHub'a yakın stil,
  açık/koyu tema.
- "Okunan bölüm" vurgusunun tam eşiği (ekranın üstünden ne kadar aşağısı sayılır).
- Arama sırasında bir eşleşmeye kaydırırken eşleşmenin ekranın neresine geleceği.
- Ayar dosyasının ve `localStorage` anahtarlarının adları.
