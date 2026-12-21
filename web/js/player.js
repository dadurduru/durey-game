// Genel bölüm oynatıcı: diyalog -> karar sorusu -> sonuç -> farkındalık notu -> bölüm sonu.
// Bölüme özel kod yok: bölümler yönetim panelinden (Supabase) gelir; yerelde data/chapters/<id>.json yedektir.
import { validate, applyImpact, NARRATOR } from "./chapter_db.js";
import { loadCatalog, listChapters, loadChapter } from "./data.js";
import { Stage2D } from "./stage2d.js";
import { Sound } from "./audio.js";

const $ = (id) => document.getElementById(id);

export class ChapterPlayer {
  constructor(opts) {
    this.opts = opts; // { chapterId, charsPerSecond, step, pick }
    this.state = "loading";
    this.nodeIndex = -1;
    this.stats = {};
    this.flags = {};
    this.chosen = null;
    this.typing = null;
    this.speaker = null;
  }

  async start() {
    try {
      const list = await listChapters();
      this.source = list.source;
      this.index = { chapters: list.chapters.map((c) => c.id) };
      this.chapterId = this.opts.chapterId || this.index.chapters[0];
      if (!this.chapterId) throw new Error("Yayında bölüm yok.");
      const [cat, chapter] = await Promise.all([loadCatalog(this.source === "supabase" ? this.chapterId : null), loadChapter(this.chapterId, this.source)]);
      this.catalog = cat.catalog;
      this.statsDef = cat.statsDef;
      this.chapter = chapter;
      document.body.dataset.source = this.source;
    } catch (e) {
      return this._showErrors([e.message]);
    }
    const v = validate(this.chapter, {
      catalog: this.catalog,
      stats: this.statsDef,
      chapterIds: new Set(this.index.chapters),
      fileId: this.chapterId,
    });
    v.warnings.forEach((w) => console.warn(w));
    if (v.errors.length) return this._showErrors(v.errors);

    this.sound = new Sound(this.catalog);
    this._bindMute();
    this.stage = new Stage2D($("stage"));
    this.stage.onFrame = () => this._placeNameTag();
    const setup = this.chapter.scene_setup;
    const bg = this.catalog.backgrounds[setup.background_asset];
    try {
      await this.stage.setBackground(bg);
      this.names = {};
      await Promise.all(
        setup.characters.map((c) => {
          this.names[c.id] = c.name;
          return this.stage.spawnActor(c.id, this.catalog.characters[c.id], c.position);
        })
      );
    } catch (e) {
      return this._showErrors([`Sahne kurulamadı: ${e.message}`]);
    }
    this.sound.playAmbient(setup.ambient_audio);
    if (bg.intro_sfx) this.sound.play(bg.intro_sfx);
    // Önceki bölümden bu bölüme gelindiyse statlar ve hafıza taşınır; yoksa bölümün başlangıç değerleri.
    const prev = this._loadProgress();
    if (prev && prev.flags?.[`${prev.chapter_id}.next`] === this.chapterId) {
      this.stats = applyImpact(prev.stats, {}, this.statsDef);
      this.flags = prev.flags;
    } else {
      this.stats = applyImpact(setup.initial_stats || {}, {}, this.statsDef);
    }
    this._buildStatBars();
    this._showTitle(this.chapter.title);
    $("loading").hidden = true;
    this._bindInput();
    this.advance();
    this._autoStep();
  }

  // ------------------------------------------------------------ akış

  advance() {
    if (this.typing) return this._finishTyping();
    if (this.state === "dialogue" || this.state === "outcome") this.sound?.play("advance");
    if (this.state === "loading" || this.state === "dialogue") {
      this.nodeIndex++;
      const nodes = this.chapter.dialogue_nodes;
      if (this.nodeIndex < nodes.length) this._showDialogue(nodes[this.nodeIndex]);
      else this._showChoice();
    } else if (this.state === "outcome") {
      this._showFeedback();
    }
  }

  choose(i) {
    if (this.state !== "choice") return;
    const o = this.chapter.decision_node.choices[i];
    if (!o) return;
    this.chosen = o;
    this.sound.play(o.sfx || "choice_select");
    const before = this.stats;
    this.stats = applyImpact(before, o.stats_impact, this.statsDef);
    this.flags[`${this.chapterId}.choice`] = o.id;
    this.flags[`${this.chapterId}.next`] = o.next_node;
    this._saveProgress();
    this._updateStatBars();
    setTimeout(() => this.sound.play(this._statMood(before, this.stats) >= 0 ? "stat_up" : "stat_down"), 350);
    $("feedback-deltas").textContent = this._formatDeltas(before, this.stats);
    $("choice").hidden = true;
    this._setSpeaker("player");
    this._setDialog("", o.outcome_narrative, false);
    this._setState("outcome");
  }

  finish() {
    if (this.state !== "feedback") return;
    const next = this.chosen.next_node;
    const hasNext = this.index.chapters.includes(next);
    $("feedback").hidden = true;
    $("end-text").textContent = hasNext
      ? "Bu bölüm bitti. Ödül olarak bir mini oyun oynayabilirsin!"
      : `Bu bölüm burada bitiyor.

Sonraki dal: ${next}
(Bu dal henüz yazılmadı.)

Ödül olarak bir mini oyun oynayabilirsin!`;
    $("end-next").hidden = !hasNext;
    $("end").hidden = false;
    this.sound.play("chapter_end");
    this._setState("end");
  }

  nextChapter() {
    const next = this.chosen?.next_node;
    if (next && this.index.chapters.includes(next)) location.search = `?chapter=${encodeURIComponent(next)}`;
  }

  /** Bölüm sonu ödülü: mini oyunlar (ayrı modüller, ilk açılışta yüklenir). kind: "plane" | "runner" */
  async openReward(kind = "plane") {
    const Game = kind === "runner" ? (await import("./runner.js")).RunnerGame : (await import("./minigame.js")).PaperPlaneGame;
    this._prevState = this.state;
    this._setState("reward");
    this.reward = new Game({
      sound: this.sound,
      selfEsteem: this.stats.self_esteem ?? 0,
      onClose: () => {
        this.reward = null;
        this._setState(this._prevState);
      },
    });
    this.reward.open();
    return this.reward;
  }

  restart() {
    location.search = `?chapter=${encodeURIComponent(this.chapterId)}`;
  }

  _setState(s) {
    this.state = s;
    document.body.dataset.state = s;
  }

  _showDialogue(n) {
    const isNarrator = n.speaker === NARRATOR;
    this._setSpeaker(isNarrator ? null : n.speaker);
    if (!isNarrator) {
      this.stage.playEmotion(n.speaker, n.emotion || "neutral");
    }
    if (n.sfx) this.sound.play(n.sfx);
    this._setDialog(isNarrator ? "" : this.names[n.speaker] || n.speaker, n.text, isNarrator);
    this._setState("dialogue");
  }

  _showChoice() {
    $("dialog").hidden = true;
    this._setSpeaker("player");
    $("choice-prompt").textContent = this.chapter.decision_node.prompt;
    const box = $("choice-list");
    box.replaceChildren();
    this.chapter.decision_node.choices.forEach((o, i) => {
      const b = document.createElement("button");
      b.className = "btn choice-btn";
      b.textContent = o.label;
      b.addEventListener("pointerenter", () => this.sound.play("choice_hover"));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.choose(i);
      });
      box.appendChild(b);
    });
    $("choice").hidden = false;
    this.sound.play("choice_open");
    this._setState("choice");
  }

  _showFeedback() {
    $("dialog").hidden = true;
    $("feedback-text").textContent = this.chosen.feedback_note;
    $("feedback").hidden = false;
    this.sound.play("feedback_open");
    this._setState("feedback");
  }

  // ------------------------------------------------------------ giriş

  _bindInput() {
    const onAdvance = (e) => {
      if (this.state !== "dialogue" && this.state !== "outcome") return;
      if (e.target.closest && e.target.closest("button")) return;
      this.advance();
    };
    $("ui").addEventListener("pointerup", onAdvance);
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (this.state === "dialogue" || this.state === "outcome") this.advance();
      }
      if (this.state === "choice" && /^Digit[1-4]$/.test(e.code)) this.choose(Number(e.code.slice(5)) - 1);
    });
    $("feedback-next").addEventListener("click", () => this.finish());
    $("end-again").addEventListener("click", () => this.restart());
    $("end-next").addEventListener("click", () => this.nextChapter());
    for (const [id, kind] of [["end-reward", "plane"], ["end-runner", "runner"]])
      $(id).addEventListener("click", (e) => {
        e.currentTarget.blur(); // Boşluk tuşu butonu tekrar tetiklemesin
        this.openReward(kind);
      });
  }

  /** Test/ekran görüntüsü için: ?step=N|choice|feedback|end|reward&pick=i&game=plane|runner */
  _autoStep() {
    const { step, pick } = this.opts;
    if (step == null) return;
    const toChoice = () => {
      while (this.state === "dialogue") this.advance();
    };
    if (/^\d+$/.test(step)) for (let i = 0; i < Number(step); i++) this.advance();
    else {
      toChoice();
      if (step === "feedback" || step === "end" || step === "reward") {
        this.choose(pick);
        this.advance();
        if (step !== "feedback") this.finish();
        if (step === "reward") this.openReward(this.opts.game);
      }
    }
  }

  // ------------------------------------------------------------ arayüz

  _setDialog(speaker, text, narrator) {
    $("speaker").textContent = speaker;
    $("speaker").hidden = !speaker;
    const t = $("text");
    t.classList.toggle("narrator", !!narrator);
    $("dialog").hidden = false;
    const cps = this.opts.charsPerSecond;
    if (!cps) {
      t.textContent = text;
      return;
    }
    t.textContent = "";
    let i = 0;
    const timer = setInterval(() => {
      i++;
      t.textContent = text.slice(0, i);
      if (i >= text.length) this._finishTyping();
    }, 1000 / cps);
    this.typing = { timer, text };
  }

  _finishTyping() {
    if (!this.typing) return;
    clearInterval(this.typing.timer);
    $("text").textContent = this.typing.text;
    this.typing = null;
  }

  _setSpeaker(id) {
    this.speaker = id;
    this.stage?.setSpeaker(id);
    const tag = $("nametag");
    tag.hidden = !id;
    if (id) tag.textContent = this.names[id] || id;
  }

  _placeNameTag() {
    if (!this.speaker) return;
    const p = this.stage.headScreenPos(this.speaker);
    const tag = $("nametag");
    if (!p) return (tag.hidden = true);
    tag.hidden = false;
    tag.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }

  _buildStatBars() {
    const box = $("stats");
    box.replaceChildren();
    for (const [k, d] of Object.entries(this.statsDef.stats)) {
      const row = document.createElement("div");
      row.className = "stat";
      row.innerHTML = `<div class="stat-head"><span></span><b></b></div><div class="bar"><i></i></div>`;
      row.querySelector("span").textContent = d.label;
      row.querySelector("i").classList.add(d.higher_is_better ? "good" : "bad");
      row.dataset.stat = k;
      box.appendChild(row);
    }
    box.hidden = false;
    this._updateStatBars();
  }

  _updateStatBars() {
    for (const row of $("stats").children) {
      const k = row.dataset.stat;
      const d = this.statsDef.stats[k];
      const v = this.stats[k] ?? 0;
      row.querySelector("b").textContent = Math.round(v);
      row.querySelector("i").style.width = `${((v - d.min) / (d.max - d.min)) * 100}%`;
    }
  }

  _formatDeltas(before, after) {
    return Object.entries(this.statsDef.stats)
      .map(([k, d]) => [d.label, Math.round((after[k] ?? 0) - (before[k] ?? 0))])
      .filter(([, x]) => x !== 0)
      .map(([l, x]) => `${l} ${x > 0 ? "+" : ""}${x}`)
      .join("  ·  ");
  }

  _showTitle(text) {
    const t = $("title");
    t.textContent = text;
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
  }


  /** Stat değişiminin genel yönü: iyi yöndeki değişimler +, kötü yöndekiler - (higher_is_better'a göre). */
  _statMood(before, after) {
    let m = 0;
    for (const [k, d] of Object.entries(this.statsDef.stats)) {
      const delta = (after[k] ?? 0) - (before[k] ?? 0);
      m += d.higher_is_better ? delta : -delta;
    }
    return m;
  }

  _bindMute() {
    const b = $("mute");
    const paint = () => {
      b.textContent = this.sound.muted ? "🔇" : "🔊";
      b.setAttribute("aria-label", this.sound.muted ? "Sesi aç" : "Sesi kapat");
    };
    paint();
    b.hidden = false;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      this.sound.setMuted(!this.sound.muted);
      paint();
    });
  }

  _loadProgress() {
    try {
      const s = JSON.parse(localStorage.getItem("durey.save") || "null");
      return s && s.save_version === 1 ? s : null;
    } catch {
      return null;
    }
  }

  _saveProgress() {
    try {
      localStorage.setItem("durey.save", JSON.stringify({ save_version: 1, chapter_id: this.chapterId, stats: this.stats, flags: this.flags }));
    } catch {
      /* kayıt yapılamıyorsa oyun yine çalışır */
    }
  }

  _showErrors(errors) {
    this._setState("error");
    $("loading").hidden = true;
    $("error-text").textContent = `Bölüm açılamadı (${this.chapterId || "?"}):\n\n• ` + errors.join("\n• ");
    $("error").hidden = false;
    errors.forEach((e) => console.error(e));
  }
}
