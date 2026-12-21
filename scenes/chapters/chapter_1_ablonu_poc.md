# Bölüm 1 Şablonu: Kırık Zincir (Grup Ödevi)

**Bölüm Kodu:** `CH01_GRUP_ODEVI`

**Hedef Kitle:** 5. - 8. Sınıf (10-14 yaş)

**Ana Tema:** Pasif-agresif dışlama, görevi sabote etme ve sosyal manipülasyon (Akran Zorbalığı / Mobbing)

**Hedef Beceri:** Sınır Çizme ve Atılgan (Assertive) İletişim

**Temel Mekanik:**

* **Empati/İlişki Barı (`ally_trust`):** Karakterler arası güven ve destek.

* **Özsaygı Barı (`self_esteem`):** Oyuncunun kendi psikolojik dayanıklılığı.

* **Stres Barı (`stress`):** Oyuncunun üzerindeki duygusal yük.

## 1. Sahne Kurulumu (Context & Setup)

* **Mekan:** 7/B Sınıfı - Öğle Arası / Grup Ödevi Toplantısı.

* **Atmosfer / Görsel & Ses:** Sınıfın arka sıraları, sıraların birleştirilmiş hali. Arka plan: `bg_classroom_afternoon`. Ortam sesi: `stat_down`.

* **Karakterler** (konumlar ekranda soldan sağa):

  * **Selin (`selin` - Seyirci / Bystander, En sol):** Durumu fark eden ama çekinen sınıf arkadaşı.

  * **Özlem (`peer_girl` - Öğretmen, Orta sol):** Özlem Öğretmen İngilizceci

  * **Oyuncu (`player` - Oyuncu, Orta):** Gruba yeni katılmış ya da sessiz karakter.

  * **Kerem (`kerem` - Zorba / Manipülatör, Orta sağ):** Grubun "lideri" gibi davranan, işi başkalarına yıkıp suçu onlara atan kişi.

  * **Efe (`efe` - Destekçi / Yardakçı, En sağ):** Kerem'i onaylayarak gülen ve baskıyı artıran kişi.

## 2. Hikaye Akışı ve Çatışma (Story Beat)

> **Anlatıcı:** Fen Bilgisi projesi için 4 kişilik bir gruba ayrıldınız. Sunuma 3 gün kaldı. Toplantıya zamanında geldin ama Kerem ve Efe çoktan konuşmaya başlamış.
>
> **Kerem:** *"Aaa, sonunda geldin! Biz zaten bütün havalı kısımları, maketi ve sunumu paylaştık. Sana da en kolay iş kaldı: Tüm kaynakçayı yazmak ve slaytların arka planını düzeltmek. Yarın sabaha hazır olsun, yoksa öğretmenle konuşup seni gruptan çıkarırız."*
>
> **Efe:** *(Gülerek)* *"Zaten sunumda konuşacak kadar iyi anlatamıyordun, böylesi hepimiz için daha iyi oldu."*
>
> *Selin gözlerini defterine kaçırıp sessiz kalır.*

## 3. Karar Düğümü (Decision Node & Aksiyon Listesi)

| Seçenek ID | Oyuncu Aksiyonu (Seçim) | İletişim Türü | Kısa Vadeli Etki | Uzun Vadeli / Mekanik Etki | Sonraki Düğüm | 
| :--- | :--- | :--- | :--- | :--- | :--- | 
| **OPT_A** | *"Tamam, ben hallederim..."* deyip susmak. | **Pasif** (Boyun Eğici) | Anlık tartışma biter, Efe ve Kerem memnun olur. | `stress +25`, `self_esteem -20`, `ally_trust -5`. 2. Bölümde Kerem daha fazla iş yükler. | `CH02_OVERLOAD` | 
| **OPT_B** | *"Asıl sen hiçbir şey yapmıyorsun, tembel!"* diye bağırmak. | **Agresif** (Tepkisel) | Sınıfta gerginlik çıkar, Kerem mağdur rolüne bürünür. | `stress +15`, `self_esteem -5`, `ally_trust -15`. Öğretmen geldiğinde iki taraf da ceza alır. | `CH02_TEACHER_SCOLD` | 
| **OPT_C** | *"İş dağılımını adil bulmuyorum. Maket ve sunumda da sorumluluk almak istiyorum, gelin yeniden planlayalım."* demek. | **Atılgan** (Sınır Çizen) | Kerem şaşırır, Efe sessizleşir. Selin cesaretlenip destek verir. | `stress -10`, `self_esteem +20`, `ally_trust +25`. "Grup İçi Adalet" kilidi açılır. | `CH02_TEAM_REBUILD` | 

## 4. Geri Bildirim ve Farkındalık (Feedback Loop)

* **OPT_A (Pasif) Seçilirse:**

  *"Gözlerin doldu ama belli etmedin. Gece 1'e kadar uğraştın. Ertesi gün Kerem slaytı beğenmediğini söyleyip yeniden yapmanı istedi."*

  > **Farkındalık Notu:** Sınır koymamak, zorbalığın devam etmesine ve artmasına zemin hazırlar.

* **OPT_B (Agresif) Seçilirse:**

  *"Kerem 'Gördünüz mü, nasıl bağırıyor? Ben sadece işleri kolaylaştırmaya çalıştım' dedi. Bir anda haksız duruma düştün."*

  > **Farkındalık Notu:** Agresif tepkiler, manipülatörün mağdur rolüne bürünmesi için eline koz verir.

* **OPT_C (Atılgan) Seçilirse:**

  *"Selin başını kaldırıp 'Aslında ben de kaynakçada yardım edebilirim, hepimiz bir şeyler anlatalım' dedi. Kerem tek başına itiraz edemedi."*

  > **Farkındalık Notu:** Sakin ama net sınırlar çizmek, sessiz kalanları (seyircileri) harekete geçirir.

## 5. Harness / Üretim Bandı Veri Şablonu (Tam JSON Schema)

> Bu JSON, Supabase'teki güncel bölümün dışa aktarımıdır (`chapter_json('CH01_GRUP_ODEVI')`, 2026-12-21). Asıl kaynak veritabanıdır; düzenleme yönetim panelinden yapılır.

```json
{
  "notes": "Yerel dosyadan aktarıldı. Rehber öğretmen onayı henüz girilmedi.",
  "title": "Kırık Zincir: Grup Ödevi",
  "review": {
    "reviewed_at": null,
    "reviewed_by": ""
  },
  "status": "published",
  "metadata": {
    "theme": "passive_aggressive_exclusion",
    "target_skill": "Sınır Çizme ve Atılgan İletişim",
    "target_audience": "middle_school_5_8"
  },
  "chapter_id": "CH01_GRUP_ODEVI",
  "sort_order": 1,
  "scene_setup": {
    "location": "7/B Sınıfı - Öğle Arası / Grup Ödevi Toplantısı",
    "characters": [
      {
        "id": "player",
        "name": "Sen",
        "role": "protagonist",
        "position": "center",
        "description": ""
      },
      {
        "id": "kerem",
        "name": "Kerem",
        "role": "bully_manipulator",
        "position": "center_right",
        "description": ""
      },
      {
        "id": "efe",
        "name": "Efe",
        "role": "bully_supporter",
        "position": "far_right",
        "description": ""
      },
      {
        "id": "selin",
        "name": "Selin",
        "role": "bystander",
        "position": "far_left",
        "description": ""
      },
      {
        "id": "peer_girl",
        "name": "Özlem",
        "role": "teacher",
        "position": "center_left",
        "description": "Özlem Öğretmen İngilizceci"
      }
    ],
    "ambient_audio": "stat_down",
    "initial_stats": {
      "stress": 20,
      "ally_trust": 30,
      "self_esteem": 50
    },
    "background_asset": "bg_classroom_afternoon"
  },
  "decision_node": {
    "prompt": "Bu durumda nasıl bir tepki verirsin?",
    "choices": [
      {
        "id": "OPT_A",
        "sfx": "",
        "type": "passive",
        "label": "Tamam, ben hallederim... (Sessiz kalıp kabul et)",
        "unlocks": "",
        "next_node": "CH02_OVERLOAD",
        "stats_impact": {
          "stress": 25,
          "ally_trust": -5,
          "self_esteem": -20
        },
        "feedback_note": "Sınır koymamak, zorbalığın devam etmesine ve artmasına zemin hazırlar.",
        "long_term_effect": "",
        "outcome_narrative": "Gözlerin doldu ama belli etmedin. Gece 1'e kadar uğraştın. Ertesi gün Kerem slaytı beğenmediğini söyleyip yeniden yapmanı istedi.",
        "short_term_effect": ""
      },
      {
        "id": "OPT_B",
        "sfx": "",
        "type": "aggressive",
        "label": "Asıl sen hiçbir şey yapmıyorsun, tembel! (Öfkeyle karşılık ver)",
        "unlocks": "",
        "next_node": "CH02_TEACHER_SCOLD",
        "stats_impact": {
          "stress": 15,
          "ally_trust": -15,
          "self_esteem": -5
        },
        "feedback_note": "Agresif tepkiler, manipülatörün mağdur rolüne bürünmesi için eline koz verir.",
        "long_term_effect": "",
        "outcome_narrative": "Kerem 'Gördünüz mü, nasıl bağırıyor? Ben sadece işleri kolaylaştırmaya çalıştım' dedi. Bir anda haksız duruma düştün.",
        "short_term_effect": ""
      },
      {
        "id": "OPT_C",
        "sfx": "",
        "type": "assertive",
        "label": "İş dağılımını adil bulmuyorum. Gelin yeniden planlayalım. (Sakin ve net şekilde itiraz et)",
        "unlocks": "",
        "next_node": "CH02_TEAM_REBUILD",
        "stats_impact": {
          "stress": -10,
          "ally_trust": 25,
          "self_esteem": 20
        },
        "feedback_note": "Sakin ama net sınırlar çizmek, sessiz kalanları (seyircileri) harekete geçirir.",
        "long_term_effect": "",
        "outcome_narrative": "Selin başını kaldırıp 'Aslında ben de kaynakçada yardım edebilirim, hepimiz bir şeyler anlatalım' dedi. Kerem tek başına itiraz edemedi.",
        "short_term_effect": ""
      }
    ]
  },
  "dialogue_nodes": [
    {
      "id": "N01",
      "sfx": "",
      "text": "Fen Bilgisi projesi için 4 kişilik bir gruba ayrıldınız. Sunuma 3 gün kaldı. Toplantıya zamanında geldin ama Kerem ve Efe çoktan konuşmaya başlamış.",
      "emotion": "neutral",
      "speaker": "narrator"
    },
    {
      "id": "N02",
      "sfx": "",
      "text": "Aaa, sonunda geldin! Biz zaten bütün havalı kısımları, maketi ve sunumu paylaştık. Sana da en kolay iş kaldı: Tüm kaynakçayı yazmak ve slaytların arka planını düzeltmek. Yarın sabaha hazır olsun, yoksa öğretmenle konuşup seni gruptan çıkarırız.",
      "emotion": "smug",
      "speaker": "kerem"
    },
    {
      "id": "N03",
      "sfx": "",
      "text": "Zaten sunumda konuşacak kadar iyi anlatamıyordun, böylesi hepimiz için daha iyi oldu.",
      "emotion": "laughing",
      "speaker": "efe"
    },
    {
      "id": "N04",
      "sfx": "",
      "text": "Selin gözlerini defterine kaçırıp sessiz kalır.",
      "emotion": "tense",
      "speaker": "narrator"
    }
  ],
  "schema_version": 1
}
```