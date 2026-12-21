# Supabase kurulumu (bir kez)

Proje: `https://zksfjclgcfcigvoxhscr.supabase.co` (anahtarlar repo dışındaki `SUPABASE.MD` dosyasında; o dosya commit edilmez).

1. **Şema:** Dashboard > **SQL Editor** > `migrations/001_init.sql` içeriğini yapıştır > **Run**.
2. **Yönetici kullanıcı:** Dashboard > **Authentication > Users > Add user > Create new user**
   - Email: `admin@example.com`, Password: `admin123`, **Auto Confirm User** işaretli.
3. **Yetki:** SQL Editor > `migrations/002_admin.sql` > **Run** (sonuçta 1 satır görünmeli), ardından `migrations/003_grants.sql` > **Run**
   (API rollerine tablo izinleri + depoya yönetici okuma izni; yoksa REST 403 ve yükleme "yetki yok" hatası verir).
4. **Kayıt olmayı kapat:** Authentication > **Sign In / Providers** > "Allow new users to sign up" **kapalı**.
   (Yazma yetkisi zaten yalnızca `admins` tablosundakilere açık; bu ikinci bir kilit.)
5. **İçeriği aktar:** Oyunu yerelde aç (`cd web && npm run serve`), `http://localhost:8080/web/admin/` > `admin` / `admin123` ile gir >
   **Ayarlar > İlk kurulum: yerel içeriği aktar**. Sınıf görseli, karakter çizimleri, sesler ve CH01 veritabanına yüklenir.
6. **Şifreyi değiştir:** Panel > Ayarlar > Şifre değiştir. `admin123` herkesin tahmin edebileceği bir şifre ve panel surge.sh'ta herkese açık bir adreste olacak.

## Güvenlik özeti
- Sayfalara yalnızca **publishable** anahtar girer (`web/js/config.js`). Bu anahtar herkese açık olacak şekilde tasarlanmıştır; yetkiyi RLS kuralları belirler.
- **Secret** anahtar hiçbir dosyaya, sayfaya ya da surge.sh'a girmez.
- Oyuncular yalnızca `published` durumundaki bölümleri ve silinmemiş içeriği okuyabilir. Taslaklar yalnızca giriş yapmış yöneticiye görünür.
- Yazma (bölüm kaydetme, dosya yükleme/silme) yalnızca `admins` tablosundaki kullanıcılara açıktır.

## Durum (2026-12-20)
Kurulum tamamlandı: şema (001), yönetici `admin@example.com` (002), izinler (003), kayıt olma kapalı.
İlk aktarım yapıldı: 2 resim, 11 ses, 1 mekân, 5 karakter, CH01_GRUP_ODEVI (yayında).
Hesaplar: admin, duru, eylul (@example.com; panelde yalnızca kullanıcı adı yazılır).
