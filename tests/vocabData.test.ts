import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Entry = { pinyin: string; vi: string; en?: string; extra?: boolean; example: { hanzi: string; pinyin: string; vi: string } };
const read = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const official = read<{ level: number; hanzi: string }[]>("data/raw/hsk30.json");
const vocab = new Map(
  [1, 2, 3, 4].flatMap((l) => Object.entries(read<Record<string, Entry>>(`data/vocab/hsk${l}.json`)).map(([w, e]) => [w, { ...e, level: l }] as const)),
);

describe("từ vựng HSK 3.0", () => {
  it("đề cương có 300 / 200 / 500 / 1000 mục mới ở cấp 1–4", () => {
    expect([1, 2, 3, 4].map((l) => official.filter((w) => w.level === l).length)).toEqual([300, 200, 500, 1000]);
  });

  it("mọi từ trong đề cương có trong từ vựng, đúng cấp thấp nhất của nó", () => {
    const first = new Map<string, number>();
    for (const w of official) if (!first.has(w.hanzi)) first.set(w.hanzi, w.level);
    expect([...first].filter(([w, l]) => vocab.get(w)?.level !== l)).toEqual([]);
    expect([...vocab].filter(([w, e]) => !first.has(w) && !e.extra).map(([w]) => w)).toEqual([]);
  });

  it("mục nào cũng có nghĩa và câu ví dụ, pinyin đủ âm tiết", () => {
    const bad = [...vocab].filter(
      ([w, e]) => !e.vi || !e.example.vi || !e.example.hanzi || e.example.pinyin.includes("?" + "?") || e.pinyin.split(" ").length !== [...w].length,
    );
    expect(bad.map(([w]) => w)).toEqual([]);
  });
});
