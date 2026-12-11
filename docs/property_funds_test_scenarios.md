# Sürdürülebilir Ev Alım & Kira Burs Fonu — Uçtan Uca Manuel Test Senaryosu

> **Motto:** *"Bugünkü Bağışınız ile Hayat Boyu Yardım"*  
> **Kapsam:** Faz A, Faz B, Faz C ve Faz D (Tüm modül uçtan uca)  
> **Otomatik Birim Test Kapsamı:** 49/49 Jest birim testi geçti (`__tests__/property-funds-phase-{a,b,c,d}.test.*`)

Bu doküman, canlıya almadan önce (veya yerelde `npm run dev` ile) **3 farklı kullanıcı rolüyle** (**Admin**, **Katılımcı Bursveren** ve **Katılmamış Bursveren**) tüm senaryoları adım adım doğrulamanız için hazırlanmıştır.

---

## Ön Hazırlık & Test Ortamı

| Rol | Önerilen Test Hesabı | Amaç |
|---|---|---|
| **Admin** | Vakıf Yöneticisi hesabınız | Modülü açma, fon kurma, davet, dekont onay, ev/kira/defter, kota & bütçe kontrolü |
| **Bursveren A (Katılımcı)** | Normal bir bursveren hesabı | Davet alma, sözleşme onaylama, çoklu lot & anısına katılım, dekont yükleme, gizlilik & KVKK kontrolü |
| **Bursveren B (Katılmamış)** | Fona dahil olmayan bir bursveren hesabı | Özet görünüm kısıtı, kapalı fonda "Bir Dahaki Fona Katılmak İstiyorum" (Waitlist) testi |

---

## Senaryo 1 — Multi-Tenant Modül Anahtarı & Sözleşme Kontrolü (Faz A)

1. **[ ] Modül Kapalıyken Gizlilik Kontrolü (Admin)**
   - `/dashboard/admin/parameters` ekranına gidin.
   - **"Sürdürülebilir Ev Alım & Kira Burs Fonu (Ev Fonları)"** (`ENABLE_PROPERTY_FUNDS`) anahtarının kapalı (`false`) olduğundan emin olun.
   - **Beklenen:** Sol menüde (masaüstü ve mobil) `Ev Fonları` bağlantısı görünmemeli; `/dashboard/admin/budget` ekranında `Ev Fonları Kasası` sekmesi görünmemelidir.
2. **[ ] Modülü Aktifleştirme (Admin)**
   - `/dashboard/admin/parameters` ekranında `ENABLE_PROPERTY_FUNDS` anahtarını **Açık (`true`)** yapıp kaydedin.
   - **Beklenen:** Sol menüde `Ev Fonları` (`/dashboard/property-funds`) görünür hale gelmelidir.
3. **[ ] Sözleşme Hazırlığı & Normal Girişin Kilitlenmemesi (Admin + Bursveren)**
   - `/dashboard/admin/agreements` ekranında `PROPERTY_FUND_AGREEMENT` tipinde aktif v1.0 sözleşmenin bulunduğunu (ve yeni sözleşme eklerken **"Ev Fonu Katılım Sözleşmesi"** tipinin seçilebildiğini) doğrulayın.
   - Normal bir bursverenle portala giriş yapın.
   - **Beklenen:** `PROPERTY_FUND_AGREEMENT` normal portal girişini **kilitlememeli**, yalnızca Ev Fonu lot alımında sorulmalıdır.

---

## Senaryo 2 — Banka Hesabı, Yeni Ev Fonu & Ev Silueti Kartı (Faz A)

1. **[ ] Ev Fonu Oluşturma (Admin)**
   - `/dashboard/property-funds` sayfasına gidin.
   - Üstteki **`+ Yeni Ev Fonu`** butonuna tıklayın (bursveren hesabında bu butonun **görünmediğini** ayrıca doğrulayın).
   - Aşağıdaki örnek değerlerle oluşturun:
     - Kod: `EV-001`, Ad: `FBİAD 1. Kalıcı Burs Evi`
     - Durum: `Beyaz — Planlama / Para Toplama`, `Katılıma Açık: Evet`
     - 1 Lot Tutarı: `500.000`, Hedef Lot: `10` (Hedef Tutar otomatik `5.000.000 ₺`)
     - Banka Hesabı / IBAN: Mevcut `tenant_bank_accounts` listesinden bir hesap seçin + IBAN notu girin (`Açıklamaya EV-001 yazınız`)
     - Oransal Kesinti Politikası (Satır satır): `%5 Vakıf Giderleri`, `%10 Ev Amortisman ve Bakım Rezervi`
   - **Beklenen:** Ana ekranda **SVG Ev Silueti Kartı** (Beyaz çatı/çerçeve) görünür.
2. **[ ] Renk Skalası Tooltip Kontrolü (Admin & Bursveren)**
   - Üstteki 4 ev rengi lejandı, kart çatısındaki durum balonu ve ev içindeki katılımcı renk balonlarının (`Yeşil`, `Sarı`, `Beyaz`) üzerine fareyle gelin.
   - **Beklenen:** Her renk balonunda açıklayıcı Türkçe tooltip metni görünmelidir.

---

## Senaryo 3 — Admin Davet, Lot Alımı, "Anısına" İthaf & Gizlilik Logları (Faz A)

1. **[ ] Admin Davet Gönderimi (Admin)**
   - `EV-001` detayına (`/dashboard/property-funds/[id]`) girin → **`Katılımcı Davet Et`** butonuna tıklayın.
   - Bursveren A'yı arayıp seçin, opsiyonel kişisel not yazıp gönderin.
   - **Beklenen:**
     - Tabloda Bursveren A **⚪ Beyaz (Davet Edildi)** olarak listelenir.
     - Bursveren A'nın e-postasına *"Bugünkü Bağışınız ile Hayat Boyu Yardım"* temalı davet maili ve portala uygulama içi bildirim düşer (`email_log` / `/dashboard/notifications`).
2. **[ ] Sözleşme Onaylayarak Katılım (Bursveren A)**
   - Bursveren A ile giriş yapıp bildirime veya `EV-001` detayına gidin.
   - **`Fona Katıl (Lot Al & İmzala)`** butonuna tıklayın:
     - `2 Lot` seçin (`1.000.000 ₺`).
     - Görünürlük: `Baş Harflerimle Görünsün`, `Yatırımlarım Gizli Kalsın` seçin.
     - Sözleşmeyi okuyup onay kutusunu işaretleyin ve gönderin.
   - **Beklenen:**
     - Bursveren A'nın bekleyen **⚪ Beyaz** daveti kapanır; listede **🟡 Sarı (Sözleşme İmzalandı)** olarak görünür.
     - Kendi ekranında kendi adını ve tutarını tam görür (`Siz` rozetiyle).
3. **[ ] Çoklu Lot + "Başkasının Adına / Anısına" Katılım (Bursveren A)**
   - Tekrar **`Ek Lot Al (Yeni Katılım)`** butonuna tıklayın.
   - `1 Lot` seçin, **"Başkasının Adına / Bir Sevdiğimin Anısına Katılıyorum"** kutusunu işaretleyip Ad Soyad (`Merhum Ahmet Yılmaz`) + Not (`Rahmetli Babam Anısına`) girerek sözleşmeyi tekrar imzalayın.
   - **Beklenen:** Yeni bir kullanıcı/login oluşmadan aynı kullanıcı altında 2. katılım satırı kalp ikonuyla ithaf bilgisi taşıyarak listelenir.
4. **[ ] Gizlilik Tercihi Güncelleme & Loglama (Bursveren A)**
   - Katılım satırındaki **`Gizlilik`** linkine tıklayıp `Adım Soyadım Açık Görünsün` olarak değiştirin ve kaydedin.
   - **Beklenen:** Tercih güncellenir ve `property_fund_privacy_logs` tablosuna zaman damgalı yeni log düşer.
5. **[ ] Katılmamış Bursveren Görünümü & Waitlist (Bursveren B)**
   - Bursveren B ile `EV-001` detayına gidin.
   - **Beklenen:** Sadece üst özet (toplanan/hedef, katılımcı sayısı, bursiyer sayısı) görünür; katılımcı listesi, ev belgeleri, defter ve öğrenciler **gizli** kalır (`Detaylı Bilgiler Katılımcılara Özeldir`).
   - Admin `EV-001`'i düzenleyip `Katılıma Kapalı` yaptığında, Bursveren B'de **`Bir Dahaki Ev Fonuna Katılmak İstiyorum`** butonu görünür; tıklayınca talep Admin'in **`Sonraki Fon Talepleri`** listesine düşer. (Test sonrası fonu tekrar açık yapabilirsiniz.)

---

## Senaryo 4 — 1-to-N Dekont Yükleme, Admin Onay/Ret & Hatırlatmalar (Faz B)

1. **[ ] Katılımcı 1. Taksit Dekontu Yükleme (Bursveren A)**
   - Bursveren A ile `EV-001` detayında **`Dekont Yükle (EFT / Havale)`** butonuna tıklayın.
   - `2 Lot (1.000.000 ₺)` katılımını seçin, Tutar: `400.000`, Not: `1. Taksit`, örnek bir PDF/JPG dekont yükleyip **`Dekontu Onaya Gönder`** deyin.
   - **Beklenen:** Satırda `+400.000 ₺ onay bekliyor` görünür; satırı genişletince `Yönetici Onayı Bekliyor` rozeti ve `Dekont` linki görünür.
2. **[ ] Admin Bekleyen Dekontu Onaylama — Kısmi Ödeme (Admin)**
   - Admin ile `EV-001` detayına girin; Sekme 1 üstünde amber **`Onay Bekleyen Dekontlar (1)`** panelini görün.
   - `Dekontu Gör` ile dosyayı açın, ardından **`Onayla`** butonuna tıklayın.
   - **Beklenen:**
     - Katılımcının onaylı ödeneni `400.000 ₺`, kalan `600.000 ₺` olur.
     - Satır durumu **🟡 Sarı — `Kısmi (%40)`** ve ilerleme çubuğuyla güncellenir.
     - Bursveren A'ya uygulama içi onay bildirimi gider.
3. **[ ] Admin Dekont Reddetme (Bursveren A → Admin)**
   - Bursveren A ile `50.000 ₺` hatalı bir deneme dekontu gönderin.
   - Admin panelinden **`Reddet`** → gerekçe yazıp (`Banka ekstresinde görünmedi`) reddedin.
   - **Beklenen:** Onaylı toplam **artmaz**; taksit geçmişinde kırmızı `Reddedildi` rozeti + ret gerekçesi görünür; Bursveren A'ya gerekçeli bildirim gider.
4. **[ ] WhatsApp ve E-Posta Hatırlatmaları (Admin)**
   - Kalan bakiyesi (`600.000 ₺`) olan Bursveren A satırında:
     - **Yeşil WhatsApp ikonuna** tıklayın → Masaüstünde WhatsApp Desktop (veya 1.5 sn sonra WhatsApp Web) açılır; mesajda fon adı, kalan tutar (`600.000 ₺`), fonun IBAN'ı ve motto ön dolumlu gelir.
     - **E-Posta ikonuna** tıklayın → Onay modalında gönderin → `email_log` tablosuna kaydedilir ve IBAN + bakiye + dekont yükleme linkli e-posta gider.
5. **[ ] Admin Doğrudan Tahsilat Girişi — Sarı → Yeşil Otomatik Geçişi (Admin)**
   - Bursveren A'nın satırındaki **`Tahsilat Gir`** butonuna tıklayın, kalan `600.000 ₺` tutarını doğrudan onaylı olarak kaydedin.
   - **Beklenen:**
     - Toplam onaylı ödeme `1.000.000 ₺` olur, kalan `0 ₺` olur.
     - Satır otomatik **🟢 Yeşil (Ödeme Tamamlandı)** rengine döner; WhatsApp/E-posta hatırlatma ikonları bu satırda gizlenir.

---

## Senaryo 5 — 1:1 Ev Kaydı, Foto/Tapu, Alım Bilançosu, KVKK Kira & Gelir-Gider Defteri (Faz C)

1. **[ ] 1:1 Ev Kaydı, Fotoğraf & Tapu Yükleme (Admin)**
   - Sekme 2 (**`Ev Bilgileri & Alım Bilançosu`**) → **`1:1 Ev Kaydı Oluştur`**:
     - İl/İlçe/Mahalle, açık adres, m², oda, kat, bina yaşı, alım tarihi ve tapu bedeli (`4.500.000 ₺`) girin.
     - En az 1 ev fotoğrafı (JPG/PNG) ve 1 tapu belgesi (PDF/JPG) yükleyin.
     - *"Kaydederken Ev Fonu statüsünü otomatik Yeşil — Ev Alındı yap"* kutusunu işaretleyip kaydedin.
   - **Beklenen:**
     - Ev kartı ve detay sayfası **🟢 Yeşil (`Ev Alındı`)** olur.
     - Fotoğraflar lightbox'ta büyüyerek açılır; tapu belgesi hem Admin hem Bursveren A tarafından indirilebilir.
2. **[ ] Alım Bilançosu & Yıl Yıl Gelir-Gider Defteri (Admin)**
   - Sekme 3 (**`Gelir, Gider & Kasa (Yıl Yıl)`**) → **`Gelir / Gider İşle`** ile şu örnek hareketleri ekleyin:
     - `Ev Satın Alma Bedeli` (`-4.500.000 ₺`), `Tapu Harcı` (`-180.000 ₺`), `Emlakçı Komisyonu` (`-90.000 ₺`)
     - `Aylık Kira Geliri` (`+35.000 ₺`, 2026)
     - `Yıllık Emlak Vergisi` (`-8.000 ₺`, 2026)
   - **Beklenen:**
     - Sekme 2'deki **Ev Alım Bilançosu** kartında toplam alım maliyeti (`4.770.000 ₺`) ve kalan nakit otomatik hesaplanır.
     - Sekme 3'te yıl filtresi, gelir/gider filtresi, kategori filtresi ve **`Excel İndir`** (`.xlsx`) sorunsuz çalışır.
3. **[ ] KVKK Korumalı Kira Kontratı & "Kiracı Aranıyor" Testi (Admin + Bursveren A)**
   - Sekme 2'de **`+ Kiracı / Kontrat Ekle`** → Kiracı Ad Soyad, TC, Telefon, E-posta, Aylık Kira (`35.000 ₺`), Kontrat PDF yükleyin ve *"Fonu Mavi — Kiraya Verildi & Burs Vermeye Hazır yap"* kutusunu işaretleyip kaydedin.
   - **Beklenen:**
     - Fon statüsü **🔵 Mavi** olur.
     - **Admin** kiracının ad-soyad, TC, telefon, e-posta ve Kontrat PDF linkini görür.
     - **Bursveren A** ile aynı sekmeye baktığınızda **yalnızca** `Aylık Kira: 35.000 ₺` ve kontrat tarihlerini görür; kiracı PII ve kontrat PDF'i **kesinlikle görünmez** (Network/HTML kaynağında da yer almaz).
   - Admin'de **`Kiracı Ayrıldı (Boş İşaretle)`** butonuna tıklayın:
     - **Beklenen:** Evin rengi **🔵 Mavi kalmaya devam eder** ve üzerinde turuncu **`Kiracı Aranıyor / Boş`** etiketi çıkar.
4. **[ ] Fonlar Arası Atomik Nakit Transferi (Admin)**
   - İkinci bir Ev Fonu (`EV-002`) oluşturun.
   - `EV-001` Sekme 3 → **`Fonlar Arası Transfer`** → Hedef `EV-002`, Tutar `100.000 ₺` aktarın.
   - **Beklenen:** `EV-001` defterinde `-100.000 ₺` (`Başka Ev Fonuna Aktarım`), `EV-002` defterinde `+100.000 ₺` (`Başka Ev Fonundan Aktarım`) karşılıklı ve eşzamanlı görünür.

---

## Senaryo 6 — Çok Yıllı Bursiyer Entegrasyonu & Bütçe Ev Fonları Kasası (Faz D)

1. **[ ] Dönem Burs Kotası Açma (Admin)**
   - `EV-001` Sekme 4 (**`Fonlanan Öğrenciler (Yıl Yıl)`**) → **`Yeni Dönem Burs Kotası Aç`**:
     - `2026-2027` dönemini seçin (varsayılan aylık tutar/süre otomatik gelir; örn. `5.000 ₺ × 10 ay × 3 öğrenci` olarak özelleştirip kaydedin).
   - **Beklenen:** Dönem kartı açılır; aynı dönem için tekrar açılmaya çalışılırsa sistem mükerrer kota uyarısı verir.
2. **[ ] Mevcut Bursiyer Havuzu'ndan Öğrenci Atama & Ödeme (Admin)**
   - Dönem kartındaki **`Havuzdan Öğrenci Seç`** butonuna tıklayın (`/dashboard/pool?fundId=...`).
   - **Beklenen:** Mevcut havuz ekranı bu Ev Fonu kotası seçili olarak hatasız açılır (`EV-001 (2026-2027)`). Havuzdan 1 öğrenci seçin; ardından **`Ödemeleri Yönet`** linkinden 1 aylık burs ödemesi kaydedin.
   - `EV-001` Sekme 4 ve Ana Ev Kartına dönün:
     - **Beklenen:** Ana Ev Kartında `Bu Evden Burs Alan: 1 Öğrenci` yazar. Sekme 4'te **Admin** öğrencinin tam adını görürken **Bursveren A** öğrencinin adını baş harfleriyle maskeli (örn. `Z.K.`) görür.
3. **[ ] Bütçe & Kasa Raporu İzolasyonu ve "Ev Fonları Kasası" Sekmesi (Admin)**
   - `/dashboard/admin/budget` ekranına gidin.
   - **Beklenen:**
     - Mevcut standart burs kasa toplamlarına `EV-001` bağışları veya `EV-001` bursiyer ödemeleri **karışmaz** (`funds.property_fund_id IS NULL` izolasyonu).
     - **`Ev Fonları Kasası`** sekmesi görünür ve `EV-001`, `EV-002` ayrı satırlarda onaylı bağış, alım gideri, kira geliri, işletme/vergi, burs ödemesi, transfer neti ve net kasa bakiyesiyle listelenir.
     - **`Excel İndir`** raporunda `Ev Fonları Kasası` sayfası ayrı sekme olarak çıkar.
4. **[ ] Mevcut Ekranlarda Regresyon Kontrolü (Admin)**
   - `/dashboard/funds`, `/dashboard/admin/funds`, `/dashboard/pool` ve `/dashboard/admin/document-tracking` ekranlarını açıp gezin.
   - **Beklenen:** Ev Fonu köprü `funds` kayıtları tüm standart alanları dolu oluşturulduğu için hiçbir mevcut ekranda null/undefined hatası oluşmamalıdır.

