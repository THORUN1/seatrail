# Antigravity görev tanımı – ARES Sea Trial Records

## Öncelik
Mevcut uygulamanın işleyişini koru. İlk aşamada dosya değiştirme veya yeniden yazma yapma; analiz et ve plan sun.

## Mevcut kaynak
`app/src/main/assets/` içindeki dosyalar, kullanıcının çalışan `SeaTrialRecords-ARES-debug.apk` dosyasından çıkarılmış güncel web katmanıdır. Bu dosyaları eski/örnek HTML ile değiştirme.

## Korunması gerekenler
- Mevcut 10 form ve form alanları.
- Hesaplamalar ve doğrulamalar.
- Form başına ayrı kayıt/taslak davranışı.
- Otomatik kayıt ve JSON yedekleme/geri yükleme.
- Mevcut ARES görsel kimliği, renkler ve logo.
- PDF ve Excel dışa aktarma davranışı. Excel çıktısına fotoğraf eklenmeyecek.

## İstenen yeni özellik
1. Her formun en altına isteğe bağlı bir fotoğraf bölümü ekle.
2. Kullanıcı galeriden fotoğraf seçebilsin ve kamerayla yeni fotoğraf çekebilsin.
3. Her formda birden fazla fotoğraf desteklensin.
4. Fotoğraflar yalnızca ait oldukları form/kayıtla ilişkilendirilsin.
5. Fotoğraflar uygulama kapatılıp açıldığında kayıtla birlikte korunsun.
6. Fotoğraflar ilgili formun PDF çıktısında, form içeriğinin altında görünsün.
7. Fotoğraflar Excel çıktısına eklenmesin.
8. Büyük fotoğraflar için makul boyutlandırma/sıkıştırma ve bellek yönetimi kullanılsın.

## Yapılacak analiz
- `index.html`, `app.js`, `forms_schema.js`, `styles.css` ve `ui.js` dosyalarını incele.
- Form tanımlarının ve kayıt verisinin nasıl saklandığını bul.
- `app.js` içindeki `AndroidBridge` çağrılarını ve beklenen parametreleri listele.
- Android WebView katmanında mevcut Kotlin iskeletinin hangi köprü metotlarını sağlamadığını belirle.
- PDF'nin hangi katmanda oluşturulduğunu ve fotoğrafların PDF'ye nasıl ekleneceğini belirle.
- Uygulamanın mevcut paket kimliğini, sürümünü ve imza kısıtlarını koruma açısından not et.

## Çalışma kuralları
- İlk yanıtında yalnızca analiz, riskler ve aşamalı uygulama planı sun.
- Kullanıcı onayı olmadan dosyaları değiştirme.
- Var olan fonksiyonları silme veya isimlerini değiştirme.
- Çalışan özellikleri yeniden tasarlama; en küçük güvenli değişiklikleri tercih et.
- Fotoğraf verisini JSON yedekleme/geri yüklemeye dahil etmenin etkisini açıkla.
- Kamera/galeri izinlerini Android'in güncel Photo Picker ve Activity Result API'leriyle, mümkün olduğunca çalışma zamanı izni istemeden uygula.
- PDF'de fotoğrafın görünmesi için yalnızca HTML önizleme eklemenin yeterli olup olmadığını doğrula; gerçek PDF üretim yolunu takip et.
- Test planında 10 formun tamamını, kayıtların kalıcılığını, JSON yedeğini, PDF ve Excel çıktısını kapsa.

## Sınırlar
Bu klasör orijinal APK'nın native kaynak kodunu veya özel imza anahtarını içermez. `MainActivity.kt` eski bir başlangıç iskeletidir ve mevcut APK'nın native implementasyonu olarak kabul edilmemelidir. Eski APK'dan çıkarılan JavaScript'in beklediği köprü metotları şunlardır: `loadState`, `saveState`, `exportPdf`, `exportXlsx`, `pickJsonFile`, `saveFile`, `printHtml`. Mevcut Kotlin iskeletinde bunların tamamı yoktur. Bu farkı kapatmadan uygulamanın mevcut davranışlarının korunduğunu iddia etme.


## Kullanıcıdan gelen ek form talepleri
- Yalnızca RANGE CALCULATION formundaki kontrat bilgileri kullanıcı tarafından serbestçe girilecek; hazır/sabit kontrat metni kullanılmayacak. Mevcut Menzil (Nm), Sürat (kn) ve Açıklama alanları korunacak ve kullanıcı dolduracak.
- PERFORMANCE TRIAL formunda 0° ve 180° rota sekmelerindeki tüm Reference Details alanları kullanıcı tarafından düzenlenebilir olacak. Yeni proje/kayıtta referanslar boş başlayacak.
- PERFORMANCE TRIAL içinde “+ Ref / Ölçüm satırı ekle” ile yeni, boş referans ve ölçüm satırı eklenebilecek.
- Bu değişiklikler diğer formların referans alanlarını değiştirmemeli.
