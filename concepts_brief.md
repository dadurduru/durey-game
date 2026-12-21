# Durey Bölüm Fabrikası: Şablondan Üretilen Etkileşimli Bölümler

* **Yazar:** dupdurukilic@gmail.com
* **Tarih:** 2026-12-08

## Genel Bakış

Durey, 10-13 yaş arası çocuklar için Türkçe bir 3D oyundur. Fuar sürümü PC'de çalışır; mobil sonraya bırakılmıştır ama kontroller baştan dokunmatik uyumlu tasarlanır. Dokun/tıkla (point-and-click) kontrolleri kullanır. Oyun başında oyuncu kız ya da erkek ana karakteri seçer; olay akışı ikisinde de aynıdır. Amacı, çocukların maruz kaldığı psikolojik baskılar konusunda farkındalık oluşturmaktır. Duru ve Eylül bölümleri yapılandırılmış bir şablonla yazar. Bir "fabrika bandı" her şablonu şu akışla oynanabilir bir bölüme çevirir:

1. Sahneler.
2. Diyalog, kararlar ya da küçük bir bulmaca.
3. Farkındalık puanı ve hafıza işaretleri (flag).
4. Bölüm sonunda suçlamayan bir özet, ardından "kiminle konuşabilirsin" ekranı.

Hedef, 1-2 ayda her biri yaklaşık 5-6 dakikalık 5 bölümdür. Oyun ortak bir altyapı (harness) üzerinde çalışır:

* başlat / ayarlar / devam et menüsü
* kayıt (save)
* ölçek ve import kuralı
* çeviri tablosu
* otomatik headless (ekransız) kontroller

Bu bir TÜBİTAK öğrenci projesidir. Jüri hikâye tasarımını değerlendirir; kodun yapay zekâ ile yazılması sorun değildir. Ekibin Godot ve 3D deneyimi yoktur, bu yüzden Godot işlerinin tamamını Claude Code yapar. Mevcut Bölüm 1, atılacak 30 saniyelik bir ara sahnedir (cutscene).

Yedi inceleme bakış açısı katıldı: tasarım, kod ayrıntıları, büyük resim (zoom-out), anlaşılırlık, uygulamaya hazırlık, yapı ve yaratıcı çözüm (inventive catalyst). Yedisi de tamamlandı.

## Analiz

### Önce riskler

1. **Engelleyici: bölümler ve kayıtlar için bir veri formatı yok.**
   * `scripts/core/chapter_data.gd` dosyasında altı alan var: id, numara, başlık, alt başlık, anlatım ve scene_path. Sahneler, etkileşimler, işaretler ya da puanlar için hiçbir şey yok.
   * `scripts/core/story_manager.gd` puan, işaret tutmuyor ve diske hiçbir şey kaydetmiyor. Bölüm listesi koda gömülü bir sabit (`DEFAULT_CHAPTERS`, satır 10).
   * Şablon, bölüm verisi ve kayıt dosyası ihtiyaç oldukça ayrı ayrı tasarlanırsa, sonraki her değişiklik önceden yazılmış bölümleri ve test cihazlarındaki kayıtları bozar.
   * Gereken: içerik yazımı başlamadan önce sürüm numaralı tek bir şemayı dondurmak.
2. **Engelleyici: bölüm oynatıcı modeli hâlâ kararlaştırılmadı.** Anlaşılırlık dışındaki tüm bakış açıları bunu dile getirdi.
   * Her bölüm için yapay zekânın ayrı script yazması, Bölüm 1'deki kalıbı tekrarlar: `scripts/chapters/chapter_01_bedroom.gd` içinde 126 satır kamera zamanlaması ve koda gömülü node yolları.
   * Bunun beş tanesi yaklaşık 5 kat kod demektir. Ekipte bunu okuyabilen kimse yok. Her Claude Code oturumu aynı sorunları biraz farklı şekilde çözer. Kayıt formatı gibi tüm bölümleri etkileyen tek bir değişikliğin beş kez yapılması gerekir.
   * Otomatik kontroller beş farklı uygulamayı aynı şekilde kontrol edemez.
   * Bu konuya değinen her bakış açısı yazarın eğilimine katılıyor: **tek bir genel, veriyle çalışan bölüm oynatıcı; her bölüm yalnızca veri olarak verilir.**
3. **Engelleyici: asıl darboğaz altyapı değil, 3D içerik üretimi.** Bu tespit büyük resim (zoom-out) incelemesinden geldi.
   * Yaklaşık 30 dakikalık sahnelenmiş 3D (yürüyüşler, kamera hareketleri, oda yerleşimi), metin yazmaktan çok daha pahalıdır.
   * Bugün 126 satır elle zamanlanmış kod 30 saniyelik oynanış üretiyor.
   * Sahneleme sınırları konmazsa takvim 2. bölümde kayar.
4. **Engelleyici: "otomatik kontroller"in henüz somut bir anlamı yok.** Kontroller listelenmeden (aşağıdaki Kalıplar bölümüne bakın) "bölümü kontrol et" skill'i tanımlanamaz ve hiçbir bölüme "bitti" denemez.
5. **Önemli: görünür bir farkındalık puanı karne notu gibi okunur.** Puanlamaya değinen tüm bakış açıları hemfikir.
   * Bölüm sonunda bir rakam, 10-13 yaşındaki bir çocuğa "duygularda başarısız oldum" der. Bu, suçlamama hedefine aykırıdır.
   * Bölüm başına ayrı puanlar, bölümleri ve arkadaşları birbiriyle kıyaslamaya davet eder.
   * Yazılı bir puanlama ölçütü (rubric) olmazsa yazarlar ya tek bir apaçık doğru cevap ve utandırıcı alternatifler yazar, ya da hepsi aynı puanı veren seçenekler.
6. **Önemli: Türkçe metin şu an bile bozuk.**
   * `scripts/ui/story_hud.gd:32` satırı `chapter.subtitle.to_upper()` çağırıyor. Godot'nun büyük/küçük harf dönüşümü dili dikkate almaz, bu yüzden "i" harfi "İ" yerine "I" olur.
   * Tüm metinler koda gömülü: `data/chapters/chapter_01_bedroom.tres` (satır 9-11) ve `story_hud.tscn` içinde.
   * Projede çeviri CSV'si ve `[internationalization]` bölümü yok.
   * Gereken: çalışma anında harf dönüşümünü yasaklamak, son hâli çeviri tablosunda tutmak ve fontta ğ, ş, ı, İ, ç, ö, ü olduğunu kontrol etmek.
7. **Önemli: mobil derleme kurulu değil.** (Yazar kararı: fuar için mobil şart değil. Ekipte Android cihaz yok, iPad ve iPhone var. Godot'da iOS'a derlemek için Xcode'lu bir Mac gerekir. Bu yüzden mobil fuar sonrasına ertelendi. Aşağıdaki tespitler mobil işine başlandığında geçerli olacak.)
   * Texture'lar yalnızca masaüstü için `s3tc_bptc` olarak import edilmiş; örneğin `assets/kenney_toy-car-kit/.../colormap.png.import` satır 8.
   * `rendering/textures/vram_compression/import_etc2_astc` ayarlı değil ve `export_presets.cfg` yok.
   * Android ayrıca SDK, JDK ve bir debug keystore ister. Ekip bunları daha önce hiç kurmadı.
   * Git'te değişmiş görünen 7 `colormap.png.import` dosyası, Godot'nun import ayarlarını kimse istemeden değiştirdiğini gösteriyor. Yani her headless import repoyu kirletecek.
   * Yatak odasında her yer karosu ayrı bir node. Düşük seviye Android'de Mobile renderer ile çizim çağrısı (draw call) sayısı sınır olacak.
8. **Önemli: karakter asset'leri duygular üzerine bir hikâyeye uymuyor.**
   * Diskteki karakterler:
     * `kenney_animated-characters-protagonists`: 4 gövde ve 10 klip, çoğu dövüş (saldırı, tekme, yumruk, ateş, ölüm).
     * `kenney_animated-characters-retro`: 1 gövde, 3 klip, yalnızca FBX.
   * Konuşma, oturma, üzgün ya da jest klipleri yok.
   * Bölüm 1 animasyonları oyun çalışırken GLB'ler arasında kopyalıyor. "Walk" yoksa sessizce başka bir klip kullanıyor (satır 65-70) ve her klibi döngüye zorluyor (satır 73).
   * Ölçek her node için elle ayarlanmış: çocuk 0.24, oyuncaklar 0.3 ve 0.38, halı 1.3 (`chapter_01_bedroom.tscn` satır 349, 460, 475, 472). Her `.glb.import` dosyasında `root_scale=1.0` var ve import script'i yok.
9. **Önemli: içerik güvenliğinin sahibi yok.**
   * Bir script, çocuğu suçlayan bir seçeneği ya da yanlış bir yardım hattı numarasını yakalayamaz.
   * "Kiminle konuşabilirsin" ekranı doğrulanmış Türkçe iletişim bilgileri ve bunları güncel tutacak isimli bir kişi gerektirir.
10. **Önemli: yazarlar şablon terimlerini yanlış anlayacak.**
    * 12 yaşındaki biri için "hafıza" bir karakterin hafızası, bir geri dönüş (flashback) ya da cihazın RAM'i olabilir. Bu tasarımda ise evet/hayır işaretidir.
    * "Dallan ve birleş" ya her seçim için ayrı hikâye yollarına (çok fazla kapsam) ya da sonucu olmayan seçimlere dönüşür.
    * "Etkileşim noktası" her biri farklı alanlar gerektiren üç türü tek kalıba sokuyor.
    * Yazarlar asset kataloğunu göremiyor. Kit dosya adları İngilizce, örneğin `kenney_mini-shop`.
    * "5-6 dakika", yazarın yazarken ölçebileceği bir şey değil.
11. **Önemli: bölümler arası paylaşılan işaretler sessizce bozulur.** İşaret adları serbest metinse, 1. bölümde atanıp 4. bölümde okunan bir işaret yanlış yazılabilir ya da hiç atanmamış olabilir ve bunu hiçbir şey bildirmez.
12. **Önemli: kız/erkek karakter seçimi mekân işini ikiye katlayabilir.** (Yazar kararı sonrası eklendi.)
    * Karakter tarafı ucuz: aynı aileden, aynı iskeleti paylaşan bir kız ve bir erkek modeli seçilirse tüm animasyonlar ikisinde de çalışır.
    * Türkçede "o" cinsiyetsiz olduğu için diyaloglar büyük ölçüde aynı kalır. İsim gibi farklar metinde `{isim}` benzeri yer tutucularla çözülür.
    * Mekânların her bölüm için iki ayrı tasarımı olursa 3D işi ikiye katlanır. Öneri: mekân tek kalsın, sadece 3-5 kişisel eşya (poster, yatak örtüsü, masa üstü eşyaları) katalogda "erkek varyantı / kız varyantı" olarak işaretlensin.
    * Kontrol aracı her bölümü iki karakterle de otomatik oynatmalı.
13. **Önemli: jüri ekranı olmadan farkındalık etkisinin kanıtı oyun dışında kalır.** (Yazar kararı: oyunda jüri/öğretmen ekranı olmayacak.) İçeride tutulan puan yalnızca çocuğa hangi "fark ettin" cümlelerinin gösterileceğini seçer. TÜBİTAK sunumu için etkinin kanıtı, örneğin oyun testlerinden önce ve sonra yapılan kısa bir anket, ayrıca planlanmalıdır.
14. **Küçük: iskelette ufak hatalar var.**
    * `project.godot` satır 14 doğrudan bölüm sahnesiyle açılıyor ve `StoryManager.start_story()` hiç çağrılmıyor.
    * Üç script `ChapterData`'yı yerel sabitlere preload ediyor ve bu sabitler `class_name`'i gölgeliyor.
    * README'deki "Yeni Bölüm Ekleme" bölümü, oynatıcı yazıldığında yanlış hâle gelecek.

### Yaratıcı çelişkiler ve çözümleri

* **Ç1. Zengin anlatımlı bölümler ve acemi bir ekiple 1-2 aylık üretim.**
  * Çözüm: bölümleme ve aracı katman. Anlatım gücü bir kez, 8-12 adım türünden oluşan kapalı bir listeyle sabitlenir. Ondan sonra bölümler yalnızca veriden üretilir.
  * 3D mekânlar "sahne setleri" olur: isimli işaret noktaları ve isimli kameralar içeren, mantık barındırmayan setler.
  * Bir bölüm isteğe bağlı olarak bir `special_beat` sahnesi içerebilir. Bu bir kaçış kapısıdır, bölüm başına en fazla bir tane olur ve kontrol aracı bunu sayar.
  * Maliyet: adım listesini tasarlamak için başta yaklaşık bir hafta. Sonrasında bölüm başına kabaca bir günlük içerik işi.
* **Ç2. Farkındalığı ölçmek ve çocuğu yargılamamak.**
  * Çözüm: ölçüleni çocuğa gösterilenden ayırmak ve sayılan şeyi tersine çevirmek.
  * Oyun yalnızca *fark etme* anlarını ve *yardım isteme* anlarını kaydeder, asla puan düşürmez.
  * Çocuk neyi fark ettiğinin bir tarifini görür ("Ali'nin yorgun olduğunu fark ettin"). Özet, neyi kaçırdığını asla söylemez.
  * Rakamlar hiçbir ekranda görünmez (yazar kararı: oyunda jüri/öğretmen ekranı yok). Puan yalnızca hangi yansıma cümlelerinin gösterileceğini seçmek için kullanılır.
  * Maliyet: yazarların şablonda fark etme ipuçlarını işaretlemesi gerekir.
* **Ç3. 3D görsel kalite ve ölçek hataları olan ucuz, karışık kitler.**
  * Çözüm: ön hazırlık. Katalogdaki her öğe, ölçeği önceden düzeltilmiş bir sarmalayıcı (wrapper) sahne alır.
  * Yazarlar ve yapay zekâ yalnızca sarmalayıcı sahneleri yerleştirebilir, ham GLB/OBJ dosyalarını asla.
  * Headless bir kontrol, her sarmalayıcının yüksekliğini kategorisine ait aralığa göre ölçer.
  * Görsel bütünlük daha iyi modellerle değil, ortak ışık ve renk paletiyle sağlanır.
  * Oyundaki herkes için ortak iskelet (rig) kullanan tek bir karakter ailesi seçilir.
* **Ç4. PC kalitesi ve mobil performans.**
  * Çözüm: tek bir render yolu. Her yerde Mobile renderer kullanılır; `project.godot` satır 34 bunu zaten ayarlıyor.
  * Bir kalite ön ayarı gölgeleri, MSAA'yı ve render ölçeğini değiştirir.
  * Dokunma ve tıklama tek bir giriş modudur (`emulate_mouse_from_touch`).
* **Ç5. Sürekli gelişen bir şablon ve otomatik üretilip kontrol edilebilecek güvenli bir şablon.**
  * Çözüm: yazar formlarının, dönüştürme adımının, kontrol aracının ve kayıtların hepsinin doğrulandığı sürüm numaralı bir şema.
  * Eksik bir çeviri anahtarı oyunu çökertmek yerine ekranda anahtarın kendisini gösterir.

### Önerilen kalıplar

* **Kapalı adım sözlüğü.** Oynatıcı yalnızca bu adımları anlar. Doğrulayıcı diğer her şeyi reddeder.
  * `say(speaker, text_key)`: konuşma
  * `choose(options → effects → target)`: karar
  * `puzzle(type, params)`: bulmaca, 2-3 hazır bulmaca türüyle sınırlı
  * `set_flag`: işaret atama
  * `add_score(dimension, +n)`: puan ekleme
  * `if_flag → jump`: işarete göre atlama
  * `camera(shot_id)`: kamera açısı
  * `walk_to(marker)`: bir noktaya yürüme
  * `anim(actor, clip)`: animasyon
  * `summary`: özet
* **Yönlendirme katmanı olan şablon hiyerarşisi:** Bölüm > Sahne > Beat (an) > Sonuç > Etkiler > Geçiş.
  * Her sahne bir giriş koşulu, koşullu çıkışlar ve açık bir birleşme noktası tanımlar.
  * Özet, işaretleri okuyan bölüm düzeyinde bir kısımdır. Hiyerarşide bir adım değildir.
* **Her yerde sabit ID'ler.**
  * Metin anahtarları `ch01.s02.b03.opt1` gibi görünür.
  * İşaretler `ch01.told_mother` gibi görünür. Her işaretin sahibi tek bir bölümdür ve bu genel bir kayıt dosyasında tutulur.
  * Katalog ID'leri `char.boy_main` ya da `place.bedroom` gibi görünür.
  * Puan boyutları bir kez tanımlanan sabit bir listedir, örneğin `noticed_feeling` (duyguyu fark etti) ve `sought_help` (yardım istedi).
* **Her konu için tek bir doğru kaynak:**

  | Konu | Dosya | Kural |
  | --- | --- | --- |
  | Asset yolları | `data/catalog/` | Asset yollarının yazılabileceği tek yer |
  | İşaretler ve puan boyutları | `data/flags.*`, `data/score_dimensions.*` | Genel kayıt dosyaları |
  | Bölümler | `data/chapters/chXX.*` | Yalnızca anahtar ve ID içerir |
  | Metin | `localization/strings.csv` | Metnin bulunabileceği tek yer (sütunlar `key,tr`) |
  | Şablon formatı | `schema/chapter.schema.*` | Diğer her şey buna göre doğrulanır |

  Bağımlılıklar tek yöne gider: şablon → katalog, kayıt dosyaları ve metinler; katalog → asset'ler; oynatıcı → şema.
* **Kayıt.**
  * `user://` içinde tek bir JSON dosyası: `save_version`, mevcut konum `{chapter_id, scene_id, step_id}`, genel işaretler ve `chapter_scores[chapter_id]`.
  * Yalnızca sahne sınırlarında kaydedilir. Bölümler sırayla (index) değil, her zaman `chapter_id` ile tanımlanır.
  * Ayarlar ayrı bir `user://settings.cfg` dosyasına gider.
  * `user://` içinden asla `.tres` dosyası yüklenmez, çünkü bunlar script çalıştırabilir.
* **"Bölüm kontrolü geçti"nin tanımı.** Kontrol, Godot 4.7.2 konsol exe'si üzerinden headless çalışır ve herhangi bir hatada sıfırdan farklı bir kodla çıkar.
  * Her metin anahtarı, katalog ID'si, işaret noktası, kamera ve işaret referansı karşılık buluyor.
  * Okunan her işaret tanımlanmış ve daha önce atanmış.
  * Her beat'e ulaşılabiliyor ve her yol özete varıyor.
  * Dallar N adım içinde yeniden birleşiyor; bölüm başına en fazla bir gerçek ayrılma var.
  * Puanlar sınırlar içinde kalıyor ve asla eksiye düşmüyor.
  * `.gd` ya da `.tscn` dosyalarında Türkçe metin yok.
  * Her sarmalayıcının yüksekliği tolerans içinde (karakter 1.40-1.50 m, kapı 2.0-2.2 m).
  * Tüm seçim kombinasyonlarını deneyen otomatik bir oynatma hatasız bitiyor.
  * Kaydedip yüklemek aynı durumu geri veriyor.
  * Tahmini oynama süresi (kelime sayısı ve seçimlerden hesaplanır) 5-6 dakika.
  * Bölümde rehber öğretmen onayı var (`reviewed_by` ve tarih).
  * Her hata mesajı Türkçe ve bölüm, sahne ve beat ID'sini söylüyor. Örnek: "Sahne 3, karar 2: 'Ece' karakteri katalogda yok".
  * Headless çalıştırmalar hikâyenin iyi okunup okunmadığını, görüntünün doğru olup olmadığını ya da oyunun telefonda ne kadar hızlı çalıştığını değerlendiremez.
* **Diorama sahneleme.**
  * Sahne başına 2-4 sabit kamera açısı; takip eden yürüyüşler yerine kesmeler; bekleme (idle) ya da poz animasyonları.
  * Oynama süresini diyalog ve kararlar taşır.

### İkincil ödünleşimler

* **Mobil şimdi mi, sonra mı?** (Karar verildi.)
  * Büyük resim incelemesi fuar için yalnızca PC'yi önerdi. Tasarım ve hazırlık incelemeleri 1. haftada Android derlemesi önerdi.
  * Yazar kararı: fuar için mobil şart değil; ekipte Android yok, iOS için Mac gerekiyor. Fuar sürümü PC. Dokunmatik uyumlu kontroller ve Mobile renderer korunur, böylece mobil sonra eklenebilir.
* **Karakter ailesi.**
  * Seçilecek aile hem kız hem erkek çocuk modeli içermeli ve ikisi aynı iskeleti paylaşmalı (yazar kararı: kız/erkek karakter seçimi).
  * Büyük resim incelemesi Kenney'de kalıp ölçeği bir kez düzeltmeyi öneriyor, çünkü jüri hikâyeyi değerlendiriyor.
  * Tasarım ve yaratıcı çözüm incelemeleri ortak iskeletli tek bir CC0 aile (Quaternius ya da KayKit) öneriyor, çünkü Kenney'de konuşma, oturma ve üzgün klipleri yok.
  * Tüm bakış açıları iki noktada hemfikir: karakter aileleri karıştırılmasın ve karar bir günlük, süresi sınırlı bir testle verilsin.
* **Yazarların kullanacağı şablon formatı.** (Karar verildi.)
  * Gündeme gelen seçenekler: `.tres` alt Resource'ları (kod ayrıntıları), JSON (yapı) ve dönüştürücülü bir tablo (spreadsheet) ya da YAML dosyası (tasarım, hazırlık).
  * Yazar kararı: Excel / Google Sheets. Ekip için iyi tasarlanmış bir şablon dosyası hazırlanacak.
  * Godot `.xlsx` okuyamaz. Dönüştürücü ya `.xlsx` dosyasını doğrudan okuyan bir Python script'i (makinede Python 3.9 var, `openpyxl` gerekir) ya da sayfaları CSV olarak dışa aktaran bir adım olmalı. Tek kaynak dosya `.xlsx` olarak repoda tutulur.
  * Şablonda açılır listeler (karakter, mekân, adım türü, işaret, puan boyutu) kullanılmalı; böylece yazım hataları doğrudan Excel'de engellenir.
  * Yazarlar Türkçe metin yazar. Dönüştürücü metni çeviri tablosuna taşır, böylece yazarlar anahtarları hiç görmez.
* **Ayarların kapsamı.**
  * Büyük resim incelemesi aşağıdaki kesintileri öneriyor. Bunların hepsi inceleyici önerisidir, yazar kararı değildir:
    * çözünürlük/kalite menüsü
    * dil menüsü (ama `tr()` anahtarları kalsın)
    * ayrı müzik ve efekt kaydırıcıları (tek bir ana ses kaydırıcısı kalsın)
  * Duraklatma menüsü Devam Et / Ana Menü olarak kalır.
  * Bölüm listesi jüri demosunda bölümler arasında hızlı geçiş için kalır.
  * Yeni Oyun akışına karakter seçimi (kız / erkek) eklenir ve seçim kayıt dosyasında tutulur.
* **Mevcut koddan neler kullanılacak?**
  * Kalacaklar:
    * kök Resource olarak `ChapterData`
    * autoload olarak `StoryManager`; kayıt, işaretler, puanlar ve klasörden yüklenen bölüm listesi eklenerek genişletilecek
    * özet ekranı için `story_hud.gd` içindeki tween kullanımı
    * ilk sahne seti olarak yatak odası yerleşimi
  * Değiştirilecekler: `chapter_01_bedroom.gd`, `chapter_base.gd` ve çocuğun konumunu süren AnimationPlayer izleri.

### İdeal Nihai Sonuç

* Duru ve Eylül, resimli bir katalogdaki ID'leri ve kısa bir puanlama ölçütünü kullanarak Türkçe bir bölüm şablonu doldurur.
* Tek bir komut bölümü dönüştürür ve kontrol eder, ardından hataları tam yerleriyle birlikte Türkçe bildirir.
* Aynı genel oynatıcı bölümü PC'de, kız ya da erkek karakterle, doğru ölçeklenmiş asset'lerle çalıştırır; hiçbir bölüm yeni kod gerektirmez. Mobil sonra aynı veriyle eklenebilir.
* Çocuk nazik bir "neleri fark ettin" yansıması ve doğrulanmış bir "kiminle konuşabilirsin" ekranı görür.
* Jüri oyunu oynayarak bölümler arası hafıza bağlantılarını görür. Farkındalık etkisinin kanıtı oyun dışındaki oyun testi bulgularıyla sunulur.

## Hedefler ve Hedef Olmayanlar

### Kapsam İçi Hedefler

* Kapalı bir adım türleri listesini çalıştıran tek bir genel, veriyle çalışan bölüm oynatıcı. Bölüm 1 bunun üzerinde yeniden kurulur.
* Sürüm numaralı bir bölüm şeması, genel bir işaret kayıt dosyası, sabit bir puan boyutları listesi ve sarmalayıcı sahnelerden oluşan bir katalog.
* Dallan ve birleş akışı: bölüm başına en az 3 karar, 0-1 bulmaca, en fazla 1 gerçek ayrılma ve bölümler arası en az bir hafıza bağlantısı.
* İçeride tutulan ve asla düşmeyen bir farkındalık puanı, çocuk için tarif eden ve suçlamayan bir yansıma ("... fark ettin") ve doğrulanmış iletişim bilgileri içeren bir "kiminle konuşabilirsin" ekranı.
* Oyun başında kız / erkek ana karakter seçimi. Olay akışı aynı; karakter modeli ve mekânlardaki birkaç kişisel eşya değişir.
* İlk günden Türkçe bir çeviri CSV'si; kodda metin ve çalışma anında harf dönüşümü yok.
* Menü: Yeni Oyun (karakter seçimiyle) / Devam Et / Bölüm Listesi, Duraklat, ses. Cihaz başına bir JSON kayıt yuvası.
* Sarmalayıcı sahneler ve headless yükseklik kontrolüyle uygulanan ölçek kuralı (1 birim = 1 m, çocuk yaklaşık 1.45 m, kapı yaklaşık 2.1 m).
* Kalıplar bölümünde listelenen geçme ölçütleriyle headless bir "bölümü kontrol et" komutu ve her oynanış için karar ve işaret kaydı.
* Fuar için Windows PC derlemesi. Dokunma alanları baştan yaklaşık 48 dp ya da daha büyük tasarlanır, böylece mobil sonra eklenebilir.
* Her bölümün verisinde kayıtlı rehber öğretmen onayı (okulda bir rehber öğretmen var).
* Öğrencilere yönelik şablon paketi: açılır listeli bir Excel / Google Sheets bölüm şablonu, Türkçe resimli katalog, puanlama ölçütü, çözülmüş bir örnek ve yazarın sayabileceği uzunluk rehberi (yaklaşık 3-4 sahne, 6-8 beat, en fazla 40 diyalog satırı).
* `.xlsx` şablonunu bölüm verisine ve `strings.csv` dosyasına çeviren bir dönüştürücü.

### Kapsam Dışı (Hedef Olmayanlar)

* Bölüm başına yapay zekâ tarafından üretilen script'ler (tek `special_beat` kaçış kapısı dışında).
* Tam dallanan bir hikâye ağacı, birden fazla kayıt yuvası, bulut kaydı ve sahne ortasında kayıt.
* Çocuğa görünen sayısal puan ya da sıralama, bölümler arası toplam puan ve herhangi bir "kaybettin" durumu.
* Oyun içinde jüri / öğretmen ekranı.
* Kız ve erkek karakter için ayrı mekân tasarımları ya da ayrı olay akışları.
* Fuar için mobil derleme (Android ve iOS). iOS ileride ancak Xcode'lu bir Mac ile mümkün.
* Farklı kitlerden karakter ailelerini karıştırmak ve Mixamo yeniden hedefleme (retargeting).
* Sabit isimli kamera açılarının ötesinde sinematik kamera cilası.
* Türkçe dışındaki diller (çeviri tablosu bunu ileride mümkün kılar). Tek seçenekli bir dil menüsü.
* Fuardan önce 5'ten fazla bölüm.

## Değerlendirilen Alternatifler

* **Her bölüm için yapay zekâ tarafından üretilen sahneler ve script'ler.** İnceleyicilerin önerdiği ret (tasarım, yapı, hazırlık, yaratıcı çözüm, kod ayrıntıları).
  * Gerekçe: kod her bölümle büyür ve ekipte onu okuyabilen kimse yok. Düzeltmelerin her bölümde tekrarlanması gerekir ve otomatik kontroller farklı uygulamaları aynı şekilde kontrol edemez.
  * Yazar zaten bu seçenekten uzak duruyordu.
* **10 bölüm × 10 dakika.** Yazar tarafından reddedildi: Godot ve 3D'de yeni bir ekip için 1-2 aylık süreye göre çok fazla kapsam. Yaklaşık 5-6 dakikalık 5 bölüme indirildi.
* **Bölüm modeli olarak mevcut koda gömülü ara sahne.** Yazar tarafından reddedildi: atılacak bir kavram kanıtı (PoC); gerçek oyun tamamen etkileşimli.
* **Tam dallanan hikâye ağacı.** Yazar tarafından, yalnızca birkaç gerçek ayrılma içeren dallan ve birleş modeli lehine reddedildi.
* **Doğru/yanlış puanlaması.** Yazar tarafından reddedildi: gerçekte öyle davranan bir çocuğu suçlar. Puan bunun yerine farkındalığı ölçer.
* **Birden fazla kayıt yuvası.** Yazar tarafından reddedildi: her çocuk kendi cihazında oynadığı için cihaz başına bir yuva yeterli.
* **Farkındalık puanını çocuğa rakam olarak göstermek.** İnceleyicilerin önerdiği ret (anlaşılırlık, büyük resim, tasarım, yaratıcı çözüm). Gerekçe: çocuklar rakamı duygularına verilmiş bir not olarak okur; bu suçlamama hedefine aykırıdır.
* **Ink ya da Yarn Spinner.** İnceleyicinin önerdiği ret (tasarım). Gerekçe: Godot entegrasyonları C#/.NET gerektirir; bu mobil derlemeyi zorlaştırır ve ek bir araç zinciri getirir.
* **Dialogic 2.** İnceleyicinin önerdiği ret (tasarım). Gerekçeler:
  * Büyük bir eklenti ve Godot 4.7 uyumluluğu kanıtlanmamış.
  * Zaman çizelgesi formatını otomatik bir doğrulayıcının kontrol etmesi, küçük ve kapalı bir adım listesine göre daha zor.
* **Dialogue Manager (nathanhoad).** Açık, reddedilmedi.
  * Büyük resim incelemesi önerdi: düz metin `.dialogue` formatı senaryo gibi okunur ve işaretleri, koşulları ve `tr()`'yi zaten destekler.
  * Tasarım incelemesi daha kolay doğrulanabildiği için özel bir adım listesini tercih ediyor.
  * Karar ancak bir Godot 4.7 uyumluluk testinden sonra verilmeli.
* **Mixamo karakterleri.** İnceleyicilerin önerdiği ret (tasarım, kod ayrıntıları). Gerekçeler:
  * Her karakter ayrı ayrı FBX olarak indirilir ve Adobe hesabı gerekir.
  * Her karakterin Godot'nun insansı iskeletine yeniden hedeflenmesi gerekir; bu, bu ekip için en riskli 3D işi.
* **Farklı kitlerden Kenney karakterlerini karıştırmak.** İnceleyicilerin önerdiği ret (tasarım, hazırlık). Gerekçe: her kitin ölçeği ve iskeleti farklı; zaten bulunan ölçek hatalarının sebebi bu.
* **Özel bir asset import hattı.** İnceleyicilerin önerdiği ret (büyük resim, tasarım). Gerekçe: öğe başına sarmalayıcı sahneler ve tek bir headless yükseklik kontrolü ölçek kuralını daha az kodla uygular. Import ayarlarında `root_scale` belirlemek kabul edilebilir bir alternatif.
* **Oyun içinde jüri / öğretmen ekranı.** Yazar tarafından reddedildi: oyunda böyle bir ekran olmayacak. Puan yalnızca çocuğa gösterilecek yansıma cümlelerini seçmek için kullanılır.
* **Fuar için mobil derleme ve 1. haftada Android testi.** Yazar tarafından reddedildi: fuarda mobil şart değil, ekipte Android cihaz yok ve iOS için Mac gerekiyor. Mobil fuar sonrasına ertelendi.
* **Kız ve erkek karakter için ayrı mekân tasarımları.** Önerilen ret (bu oturumdaki değerlendirme, inceleyici bulgusu değil). Gerekçe: 3D işini ikiye katlar. Mekân tek kalır, birkaç kişisel eşya varyantla değişir.
* **YAML ya da düz metin yazım şablonu.** Yazar tarafından reddedildi: Duru ve Eylül için Excel / Google Sheets daha uygun.
* **Yazarların `.tres` dosyalarını elle düzenlemesi.** İnceleyicilerin önerdiği ret (tasarım, hazırlık). Gerekçe: format, Godot bilmeyen yazarlar için kırılgan. Tablo ya da YAML dosyası ve bir dönüştürücü kullanılmalı.
* **Üç ayrı harness skill'i.** İnceleyicinin önerdiği azaltma (büyük resim).
  * Büyük resim incelemesi "ölçek kuralıyla asset import", "şablondan bölüm üret" ve "bölümü kontrol et" skill'lerini tek bir "bölümleri kontrol et" skill'inde birleştirmeyi öneriyor.
  * Diğer bakış açıları bir dönüştürme adımı tutuyor. Son şekil: iki adım, dönüştür ve kontrol et.

## Temel Kararlar ve Sonraki Adımlara Hazırlık

**Verilen kararlar (2026-12-08):**

1. **Gizli puan.** Puan oyunun içinde tutulur ve asla düşmez. Çocuk rakam görmez, yalnızca "... fark ettin" gibi yansıma cümleleri görür. Oyunda jüri/öğretmen ekranı yoktur.
2. **Kız / erkek karakter seçimi.** Oyun başında seçilir. Olay akışı aynıdır; karakter modeli ve mekânlardaki birkaç kişisel eşya değişir.
3. **Kesme kuralı kabul edildi.** 3. haftanın sonunda Bölüm 2 tamamen oynanabilir değilse kapsam 3 tam bölüm ve 2 kısa bölüme iner.
4. **Fuar sürümü yalnızca PC.** Mobil şart değil ve fuar sonrasına ertelendi (Android cihaz yok; iOS için Mac gerekir). Kontroller dokunmatik uyumlu kalır.
5. **İçerik inceleyicisi var.** Okulun rehber öğretmeni bölümleri onaylar ve "kiminle konuşabilirsin" ekranındaki bilgileri doğrular.
6. **Yazım şablonu Excel / Google Sheets.** Açılır listeli, iyi tasarlanmış bir şablon dosyası hazırlanacak.

7. **POC şablonu kabul edildi (2026-12-20).** `scenes/chapters/chapter_1_ablonu_poc.md` şimdilik doğru kabul edildi ve yapı buna göre kuruldu. POC kapsamında bu şablon aşağıdaki brief kararlarının yerine geçer; POC sonrası yeniden değerlendirilecek:
   * Görünür stat barları (stres, özsaygı, empati), eksiye giden etkiler ve pasif / agresif / atılgan seçenek türleri (Karar 1 "gizli puan" ile çelişir).
   * Metin bölüm JSON'unun içinde; `strings.csv` henüz yok.
   * Adım sözlüğü yerine sabit akış: diyaloglar → tek karar → sonuç → farkındalık notu.
   * Olaylar çoğunlukla okul ve ev çevresinde geçer.

8. **Platform: web, 2D (2026-12-20).** Oyun HTML/JS olarak tarayıcıda çalışır; Godot yerine `web/` ana yoldur. Önce Three.js ile 3D denendi, sonra 2D görsel roman tarzına geçildi (arka plan resmi + karakter çizimleri; 3D denemesi `archive/3d/`). Gerekçe: iPad/iPhone'da link ile açılır, Mac/Xcode gerekmez (Karar 4'teki mobil engeli kalkar). Karar etkileşimleri ekranda soru paneli. Sesler: Kenney (CC0) + Wikimedia Commons (kamu malı). `data/` (bölüm, katalog, stat, set JSON'ları) iki sürüm için ortak kaynak. Reddedilen alternatif: Godot web export (daha büyük indirme, arayüz Godot içinde).

**Hâlâ onaylanacak kararlar:**

1. **Genel, veriyle çalışan bölüm oynatıcı.** Kapalı bir adım listesi kullanılır. Bölüme özel koda yalnızca bölüm başına bir `special_beat` ile izin verilir. (Bu yazarın eğilimiyle örtüşüyor ve konuya değinen her bakış açısı katılıyor.)
2. **Karakter ailesi.** Kenney, Quaternius ve KayKit'i karşılaştıran bir günlük, süresi sınırlı bir testle karar verilir. Import, bekleme, yürüme, oturma, konuşma jesti, ölçek ve aynı iskeleti paylaşan kız ve erkek modeli olup olmadığı kontrol edilir. Tüm karakterler için tek bir aile seçilir.
3. **Hedef PC donanımı** (jüri demosunun çalışacağı bilgisayar) ve bir kare hızı hedefi, örneğin 30 fps.

**Önerilen 8 haftalık plan:**

* **1. hafta:**
  * Şemaları dondur (bölüm, katalog, işaretler, puan boyutları, kayıt, çeviri CSV'si).
  * Karakter testini yap (kız ve erkek modeliyle) ve ölçek sarmalayıcılarını yaz.
  * Değişmiş `.import` dosyalarını commit'le ki headless import repoyu kirletmesin.
  * Boş menüyü Windows derlemesi olarak çıkar.
  * `story_hud.gd:32` satırındaki `to_upper` çağrısını düzelt.
  * Excel şablonunu ve dönüştürücüyü hazırla; yazarlara şablon paketini ver.
* **2. hafta:**
  * Genel oynatıcıyı yaz: konuşma, karar, işaretler, puan, özet.
  * Headless kontrol aracını ve otomatik oynatma testini ekle.
  * Bölüm 1'i oynatıcı üzerinde yeniden kur.
  * Açılış → Ana Menü → Bölüm Oynatıcı akışını ekle.
* **3. hafta:**
  * Kaydet/yükle, Devam Et, bölüm listesi, karakter seçimi, duraklatma, ses ve kalite ön ayarını ekle.
  * **Kesme kuralı:** 3. haftanın sonunda Bölüm 2 tamamen oynanabilir değilse, kapsamı 3 tam bölüm ve 2 kısa bölüme indir.
* **4-6. haftalar:**
  * Bölüm 2-5, yaklaşık haftada bir; rehber öğretmen incelemesi paralel yürür.
* **7. hafta:**
  * Bulmacalar (2-3 hazır tür), cila, jüri bilgisayarında test ve çocuklarla oyun testleri (farkındalık etkisi için kısa ön/son anketle).
* **8. hafta:**
  * Dondurma. Yalnızca hata düzeltme. Jüri demo derlemesini ve yedek bir videoyu hazırla.
  * README'deki bölüm iş akışını güncelle.

**Açık sorular:**

* Dialogue Manager Godot 4.7 ile çalışıyor mu ve özel bir adım listesinden daha basit mi?
* Bölüm listesinden seçilen bir bölüm, sonraki ilerlemeyi silmeden yeniden oynanabilir mi? Oyuncu listeden başladığında hangi işaretler taşınır?
* Özet metin bantları ve eşikleri neler? Bunları öğrenciler yazar, rehber öğretmen inceler.
* Kız ve erkek karakterin varsayılan isimleri ne olacak? Oyuncu ismi kendisi değiştirebilecek mi?
* Jüriye farkındalık etkisi nasıl gösterilecek? (Oyun testi anketi önerisi.)
