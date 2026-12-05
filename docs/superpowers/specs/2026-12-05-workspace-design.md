# Mdot çalışma alanı: sekmeler, menü çubuğu, bölünmüş görünüm

Tarih: 2026-12-05 · Durum: onaylandı ve uygulandı · Dal: `claude/workspace`

## 1. Amaç ve neden

Mdot şimdi "bir pencere, bir belge" çalışıyor. Kullanıcı (proje sahibi) bunu sıradan bir masaüstü uygulaması gibi
hissettirmek istiyor: birkaç belgeyi tek pencerede sekmelerle tutmak, üstte Dosya / Düzen / Görünüm / Yardım menüsü
olması, ve yazarken kaynak ile sonucu yan yana görmek. Dosya gezgini **istenmedi**; Mdot bir görüntüleyici (ve hafif
editör) olarak kalıyor.

## 2. Hedefler, hedef olmayanlar, kaçınılacaklar

Hedefler
- Tek pencerede çok sekme; her sekme kendi içeriğini, kaydedilmemiş değişikliğini, kaydırma konumunu, imlecini ve geri alma geçmişini korur.
- Uygulama içi menü çubuğu (HTML): Dosya, Düzen, Görünüm, Yardım; klavyeyle gezilebilir, erişilebilir (`role="menubar"`).
- Bölünmüş görünüm: solda kaynak editörü, sağda canlı önizleme, sürüklenebilir ayırıcı, birlikte kayma.
- Her kurulum paketi 10 MB altında kalır (şimdi deb 4,81 MiB). Yeni bağımlılık eklenmez.
- Mevcut tüm özellikler ve kısayollar çalışmaya devam eder; mevcut e2e testleri (menü/sekme çubuğu yeni öğeleri dışında) geçer.

Hedef olmayanlar
- Dosya gezgini / klasör ağacı; klasör izni; yeni Rust dosya komutları.
- Uygulama kapanıp açılınca sekmeleri geri yükleme.
- Sekmeyi pencereler arasında sürükleme, sekme sıralama sürüklemesi (sıra: açılış sırası).
- Telemetri, ağ erişimi (güncelleme bildirimi dışında), yeni izinler.

Kaçınılacaklar (teknik olarak çalışsa bile başarısızlık sayılır)
- Sekme değiştirirken kaydedilmemiş yazının, geri alma geçmişinin ya da kaydırma konumunun kaybolması.
- Bir sekmedeki dış değişikliğin (dosya izleyici) başka bir sekmenin içeriğini ezmesi.
- Kapatırken kaydedilmemiş sekmenin sorulmadan atılması.

## 3. Yaklaşımlar

Menü çubuğu
- A. Yerel Tauri menüsü: işletim sistemi görünümü; temaya uymaz, Playwright ile test edilemez, Rust kodu gerekir.
- **B. Uygulama içi HTML menüsü (seçildi):** tasarım sistemine uyar, üç platformda aynı, e2e testlenebilir; ~28 px yer kaplar. macOS'ta Tauri'nin varsayılan uygulama menüsü (kopyala/yapıştır dahil) kalır.
- C. Karma (macOS yerel, diğerleri HTML): iki yol yazılıp test edilir; en pahalısı.

Çok belge durumu
- Her sekmeye ayrı CodeMirror örneği: basit ama bellek ve ilk açılış maliyeti sekme başına artar.
- **Tek CodeMirror örneği, sekme başına `EditorState` (seçildi, benim kararım):** `view.setState` ile geçiş; geri alma geçmişi ve seçim durumda taşınır; bellek sabit.

## 4. Tasarım

### 4.1 Belge denetleyicisi (`main.ts` ayrıştırması)
`main.ts` (919 satır) şu an tek `doc`, `mode`, `headings`, bulma durumu ve izleyiciyi kapanışta tutuyor. Önce şu modüller çıkarılır
(davranış değişmeden, testler yeşil kalarak), sonra özellikler eklenir:
- `src/document/tabs.ts`: `Tab` = `{ id, doc: DocState, mode, editorState?, readScroll, editScroll, headings, stamp }` ve `Tabs` (liste, aktif sekme, ekle/kapat/geç, aynı yolu bulma). Saf mantık, birim testli.
- `src/document/controller.ts`: açma/kaydetme/yeniden yükleme/kapatma akışı; sekme başına `confirmLeave`; dosya izleyici sekme başına (`FileWatcher` her sekme için damga tutar, yalnızca görünen sekmeyi sorgular, odak ve 2 sn aralığında diğerlerini de kontrol edip rozet gösterir; üzerine yazma yalnızca o sekmenin `DocState`'ini etkiler).
- `main.ts` yalnızca bağlama (DOM, platform, tercihler) olarak kalır.

### 4.2 Sekmeler
- Sekme çubuğu üst çubuğun altında (`role="tablist"`): dosya adı, kaydedilmemiş noktası, kapat düğmesi, orta tıkla kapat; taşarsa yatay kaydırma. Tek sekme varsa da gösterilir (tutarlılık). Hiç belge yoksa karşılama ekranı görünür, sekme çubuğu gizli.
- Açma yolları hepsi yeni sekme açar: Ctrl+O, sürükle-bırak, son dosyalar, belge içi `.md` bağlantısı, işletim sisteminden açılan dosya, Yeni belge (Ctrl+N). Dosya zaten bir sekmede açıksa o sekmeye geçilir. Sürüklenen birden çok dosya hepsini açar (şimdi yalnızca ilkini).
- Kısayollar: Ctrl+W sekmeyi kapatır (son sekme kapanınca karşılama ekranı; pencere kapanmaz — **benim kararım**, çünkü şimdiki Ctrl+W pencereyi kapatıyor; pencereyi kapatmak Dosya menüsünde "Pencereyi kapat" ve Ctrl+Shift+W), Ctrl+Tab / Ctrl+Shift+Tab geçiş, Ctrl+1…9 sekmeye git (**benim kararım**).
- Sekme kapatma: kaydedilmemişse mevcut üç seçenekli diyalog (kaydet / at / vazgeç). Pencere kapanırken tüm kirli sekmeler sırayla sorulur.
- Pencere başlığı aktif sekmeyi gösterir.
- `Platform` arayüzü değişmez, bir istisna: işletim sisteminden gelen dosya `load-file` olayıyla bu pencereye yeni sekme olarak gelir. Rust tarafında son odaklanan pencere izlenir (`windows.rs`) ve `open_document_window(path)` pencere varsa **ona** `load-file` yollar (şimdi her seferinde yeni pencere açıyor); pencere yoksa yeni pencere açar. "Yeni pencere" Dosya menüsünde kalır.

### 4.3 Menü çubuğu
- Konum: üst çubuğun üstünde, 28 px; karşılama ekranında da görünür.
- Dosya: Yeni belge, Aç…, Son dosyalar (alt menü, en fazla 8), Kaydet, Sekmeyi kapat, Yeni pencere, Pencereyi kapat.
- Düzen: Geri al, Yinele, Kes, Kopyala, Yapıştır, Tümünü seç (editördeyken; okuma modunda yalnızca Kopyala/Tümünü seç), Bul…
- Görünüm: Okuma/Düzenleme (Ctrl+E), Bölünmüş görünüm, Kaynak görünümü, Anahatı göster, Yakınlaştır / Uzaklaştır / Sıfırla, Tema (Sistem/Koyu/Açık).
- Yardım: Mdot hakkında (diyalog: sürüm, GPL-3.0, depo bağlantısı), Sorun bildir, Proje sayfası, Güncellemeleri denetle (**benim kararım**: yalnızca mevcut denetimi tetikler, yeni ağ davranışı yok).
- Etkileşim: tıkla veya Alt+harf ile aç; ok tuşlarıyla gezin, Enter/Boşluk çalıştır, Esc kapat; açıkken yan menüye geçiş; her öğede varsa kısayol yazılır (macOS'ta ⌘). Pasif öğeler `aria-disabled`. Çubuk `strings.ts` üzerinden TR/EN.
- Ayarlar açılır penceresi (dişli) kalır; Tema ve yakınlaştırma iki yerden de çalışır.

### 4.4 Bölünmüş görünüm
- Üçüncü mod: `mode: 'read' | 'edit' | 'split'`. Görünüm menüsü ve üst çubukta bir düğme (Ctrl+\\ **benim kararım**) açar/kapatır.
- Düzen: solda tek `LiveEditor` kaynak modunda (satır numaraları, sözdizimi renkleri, biçim çubuğu), sağda `renderMarkdown` çıktısı (mevcut okuma görünümüyle aynı bileşen: mermaid, kod kopyalama, yerel resimler). Önizleme yazarken 150 ms gecikmeyle yenilenir, eski render iptal edilir (mevcut `renderSeq` mantığı).
- Ayırıcı: sürüklenir, klavyeyle (ok tuşları) ayarlanır, çift tıkla %50; oran tercihlerde saklanır, en az %25.
- Kaydırma eşleme: kaynakta üstteki satıra göre önizleme aynı satır elemanına (`topSourceLine`/`elementForLine` mevcut) kaydırılır, tersi de olur; döngü bir bayrakla engellenir.
- Anahat ve bulma: bulma bölünmüşte kaynak editöründe çalışır (eşleşme seçilir, önizleme birlikte kayar; önizlemede ayrıca vurgulama yok — uygulamada sadeleştirildi). Anahat tıklaması editörü kaydırır, önizleme eşlenir.
- Dar pencere (< 720 px): bölünmüş mod seçilirse otomatik tek panele (düzenleme) düşer, düğme pasif ve ipucu verir; genişleyince bölünmüş geri döner.
- Sekme başına mod saklanır; kaynak görünümü (`setSourceMode`) bölünmüşte zaten açıktır, düzenleme moduna dönünce önceki hali geri gelir.

## 5. Güvenlik ve bütçe
- Yeni izin, yeni IPC komutu, yeni ağ erişimi yok; CSP aynı. Tüm render yolu aynı DOMPurify'lı `renderMarkdown`.
- Menü ve sekme DOM'u `textContent` ile kurulur (dosya adı HTML olarak yorumlanmaz).
- Boyut tahmini: ≈ +15–25 KB JS/CSS; kurulum paketleri sınırın çok altında. CI'daki 10 MB kapısı korunur.

## 6. Test planı
- Birim: `Tabs` (ekle, aynı yolu bulma, kapat sonrası aktif seçimi, sıra), menü modeli (öğe listesi, pasif durum, kısayol metni), ayırıcı oranı kıstırma, kaydırma eşleme sırası, kısayol eşlemesi (yeni kısayollar).
- e2e (mock platform): sekme aç/geç/kapat; kirli sekmede kapatma diyaloğu; sekmeler arası yazı, geri alma ve kaydırmanın korunması; aynı dosya ikinci kez → mevcut sekme; menü klavye gezinmesi; bölünmüş görünümde yazınca önizlemenin güncellenmesi, ayırıcı, dar pencerede düşme; dış değişiklik başka bir sekmeyi etkilemez.
- Rust: `open_document_window` yönlendirme mantığı (son odaklanan pencere seçimi) birim testli saf fonksiyonla.
- Mevcut 190 birim + 73 e2e testi geçmeye devam eder (Ctrl+W davranışı değiştiği için ilgili testler güncellenir).

## 7. Aşamalar (tek PR, ayrı commit'ler)
1. Denetleyici ayrıştırması (davranış aynı, testler yeşil).
2. Sekmeler + Rust yönlendirmesi.
3. Menü çubuğu + Hakkında diyaloğu.
4. Bölünmüş görünüm.
5. README, CHANGELOG, ekran görüntüleri.

## 8. Builder'a bırakılanlar
Sekme çubuğunun tam ölçüleri ve animasyonu (token sistemine uyarak), menü ikonları, Hakkında diyaloğunun görsel düzeni, kaydırma eşlemenin satır içi yuvarlama ayrıntıları.
