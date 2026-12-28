# ARES QC/QA – Android Studio Projesi

## Açma
1. ZIP dosyasını Windows bilgisayarınızda bir klasöre çıkartın.
2. Android Studio > **Open** seçin.
3. `SeaTrialAndroidProject` klasörünü seçin (ZIP dosyasını değil).
4. Gradle Sync tamamlanınca Run ile cihazda çalıştırın veya Build > Build APK(s) seçin.

## Mevcut proje yapısı
- Uygulama adı: ARES QC/QA
- İlk ekran: FAT / HAT / SAT aşama seçimi
- Proje seçimi ve yeni proje oluşturma (proje verileri cihazda yerel saklanır)
- FAT: 7 form ekranı, proje bazında kayıt
- SAT: Önceki 10 Sea Trial formu mevcut uygulama ekranından açılır
- HAT: Ayrı aşama menüsü hazır; HAT formları henüz tanımlanmadı
- Mevcut SAT kayıtları için eski kayıt sistemi korunmuştur.

## Bilinen tamamlanmamış işler
- FAT formları temel alan girişleriyle hazırlandı; orijinal dokümanların birebir sayfa tasarımı ve tüm gelişmiş doğrulama/hesaplamaları henüz tamamlanmış değildir.
- Epocast, Tank ve diğer kontrol listelerinin PASS/FAIL alanları sonraki revizyonda ayrı satır kontrollerine dönüştürülebilir.
- Karina ekipmanları alanı şu an düzenlenebilir metin alanıdır; dinamik satır ekle/sil arayüzü henüz eklenmedi.
- Fotoğraf çekme/galeriden seçme ve PDF içine fotoğraf basma henüz eklenmedi.
- Android WebView dosya seçici/kamera entegrasyonu henüz eklenmedi.
- FAT kayıtlarının PDF/Excel dışa aktarımına bağlanması henüz yapılmadı; SAT'ın mevcut dışa aktarma altyapısı korunur.

## Derleme
Android Studio'nun önerdiği Gradle/Android Gradle Plugin indirmesinin tamamlanması gerekir. Bu ZIP içinde imzalama anahtarı yoktur. Kendi keystore dosyanızı ve parolanızı güvenli şekilde Android Studio'da oluşturun; kimseyle paylaşmayın.
