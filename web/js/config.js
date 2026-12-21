// Supabase bağlantısı. Buradaki anahtar "publishable" (herkese açık) anahtardır;
// tarayıcıda görünmesi beklenir, yetkiyi veritabanındaki RLS kuralları belirler.
// GİZLİ (secret) anahtar asla buraya ya da herhangi bir web dosyasına yazılmaz.
export const SUPABASE_URL = "https://zksfjclgcfcigvoxhscr.supabase.co";
export const SUPABASE_KEY = "sb_publishable_lKPlmQ1D7TL-lmZSaY8sew_z1OLR4LP";

// supabase-js (sabit sürüm, CDN). Surge.sh statik barındırmada derleme adımı gerektirmez.
export const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Panelde "admin" yazılır; Supabase Auth e-posta istediği için bu alan adı eklenir.
export const LOGIN_EMAIL_DOMAIN = "example.com";

// Dosya deposu kovası
export const MEDIA_BUCKET = "media";
