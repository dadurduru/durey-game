# Durey Game

10–13 yaş arası çocuklar için geliştirilen, **Godot 4.7** tabanlı, lineer hikaye kurgusuna sahip bölüm (chapter) ilerlemeli 3D macera oyunu projesi.

## Hedef ve Tasarım Yaklaşımı

- **Hedef Kitle:** 10–13 yaş
- **Oyun Yapısı:** Lineer hikaye anlatımı — her bölüm (`Chapter`) kendi 3D sahnesi, anlatım metni ve etkileşimleriyle ilerler; tamamlandığında bir sonraki bölüme geçer.
- **Motor:** Godot Engine 4.7+ (`Mobile` renderer, Jolt Physics)

## Mevcut Proof of Concept (PoC) — Bölüm 1: Odanın Sessizliği

Açılış sahnesi (`res://scenes/chapters/chapter_01_bedroom.tscn`), bir erkek çocuğunun odasında geçen **30 saniyelik** sinematik açılış sekansını içerir:

1. **0.0 – 10.0 sn:** Kamera odanın genel açısından (kütüphane, çalışma masası, atari makinesi, halı ve oyuncak arabalar) **arabalı yatağa** doğru yavaşça yaklaşır.
2. **10.0 – 15.5 sn:** Yataktaki çocuk uyanır, yatağın yanına iner ve kapıya doğru döner.
3. **15.5 – 29.0 sn:** Çocuk yürüme (`Walk`) animasyonuyla odadaki kapıya doğru yürürken kamera onu takip eder.
4. **29.0 – 30.0 sn:** Çocuk kapı önünde durur (`Idle`) ve ekranda bölüm anlatımı ile **"Animasyonu Tekrar İzle"** / **"Devam Et →"** kontrolleri belirir.

## Yönetim paneli, veritabanı ve yayın

- **Veritabanı:** Supabase (Postgres + Auth + Storage). Şema: `supabase/migrations/001_init.sql`. Kurulum adımları: `supabase/README.md`.
  Bölüm şablonu alan alan tablolara ayrılır: `chapters` (künye, sahne, karar sorusu, yayın durumu, rehber öğretmen onayı), `chapter_characters`, `dialogue_nodes`, `choices` (kısa/uzun vadeli etki, stat etkisi, açılan kilit, geri bildirim, sonraki düğüm), `assets` (ses/resim/mekân/karakter; ortak ya da bölüme ait), `chapter_versions` (geçmiş).
- **Panel:** `web/admin/` → yerelde `http://localhost:8080/web/admin/`, yayında `https://dureygame.surge.sh/admin/`. Giriş `admin` / `admin123` (ilk girişte değiştirin).
  Sekmeler: 1. Künye · 2. Sahne Kurulumu · 3. Hikâye Akışı · 4. Karar ve Geri Bildirim · Bölüm Medyası · Geçmiş. Ayrıca Ortak kütüphane (her bölümde kullanılabilen içerik) ve Ayarlar (şifre, ilk kurulum aktarımı). Canlı doğrulama oyunla aynı kuralları kullanır; hatalı bölüm yayına alınamaz. Rehber öğretmen onayı alanları isteğe bağlıdır.
- **Yetki:** Oyuncular yalnızca yayındaki bölümleri okur; yazma yalnızca `admins` tablosundaki kullanıcılara açık (RLS). Sayfalarda yalnızca publishable anahtar var; secret anahtar ve `SUPABASE.MD` asla commit/deploy edilmez.
- **Yerel test (yayından önce):** `cd web && npm run serve` (oyun `http://localhost:8080/web/`, panel `/web/admin/`) ve ayrı terminalde `npm test` (bölüm kontrolü, oyunun her adımı ve her seçimi gerçek veriyle, panel akışı, yayın paketi). Gerçek panel girişini de denemek için: `ADMIN_USER=duru ADMIN_PASS=... npm test` (yalnızca okur). Yerel testler de canlı veritabanını kullanır; panelde kaydedilen her şey gerçek veriye gider.
- **Yayın (surge.sh):** `cd web && npm run build` → `dist/` (yalnızca kod, ~110 KB; gizli anahtar taraması yapar). `npm run deploy` → `https://dureygame.surge.sh`.
- Supabase'e ulaşılamazsa oyun yerelde `data/` dosyalarına düşer (yalnızca geliştirme için).
- Paneli Supabase olmadan denemek (test): `http://localhost:8080/web/tools/admin_mock.html` (sahte veri, hiçbir şey kaydedilmez).

## Web sürümü (ana yol) — `web/`, 2D

Oyun tarayıcıda çalışır; PC, iPad ve telefonda bir link ile açılır. Görsel roman tarzı **2D**: arka planda mekân resmi, önünde karakter çizimleri; diyaloglar ve karar soruları ekranda panel olarak çıkar. Konuşan karakter öne çıkar, diğerleri soluklaşır; duyguya göre küçük CSS hareketleri (zıplama, titreme, eğilme…).

```sh
cd web
npm run serve        # http://localhost:8080/web/   (ek paket gerekmez)
npm run check        # tüm bölümleri + katalogdaki görsel/ses dosyalarını doğrula; data/chapters/index.json'u günceller
npm run shot -- C:/tmp/a.png choice 0 1280x720   # ekran görüntüsü + tarayıcı konsol hataları
```

```text
web/
├── index.html, css/style.css   # Arayüz (stat barları, diyalog, karar, farkındalık notu, ses düğmesi)
├── js/chapter_db.js            # Doğrulama + stat hesabı (tarayıcı ve Node ortak)
├── js/stage2d.js               # 2D sahne: arka plan + görselden kesilen karakterler
├── js/audio.js                 # Efektler + ortam sesi (ilk tıklamada açılır, sessize alma hatırlanır)
├── js/player.js                # Bölüm akışı (bölüme özel kod yok)
└── tools/                      # serve, check, shot, sprites.html (karakter kesimlerini görme)
```

**Görseller** (`data/catalog/catalog.json`):
- Mekân: `backgrounds.<id>.image` (örn. `assets/bizim_assets/sinif_ornek.jpeg`) ve karakter konumları `positions` (x, bottom, height ekran oranı).
- Karakter: `characters.<id>.sprite = {image, crop:[x,y,w,h]}` — `assets/bizim_assets/2d_ornek.jpeg` içinden kesilir, açık renkli zemin otomatik saydam yapılır. Kesimleri görmek: `http://localhost:8080/web/tools/sprites.html`.
- Yeni karakter/mekân = yeni görsel + katalogda bir satır; kod değişmez.

**Sesler** (`assets/sounds/`, katalogda `audio` ve `sfx`):
- Kenney Interface Sounds, UI Audio, Impact Sounds, Music Jingles — CC0.
- Wikimedia Commons, kamu malı: okul zili (bölüm açılışı), sınıf ortam sesi (`wikimedia/LICENSE.md`).
- Efektler: açılışta zil, diyalog ilerleme, karar sorusu, seçenek üzerine gelme, seçim, stat yükselme/düşme, farkındalık notu, bölüm sonu jingle'ı.

URL parametreleri: `?chapter=CH01_GRUP_ODEVI`, `&fast=1` (yazı efekti kapalı), `&step=choice|feedback|end&pick=0` (test).
Klavye: Boşluk/Enter ilerletir, 1-4 seçenek seçer. İlerleme tarayıcıda (`localStorage`) tutulur.

3D denemesi (Three.js sınıf seti, prosedürel eşyalar, Mini Characters) `archive/3d/` altında arşivlendi; `assets/kenney_mini-characters/` duruyor. Godot sürümü (aşağıda) artık güncel değildir.

## Fabrika Bandı (POC) — Bölüm = JSON dosyası

Ana sahne artık genel bölüm oynatıcıdır (`scenes/player/chapter_player.tscn`). Bölümler koda değil veriye yazılır; şablon `scenes/chapters/chapter_1_ablonu_poc.md` dosyasındadır.

```text
data/
├── chapters/CH01_GRUP_ODEVI.json  # Bölüm (dosya adı = chapter_id)
├── catalog/catalog.json           # Mekân, karakter, ses, animasyon ID'leri -> asset yolları (tek yer)
├── stats.json                     # Stat tanımları (stres, özsaygı, empati) ve seçenek türleri
└── schema/chapter.schema.json     # Bölüm formatı (sürüm 1)
scenes/sets/classroom_set.tscn     # Mantıksız sahne seti: Positions/<konum> + MainCamera
scripts/core/chapter_db.gd         # JSON okuma + Türkçe doğrulama + stat simülasyonu
scripts/player/chapter_player.gd   # Diyalog -> karar -> sonuç -> farkındalık notu -> bölüm sonu
tools/check_chapters.tscn          # Headless kontrol (hata varsa çıkış kodu 1)
tools/screenshot.tscn              # Belirli bir adımın ekran görüntüsü
tools/gen_classroom_set.py         # Sınıf setini üretir (ölçek kuralı: mobilya x2, 1 birim = 1 m)
```

**Yeni bölüm:** `data/chapters/CHxx_ADI.json` yaz → gerekirse `catalog.json`'a mekân/karakter ekle → kontrolü çalıştır.

```sh
# Bölüm kontrolü
D:/Dev/Godot/Godot_v4.7.2-stable_win64_console.exe --headless --path . res://tools/check_chapters.tscn
# Ekran görüntüsü (adım: 0..N | choice | feedback)
D:/Dev/Godot/Godot_v4.7.2-stable_win64_console.exe --path . --resolution 1280x720 res://tools/screenshot.tscn -- C:/tmp/shot.png choice
```

Not: `-s` ile script olarak çalıştırmak autoload'ları (`StoryManager`) derlemediği için kontrol araçları sahne olarak çalıştırılır.

## Proje Mimarisi (eski PoC)

```text
durey-game/
├── project.godot                  # Ana sahne ve StoryManager autoload tanımı
├── data/
│   └── chapters/
│       └── chapter_01_bedroom.tres # Bölüm 1 meta verisi ve anlatım metni
├── scenes/
│   ├── chapters/
│   │   └── chapter_01_bedroom.tscn # Bölüm 1: 3D çocuk odası & 30 sn sekans
│   └── ui/
│       └── story_hud.tscn          # Bölüm başlık banner'ı ve anlatım arayüzü
├── scripts/
│   ├── core/
│   │   ├── chapter_data.gd         # Bölüm verisi Resource sınıfı (ChapterData)
│   │   └── story_manager.gd        # Lineer bölüm geçişlerini yöneten Autoload
│   ├── chapters/
│   │   ├── chapter_base.gd         # Tüm bölümler için temel sınıf (ChapterBase)
│   │   └── chapter_01_bedroom.gd   # Bölüm 1 kontrolcüsü ve karakter animasyonu
│   └── ui/
│       └── story_hud.gd            # Anlatım ve başlık HUD kontrolcüsü
└── assets/                         # Kenney 3D kitleri ve başlangıç paketleri
```

### Yeni Bölüm (Chapter) Ekleme

1. `scenes/chapters/` altında `ChapterBase` (`scripts/chapters/chapter_base.gd`) sınıfından türeyen yeni bir 3D sahne oluşturun.
2. `data/chapters/` altında yeni bir `ChapterData` (`.tres`) kaynağı oluşturup başlık, alt başlık, anlatım metni ve sahne yolunu girin.
3. `scripts/core/story_manager.gd` içindeki `DEFAULT_CHAPTERS` listesine yeni `.tres` dosyasını ekleyin. Bölüm tamamlandığında `finish_chapter()` çağrısı bir sonraki bölüme lineer geçiş yapar.

## Kurulum ve Çalıştırma

1. **Godot 4.7+** ile projeyi (`project.godot`) açın.
2. İlk açılışta asset import işleminin tamamlanmasını bekleyin.
3. **F5** (Play) tuşuna basarak Bölüm 1 PoC sahnesini başlatın.

## Kullanılan Asset Paketleri

Proje `assets/` dizini altında Kenney 3D varlık kitlerini (`kenney_furniture-kit`, `kenney_toy-car-kit`, `kenney_animated-characters-protagonists`, `kenney_mini-arcade` vb.) ve başlangıç kitlerini kullanır.
