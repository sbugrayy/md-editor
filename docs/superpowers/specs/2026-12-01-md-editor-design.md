# md-editor — Tasarım Dokümanı

Tarih: 2026-12-01
Durum: Onay bekliyor

## 1. Amaç ve neden

Windows, macOS ve Linux'ta bir `.md` dosyasına çift tıklandığında açılan, dosyayı
düzgün biçimlendirilmiş olarak gösteren ve gerektiğinde düzenlemeye izin veren
**çok küçük** bir masaüstü uygulaması.

Mevcut Markdown uygulamalarının çoğu (Electron tabanlı olanlar) 80–150 MB yer kaplıyor.
Bu proje, aynı okuma deneyimini çok daha küçük bir boyutta sunmak için var.

Kullanım ağırlığı: **çoğunlukla okuma**, arada bir küçük düzeltme ve kaydetme.

Öncelik sırası:
1. En küçük boyut (kesin üst sınır 10 MB)
2. Üç işletim sisteminde de çalışması
3. Okuma deneyimi
4. Düzenleme

## 2. Hedefler

- `.md` ve `.markdown` dosyalarına çift tıklanınca (uygulama varsayılan olarak seçildiyse)
  açılmak.
- Okuma modunda şunları doğru göstermek:
  - CommonMark + GitHub Flavored Markdown: başlıklar, listeler, **tablolar**, görev
    listeleri (`- [ ]`), üstü çizili metin, otomatik linkler
  - **Kod blokları**, sözdizimi renklendirmesiyle
  - **Resimler**: hem `.md` dosyasına göre göreli yollar (`./img/a.png`) hem de
    internetteki resimler (`https://…`)
  - **Mermaid diyagramları** (` ```mermaid ` blokları)
  - **Matematik formülleri** (`$…$` ve `$$…$$`, KaTeX)
- Düzenleme modu: düz metin düzenleyici, `Ctrl/Cmd+S` ile kaydetme.
- Açık/koyu tema sistem ayarını takip eder.
- Her platform için kurulum dosyası, GitHub Releases üzerinden.

## 3. Hedef olmayanlar (v1'de yok)

- Sekmeler, dosya ağacı, klasör açma, proje görünümü
- Eklenti sistemi
- WYSIWYG (yazarken biçimlendirilmiş görünen) düzenleme
- Yan yana önizleme ile düzenleme
- PDF/HTML dışa aktarma, yazdırma özelleştirmesi
- Yazım denetimi, bulut senkronizasyonu
- Dosya diskte değişince otomatik yeniden yükleme
- Otomatik güncelleme
- Türkçe ve diğer arayüz dilleri. Arayüz yalnızca İngilizce olacak, metinler ileride
  çeviri eklenebilecek şekilde tek bir yerde toplanacak.

## 4. Başarısızlık sayılacak durumlar (anti-hedefler)

- Herhangi bir kurulum dosyasının **10 MB'ı aşması**.
- Çift tıklamadan sonra dosyanın okunur hale gelmesinin belirgin şekilde yavaş olması
  (hedef: tipik bir dosyada ~1 saniyenin altında).
- Kaydedilmemiş değişikliklerin uyarı vermeden kaybolması.
- Sırf bir `.md` dosyasını açtı diye kullanıcının bilgisayarında istenmeyen kod
  çalışması (dosya içindeki HTML/script).

## 5. Kısıtlar

- **Lisans:** Repo GPL-3.0 ile açıldı. Kullanılacak tüm kütüphaneler GPL-3.0 ile uyumlu
  olmalı (MIT, BSD, Apache-2.0 uygundur).
- **Platformlar ve sistem gereksinimleri:**
  - Windows 10/11 (Edge WebView2 ile). Windows 11'de hazır gelir. Eksik olan Windows 10
    makinelerde kurulum programı WebView2'yi internetten indirir (Tauri'nin varsayılan
    davranışı, kurulum dosyasına ek boyut getirmez).
  - macOS 10.15 ve üzeri, Intel ve Apple Silicon.
  - Linux: WebKitGTK 4.1 (Ubuntu 22.04+, Fedora 36+ ve benzerleri).
- **İmza yok:** Uygulama kod imzası olmadan dağıtılacak. macOS ve Windows ilk açılışta
  "tanınmayan geliştirici" uyarısı gösterecek. README'de nasıl açılacağı anlatılacak.
- **Boyut bütçesi:** Her kurulum dosyası ≤ 10 MB. CI bunu otomatik kontrol edecek ve
  aşılırsa derlemeyi başarısız sayacak.

## 6. Değerlendirilen yaklaşımlar

| Yaklaşım | Tahmini boyut | Neden seçildi / seçilmedi |
|---|---|---|
| **Tauri v2 (Rust + sistem web görüntüleyicisi)** | 4–8 MB | **Seçildi.** Tüm Markdown özellikleri hazır JS kütüphaneleriyle çizilebiliyor, dosya ilişkilendirme ve üç platformun kurulum dosyaları hazır geliyor. |
| Wails (Go + sistem web görüntüleyicisi) | 8–12 MB | Go çalışma ortamı nedeniyle 10 MB sınırını aşma riski var, dağıtım araçları daha zayıf. |
| Saf native (egui, Fyne vb.) | 2–8 MB | Mermaid ve matematik desteği pratikte yok, tablo ve resimler sınırlı. |
| Qt | 30 MB+ | Boyut sınırını aşıyor. |
| Ham webview kütüphanesi (C/C++) | 1–2 MB | Dosya ilişkilendirme, menü ve kurulum dosyalarını sıfırdan yazmak gerekiyor. Kazanç küçük, iş yükü büyük. |
| Electron | 80–150 MB | Boyut sınırını çok aşıyor. |

Kullanıcı Tauri'yi seçti.

## 7. Kullanıcı deneyimi

### Pencere

Her pencere tek bir dosyayı gösterir.

```
┌──────────────────────────────────────────┐
│ notlar.md — md-editor                    │  ← değişiklik varsa: "• notlar.md"
├──────────────────────────────────────────┤
│                           [ ✎ Edit ]     │  ← sağ üstte küçük buton
│  # Başlık                                │
│  Biçimlendirilmiş metin…                 │
│  ┌─────┬─────┐                           │
│  │ tablo     │   ```kod bloğu```         │
│  └─────┴─────┘                           │
└──────────────────────────────────────────┘
```

- Açılış her zaman **okuma modunda**.
- Okuma alanı ortalanmış, okunabilir bir satır genişliğinde (~800px), GitHub'a yakın
  bir görünüm.
- `Ctrl/Cmd+E` veya **Edit** butonu: okuma ↔ düzenleme modu arasında geçiş.
  Düzenleme modunda buton **Preview** olur.
- Düzenleme modu: tam ekran, eşit genişlikli (monospace) yazı tipiyle düz metin alanı.
  Okuma moduna dönünce içerik yeniden çizilir.
- `Ctrl/Cmd+S`: kaydet. `Ctrl/Cmd+O`: dosya aç. `Ctrl/Cmd+W`: pencereyi kapat.
- Kaydedilmemiş değişiklik varken pencere kapatılırsa: "Save / Don't Save / Cancel"
  sorusu.

### Açılış senaryoları

- **Dosyaya çift tıklama / "Birlikte aç":** dosya yeni bir pencerede açılır.
  - macOS'ta uygulama zaten açıksa, dosya aynı uygulamada yeni pencere olarak açılır
    (macOS bunu "dosya açma" olayıyla iletir, bu olay mutlaka ele alınmalı).
  - Windows/Linux'ta her çift tıklama yeni bir işlem (process) başlatabilir, bu kabul
    edilebilir.
- **Uygulamayı dosyasız açma:** boş bir karşılama ekranı. "Open a Markdown file"
  butonu ve "dosyayı buraya sürükle" yazısı.
- **Pencereye dosya sürükleyip bırakma:** o dosya açılır. Mevcut pencerede kaydedilmemiş
  değişiklik varsa önce sorulur.

### Linkler

- `http(s)://` linkleri sistemin varsayılan tarayıcısında açılır, uygulama içinde değil.
- Başka bir `.md` dosyasına göreli link: o dosya yeni pencerede açılır.
- `#baslik` linkleri: sayfa içinde ilgili başlığa kaydırır.

## 8. Teknik tasarım

### Yapı

- **Arka uç (Rust, Tauri v2):** dosya okuma/yazma, dosya ilişkilendirme ve açılış
  argümanları, macOS dosya açma olayı, pencere oluşturma, kapatma onayı, linkleri
  tarayıcıda açma.
- **Ön uç:** framework yok. Vanilla TypeScript + Vite. React/Vue gibi bir framework
  eklenmeyecek, gerek yok ve boyut ekler.

### Markdown işleme hattı

Önerilen kütüphaneler (hepsi MIT/BSD):

| İş | Kütüphane | Not |
|---|---|---|
| Markdown → HTML | `markdown-it` + görev listesi eklentisi | GFM tabloları ve üstü çizili yerleşik |
| Kod renklendirme | `highlight.js` (yalnızca yaygın diller alt kümesi) | Tüm dilleri eklemek boyutu şişirir |
| Matematik | `KaTeX` + markdown-it eklentisi | Yalnızca dosyada formül varsa yüklenir (lazy) |
| Diyagram | `mermaid` | En büyük parça (~3 MB). Yalnızca dosyada mermaid bloğu varsa yüklenir (lazy) |
| Güvenlik | `DOMPurify` | Üretilen HTML temizlenir, script çalışmaz |

- Markdown içindeki ham HTML'e izin verilir (ör. `<details>`, `<img width=…>`) ama
  DOMPurify'dan geçirilir. `<script>`, olay işleyicileri (`onclick` vb.) ve
  `javascript:` linkleri temizlenir.
- Tauri'nin içerik güvenlik politikası (CSP) uygulamanın kendi scriptleri dışında
  script çalıştırmaya izin vermeyecek şekilde ayarlanır. Uzak resimlere (`https:`)
  izin verilir.

### Yerel resimler

Göreli resim yolları, açılan `.md` dosyasının bulunduğu klasöre göre çözülür ve
Tauri'nin dosya erişim mekanizmasıyla (asset protocol veya bir Rust komutu) gösterilir.
Hangi mekanizmanın kullanılacağı kurucuya bırakılmıştır, tek şart şu: web görüntüleyici
yalnızca **okuma** amaçlı ve yalnızca resim dosyalarına erişebilmeli, diske yazma yetkisi
sadece kaydetme komutunda olmalı.

### Kurulum dosyaları ve dosya ilişkilendirme

Tauri'nin `bundle.fileAssociations` ayarıyla `.md` ve `.markdown` uzantıları
ilişkilendirilir.

| Platform | Çıktı | Not |
|---|---|---|
| Windows | `.msi` ve `-setup.exe` (NSIS) | |
| macOS | Apple Silicon için ayrı `.dmg`, Intel için ayrı `.dmg` | "Universal" tek dmg ikili dosyayı ikiye katlar, 10 MB riski var |
| Linux | `.deb` ve `.rpm` | WebKitGTK bağımlılık olarak tanımlanır |

**AppImage üretilmeyecek.** Tauri'nin AppImage çıktısı WebKitGTK'yı paketin içine
koyduğu için 70 MB'ın üzerine çıkıyor ve 10 MB sınırını açıkça aşıyor.
*(Kullanıcı onayı bekleniyor, bkz. bölüm 10.)*

Uygulama kimliği: `io.github.sbugrayy.mdeditor`. Görünen ad: `md-editor`.

### CI / Sürümleme

- **Her push ve PR'da:** ön uç testleri ve Rust derleme/test (Linux üzerinde, hızlı).
- **`v*` etiketi atıldığında:** GitHub Actions üç platformda derler (`tauri-action`),
  kurulum dosyalarını taslak (draft) bir GitHub Release'e yükler.
- **Boyut kontrolü:** sürüm iş akışı her kurulum dosyasının boyutunu ölçer, 10 MB'ı
  aşan varsa iş akışı başarısız olur. Boyutlar release notlarına da yazılır.

### Test

- Markdown işleme hattı (Markdown → temizlenmiş HTML) için birim testleri: tablo, kod,
  görev listesi, göreli resim yolu çözümleme, zararlı HTML'in temizlenmesi.
- Rust tarafında dosya okuma/yazma ve açılış argümanı ayrıştırma için birim testleri.
- Elle kontrol listesi (README veya `docs/` içinde): her platformda çift tıklama ile
  açma, kaydetme, kapatma onayı.

### Dosya ayrıntıları (Claude'un kararları)

- Dosyalar UTF-8 olarak okunur. Başta UTF-8 BOM varsa korunur.
- Satır sonları (`CRLF` / `LF`) dosya açılırken algılanır ve kaydederken **aynen
  korunur**. Düzenleme alanı satır sonlarını kendi içinde `LF`'e çevirdiği için bu
  açıkça ele alınmalı. Yoksa Windows'ta tek harf düzeltmek bütün dosyayı
  değiştirilmiş gösterir.
- Dosyanın başındaki YAML front matter (`---` … `---`) okuma modunda soluk bir kod
  bloğu olarak gösterilir.
- Tüm kütüphaneler (mermaid, KaTeX ve yazı tipleri dahil) uygulamanın içine paketlenir.
  CDN kullanılmaz, uygulama internetsiz çalışır. İnternet sadece uzak resimler için
  kullanılır.

## 9. Kurucuya bırakılanlar

- Okuma görünümünün tam CSS'i (GitHub'a yakın, sade, açık/koyu tema).
- highlight.js için hangi dillerin dahil edileceği (yaygın 20–30 dil civarı).
- Yerel resimlerin hangi Tauri mekanizmasıyla gösterileceği (bkz. bölüm 8).
- Pencere boyutunun hatırlanıp hatırlanmayacağı.
- Uygulama simgesi (ilk sürüm için sade, geçici bir simge yeterli).
- Rust ve ön uç tarafındaki dosya/klasör düzeni.

## 10. Açık sorular

1. **Linux AppImage:** AppImage olmadan Linux kullanıcıları yalnızca `.deb` (Ubuntu,
   Debian, Mint…) ve `.rpm` (Fedora, openSUSE…) alır. Arch gibi dağıtımlar kaynaktan
   derlemek zorunda kalır. Öneri: AppImage'ı çıkarmak.
