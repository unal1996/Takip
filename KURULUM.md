# Öğretmen Takip — Kurulum Rehberi

Bu uygulama bir PWA'dır: internet adresinden **bir kez** (ev internetinizle) açılır, tabletinize "uygulama" olarak yüklenir, sonrasında internetsiz çalışır. Öğrenci verileriniz yalnızca tabletinizde durur.

> Uygulamanın çalışması için dosyaların bir **HTTPS adresinde** durması gerekir. Aşağıda ücretsiz ve en basit yol (GitHub Pages) anlatılıyor. Yalnızca uygulama dosyaları yüklenir; **öğrenci verisi ve yedek dosyaları asla yüklenmez.**

## A. Dosyaları internete koyma (bir kez, ev internetiyle)

Bunu bilgisayarla yapmak en kolayıdır; tabletin Chrome'unda da yapılabilir (menüden "Masaüstü sitesi" seçmeniz gerekebilir).

1. **github.com** adresine gidin → **Sign up** ile ücretsiz hesap açın (e-posta doğrulaması istenir).
2. Sağ üstte **+** → **New repository**.
   - Repository name: `takip`
   - **Public** seçili olsun (ücretsiz Pages için gerekir).
   - **Create repository** düğmesine basın.
3. Açılan sayfada **uploading an existing file** bağlantısına basın.
4. `ogretmen-takip.zip` dosyasını önce **açın (Çıkar / Extract)**. Çıkan **8 dosyayı** (index.html, app.js, style.css, sw.js, manifest.webmanifest ve 3 adet .png) sayfaya sürükleyin. (KURULUM.md isteğe bağlı.) Zip dosyasının kendisini yüklemeyin.
5. Aşağıdaki yeşil **Commit changes** düğmesine basın.
6. **Settings** → soldaki **Pages** → *Build and deployment*: Source = **Deploy from a branch**; Branch = **main**, klasör **/ (root)** → **Save**.
7. 1–3 dakika bekleyin, sayfayı yenileyin. Üstte adres görünür:
   `https://KULLANICIADINIZ.github.io/takip/`  ← bu adresi not edin.

## B. Tablete kurma (ev internetiyle)

1. Tabletin **Chrome** uygulamasında yukarıdaki adresi açın. Uygulama açılır (5 örnek sınıf görünür).
2. **10–15 saniye bekleyin** (dosyalar tabletin önbelleğine alınıyor).
3. Chrome'un sağ üstündeki **⋮ (üç nokta)** menüsüne dokunun → **Uygulamayı yükle** (veya **Ana ekrana ekle**) → **Yükle**.
4. Ana ekranda **Takip** simgesi belirir. Bundan sonra Chrome'u değil **bu simgeyi** kullanın.
5. Simgeye dokunup açın → üstte **Yedek** sekmesi → en alttaki **Uygulama durumu** kutusunda şunları görmelisiniz:
   - Ana ekran uygulaması olarak açık: **Evet**
   - Çevrimdışı önbellek: **Hazır**
   Biri "Hayır / Hazır değil" ise kurulum tamamlanmamıştır; internetliyken uygulamayı kapatıp yeniden açın ve tekrar bakın.

## C. Çevrimdışı deneme (okula gitmeden mutlaka yapın)

1. Tablette **uçak modunu** açın (Wi-Fi kapalı).
2. Ana ekrandaki simgeden uygulamayı açın. Açılmalı.
3. Bir öğrenci ekleyin, birkaç kutuyu işaretleyin, uygulamayı tamamen kapatıp yeniden açın. Kayıtlar duruyor olmalı.
4. **Yedek** sekmesinden yedek alın; Dosyalar → İndirilenler içinde `ogretmen-takip-yedek-….json` görünmeli.
5. Çalışıyorsa uçak modunu kapatın. Çalışmayan bir şey olursa **bana tam olarak ne gördüğünüzü yazın.**

## Günlük kullanım

- **Günlük**: sınıfı ve tarihi seçin; kutulara dokundukça işaret **— → ✓ → ± → ✗ → —** şeklinde değişir ve anında kaydedilir. Öğrenci adına dokunursanız profili/geçmişi açılır.
- **Geçmiş**: bir sınıfın önceki günlerdeki işaretleri; gün başlığına dokunursanız o günün listesi açılır; kutulara dokunarak düzeltme yapabilirsiniz.
- **Düzenle**: sınıf / öğrenci / ölçüt ekleme, adını değiştirme, silme (silmeden önce onay sorulur). Toplu öğrenci eklemede her satıra bir öğrenci yazın.
- **Yedek**: yedek alma ve geri yükleme.

## Veriyi kaybetmemek için (önemli)

- Veriler **bu tabletin tarayıcısında** durur. Chrome'da "site verilerini/çerezleri temizle", uygulamayı kaldırma veya depolama temizleyici uygulamalar **tüm kayıtları siler**.
- Tablet kaybolur/bozulursa veriler de gider. Haftada bir **yedek alın** ve dosyayı kendi bilgisayarınıza / güvenli bir yere taşıyın.
- Yedek dosyası **şifresizdir** ve öğrenci adlarını içerir. Herkese açık yerlere (GitHub, herkese açık bağlantılar, WhatsApp grupları) koymayın. GitHub'a **yalnızca uygulama dosyalarını** yükleyin, `.json` yedeklerini asla.

## Uygulamayı güncelleme (ileride)

Bir değişiklik yapıldığında yeni dosyaları GitHub'da aynı adlarla yükleyin (eskilerin üzerine yazar). `sw.js` içindeki `ogretmen-takip-v1.0.0` sürüm numarası da artırılır. Tablet internete bağlıyken uygulamayı kapatıp iki kez açınca yeni sürüm yüklenir. Verileriniz etkilenmez.
