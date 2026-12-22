// Tra từ theo chữ Hán, pinyin (có/không dấu, hoặc số thanh: ni3hao3) và nghĩa. File thuần để test được.
import { cleanText } from "@/lib/compare";
import { findWords } from "@/lib/mock";
import { numericToMarked, stripTone } from "@/lib/pinyin";

export type SearchWord = { id: number; hanzi: string; pinyin: string; meaning: string };

const lower = (s: string) => s.normalize("NFC").toLowerCase().trim();
/** Bỏ dấu tiếng Việt: "yêu" -> "yeu", "đọc" -> "doc". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
const words = (s: string) => ` ${s.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Id các từ khớp, khớp sát nhất trước. */
export function searchWords(all: SearchWord[], query: string): number[] {
  const q = lower(query);
  if (!q) return [];

  if (/\p{Script=Han}/u.test(q)) {
    const han = cleanText(q);
    const rank = (w: SearchWord) => (w.hanzi === han ? 0 : w.hanzi.startsWith(han) ? 1 : w.hanzi.includes(han) ? 2 : -1);
    const hits = ranked(all, rank);
    if (hits.length) return hits;
    // Dán cả câu: tách ra các từ có trong kho, theo thứ tự trong câu.
    const byHanzi = new Map(all.map((w) => [w.hanzi, w.id]));
    return findWords(han, new Set(byHanzi.keys())).map((h) => byHanzi.get(h)!);
  }

  const py = cleanText(q.replace(/v/g, "ü").replace(/[a-zü]+[1-5]/g, numericToMarked));
  // Gõ có dấu thì phải khớp đúng dấu; gõ không dấu thì bỏ qua dấu.
  const toned = stripTone(py) !== py;
  const accented = fold(q) !== q;
  const phrase = words(q);
  const rank = (w: SearchWord) => {
    const p = toned ? cleanText(w.pinyin) : stripTone(cleanText(w.pinyin));
    if (py && p === py) return 0;
    const m = lower(w.meaning);
    const senses = accented ? m : fold(m);
    if (phrase.trim() && senses.split(/[,;/()]/).some((s) => words(s) === phrase)) return 1;
    if (phrase.trim() && words(senses).includes(phrase)) return 2;
    return py && p.startsWith(py) ? 3 : -1;
  };
  return ranked(all, rank);
}

function ranked(all: SearchWord[], rank: (w: SearchWord) => number): number[] {
  return all
    .map((w) => ({ id: w.id, r: rank(w) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.id);
}
