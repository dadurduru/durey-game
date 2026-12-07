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

## Proje Mimarisi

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
