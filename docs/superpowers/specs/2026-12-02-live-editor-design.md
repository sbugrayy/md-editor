# md-editor — Typora Tarzı Canlı Düzenleme Tasarımı (v0.3)

Tarih: 2026-12-02
Durum: Onay bekliyor
Önceki tasarımlar: v0.1, v0.2 ve "güncelleme bildirimi + arayüz" (bu doküman onların üstüne kuruludur)

## 1. Amaç

Düzenleme modunda `#`, `**` gibi işaretlerle dolu düz metin kutusu yerine, **Typora'daki gibi**
belgeyi biçimlendirilmiş haliyle görerek düzenlemek. Başlıklar büyük, kalın yazı kalın, resim,
formül ve diyagramlar yerinde görünüyor. Markdown işaretleri sadece imlecin bulunduğu yerde
beliriyor.

Kullanıcı yaklaşım A'yı seçti: **CodeMirror 6 ile canlı önizleme**. Dosya metin olarak düzenlenir.
Böylece sadece değiştirilen yer değişir. Satır sonları, BOM ve dokunulmayan biçimlendirme aynen kalır.

## 2. Hedefler

- `Ctrl/Cmd+E` düz metin kutusu yerine canlı editörü açıyor. Okuma modu olduğu gibi kalıyor.
- Canlı editörde:
  - **Başlıklar** (H1–H6) okuma görünümündeki boyutlarda. `#` işaretleri imleç o satırda değilken
    gizli.
  - **Kalın, italik, üstü çizili, satır içi kod:** biçimli görünüyor. `**`, `_`, `~~` ve `` ` ``
    işaretleri imleç o ifadenin içinde değilken gizli.
  - **Linkler:** link metni link renginde, `[...](...)` kısmı imleç dışarıdayken gizli.
    `Ctrl/Cmd+tık` linki açıyor; web linkleri tarayıcıda, `.md` linkleri yeni pencerede.
  - **Resimler:** imleç satırda değilken satırın altında resim olarak görünüyor (yerel resimler
    dahil).
  - **Formüller:** `$...$` ve `$$...$$` imleç dışarıdayken KaTeX ile çizilmiş görünüyor.
  - **Diyagramlar:** ` ```mermaid ` blokları imleç dışarıdayken diyagram olarak görünüyor.
  - **Kod blokları:** eşit genişlikli yazı tipi, gri zemin.
  - **Görev listesi:** `[ ]` ve `[x]` tıklanabilir onay kutusu olarak görünüyor, tıklayınca metin
    değişiyor.
  - **Tablolar:** imleç tablonun dışındayken okuma modundaki gibi tablo olarak çiziliyor. Tabloya
    tıklayınca satırları metin olarak düzenleniyor (hücre hücre düzenleme yok).
  - **Alıntı, liste, yatay çizgi:** biçimli görünüyor.
- **Kaynak görünümü:** editörün içinde bir kısayolla bütün işaretler görünür hale geliyor
  (canlı önizleme kapanıyor). Tekrar basınca geri geliyor.
- **Biçimlendirme kısayolları:**
  - Kalın `Ctrl/Cmd+B`, italik `Ctrl/Cmd+I`, link `Ctrl/Cmd+K`.
  - Satır içi kod `` Ctrl/Cmd+` ``.
  - Seçili metin varsa işaretler eklenip çıkarılıyor.
- **Var olan özellikler editörde de çalışıyor:**
  - Geri al/yinele (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), kaydetme, başlık paneli.
  - Arama (`Ctrl/Cmd+F`) ve yazı boyutu.
  - Dosya dışarıdan değişince yenileme.
  - Okuma ↔ düzenleme geçişinde konumun korunması.

## 3. Hedef olmayanlar

- Tabloları hücre hücre (tablo editörü gibi) düzenlemek.
- Kod bloklarında dil bazlı sözdizimi renklendirme (okuma modunda var, editörde yok).
- Resim sürükleyip bırakma / yapıştırma ile dosyaya kaydetme.
- Uygulamanın okuma modu olmadan doğrudan editörde açılması (okuma öncelikli kalıyor).
- Yazım denetimi.

## 4. Başarısızlık sayılacak durumlar

- Kaydedince dosyada, kullanıcının değiştirmediği yerlerin değişmesi.
- Kaydedilmemiş değişikliklerin kaybolması (kapatma, yenileme, mod değişimi).
- Uzun belgelerde (ör. 5.000 satır) yazarken belirgin gecikme.
- Kurulum dosyalarından birinin 20 MB'ı aşması. Kullanıcının izin verdiği üst sınır bu;
  CI bütçesi şimdilik 10 MB'ta kalıyor.

## 5. Yaklaşım

| Yaklaşım | Seçildi mi | Neden |
|---|---|---|
| **A) CodeMirror 6 canlı önizleme** | **Evet** | Dosya metin olarak düzenleniyor, sadece değişen yer değişiyor; Typora'nın "imleçteki işaret görünür" davranışına en yakın; en küçüğü (~170 KB sıkıştırılmış) |
| B) ProseMirror/Milkdown tam WYSIWYG | Hayır | Kaydederken dosyanın biçimini yeniden yazıyor |
| C) Vditor | Hayır | +2–3 MB, ayrı Markdown motoru, okuma görünümüyle tutarsızlık |

## 6. Teknik kararlar (Claude'un kararları)

- **Paketler:** `@codemirror/state`, `view`, `commands`, `language`, `lang-markdown` (GFM ile)
  ve `@lezer/markdown`. Hepsi MIT lisanslı. Editör kodu sadece `Ctrl/Cmd+E`'ye ilk basılınca
  yükleniyor (lazy), açılış hızı etkilenmiyor.
- **Canlı önizleme:** Markdown sözdizimi ağacı (Lezer) gezilerek "dekorasyonlar" oluşturuluyor.
  İşaretleri gizleme, başlık ve vurgu stilleri ve resim, formül, diyagram ve tablo widget'ları bu
  dekorasyonlarla yapılıyor. İmlecin ya da seçimin dokunduğu öğede gizleme yapılmıyor. Widget'lar
  okuma modundaki çizim kodunu kullanıyor: `renderMarkdown`, KaTeX ve mermaid.
- **Belge modeli:** Editörün metni `DocState.body` ile aynı (`\n` satır sonlu). Kaydetme, satır
  sonu/BOM koruma, dışarıdan değişince yenileme ve kaydedilmemiş değişiklik takibi aynen
  `DocState` üzerinden çalışıyor.
- **Arama, başlık paneli, konum:** Düz metin kutusuna göre yazılmış düzenleme modu kodu editörün
  API'sine taşınıyor. Satır konumları için ayna (mirror) ölçümü yerine editörün kendi satır
  konumları kullanılıyor.
- **Düz metin kutusu kaldırılıyor;** onun yerini "kaynak görünümü" alıyor.
- **Boyut:** Tahmini kurulum artışı ~0,2–0,4 MB.

## 7. Açık soru (kullanıcıya)

1. **`Ctrl/Cmd+B` çakışması:** Şu an başlık panelini açıp kapatıyor. Editörlerde ise standart
   olarak **kalın** demek. Öneri:
   - Düzenleme modunda `Ctrl/Cmd+B` kalın yapsın.
   - Başlık paneli kısayolu her iki modda da `Ctrl/Cmd+Shift+L` olsun (Typora'daki gibi).
     Panel butonu (☰) aynen duruyor.

## 8. Kurucuya bırakılanlar

- Gizli işaretlerin ve widget'ların tam görünümü (okuma modunun CSS'ine uygun).
- Kaynak görünümü kısayolu (öneri: `Ctrl/Cmd+/`).
- Büyük belgelerde dekorasyonların sadece görünen alan için hesaplanması.
