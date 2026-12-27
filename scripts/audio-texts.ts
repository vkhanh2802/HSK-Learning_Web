// Mọi câu chữ mà web có nút đọc, lấy từ data/. Thêm nội dung mới thì chạy lại scripts/make-audio.ts.
import { readdirSync, readFileSync } from "node:fs";
import { toneOf } from "../src/lib/pinyin";
import { SANDHI } from "../src/lib/sandhi";
import { getSyllables } from "../src/lib/syllables";
import { voiceFile, type Speaker } from "../src/lib/voice";

/** pinyin: chỉ có với chữ đứng một mình, để chữ đa âm (长, 得…) đọc đúng âm web đang dạy. */
export type AudioText = { text: string; speaker: Speaker; pinyin?: string };

type Line = { hanzi: string; speaker?: Speaker };
const read = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const readAll = <T>(dir: string, suffix = ".json") =>
  readdirSync(dir)
    .filter((f) => f.endsWith(suffix))
    .sort()
    .map((f) => read<T>(`${dir}/${f}`));

/** Tên file -> câu cần đọc. */
export function audioTexts(): Map<string, AudioText> {
  const out = new Map<string, AudioText>();
  const add = (text: string, pinyin?: string, speaker: Speaker = "nữ") => {
    const id = voiceFile(text, speaker);
    const same = out.get(id);
    if (same && same.text !== text) throw new Error(`Trùng tên file giọng đọc: ${text} / ${same.text}`);
    if (!same) out.set(id, { text, speaker, pinyin: [...text].length === 1 ? pinyin : undefined });
  };

  const words = readAll<Record<string, { pinyin: string; example: Line }>>("data/vocab").flatMap((v) => Object.entries(v));
  for (const [hanzi, w] of words) {
    add(hanzi, w.pinyin.trim());
    add(w.example.hanzi);
  }
  for (const s of getSyllables()) for (const t of Object.values(s.tones)) add(t.char, t.marked);
  // Trang tập viết: từng chữ trong từ, đọc theo từ đầu tiên có chữ đó như prisma/seed.ts.
  // Thanh nhẹ chỉ có khi nằm trong từ, nên chữ đó đứng một mình thì để Azure tự đọc (đủ thanh).
  for (const [hanzi, w] of words)
    [...hanzi].forEach((c, i) => {
      const p = w.pinyin.trim().split(/\s+/)[i].toLowerCase();
      add(c, toneOf(p) === 5 ? undefined : p);
    });

  for (const rule of SANDHI) for (const e of rule.examples) add(e.hanzi);
  for (const g of readAll<{ examples: Line[] }[]>("data/grammar").flat()) for (const e of g.examples) add(e.hanzi);
  for (const p of readAll<{ text: string; gloss?: Record<string, { p: string }> }[]>("data/passages").flat()) {
    for (const line of p.text.split("\n")) if (line.trim()) add(line.replace(/\s+/g, ""));
    for (const [t, g] of Object.entries(p.gloss ?? {})) add(t, g.p);
  }
  for (const x of readAll<{ audio?: Line[] }[]>("data/exercises", "-listening.json").flat())
    for (const l of x.audio ?? []) add(l.hanzi, undefined, l.speaker);
  for (const x of readAll<{ audio?: Line[]; answer: Line }[]>("data/exercises", "-speaking.json").flat())
    for (const l of [...(x.audio ?? []), x.answer]) add(l.hanzi);
  return out;
}
