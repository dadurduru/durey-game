// Giriş noktası. URL parametreleri:
//   ?chapter=CH01_GRUP_ODEVI   hangi bölüm (yoksa listedeki ilk bölüm)
//   &fast=1                    yazı makinesi efekti kapalı
//   &step=N|choice|feedback|end|reward&pick=0&game=plane|runner   test/ekran görüntüsü için otomatik ilerletme
import { ChapterPlayer } from "./player.js";

const q = new URLSearchParams(location.search);
const player = new ChapterPlayer({
  chapterId: q.get("chapter") || "",
  charsPerSecond: q.get("fast") ? 0 : 45,
  step: q.get("step"),
  pick: Number(q.get("pick") || 0),
  game: q.get("game") || "plane",
});
window.durey = player; // konsoldan deneme için
player.start();
