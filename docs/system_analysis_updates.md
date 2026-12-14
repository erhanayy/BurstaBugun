# Sistem Analiz Güncellemeleri

Bu dosya yeni geliştirilen her özelliğin çalışma mantıklarını, akışlarını ve analiz detaylarını barındırır. Yeni bir eklenti / feature geliştirildiğinde mimari detaylarıyla birlikte buraya işlenmelidir.

## 1. Bildirim Sistemi ve Arka Plan Tetikleyicileri (Triggers)
- **Açıklama:** Sistemde gerçekleşen kritik eylemlerde ilgili kullanıcılara anında bildirim (web-push) gönderilmesini sağlayan altyapı.
- **Mantık:** 
  - `user_notification_settings` tablosundan kullanıcının aktif izinleri kontrol edilir.
  - İzin verilmişse `createNotification` fonksiyonu aracılığıyla bildirimler `notifications` tablosuna yazılır.
- **Tetikleme Noktaları (Triggers):**
  - Seçim (Placement): Öğrenci, Sponsor tarafından bir fona seçildiğinde (`selectBursiyer`).
  - Referans Onayı: Bir Referans, onayını sisteme kaydettiğinde (`processReferenceApproval`).
  - Ödeme: Zamanı gelen bir tahsisat admin tarafından `Paid` yapıldığında (`markAsPaid`).

## 2. Kümülatif Kazanç Limiti (MAX_MONTHLY_LIMIT)
- **Açıklama:** Öğrencinin haksız zenginleşmesini veya fondaki bütçelerin adaletsiz dağıtımını önleyen güvenlik kilidi.
- **Mantık:**
  - `system_parameters` tablosunda `MAX_MONTHLY_LIMIT` isimli global değişken kontrol edilir.
  - Sponsor, havuzdaki bir öğrenciyi fona seçmeye tıkladığında öğrencinin halihazırda bağlı olduğu (Aktif) tüm `fundSelections` kayıtlarının ödemeleri (amount) toplanır.
  - Sınır aşılıyorsa hata fırlatılır. Aşılmıyorsa onaya izin verilir.
- **Arayüz Etkileri:** Bursiyer havuzundaki liste görünümünde öğrenci hali hazırda para alıyorsa `AlertTriangle` komponenti ile amber renkli bir uyarı ve kalan tutar limiti panel üzerinden Sporsor'a gösterilir.

## 3. Sistem Parametreleri ve İzolasyon (Admin Ekranı)
- **Açıklama:** Hardcoded (Koda gömülü) kısıtlamaların terk edilerek tamamen Admin paneline taşınması ve Multi-Tenant mimarisine (Her vakfın kendi kısıtlarını belirlemesi) entegrasyonu.
- **Mantık:**
  - `system_parameters` tablosunda parametreler global değil, **tenantId** bazlı (Composite Unique Index: tenantId + key) tutulur.
  - "Sistem Yönetimi" menüsünün altında `/dashboard/admin/parameters` ekranında bu kısıt değişiklikleri (Örn: `MAX_MONTHLY_LIMIT`, `MASK_STUDENT_NAMES`) anlık olarak yapılabilir.
  - **MASK_STUDENT_NAMES (İsim Maskeleme):** Aktif edildiğinde Bursveren/Sponsor/Kurum yetkisindeki kullanıcılar "Bursiyer Havuzu" ve "Fona Dahil Öğrenciler" listesinde öğrenci isimlerini gizlilik gereği (Örn: `A.Y.` veya `F.E.A.`) formatında baş harfleriyle görürler. Admin yetkisindekiler ve öğrencinin kendisi veriyi her zaman açık formatta görebilir. Restarta gerek yoktur.
## 4. Kullanıcı Deneyimi Header Logoları
- **Açıklama:** Sisteme giriş yapıldığında Top-Right Header (Sağ üst) köşesinin profesyonel Dashboard stiline oturtulması.
- **Mantık:** 
  - Notification Popover (Bildirim zili, okundu sayacı, dinleyici altyapı).
  - Kullanıcı isminin baş harflerinden (Split ile) oluşturulan gradient yuvarlak Profil ikonu.
  - BurstaBugün marka logosu (Image bileşeni).

## 5. Sözleşmeler Modülü (My Contracts)
- **Açıklama:** Kvkk, Kullanıcı Koşulları vb. yasal belgelerin versiyonlu şekilde sürüm atlamasını sağlayan, kullanıcılar giriş yaptığında eski sözleşmelerde eksiklik varsa tamamlamalarını zorlayan kapı kilidi sistemi.
- **Mantık:** 
  - Admin (Sistem Yönetimi -> Sözleşmeler) her bir metni yazar ve "Yayınla" der. Versiyon artar.
  - Kullanıcı login olduğunda Layout bazında `ContractEnforcer` devreye girer. Onaylanmamış sürüm varsa ana ekrana değil zorunlu onay popupına düşer. Onayladıkça `userAgreements` onayı işaretlenir.

## 6. Multi-Tenant ve White-Label Mimarisi (Tek Kod Tabanı)
- **Açıklama:** BurstaBugün kod tabanının kopyalanmasına (branch) gerek kalmadan, tek bir sistem üzerinden sonsuz sayıda bağımsız kuruma (Örn: FBİAD Vakfı) özel hizmet verilebilmesi altyapısı.
- **Mantık:** 
  - `NEXT_PUBLIC_TENANT_ID` ortam değişkeni kullanılarak sistem tamamen tek bir vakfın verilerine kilitlenebilir (Strict Mode).
  - Değişken verildiğinde `getPublicTenantInfo` ve `getCurrentTenant` fonksiyonları çerezlere bakmaksızın doğrudan hedef Tenant'ı aktif eder. Login ekranı, logolar, renkler (`primaryColor`) tamamen bu vakfın veritabanı ayarlarından çekilir.
  - Eğer kullanıcı bu vakfın üyesi değilse sisteme girişi otomatik olarak reddedilir (Tam İzolasyon).
  - SuperAdmin (`isApplicationAdmin: true`) sisteme girdiğinde tüm kurumları yönetebilir ve Header'daki "Tenant Switcher" ikonu ile vakıflar arası gezinti yapabilir. Ancak `NEXT_PUBLIC_TENANT_ID` verilmiş "Strict Mode" çalışıyorsa, SuperAdmin bile olsa Tenant Switcher gizlenerek sunucunun bütünlüğü korunur.
  - Yeni kayıtlar (`/register`), eğer Strict Mode aktifse otomatik olarak varsayılan kurum yerine, kilitli olan Tenant'a kaydedilir.

## 7. 09.06.2026 Canlı Ortam (Production) Güncellemeleri
- **Kurumsal İmaj & CSS:** Cloud Run'da Tailwind CSS'in v4 versiyonunun `@source` yapılandırması ayarlanarak canlı ortamda CSS yüklenmemesi sorunu çözüldü.
- **Güvenlik / Auth:** NextAuth'un Google Cloud arkasında çalışabilmesi için `AUTH_TRUST_HOST=true` ayarı yapıldı.
- **E-posta ve DNS:** fbiadvakfi.org alan adı Google Cloud'da yönlendirildi. noreply@fbiadvakfi.org için Resend API entegre edildi.
- **Database IP Sorunu:** `.env.production` içerisindeki hatalı IP adresi güncellenerek "Sonsuz Giriş" hatası ve "Veritabanı Zaman Aşımı" çözüldü.
- **Statik Önbellek İptali:** `app/login/page.tsx` sayfalarına `export const dynamic = 'force-dynamic'` eklenerek Next.js'in Tenant logolarını önbelleklemesi engellendi.
- **BCC Sistemi:** Sistemden giden tüm e-postaların arka planda `erhanayyildiz@gmail.com` adresine BCC (gizli karbon kopya) olarak da düşmesi sağlandı.
- **Dinamik Mail Şablonu:** E-posta içeriklerindeki statik "BurstaBugün" metinleri, kullanıcının kayıt olduğu vakfın adına (Örn: FBİAD Vakfı) göre dinamik olarak değişecek şekilde güncellendi.

## 8. 11.06.2026 Mantıksal Hata (Business Logic) Güncellemeleri
- **Ödeme Servis Adresi:** `FBIADVakfiWeb` mobil/web entegrasyonu içindeki ödeme onay (webhook) API'sinin, production ortamında `localhost:3003`'e istek atması engellendi. Artık yerelde `3004`, canlıda `https://burs.fbiadvakfi.org` üzerinden çalışacak şekilde düzeltildi ve `fbiad-web` Cloud Run servisine deploy edildi.
- **Dönem Parametrelerinin Kilitlenmesi:** Fon Oluşturma ekranında, seçilen döneme ait sistem parametreleri (Aylık Tutar, Fon Süresi, Başlangıç Tarihi) belirlenmişse, bu değerler forma otomatik dolarak **Admin dahil herkes için kilitli (readOnly)** hale getirildi.
- **Ödeme Takvimi Değişikliği:** Öğrenci bir fona atandığında (sponsor onayı), oluşturulan otomatik taksitlendirme mantığı güncellendi:
  - **1. Taksit:** Beklemeksizin anında fonun **Başlangıç Tarihi**ne (ilk ödeme günü) planlandı.
  - **2. ve Sonraki Taksitler:** Başlangıç tarihini takip eden ayların **1. gününe** denk gelecek şekilde hesaplanmaya başlandı.

## 9. 15.07.2026 Süreç ve Kullanıcı Deneyimi (UX) Güncellemeleri
- **Eski Bursiyer Muafiyeti (Exemption):** FBİAD Vakfı gibi kurumlara özel olarak, eski bursiyerlerin Muhtar ve Akademisyen referans zorunluluğundan muaf tutulması için altyapı kuruldu.
  - Sisteme `ENABLE_FORMER_STUDENT_EXEMPTION` ve `EXEMPTION_QUESTION_TEXT` parametreleri eklendi.
  - Öğrenci referans ekranında "Eski Bursiyerim" dediğinde süreç "Admin Onayına" (waiting_reference) düşer.
  - Admin panelinde `Muafiyet Onayları` sayfasında, onay verilirse öğrenci direkt `in_pool` (Havuz) statüsüne alınır; reddedilirse (isteğe bağlı red nedeni ile) referans girmesi için tekrar standart sürece yönlendirilir.
- **Dinamik Dashboard Durum Bildirimleri:** Öğrenci ana ekranında (Dashboard) gösterilen "Referans Onayları Bekleniyor" metni, eğer öğrencinin henüz hiç referansı yoksa "Referans Bilgileri Bekleniyor (Lütfen Giriniz)" olarak daha anlaşılır bir formata güncellendi.
- **Gelişmiş Bildirim (Notification) Sistemi:** Genel menüsü altına tüm kullanıcılar için "Bildirimler" sekmesi eklendi. Kullanıcıların geçmişe dönük aldıkları tüm onay/red/ödeme vb. sistem bildirimlerini geriye dönük görüntüleyebileceği, okundu/okunmadı takibini yapabileceği bir arayüz geliştirildi.
- **Localhost SIFRELER.md Loglama:** Kayıt aşamasında üretilen ilk şifrelerin ve OTP kodlarının, yalnızca yerel geliştirme (development) ortamında `SIFRELER.md` dosyasına yazılması sağlandı. Canlı ortamda bu işlem atlanarak güvenlik standartları korundu.

## 10. 09.10.2026 Dönem Bazlı Kümülatif Limit ve Havuz Tahsisat Kontrolü
- **Açıklama:** Bursiyer havuzundaki fon seçiminde ve fona atama anındaki kümülatif burs limiti (`MAX_MONTHLY_LIMIT`) kontrolünde, öğrencinin geçmiş tüm yıllardaki (2024-2025, 2025-2026 vb.) eski burslarının yeni dönem limitini kilitlemesi sorunu çözüldü.
- **Mantık:**
  - `getStudentsAllocationsStats(userIds, targetPeriod)` ve `selectBursiyer(applicationId, fundId)` fonksiyonlarına hedef fon dönemi filtresi eklendi.
  - Hedef dönemin UUID'si veya metin karşılığı (`parametersTenantSeasons`) dinamik olarak çözümlenerek, yalnızca seçilen fon ile **aynı döneme ait** aktif fon seçimleri (`fundSelections.isActive = true`) toplama dahil edildi.
  - Böylece eski bursiyerlerin (örn: Evin Darılmaz) geçmiş yıllarda aldığı tutarlar yeni sezondaki (2026-2027) bursiyer havuzunda temiz (0 TL) görünmekte ve yeni fona atanmaları limit aşımı hatasına takılmadan sağlanmaktadır.

## 11. 23.10.2026 Oturum Süresi (Session Timeout) ve Güvenlik Yönlendirmesi
- **Açıklama:** Kullanıcıların doğrudan linklere tıkladığında varsayılan 30 günlük NextAuth oturum süresi nedeniyle şifresiz giriş yapması engellendi; finansal ve kişisel veri güvenliği için kurumsal oturum zaman aşımı devreye alındı.
- **Mantık:**
  - `auth.config.ts` dosyasına `session` yapılandırması eklenerek `maxAge: 7200` (2 saat) ve `updateAge: 900` (15 dakika) olarak sınırlandırıldı.
  - **Kayan Oturum (Rolling Session):** Kullanıcı platformda aktif işlem yaptıkça oturum süresi otomatik olarak uzar; inaktif kaldığında ise 2 saat sonra oturum düşer.
  - `app/dashboard/layout.tsx` içerisinde oturumsuz (`!session?.user`) durumlar doğrudan `/login` sayfasına yönlendirilecek şekilde güncellendi.
  - Next.js 16 standartlarına uygun olarak `proxy.ts` dosyası yapılandırıldı ve `/dashboard` rotalarına gelen yetkisiz veya oturumu dolmuş isteklerin sayfa derlenmeden önce ağ katmanında anında `/login`'e yönlendirilmesi sağlandı.
  - `auth.ts` içerisindeki callbacks bloğuna `...authConfig.callbacks` eklenerek yapılandırma bütünlüğü ve yetkilendirme kontrolleri korundu.

## 12. 23.10.2026 İmzalı Evrak Tanımları ve Takip Modülü (Signed Document Tracking)
- **Açıklama:** Vakfın yasal ve idari süreçlerde öğrencilerden/ilgililerden ıslak imzalı fiziki kağıtları (örn: KVKK Onay Formu, Burs Taahhütnamesi) teslim alması ve eksik evrak takibini dijital olarak yönetebilmesi için tanım tabanlı takip altyapısı geliştirildi.
- **Veritabanı Modeli:**
  - `signed_document_definitions`: Doküman adı, kimden alınacağı (`applicant`, `sponsor_reference`, `all`), dönem bazlı mı (`is_periodic: true/false`), tenantId ve aktiflik alanları eklendi.
  - `signed_document_submissions`: Öğrencinin teslim durumu (`is_received: true/false`), teslim tarihi (`received_at`), teslimi sisteme işleyen admin (`received_by`), dönem (`period`), öğrenci (`user_id`, `application_id`) alanlarıyla takip kayıtları modellendi.
- **Ekranlar ve İşlevsellik:**
  - **İmzalı Evrak Tanımları (`/dashboard/admin/required-documents`):** Sistem Yönetimi (Ayarlar) menüsü altına eklendi. Yöneticilerin yeni evrak tanımlayabilmesini, dönemlik mi tek seferlik mi olduğunu belirleyebilmesini, mevcut tanımları düzenleyip silebilmesini sağlayan form ve liste yapısı kuruldu.
  - **İmzalı Evrak Takibi (`/dashboard/admin/document-tracking`):** Bursiyer Yönetimi menüsü altına Seçenek B (Dikey Liste) formatında eklendi.
    - **Öğrenci Kapsamı:** Yalnızca fona seçilmiş olan bursiyerler listelenir.
    - **Filtreler:** Dönem (Season), Doküman Adı, Ad Soyad (Arama Çubuğu) ve Teslim Durumu (Tümü / Teslim Alınanlar / Eksikler).
    - **Tek Tıkla Teslim Kontrolü (Check):** Tablodaki Checkbox ile sayfa yenilenmeden (Optimistic UI) evrak teslim durumu anında kaydedilir, teslim tarihi ve işleyen admin loglanır.
    - **Excel Aktarımı:** Filtrelenmiş tüm liste tek tıkla Excel formatında indirilebilir.

## 13. 26.10.2026 Canlı Ortam (Production) Dağıtımı (Revision: bursta-fbiad-00079-5rf / bursta-fbiad-00080-pvr)
- **Açıklama:** Son dönemde geliştirilen özellikler ve hata düzeltmeleri Google Cloud Run üzerinde `bursta-fbiad` servisine deploy edildi (%100 trafik yönlendirildi).
- **Canlıya Alınan Başlıca Yenilikler:**
  - **Moka Detaylı Hata Gösterimi:** Kredi Kartı Abonelikleri (`/dashboard/subscriptions`) ekranında Moka'dan dönen genel "Success" yerine, saklı kart bulunamaması veya banka ret sebepleri (`Kart Sahibine Açık Olmayan İşlem`, `Banka Red Kodu` vb.) detaylı hata mesajı gösterimi canlıya alındı.
  - **2 Saatlik Oturum Güvenliği (Session Timeout):** 2 saatlik oturum süresi ve inaktif kullanıcıların doğrudan `/login` sayfasına yönlendirilmesi (Next.js 16 `proxy.ts`) canlı ortamda aktif edildi.
  - **İmzalı Evrak Yönetimi:** "İmzalı Evrak Tanımları" (`/dashboard/admin/required-documents`) ve "İmzalı Evrak Takibi" (`/dashboard/admin/document-tracking`) ekranları canlıya taşındı.

## 14. 26.10.2026 Bursveren Ödeme Yöntemi Güncelleme Modülü (Payment Method Update & 3D Secure Re-auth)
- **Açıklama:** Kredi kartı son kullanım tarihi dolan veya kartını değiştirmek isteyen bursverenlerin, 3D Secure SMS doğrulaması ile yeni kartlarını sisteme kaydedebilmelerini ve sıradaki bekleyen taksitlerini tahsil ederek sonraki aylık çekimleri bu yeni kart üzerinden devam ettirebilmelerini sağlayan modül geliştirildi.
- **Mimari Mantık:**
  - PCI-DSS ve güvenlik gereği BurstaBugün platformunda kart numarası/CVC tutulmamakta, kart saklama ve ilk 3D doğrulama FBİAD Vakfı Web (`FBIADVakfiWeb`) sanal POS katmanı üzerinden yürütülmektedir.
  - Bankacılık ve Moka kuralı gereği yeni bir `CardToken` oluşturulabilmesi için gerçek bir 3D Secure ödeme işleminin (`IsTokenized: 1`) başarıyla tamamlanması şarttır.
- **Geliştirilen Bileşenler ve İş Akışı:**
  1. **Sol Menü (Navigasyon):** `app/dashboard/layout.tsx` üzerinde Sponsor ve Katılımcı (Contributor) rolleri için masaüstü ve mobil menülere **"Ödeme Yöntemini Değiştir"** (`/dashboard/payment-method`) linki eklendi.
  2. **Yeni Ekran (`/dashboard/payment-method`):**
     - Bursverenin bekleyen en erken tarihli taksiti (`status = 'pending'`, `paymentMethod = 'subscription'`) dinamik olarak sorgulanır.
     - Fon Adı, Taksit Dönemi (Ay/Yıl), Tutar ve Kalan Taksit Sayısı gösterilir.
     - "Nasıl Çalışır?" bilgilendirmesi ile sıradaki taksitin yeni karttan 3D Secure ile çekileceği ve gelecek ayların bu karta bağlanacağı şeffafça açıklanır.
     - `PaymentMethodButton` bileşeni ile kullanıcı doğrudan güvenli web ödeme akışına yönlendirilir.
  3. **Tekil Taksit Ödeme Oturumu (`lib/actions/payment-session.ts`):**
     - `createSinglePaymentSession(paymentId)` fonksiyonu yazıldı. Tüm fon borcu yerine yalnızca seçilen tekil taksit tutarını kapsayan güvenli JWT üretilerek `FBIADVakfiWeb/app-payment` rotasına yönlendirme sağlandı.
  4. **Token Yönetimi ve İleriki Kayıtların Güncellenmesi:**
     - `app/api/webhooks/payment-complete/route.ts` içerisinde: 3D Secure başarıyla tamamlandığında Moka'dan dönen yeni `tokenCode` kaydedilirken, kullanıcının önceki süresi dolmuş tüm token'ları `isActive: false` yapılarak yeni token `isActive: true` olarak eklendi.
     - `lib/actions/moka-actions.ts` içerisinde: Admin toplu çekim yaptığında her zaman kullanıcının en son aktif token'ını (`isActive: true`, `orderBy: desc(createdAt)`) getiren sorgu devreye alındı.


- **Canlıya Dağıtım ve Doğrulama (Revision: bursta-fbiad-00081-dnw):**
  - Google Cloud Run servisine başarıyla deploy edildi (%100 trafik yönlendirildi).
  - Bursveren menüsünde "Ödeme Yöntemini Değiştir" bağlantısı ve `/dashboard/payment-method` ekranı canlı ortamda doğrulanarak kullanıma açıldı.

## 15. 28.10.2026 Burs Taahhütleri (Pledge CRM) ve Manuel Tahsilat Akıllı Bursveren Seçim Modülü
- **Açıklama:** Burs Taahhütleri (`/dashboard/admin/pledges`) ekranından "Tahsilat Gir" yapıldığında veya Manuel Tahsilat (`/dashboard/admin/payments/new`) ekranında bağışçı e-postasını harici ekranlardan arayıp kopyalama zorunluluğunu ortadan kaldıran, kayıtlı bursverenleri akıllı eşleştiren ve aranabilir seçim sunan altyapı geliştirildi.
- **Geliştirilen Bileşenler ve İş Akışı:**
  1. **Taahhüt Özet Bilgi Kartı:**
     - Taahhüt satırından tahsilat modalı açıldığında, en üstte taahhüt sahibinin adı, hedeflenen toplam tutar, taahhüt edilen öğrenci sayısı ve kalan bakiye şık bir özet kartı olarak gösterilir.
  2. **Akıllı Otomatik Eşleştirme (Smart Matching):**
     - Taahhüt sahibinin adı, soyadı ve telefonu sistemdeki kayıtlı bursverenler (`sponsor` / `admin`) ile taranır.
     - Eşleşme sağlandığında bağışçı seçim alanında ilgili bursveren otomatik olarak seçili getirilir (`userId`, `email`, `phone`). Yöneticinin e-posta arama ve yazma ihtiyacı ortadan kaldırılır.
  3. **Aranabilir Bursveren Seçici (Combobox):**
     - Türkçe karakter (İ/ı, Ş/ş vb.) destekli ve telefon/e-posta aramalı hızlı filtreleme mekanizması eklendi.
     - Seçilen kullanıcı yeşil onay kartında gösterilir, istenirse tek tıkla "Değiştir" butonuyla başka bir bursverene geçilebilir.
  4. **Yeni / Gölge Bağışçı Modu:**
     - Sistemde kayıtlı olmayan kişiler için "+ Listede Yok, Yeni Bağışçı Gir" butonuyla manuel giriş moduna geçiş imkanı sağlandı.
     - Girilen e-posta adresiyle sistemde kayıt yoksa otomatik `shadow_user` şifresi ve `sponsor` rolüyle gölge bursveren hesabı oluşturulur.
  5. **Önbellek Revalidasyonu:**
     - `submitManualPayment` fonksiyonunda `/dashboard/admin/pledges` ve `/dashboard/admin/donations` sayfaları revalidate edilerek taahhüt tablosundaki gerçekleşen tutarın ve durumun anında güncellenmesi sağlandı.

## 16. 28.10.2026 Telefon Odaklı Kimlik Doğrulama, NetGSM Entegrasyonu ve Özellik Bayrağı (Feature Flag)
- **Açıklama:** Kullanıcıların sisteme sadece e-posta ile değil, cep telefonu numarası ile de giriş yapabilmesini sağlayan ikili kimlik doğrulama mimarisi kuruldu. Sürekli SMS OTP maliyetini engellemek için normal girişlerde şifre doğrulaması korunurken, "Şifremi Unuttum" akışı NetGSM SMS OTP (6 haneli tek kullanımlık kod) mekanizmasına taşındı. Süreç, geçiş sürecinde esneklik sağlamak amacıyla `ENABLE_SMS_AUTH` özellik bayrağına (Feature Flag) bağlandı.
- **Geliştirilen Bileşenler ve İş Akışı:**
  1. **İkili Kimlik ile Giriş (E-Posta VEYA Cep Telefonu):**
     - `auth.ts` içerisindeki `getUserByIdentifier` fonksiyonu geliştirildi.
     - Giriş alanına girilen değer `@` içeriyorsa e-posta üzerinden, içermiyorsa tüm boşluk ve özel karakterler temizlenerek son 10 hanesi üzerinden `users.phoneNumber` ile eşleştirilir.
     - `0532...`, `532...`, `0090...` veya `+90...` formatlarındaki tüm girişler sorunsuz karşılanır.
     - Kullanıcı her girişte SMS maliyetine katlanmadan şifresiyle hızlıca giriş yapabilir.
  2. **NetGSM Servis Modülü (`lib/sms.ts`):**
     - NetGSM GET API (`https://api.netgsm.com.tr/sms/send/get`) entegrasyonu yazıldı.
     - Telefon numaralarını NetGSM standartı olan `905XXXXXXXXX` formatına normalize eden `normalizePhoneForNetgsm` fonksiyonu eklendi.
     - `sendSms` fonksiyonu; `NETGSM_USERCODE`, `NETGSM_PASSWORD`, `NETGSM_HEADER` ortam değişkenleri tanımlıysa gerçek SMS iletimi yapar.
     - Bilgiler tanımlı değilse güvenli **Test (Mock) Modu**'nda çalışır: Üretilen OTP kodunu ve SMS metnini sunucu konsoluna ve `SIFRELER.md` dosyasına kaydeder.
  3. **Şifre Sıfırlama OTP Sunucu Aksiyonları (`lib/actions/auth.ts`):**
     - `sendPasswordResetOtp(phone)`: Telefon numarasını doğrular, kullanıcıyı bulur, 3 dakika geçerli 6 haneli OTP kodu üretir, veritabanına kaydeder ve SMS gönderir.
     - `resetPasswordWithOtp({ phone, otp, newPassword, confirmPassword })`: Girilen OTP kodunu ve geçerlilik süresini doğrular. Yeni şifreyi bcrypt ile hash'leyerek günceller, OTP kodunu temizler.
  4. **Özellik Bayrağı (Feature Flag) Kontrollü Ekran (`app/forgot-password/page.tsx`):**
     - `isSmsAuthEnabled()` fonksiyonu (`ENABLE_SMS_AUTH === 'true'`) kontrol edilir.
     - `ENABLE_SMS_AUTH=true` olduğunda: Telefon girilen, SMS OTP doğrulanan ve yeni şifre belirlenen 3 adımlı modern arayüz (`sms-forgot-password-form.tsx`) çalışır (3 dakikalık geri sayım sayacı, kodu tekrar gönder, numarayı değiştir seçenekleriyle).
     - `ENABLE_SMS_AUTH=false` olduğunda: Mevcut e-posta ve telefon doğrulama akışı (`legacy-forgot-password-form.tsx`) hiçbir kesintiye uğramadan çalışmaya devam eder.

## 17. 28.10.2026 Vakıf Dönemsel Bütçe, Kasa ve Nakit Akışı Yönetim Modülü
- **Açıklama:** Vakfın burs bağışları, bursiyer ödemeleri, açılış kasa/banka devirleri, operasyonel idari giderleri ve ek finansman gelirlerini tek çatı altında konsolide eden "Yönetimsel Dönemsel Bütçe ve Kasa/Nakit Akışı" modülü geliştirildi.
- **Menü Yapısı ve Yetkilendirme:**
  - Ana menüde (Desktop & Mobile) yalnızca `admin` ve `isSuperAdmin` yetkisine sahip kullanıcıların görebileceği yeni **"Bütçe"** başlığı (`storageKey="budget-admin"`) açıldı.
  - Başlık altında iki ana sayfa konumlandırıldı:
    1. **Bütçe ve Kasa Raporu** (`/dashboard/admin/budget`, İkon: `PieChart`)
    2. **Banka Hesapları** (`/dashboard/admin/bank-accounts`, İkon: `Landmark`)
- **Veritabanı Mimarisi (PostgreSQL DDL):**
  1. `tenant_bank_accounts`: Vakfa ait banka ve nakit kasa hesap tanımları (Banka adı, hesap tanımı, IBAN, para birimi, aktiflik durumu, sıra).
  2. `budget_opening_balances`: Dönem açılış kasa/banka devir bakiyeleri (Akademik dönem bazlı, hesap ID'si veya serbest metin hesap tanımı, devir tarihi, tutar, notlar).
  3. `budget_transactions`: Ek gelirler (`type = 'income'`) ve operasyonel giderler (`type = 'expense'`) için ortak hareket tablosu (Kategori, başlık, ilgili kurum/kişi, tutar, işlem tarihi, belge/fatura no, banka hesabı, notlar).
- **Konsolidasyon ve Hesaplama Mantığı (Single Source of Truth):**
  - Burs bağışları (`payments`) ve bursiyer ödemeleri (`student_payment_logs`) mükerrer kayıt oluşturulmadan doğrudan fon ve dönem ilişkisi üzerinden dinamik olarak toplanır.
  - Toplam Gelir = Burs Bağışları (Abonelik/KK + Havale/EFT) + Ek Finansman Gelirleri.
  - Toplam Gider = Bursiyer Dağıtımları + Operasyonel Giderler (Yazılım, danışmanlık, noter, muhasebe, banka masrafları vb.).
  - Güncel Kasa = Dönem Açılış Bakiyesi + Toplam Gelir - Toplam Gider.
  - Aylık Nakit Akışı Matrisi: Akademik sezon boyunca (Eylül-Ağustos) ay ay başlangıç kasa, gelirler, giderler, net akış ve kümülatif kapanış kasası.
- **Ekran Tasarımı ve Mobil Uyumluluk:**
  - 5 adet modern KPI Özet Kartı (Dönem Açılış, Toplam Gelir, Toplam Gider, Güncel Kasa/Banka, Taahhüt Gerçekleşme Oranı).
  - Mobil cihazlarda tablo yerine dikey kart görünümüne otomatik geçiş.
  - Hızlı İşlem Ekle modalı (`[+ Gelir / - Gider]` anlık geçiş düğmesi).
  - Hesap bazında Dönem Açılış Bakiyesi Yönetimi modalı.
  - Çok sekmeli Excel (.xlsx) dışa aktarımı (`Özet Bütçe`, `Aylık Nakit Akışı`, `İşlem Hareketleri`, `Açılış Bakiyeleri`).
- **Dağıtım Durumu:**
  - Canlıya (Google Cloud Run) başarıyla dağıtıldı (`bursta-fbiad-00085-mv4`, 29 Ekim 2026).

---

### 18. Burs Taahhütleri CRM — Dinamik Vade Borcu (+35 Gün Kuralı), WhatsApp & E-Posta Hatırlatma Entegrasyonu (29 Ekim 2026)

- **Gereksinim & Arka Plan:**
  - Sanal POS (Moka) ödemelerinin vakıf hesabına 33 günlük blokaj süresiyle aktarılması ve bağışçıların hatırlatma sonrasında hemen ödeme yapmama ihtimali nedeniyle nakit akışı koruma emniyeti sağlandı.
  - Formül kuralı: **Bulunduğumuz Gün + 35 Takvim Günü**.
  - Örneğin 29 Ekim 2026 için +35 gün, **3 Aralık 2026** tarihine denk gelmekte olup vadesi gelen ay **Aralık** olarak tespit edilmektedir.
  - Sezon başlangıç ayı olan Ağustos'tan Aralık ayı sonuna kadar geçen 5 aylık burs katkı payının karşılanması beklenmektedir.

- **Hesaplama Parametreleri & İş Mantığı:**
  - `dueMonths = Math.min(defaultFundDuration, Math.max(1, elapsedMonths))` (Örnek: 5 Ay)
  - `dueTargetAmount = targetStudentCount * defaultFundAmount * dueMonths` (Örnek: 1 öğrenci için 5 x 5.000 = 25.000 ₺)
  - `dueRemainingDebt = Math.max(0, dueTargetAmount - actualAmount)`
  - **Hücre Formatı & Satır Yüksekliği Optimizasyonu:**
    - Alt satırdaki açıklama kaldırıldı; komşu kolonla tam simetrik olacak şekilde tek satırlık `Rozet` yapısına dönüştürüldü: `[Güncel Vade Borcu] / [Vadesi Gelen Tutar]` (örn. `-15.000 ₺ / 25.000 ₺`).
    - Borçlu durumda (`dueRemainingDebt > 0`) belirgin **KIRMIZI rozet** (`-15.000 ₺ / 25.000 ₺`) ile gösterilir.
    - Vadesinde veya ilerisinde olan bağışçılarda **YEŞİL rozet** (`0 ₺ / 25.000 ₺`) gösterilir.
    - Rozet üzerine gelindiğinde (hover tooltip) ay detayı ve tam durum açıklaması görüntülenir.
  - Mevcut tablodaki `Gerçekleşen / Hedef Tutar` kolonunun renk ve stil yapısı değiştirilmeden korunmuştur.

- **WhatsApp Hatırlatma Entegrasyonu & Sekme Optimizasyonu:**
  - Tablo İşlemler sütununa doğrudan yeşil WhatsApp ikonu eklendi.
  - Bağışçının telefon numarası temizlenip uluslararası formata (`905XXXXXXXXX`) dönüştürülür.
  - **Masaüstü WhatsApp Desktop & Akıllı Web Fallback Entegrasyonu (`whatsapp://`):** Masaüstü tarayıcılarda (MacBook / Windows) öncelikle `whatsapp://send` yerel uygulama protokolü tetiklenerek doğrudan bilgisayarda açık olan **WhatsApp Desktop** uygulaması öne getirilir (0 saniye bekleme, 0 yeni sekme). Eğer kullanılan bilgisayarda WhatsApp Desktop yüklü değilse (pencere odağı kaybolmazsa), sistem 1.5 saniye içinde bunu otomatik olarak algılayıp tarayıcıda **WhatsApp Web** sekmesini açarak akıllı geri dönüş (fallback) sağlar.
  - Mobil cihazlarda ise doğrudan WhatsApp uygulamasını tetikleyen `https://wa.me/` protokolü çalışır.
  - **Hazır Şablon İçeriği:**
    - Bağışçı adı, bursiyer sayısı, vadesi gelen ay sonu bilgisi, vadesi gelen tutar ve güncel vade borcu şeffafça sunulur.
    - **Neden Bir Sonraki Ay Baz Alınıyor Açıklaması:** Burs ücretlerinden komisyon/kesinti olmaması adına kredi kartı ödemelerinin aracı ödeme kuruluşunda (Moka) 33 gün yasal blokede tutulduğu ve bursiyer ödeme takviminin aksamaması için vadenin buna göre hesaplandığı net bir dille izah edilir.
    - **Ödeme Yöntemlerine Özel Linkler:**
      - Kredi Kartı: `https://burs.fbiadvakfi.org/` (veya mobil uygulama)
      - Havale / EFT: `https://fbiadvakfi.org/bagis/havale`
    - Havale/EFT açıklamasına ad-soyad yazılması ve dekontun **FBİAD Burs Komitesi** ile paylaşılması notu eklenir.

- **E-Posta Hatırlatma Entegrasyonu & Veri Senkronizasyonu:**
  - Taahhüt tablosu (`pledges`) ilk Excel içe aktarımında e-posta sütunu boş geldiği için, sistemdeki kullanıcılar (`users`) tablosu ile telefon ve isim bazında çapraz eşleştirme yapıldı. 37 bağışçının gerçek ve dummy e-posta adresleri otomatik olarak taahhüt tablosuna senkronize edildi.
  - Daha önce işlevsiz olan e-posta ikonu, interaktif bir onay ve önizleme modalına bağlandı.
  - Admin `E-Posta Gönder` dediğinde `sendPledgeEmailReminder(pledgeId)` Server Action'ı çalışır.
  - Gönderilen e-postada kurumsal FBİAD Vakfı şablonu, detaylı özet tablosu, 33 günlük blokaj açıklaması, ayrıştırılmış kredi kartı ve havale linkleri ile komite dekont notu yer alır.

- **Excel Dışa Aktarım Güncellemesi:**
  - `Excel'e Aktar` çıktısına `Hedeflenen Vade`, `Vadesi Gelen Tutar (TL)`, `Güncel Vade Borcu (TL)` ve `Vade Durumu` kolonları eklendi.

- **Dağıtım Durumu:**
  - Canlıya (Google Cloud Run) başarıyla dağıtıldı (`bursta-fbiad-00085-mv4`, 29 Ekim 2026).
  - Canlı Alan Adı: `https://burs.fbiadvakfi.org`

---

### 19. Android Hibrit Mobil Uygulama & Capacitor WebView Container Mimarisi (29 Ekim 2026)

- **Gereksinim & Mimari Yaklaşım (Remote WebView Container):**
  - Google Play Store'a yüklenene kadar manuel APK indirme ve kurulum ile kullanıcıların sisteme mobil uygulama deneyimiyle erişmesi hedeflendi.
  - Kod tabanında yapılan frontend/backend güncellemelerinde kullanıcıların tekrar tekrar yeni APK indirip kurmasını önlemek amacıyla **Capacitor Remote URL (Webview Container)** modeli benimsendi.
  - Uygulama telefonda tam ekran (adres çubuğu ve tarayıcı butonları olmaksızın), kurumsal ikon ve açılış (splash) ekranı ile native bir uygulama gibi açılır; içeride doğrudan canlı sunucudaki (`https://burs.fbiadvakfi.org`) arayüzü yükler.
  - Böylece web tarafında yapılan tüm geliştirmeler, hata düzeltmeleri ve ekran güncellemeleri APK'yı yeniden derlemeye gerek kalmadan anında mobil kullanıcıların ekranına yansır.

- **Yapılandırma & Entegrasyon Parametreleri:**
  - **Uygulama Adı:** `FBİAD Vakfı` (`strings.xml` ve `capacitor.config.ts`)
  - **Paket Kimliği (Application ID):** `org.fbiadvakfi.burs`
  - **Hedef Sunucu:** `https://burs.fbiadvakfi.org` (`server.url`, `cleartext: true`)
  - **İzinler:** `android.permission.INTERNET`, `android:usesCleartextTraffic="true"` (`AndroidManifest.xml`)

- **Asset & Görsel Üretimi:**
  - `assets/icon.png` ve `assets/splash.png` (1024x1024 px) kaynaklarından `@capacitor/assets` aracıyla Android'in tüm ekran yoğunluklarına uygun (ldpi, mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi) 87 adet adaptif ikon ve splash görseli üretilerek `android/app/src/main/res/` dizinine yerleştirildi.

- **Java & Gradle Derleme Uyumluluğu:**
  - Capacitor 7 ve Android Gradle Plugin 8.7.2, Java 21 gereksinimi duymaktadır.
  - Sistemdeki varsayılan Zulu 17'ye ek olarak macOS üzerindeki Android Studio uygulamasının yerleşik OpenJDK 21 çalışma zamanı (`/Applications/Android Studio.app/Contents/jbr/Contents/Home`) derleme zincirine bağlandı.
  - `./gradlew assembleDebug` komutuyla hatasız olarak `app-debug.apk` derlendi.

- **Üretilen Dosyalar ve Hızlı Komutlar:**
  - APK Çıktısı: `fbiad-vakfi.apk` (Proje kök dizini) ve `android/app/build/outputs/apk/debug/app-debug.apk` (36 MB)
  - `npm run cap:sync` -> Web varlıklarını ve ayarları Android ve iOS projelerine aktarır.
  - `npm run android:open` -> Projeyi doğrudan Android Studio arayüzünde açar.
  - `npm run android:build` -> Tek komutla Android Studio açılmadan anında yeni APK üretir.
  - `npm run ios:open` -> iOS projesini doğrudan Xcode'da açar.

- **iOS Platform Durumu & Dağıtım Notları:**
  - iOS projesi (`ios/App/App.xcworkspace`) `FBİAD Vakfı`, `org.fbiadvakfi.burs` ve `https://burs.fbiadvakfi.org` ayarları ile senkronize edildi (`pod install` başarıyla çalıştırıldı).
  - Apple'ın güvenlik ve imzalama kısıtlamaları gereği WhatsApp üzerinden doğrudan `.ipa` indirilerek kurulamamaktadır; iki test yolu sunulmuştur: (1) Safari üzerinden "Ana Ekrana Ekle" (PWA), (2) MacBook'a kabloyla bağlayıp Xcode üzerinden doğrudan cihaza derleme (Run on Device).

---

### 20. Moka Abonelik ve Sanal POS Ödemelerinde Otomatik Taahhüt Eşleştirme (Auto Pledge Matching) (5 Aralık 2026)

- **Gereksinim & Kök Neden:**
  - `lib/actions/moka-actions.ts` (`chargeSubscriptionPayments`) ve `app/api/webhooks/payment-complete/route.ts` akışları, Moka üzerinden kredi kartı / aylık abonelik tahsilatı başarılı olduğunda `payments.status = 'completed'` güncellemesini yapmakta ancak `pledge_transactions` tablosuna eşleştirme kaydı eklememekteydi.
  - Bu nedenle başarılı kredi kartı abonelik çekimleri (Emre Yeşilyurt, Arda Erel, Şadi Ergün, Ufuk Işık, Halit Yazçiçek, Adem Yaşar vb.) "Burs Taahhütleri" ekranındaki toplam gerçekleşen tutara otomatik yansımamakta ve "Eşleşmemiş Tahsilatlar" sekmesinde beklemekteydi. Ayrıca `moka-actions.ts` içinde `funds.collectedAmount` artırımı yapılmamaktaydı.

- **Mimari Çözüm (`lib/actions/pledge-matcher.ts`):**
  - Ortak ve idempotent `autoMatchPaymentsToPledge(paymentIds)` sunucu yardımcısı geliştirildi.
  - Ödemenin bağlı olduğu fonun dönemi (`funds.period` → `parameters_tenant_seasons`) çözümlenerek, o dönemdeki `pledges` kayıtları arasında kullanıcıyla **e-posta**, **telefon son 10 hane** veya **Türkçe karakter normalize ad-soyad** üzerinden otomatik eşleştirme yapılır.
  - `pledge_transactions` tablosunda mükerrer kayıt kontrolü (`payment_id`) yapılarak yeni eşleştirme satırı eklenir ve toplam gerçekleşen tutar hedefe ulaştıysa `pledges.status = 'fulfilled'` güncellenir.
  - Test fonları ve `<= 10 TL` test çekimleri otomatik olarak kapsam dışı bırakılır; olası bir eşleştirme hatası Moka tahsilat akışını kesintiye uğratmaz.

- **Entegrasyon Noktaları:**
  - `lib/actions/moka-actions.ts`: Başarılı çekim sonrası `funds.collectedAmount` artırılır, `autoMatchPaymentsToPledge` tetiklenir ve `/dashboard/admin/pledges` + `/dashboard/admin/budget` yolları revalidate edilir.
  - `app/api/webhooks/payment-complete/route.ts`: Web sanal POS ve ilk taksit ödemeleri tamamlandığında `autoMatchPaymentsToPledge` otomatik çalıştırılır.

- **Veri Senkronizasyonu (5–7 Aralık 2026):**
  - 2026-2027 dönemindeki 6 bursverene ait 24 adet eşleşmemiş Moka abonelik ödemesi (Emre Yeşilyurt `75.000 TL`, Arda Erel `75.000 TL`, Şadi Ergün `50.000 TL`, Ufuk Işık `25.000 TL`, Halit Yazçiçek `20.000 TL`, Adem Yaşar `15.000 TL`) ve ilgili 6 fonun `collected_amount` değerleri tek transaction içinde taahhütlerle eşitlendi.
  - 7 Aralık 2026 tarihinde Halit Yazçiçek'in Aralık 2026 (`5.000 TL`) ve Ocak 2027 (`5.000 TL`) ödemeleri de taahhüdüne (`20.000 TL` → `30.000 TL`) işlendi.
- **Dağıtım Durumu:**
  - GitHub (`main` → `be61b3e`) push edildi ve Google Cloud Run (`bursta-fbiad`) servisine **`bursta-fbiad-00086-9g2`** revision'ı ile %100 trafik yönlendirilerek canlıya alındı (7 Aralık 2026).

---

### 21. Kredi Kartı Abonelikleri — Bursveren Arama, Sekmeli Yapı ve Geçmiş Çekimler Log Modülü (7 Aralık 2026)

- **Gereksinim:**
  - Yöneticinin `/dashboard/subscriptions` ekranında tek bir bursverenin tüm bekleyen ve geçmiş kredi kartı taksitlerini alt alta kontrol edebilmesi, başarılı ve başarısız çekimleri tek ekranda filtreleyip görsel olarak ayırt edebilmesi hedeflendi.
- **Veritabanı ve Loglama Mimarisi:**
  - `subscription_charge_logs` tablosu (`lib/db/schema.ts`) oluşturuldu.
  - `lib/actions/moka-actions.ts` içerisinde Moka/banka reddi veya saklı kart bulunamaması durumunda, orijinal `payments` satırı tekrar denenebilmesi için `'pending'` kalmaya devam ederken başarısız çekim denemesi hata mesajıyla birlikte `subscription_charge_logs` tablosuna kaydedilir.
- **Ekran ve Arayüz Geliştirmeleri (`app/dashboard/subscriptions/page.tsx`, `subscription-list.tsx`):**
  - Sayfa `getCurrentTenant()` ile tenant izolasyonu ve admin yetki kontrolüne alındı (`force-dynamic`).
  - **İki Sekmeli (Tab) Yapı:**
    1. **`Kredi Kartı Çekim`:** Bekleyen abonelik taksitleri ve tekil/toplu çekim aksiyonları.
    2. **`Geçmiş Çekimler`:** `payments` (`completed` / `failed`, `subscription` / `credit_card`) kayıtları ile `subscription_charge_logs` başarısız çekim denemelerinin birleşik görünümü.
  - **Filtreler:** Her iki sekmede ortak çalışan Türkçe karakter uyumlu **Bursveren Adı Arama**, **Ay** ve **Yıl** (`Tüm Yıllar` varsayılan) filtreleri; `Geçmiş Çekimler` sekmesinde ek olarak **`Tüm Çekimler` / `Başarılı Çekim` / `Başarısız Çekim`** durum filtresi ve anlık özet toplamları.
  - **Satır Renklendirmesi:** Başarılı çekimler yeşil satır + yeşil rozet (`bg-emerald-50/70`), başarısız çekimler kırmızı satır + kırmızı rozet + Moka/banka hata açıklaması (`bg-red-50/75`) ile gösterilir.
- **Dağıtım Durumu:**
  - GitHub (`main` → `ff2438d`) push edildi ve Google Cloud Run (`bursta-fbiad`) servisine **`bursta-fbiad-00087-85x`** revision'ı ile %100 trafik yönlendirilerek canlıya alındı (7 Aralık 2026).

---

### 22. Sürdürülebilir Ev Alım & Kira Burs Fonu Programı — Faz A (Temel Altyapı, Ev Silueti Kartları, Lot & Sözleşmeli Katılım) (11 Aralık 2026)

- **Gereksinim & Vizyon:**
  - *"Bugünkü Bağışınız ile Hayat Boyu Yardım"* yaklaşımıyla vakfa gayrimenkul (ev) satın alınması ve kira gelirleriyle her akademik dönem sürdürülebilir burs ağı kurulması için bağımsız ve Multi-Tenant kontrollü **Ev Fonları** modülünün Faz A altyapısı geliştirildi.
- **Multi-Tenant Modül Anahtarı (`ENABLE_PROPERTY_FUNDS`):**
  - `lib/data/property-fund-feature.ts` (`isPropertyFundsEnabled`) eklendi; Admin Parametreler (`/dashboard/admin/parameters`) ekranından vakıf bazında açılıp kapatılabilir.
  - Parametre kapalıyken sol menü, sayfalar ve aksiyonlar diğer vakıflarda tamamen gizlenir.
- **Veritabanı Mimarisi (`lib/db/schema.ts` & `scratch/migrate-property-funds.cjs`):**
  - 11 yeni tablo tanımlandı: `property_funds`, `property_fund_allocation_rules`, `property_fund_invitations`, `property_fund_participations`, `property_fund_privacy_logs`, `property_fund_payments`, `property_assets`, `property_leases`, `property_fund_ledger`, `property_fund_period_allocations`, `property_fund_waitlist`.
  - `contract_type` enum'ına `PROPERTY_FUND_AGREEMENT` eklendi (normal portal girişindeki `ContractEnforcer` kilidinden muaf tutuldu; yalnızca lot alımında imzalanır).
  - `funds` tablosuna ileriki Faz D çok yıllı havuz/burs entegrasyonu için nullable `property_fund_id` köprü kolonu eklendi.
- **Ekranlar ve Özellikler (Faz A):**
  - **Ev Fonları Ana Ekranı (`/dashboard/property-funds`):**
    - SVG **Ev Silueti Kartları** (`components/property-funds/house-card.tsx`), 4 aşamalı çatı/çerçeve renk skalası (`⚪ Beyaz: Planlama`, `🟡 Sarı: Ev Bakılıyor`, `🟢 Yeşil: Ev Alındı`, `🔵 Mavi: Kiraya Verildi & Burs Vermeye Hazır` + boşsa `Kiracı Aranıyor`), katılımcı renk balonları (`⚪ Davetli`, `🟡 Sözleşmeli`, `🟢 Tamamlandı`) ve **tüm renk balonlarında açıklayıcı hover tooltip**.
    - Yalnızca Admin'e görünen **`+ Yeni Ev Fonu`** modalı (`tenant_bank_accounts` IBAN seçimi + satır satır oransal kesinti politikası) ve **`Sonraki Fon Talepleri`** listesi.
  - **Ev Fonu Detay Merkezi (`/dashboard/property-funds/[id]`):**
    - Kopyalanabilir IBAN kartı, satır satır kesinti politikası, Admin **Katılımcı Davet Et** modalı (*"Bugünkü Bağışınız ile Hayat Boyu Yardım"* otomatik e-postası + uygulama içi bildirim), **Lot Al & Sözleşme Onayla** modalı (çoklu lot, *Başkasının Adına / Anısına* metin ithafı, loglanan görünürlük tercihleri), kapalı fonlarda **Sonraki Fona Talep Bırak (Waitlist)** ve 4 sekmeli rol bazlı detay yapısı.
- **Birim Testleri:** `__tests__/property-funds-phase-a.test.tsx` (13/13 test geçti).

---

### 23. Sürdürülebilir Ev Alım & Kira Burs Fonu Programı — Faz B (1-to-N Dekont, Admin Onay/Ret, Doğrudan Tahsilat ve Hatırlatmalar) (11 Aralık 2026)

- **Sunucu Aksiyonları (`lib/actions/property-funds.ts`) & Yardımcılar (`components/property-funds/status-meta.ts`):**
  - `computeParticipationStatus(approvedSum, committedAmount)`: Onaylı toplam tutara göre katılım statüsünü deterministik olarak `committed` → `partial` (🟡 Sarı) → `paid` (🟢 Yeşil) olarak hesaplar.
  - `submitPropertyFundReceipt`: Katılımcının kendi lot katılımı için `/api/upload` (GCS `fbiad-burs-documents`) üzerinden PDF/görsel dekont yükleyerek 1-to-N taksit kaydını `pending_approval` durumunda yönetici onayına göndermesini sağlar (sahiplik kontrolü + tutar doğrulaması dahil).
  - `recordPropertyFundPaymentByAdmin`: Yöneticinin banka hesap ekstresinden gelen EFT/Havale tutarını doğrudan `approved` olarak işlemesini, 1-to-N taksit toplamıyla katılım statüsünü otomatik güncellemesini ve katılımcıya uygulama içi bildirim göndermesini sağlar.
  - `reviewPropertyFundPayment`: Bekleyen dekontların tek tıkla onaylanmasını (`approved` + otomatik Sarı→Yeşil geçişi + bildirim) veya gerekçeyle reddedilmesini (`rejected` + `rejectionReason` + katılımcıya ret bildirimi) sağlar; daha önce işlenmiş kayıtların tekrar işlenmesini engeller.
  - `sendPropertyFundReminderEmail`: Kalan bakiyesi > 0 olan katılımcılara fonun banka/IBAN bilgileri, kalan bakiye, portal dekont linki ve *"Bugünkü Bağışınız ile Hayat Boyu Yardım"* mottosuyla hatırlatma e-postası (`lib/email.ts`) gönderir.
- **Arayüz Geliştirmeleri (`app/dashboard/property-funds/[id]/property-fund-detail-client.tsx`):**
  - **Katılımcı Dekont Yükle Modalı:** Hero ve satır içi aksiyonlardan açılır; çoklu lot katılımları arasında seçim, kalan bakiye ön dolumu, GCS dosya yükleme ve taksit notu içerir.
  - **Admin Onay Bekleyen Dekontlar Paneli:** Sekme 1 üstünde amber uyarı paneli olarak görünür; dekont önizleme linki, tek tıkla `Onayla` ve gerekçeli `Reddet` modalı sunar.
  - **1-to-N Genişletilebilir Taksit Satırları:** Katılımcı satırlarında kısmi ödeme ilerleme çubuğu (`Kısmi (%XX)`), onay bekleyen tutar rozeti ve tıklandığında açılan taksit/dekont geçmişi listesi.
  - **WhatsApp & E-Posta Hatırlatmaları:** Kalan bakiyesi olan katılımcılar için masaüstünde `whatsapp://send` (1.5 sn Web fallback'li), mobilde `wa.me` üzerinden fon IBAN'ı ve bakiye ön dolumlu WhatsApp hatırlatması + onay modallı E-posta hatırlatması.
- **Birim Testleri:** `__tests__/property-funds-phase-b.test.ts` (15/15 test geçti; Faz A + Faz B toplam 28/28 geçti).

---

### 24. Sürdürülebilir Ev Alım & Kira Burs Fonu Programı — Faz C (1:1 Ev Kaydı, Alım Bilançosu, KVKK Kira & Yıl Yıl Gelir-Gider Defteri) (11 Aralık 2026)

- **Sunucu Aksiyonları (`lib/actions/property-funds.ts`) & Yardımcılar (`components/property-funds/status-meta.ts`):**
  - `sanitizeLeaseForViewer(lease, isAdmin)`: KVKK gereği kiracı kişisel bilgilerini (`tenantFullName`, `tenantTc`, `tenantPhone`, `tenantEmail`, `contractFileUrl`, `notes`) katılımcı (non-admin) yanıtlarında kesin olarak `null` değerine çeker; katılımcılar yalnızca aylık kira tutarı, dönem tarihleri ve doluluk durumunu görür.
  - `computeLedgerSummary(entries, totalApprovedDonations)`: Alım bilançosu (`purchase_price`, `title_deed_fee`, `broker_fee`, `notary_fee`, `renovation`), kira gelirleri, işletme/vergi giderleri, burs ödemeleri ve fonlar arası transferlerin kasa bakiyelerini deterministik olarak hesaplar.
  - `upsertPropertyAsset`: 1:1 `property_assets` kaydı (adres, m², oda, kat, bina yaşı, alım bedeli, fotoğraf galerisi + tapu/ekspertiz belgeleri `/api/upload` GCS entegrasyonu) ve opsiyonel `purchased` (🟢 Yeşil) statü geçişi.
  - `updatePropertyOccupancyStatus`: Ev boşaldığında `occupancyStatus = 'vacant'` ve aktif kontratı pasif yapar; fon statüsü **Mavi (`active`)** kalmaya devam ederek kart ve detayda **"Kiracı Aranıyor"** rozeti görünür.
  - `upsertPropertyLease`: Admin'e özel KVKK korumalı kira kontratı girişi/güncellemesi ve opsiyonel `active` (🔵 Mavi) statü geçişi.
  - `addPropertyFundLedgerEntry` & `deletePropertyFundLedgerEntry`: Yıl (`fiscalYear`) bazlı kira, vergi (emlak/gelir vergisi), DASK, bakım-onarım, vakıf payı ve amortisman hareketlerinin belge ekiyle işlenmesi.
  - `transferBetweenPropertyFunds`: Kaynak ve hedef Ev Fonu arasında tek `db.transaction` içinde karşılıklı `fund_transfer_out` (`expense`) ve `fund_transfer_in` (`income`) çift kayıt oluşturan atomik nakit transferi.
- **Arayüz Bileşenleri:**
  - `components/property-funds/property-asset-tab.tsx` (Sekme 2): Ev özellikleri, lightbox'lı fotoğraf galerisi, tapu belgeleri, Alım Bilançosu özeti ve KVKK korumalı Kira/Kiracı yönetimi.
  - `components/property-funds/property-ledger-tab.tsx` (Sekme 3): Yıl/yön/kategori filtreli 4 KPI'lı şeffaf defter, `.xlsx` Excel dışa aktarımı, gelir/gider giriş modalı ve fonlar arası transfer modalı.
- **Birim Testleri:** `__tests__/property-funds-phase-c.test.ts` (12/12 test geçti; Faz A + Faz B + Faz C toplam 40/40 geçti).

---

### 25. Sürdürülebilir Ev Alım & Kira Burs Fonu Programı — Faz D (Çok Yıllı Bursiyer Entegrasyonu, Bütçe Ev Fonları Kasası & Test Senaryoları) (11 Aralık 2026)

- **Çok Yıllı Havuz Köprüsü (`lib/actions/property-funds.ts` & `components/property-funds/status-meta.ts`):**
  - `buildBridgedFundPayload`: Mevcut ekranların (Havuz, Fonlar, Ödemeler, Evrak Takibi) null/undefined hatası vermemesi için bağlı `funds` satırının tüm standart kolonlarını (`ownerId`, `title`, `period`, `monthlyLimit`, `yearlyLimit`, `durationMonths`, `targetStudentCount`, `startDate`, `endDate`, `paymentMethod`, `collectedAmount`, `distributedAmount`, `isActive`, `publishOnWebsite`, `showOwnerName`) eksiksiz doldurur.
  - `createPropertyFundPeriodAllocation` & `updatePropertyFundPeriodAllocation`: Her akademik dönem için Ev Fonu bazında özelleştirilebilir burs kotası açar (mükerrer dönem korumalı) ve değişiklikleri bağlı `funds` satırına senkronize eder.
  - `getPropertyFundDetailData`: Dönem bazlı fonlanan bursiyerleri (`fund_selections` + `student_payment_logs`) toplar; katılımcılara KVKK gereği maskeli (`maskFullName`), Admin'e açık ad-soyad ile sunar.
- **Sekme 4 Arayüzü (`components/property-funds/property-students-tab.tsx`):**
  - Yıl/dönem filtreli bursiyer kartları, toplam fonlanan öğrenci ve ödenen burs KPI'ları, Admin için **`+ Yeni Dönem Burs Kotası Aç`**, **`Havuzdan Öğrenci Seç`** (`/dashboard/pool?fundId=...`), **`Ödemeleri Yönet`** (`/dashboard/funds/.../students`) ve kota düzenleme modalları.
- **Bütçe & Kasa Raporu Entegrasyonu (`lib/actions/budget.ts`, `app/dashboard/admin/budget/budget-dashboard.tsx`):**
  - Mevcut standart burs bütçesi gelir (`payments`) ve gider (`student_payment_logs`) sorgularına `isNull(funds.propertyFundId)` filtresi eklenerek Ev Fonu köprü kayıtlarının standart burs kasasına karışması önlendi.
  - `ENABLE_PROPERTY_FUNDS === 'true'` olan vakıflarda Bütçe ekranına **`Ev Fonları Kasası`** sekmesi (her ev fonu ayrı satır + genel toplam) ve Excel raporuna `Ev Fonları Kasası` sayfası eklendi.
- **Birim Testleri & Manuel Test Senaryosu:**
  - `__tests__/property-funds-phase-d.test.ts` (9/9 test geçti; Faz A+B+C+D toplam **50/50 test geçti**).
  - Tüm modülü kapsayan uçtan uca manuel test kılavuzu `docs/property_funds_test_scenarios.md` dosyasına eklendi.
- **Test Geri Bildirim İyileştirmeleri (11 Aralık 2026):**
  - `components/property-funds/house-card.tsx`: Ev silueti dış çizgileri sol menüdeki kurumsal lacivert (`var(--nav-bg, #1E3A5F)`) ile güncellendi; SVG çatı/baca (`vectorEffect="non-scaling-stroke"`) ve ev gövdesinde birebir eşit `3px` çizgi kalınlığı, çatı içine kepli 1 kadın + 1 erkek üniversiteli öğrenci kurumsal SVG avatarları ve gövde üst satırında `Katılıma Açık` yanında durum rozeti (tooltip'li) yerleşimi sağlandı.
  - `app/dashboard/property-funds/[id]/property-fund-detail-client.tsx` & `lib/actions/property-funds.ts`: Sadeleştirilmiş davet akışı — Davet modalı yalnızca **`Kaydet`** ile kaydı oluşturup kapanır; tüm **E-Posta** (`sendPropertyFundInvitationEmail`) ve **WhatsApp** gönderimleri aşağıdaki listeden akıllı biçimde yönetilir (⚪ Beyaz satırlarda davet mesajı, 🟡 Sarı satırlarda IBAN & ödeme hatırlatması).
  - `property-fund-detail-client.tsx` & `property-asset-tab.tsx`: Davet ve kira kontratı modallarındaki telefon alanları sistem genelindeki standart `PhoneInput` (`00 90 5XX XXX XX XX`) bileşenine geçirildi.
  - `status-meta.ts` & `lib/actions/property-funds.ts`: WhatsApp ve E-Posta davet metinlerinde `/dashboard/property-funds/...` yerine kayıtlı kullanıcılar için `/login`, ilk defa girenler için `/register` yönlendirme bağlantıları eklendi.

---

### 26. Sözleşmeler (`contracts`) Multi-Tenant İzolasyonu & FBİAD Vakfı v2.0 Ev Fonu Katılım Sözleşmesi (13 Aralık 2026)

- **Multi-Tenant Sözleşme Mimarisi (`lib/db/schema.ts` & `scratch/migrate-contracts-tenant.cjs`):**
  - `contracts` tablosuna nullable `tenant_id UUID REFERENCES tenants(id)` kolonu ve `contracts_tenant_type_idx` indeksi eklendi.
  - **Önceliklendirme Kuralı (Tenant-First + Global Fallback):** `lib/actions/agreements.ts` (`getMissingContracts`, `getActivePropertyFundContract`, `getAdminContracts`, `createContractVersion`), `lib/actions/property-funds.ts` ve `app/api/public/contracts/route.ts` içerisinde her sözleşme tipi için önce aktif vakfın `tenant_id`'sine özel aktif sözleşme aranır; yoksa `tenant_id IS NULL` olan genel varsayılan şablon kullanılır.
  - Yeni versiyon eklenirken (`createContractVersion`) yalnızca aktif vakfın kendi önceki versiyonları pasif yapılır; `tenant_id IS NULL` genel şablonlara veya başka vakıflara dokunulmaz.
  - **İlk Login Muafiyeti:** `PROPERTY_FUND_AGREEMENT` (Ev Fonu Katılım Sözleşmesi), `WEB_KVKK` ve `WEB_DONATION_AGREEMENT` ilk portal girişindeki `ContractEnforcer` kilidinden muaf tutulmaya devam eder.
- **FBİAD Vakfı v2.0 Ev Fonu Katılım Sözleşmesi:**
  - Mevcut FBİAD markalı sözleşmeler (`KVKK`, `USER_AGREEMENT`, `WEB_KVKK`, `WEB_DONATION_AGREEMENT`) FBİAD tenant'ına bağlandı; genel v1.0 `PROPERTY_FUND_AGREEMENT` diğer vakıflar için `tenant_id = NULL` genel şablon olarak korundu.
  - FBİAD Vakfı unvanı, resmi adresi (`Kısıklı Alemdağ Cad. No:60 Masaldan İş Merkezi E Blok Kat:3 No:9 Üsküdar/İstanbul`), hedef aşımında alım bütçesini artırma/başka fona aktarma yetkisi (Madde 4.1), giderlerden katılımcıların ek mali/hukuki sorumluluğu olmayacağı güvencesi (Madde 7.1) ve dijital onayla birlikte yazılı ıslak imzalı nüsha hükmü (Madde 9.2) içeren **v2.0** sözleşme FBİAD Vakfı'na özel olarak yayına alındı.
- **Admin Ekranı (`app/dashboard/admin/agreements/page.tsx`):**
  - Her sözleşme satırında **`Kuruma Özel`** / **`Genel Şablon`** kapsam rozeti ve açılır **`Metni Önizle`** alanı eklendi.

---

### 27. Bursiyer Başvurusu Pasife Çekme — Fon Eşleşmesi ve Gelecek Ödeme Durdurma (14 Aralık 2026)

- **Gereksinim & İş Mantığı:**
  - İşe giren veya bursu sonlandırılan öğrencilerin **Bursiyer Takip** (`/dashboard/admin/applicants`) ekranından **"Pasife Çek"** butonuyla pasife alındığında kullanıcı hesaplarının kapanmaması, bugüne kadar yapılmış burs ödemelerinin (`student_payment_logs`) tüm raporlarda korunması, ancak **gelecek ayların burs ödeme listesinden düşmesi** ve **fon kontenjanının boşa çıkması** sağlandı.
- **Güncellenen Bileşenler:**
  - `lib/actions/admin.ts` (`toggleApplicationActiveStatus`): Admin/SuperAdmin yetki ve tenant sahiplik doğrulaması eklendi. Başvuru pasife çekilirken (`applications.isActive = false`), aynı başvuruya bağlı aktif fon eşleşmeleri de logical olarak pasifleştirilir (`fund_selections.isActive = false`, kayıt silinmez). Tekrar aktife çekilirken eski fon eşleşmeleri otomatik açılmaz (kota taşması önlenir). İlgili tüm ödeme, fon, havuz ve IBAN yolları revalidate edilir.
  - `app/dashboard/admin/applicants/applicant-actions.tsx`: Pasife/Aktife çekme işlemi öncesinde etkileri özetleyen açıklayıcı onay penceresi eklendi.
  - `app/dashboard/payments/upcoming/page.tsx`: Gelecek Ödemeler listesine `selection.application.isActive === true` ve `selection.fund.tenantId === tenantData.tenantId` koruma filtreleri eklendi.
  - `app/dashboard/admin/ibans/page.tsx` & `lib/actions/sponsor.ts`: IBAN Raporu, Bursiyer Havuzu (`getApplicationPool`) ve fona seçme (`selectBursiyer`) akışlarına `applications.isActive = true` kontrolü eklendi.
  - `app/dashboard/admin/funds/[id]/fund-detail-tabs.tsx`: Fon Detayı → Eşleşen Öğrenciler tablosunda geçmişte eşleşmiş pasif öğrenciler **`Pasif / Burs Durduruldu`** rozetiyle şeffafça işaretlenir ve aktif/toplam sayaç gösterilir.
- **Birim Testleri:** `__tests__/applicant-deactivation.test.ts` (4/4 test geçti; tüm Jest birim testleri 57/57 geçti).

---

### 28. Bursiyer Ödemeleri Saat Dilimi (UTC+3 Gece Yarısı) Düzeltmesi (14 Aralık 2026)

- **Kök Neden:**
  - `app/dashboard/payments/upcoming/upcoming-table.tsx` ödeme tarihini `new Date(u.year, u.month - 1, 1).toISOString()` ile gönderdiği için, Türkiye saat dilimindeki (`UTC+3`) tarayıcılardan gönderilen ayın 1'i gece yarısı tarihleri UTC'ye çevrilirken 3 saat geriye kayarak bir önceki ayın son gününe (`21:00:00`) düşmekteydi.
  - Bu nedenle UTC çalışan Cloud Run sunucusu Ekim ödemelerini Eylül, Kasım ödemelerini Ekim olarak eşleştiriyor; "Ödemesi Gelenler" ekranında ödenmiş aylar listeden düşmüyordu.
- **Kod Düzeltmesi:**
  - `app/dashboard/payments/upcoming/upcoming-table.tsx`: Tarih üretimi `Date.UTC(u.year, u.month - 1, 1, 12, 0, 0)` (UTC öğle 12:00) olarak güncellendi ve işlem sonrası `router.refresh()` eklendi.
  - `lib/actions/student-payments.ts`: Mükerrer kayıt kontrolünde `getUTCMonth() + 1` ve `getUTCFullYear()` kullanıldı; `/dashboard/admin/budget` ve `/dashboard/admin/funds` önbellekleri de revalidate edildi.
  - `app/dashboard/payments/upcoming/page.tsx` & `history/page.tsx`: `export const dynamic = "force-dynamic"` eklendi; `history-table.tsx` tarih formatı `"d MMMM yyyy"` olarak sadeleştirildi ve iptal sonrası `router.refresh()` eklendi.
- **Veritabanı Düzeltmesi:**
  - FBİAD Vakfı 2026-2027 dönemine ait 57 Ekim (`2026-09-30 21:00:00` → `2026-10-01 12:00:00`) ve 57 Kasım (`2026-10-31 21:00:00` → `2026-11-01 12:00:00`) toplam 114 `student_payment_logs` kaydı tek transaction içinde düzeltildi.













