# Güncelleme bildirimi ve küçük arayüz düzeltmeleri — Kısa Tasarım

Tarih: 2026-12-02
Durum: Onaylandı (kullanıcı sohbette onayladı)

## Amaç

1. Yeni sürüm yayınlanınca uygulama içinde bildirim göstermek ve indirme sayfasına yönlendirmek.
2. Yazı boyutu (`Ctrl/Cmd +/-/0`) başlık paneline de uygulansın.
3. Başlık paneli genişliği, aradaki çizgiden sürüklenerek ayarlanabilsin.
4. Hata: düzenleme moduna geçince ekran en alta atlıyor. Okunan yer korunmalı.

## Davranış

### Güncelleme bildirimi

- Uygulama açılırken, en fazla günde bir kez,
  `https://api.github.com/repos/sbugrayy/md-editor/releases/latest` adresine soruluyor.
  Bu adres yalnızca yayınlanmış sürümleri döndürür; taslak ve ön sürümler dahil değil.
- Dönen etiket (`vX.Y.Z`) uygulamanın sürümünden yeniyse pencerenin üstünde ince bir çubuk
  gösteriliyor: "md-editor X.Y.Z yayınlandı. [İndir] [Daha sonra]". Metinler İngilizce/Türkçe.
- **İndir:** sürümün GitHub sayfasını (`html_url`) varsayılan tarayıcıda açıyor ve çubuğu kapatıyor.
- **Daha sonra:** o sürüm için çubuğu 24 saat gizliyor.
- İnternet yoksa, GitHub hata verirse ya da yanıt beklenmedikse hiçbir şey gösterilmiyor.
- Son kontrol zamanı ve bulunan sürüm tercihlerde saklanıyor. Bu sayede aynı gün açılan
  pencereler tekrar sormadan çubuğu gösterebiliyor.
- CSP'ye yalnızca `connect-src https://api.github.com` ekleniyor.

### Yazı boyutu başlık panelinde

- Panel yazıları belge ile aynı oranda büyüyüp küçülüyor (`13px × zoom`).

### Panel genişliği

- Panelin sağ kenarında 6 px'lik görünmez bir tutamak var. Üzerine gelince imleç `col-resize`
  oluyor, sürükleyerek genişlik değişiyor.
- Sınırlar: en az 160 px, en fazla pencere genişliğinin %50'si.
- Çift tıklama varsayılan 240 px'e döndürüyor.
- Genişlik tercihlerde hatırlanıyor. Dar pencere (< 720 px) katman modunda da aynı genişlik
  kullanılıyor.

### Düzenleme moduna geçişte konum

- **Okuma → düzenleme:** okuma görünümünün en üstündeki kaynak satırı bulunuyor. markdown-it
  blokları `data-source-line` ile işaretleniyor ve en üstte görünen bloğun satırı alınıyor. Düzenleyici o satır en üstte
  olacak şekilde kaydırılıyor, imleç o satırın başına konuyor. Odaklanma kaydırmaya yol açmıyor
  (`preventScroll`).
- **Düzenleme → okuma:** düzenleyicide en üstte görünen satırdan önceki (veya o) satıra ait blok
  okuma görünümünde en üste getiriliyor.

## Hedef olmayanlar

- Uygulama içinden otomatik indirme/kurma (sadece sayfaya yönlendirme).
- Güncelleme kontrolünü kapatma ayarı (gerekirse ileride).

## Kısıtlar

- Yeni kütüphane yok; kurulum başına bütçe artık 20 MB'a kadar serbest ama bu iş ~0 ekliyor.
- Var olan güvenlik kuralları korunuyor; sadece `api.github.com` bağlantısı ekleniyor.
