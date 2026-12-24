// Thi thử HSK (Phase 11): cấu trúc đề, bốc câu, tính điểm. File thuần (không đụng DB) để test được.

export type Skill = "listening" | "reading" | "writing";
/** `types`: các dạng câu dùng cho phần này (Exercise.type, hoặc "grammar" = câu chọn từ, "passage" = câu hỏi bài đọc). */
export type PartSpec = { types: string[]; count: number };
export type SectionSpec = { skill: Skill; count: number; minutes: number; parts: PartSpec[] };

const part = (count: number, ...types: string[]): PartSpec => ({ types, count });

/**
 * Cấu trúc đề HSK 3.0 (chinesetest.cn/HSK/1 … /4): số câu, thời gian từng phần và điểm đỗ.
 * `parts` theo dạng câu của đề mẫu. Khác đề thật: nối cặp A–F đổi thành chọn 1 trong 3–4 phương án,
 * và phần Nói cấp 3–4 luyện riêng ở /speaking.
 */
export const BLUEPRINT: Record<number, { sections: SectionSpec[]; pass: number; maxPlays: number }> = {
  1: {
    sections: [
      { skill: "listening", count: 20, minutes: 12, parts: [part(10, "picture_mcq"), part(10, "mcq")] },
      { skill: "reading", count: 20, minutes: 20, parts: [part(5, "choice"), part(5, "grammar"), part(10, "passage")] },
    ],
    pass: 120,
    maxPlays: 2,
  },
  2: {
    sections: [
      { skill: "listening", count: 25, minutes: 17, parts: [part(15, "picture_mcq"), part(10, "mcq")] },
      { skill: "reading", count: 25, minutes: 25, parts: [part(5, "grammar"), part(10, "choice"), part(10, "passage")] },
      { skill: "writing", count: 10, minutes: 10, parts: [part(5, "component"), part(5, "fill")] },
    ],
    pass: 180,
    maxPlays: 2,
  },
  3: {
    sections: [
      { skill: "listening", count: 30, minutes: 23, parts: [part(10, "picture_mcq"), part(20, "mcq")] },
      { skill: "reading", count: 30, minutes: 30, parts: [part(10, "choice"), part(10, "grammar"), part(10, "passage")] },
      { skill: "writing", count: 10, minutes: 20, parts: [part(5, "fill"), part(5, "compose")] },
    ],
    pass: 180,
    maxPlays: 1,
  },
  4: {
    sections: [
      { skill: "listening", count: 32, minutes: 20, parts: [part(32, "mcq")] },
      { skill: "reading", count: 32, minutes: 30, parts: [part(10, "grammar"), part(15, "passage"), part(7, "choice")] },
      { skill: "writing", count: 6, minutes: 25, parts: [part(5, "compose"), part(1, "essay")] },
    ],
    pass: 180,
    maxPlays: 1,
  },
};

export type SpeakSpec = { task: "repeat" | "retell" | "picture" | "answer"; count: number; prep: number; seconds: number };

/** Đề thi Nói cấp 3–4 (thi riêng với bài viết): số câu, giây chuẩn bị và giây nói mỗi câu. */
export const SPEAK_BLUEPRINT: Record<number, SpeakSpec[]> = {
  3: [
    { task: "repeat", count: 8, prep: 0, seconds: 10 },
    { task: "picture", count: 5, prep: 0, seconds: 15 },
    { task: "answer", count: 2, prep: 180, seconds: 90 },
  ],
  4: [
    { task: "retell", count: 2, prep: 0, seconds: 40 },
    { task: "picture", count: 1, prep: 180, seconds: 120 },
    { task: "answer", count: 2, prep: 210, seconds: 120 },
  ],
};

export const SKILL_VI: Record<Skill, string> = { listening: "Nghe", reading: "Đọc", writing: "Viết" };
export const SKILL_EN: Record<Skill, string> = { listening: "Listening", reading: "Reading", writing: "Writing" };

/**
 * Một câu trong kho. `ref` định danh câu: "ex:<exerciseId>", "pq:<passageId>:<câu>", "gr:<pointId>:<bài>".
 * `group`: câu hỏi cùng một bài đọc phải đi cùng nhau. `type`: dạng câu, xem PartSpec.
 */
export type PoolItem = { ref: string; level: number; type: string; group?: string };

export type Rng = () => number;

export function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ưu tiên: câu cùng cấp đề trước câu cấp dưới, câu chưa gặp gần đây trước câu đã gặp; cùng mức thì ngẫu nhiên. */
function prioritize<T extends { level: number; recent: boolean }>(xs: T[], level: number, rng: Rng): T[] {
  const rank = (x: T) => (x.recent ? 2 : 0) + (x.level === level ? 0 : 1);
  return shuffle(xs, rng).sort((a, b) => rank(a) - rank(b));
}

/**
 * Bốc `count` câu: câu có `group` (bài đọc) lấy nguyên cụm, đứng liền nhau; còn thiếu thì bù bằng câu lẻ.
 * Kho không đủ thì trả về ít hơn `count`.
 */
function pick(pool: PoolItem[], count: number, level: number, recent: Set<string>, rng: Rng): PoolItem[] {
  const singles = pool.filter((p) => !p.group);
  const groups = [...Map.groupBy(pool.filter((p) => p.group), (p) => p.group!).values()].map((items) => ({
    items,
    level: items[0].level,
    recent: items.some((i) => recent.has(i.ref)),
  }));

  const picked: PoolItem[] = [];
  for (const g of prioritize(groups, level, rng)) {
    if (picked.length + g.items.length <= count) picked.push(...g.items);
  }
  const rest = prioritize(
    singles.map((s) => ({ ...s, recent: recent.has(s.ref) })),
    level,
    rng,
  ).slice(0, count - picked.length);
  return [...picked, ...rest];
}

/** Bốc câu cho một phần thi theo từng dạng câu; dạng nào thiếu thì bù bằng câu lẻ của dạng khác cùng phần. */
export function pickSection(pool: PoolItem[], spec: Pick<SectionSpec, "count" | "parts">, level: number, recent: Set<string>, rng: Rng): string[] {
  const partOf = (p: PoolItem) => spec.parts.findIndex((s) => s.types.includes(p.type));
  const picked = spec.parts.flatMap((s) => pick(pool.filter((p) => s.types.includes(p.type)), s.count, level, recent, rng));
  const taken = new Set(picked.map((p) => p.ref));
  const spare = pool.filter((p) => partOf(p) >= 0 && !p.group && !taken.has(p.ref));
  picked.push(...pick(spare, spec.count - picked.length, level, recent, rng));
  return picked.sort((a, b) => partOf(a) - partOf(b)).map((p) => p.ref);
}

export type SectionScore = { skill: Skill; correct: number; total: number; score: number };

/** Mỗi phần quy về thang 100; tổng = cộng các phần; đỗ khi tổng ≥ điểm đỗ của cấp. */
export function scoreSections(sections: { skill: Skill; results: boolean[] }[], pass: number) {
  const parts: SectionScore[] = sections.map(({ skill, results }) => {
    const correct = results.filter(Boolean).length;
    return { skill, correct, total: results.length, score: results.length ? Math.round((correct / results.length) * 100) : 0 };
  });
  const total = parts.reduce((s, p) => s + p.score, 0);
  return { sections: parts, total, max: parts.length * 100, pass, passed: total >= pass };
}

/**
 * Tách các từ vựng có trong `text` theo kiểu khớp dài nhất trước (từ dài tối đa 4 chữ).
 * Dùng để lấy từ trong câu làm sai đưa vào ôn tập.
 */
export function findWords(text: string, vocab: Set<string>): string[] {
  const chars = [...text];
  const found: string[] = [];
  for (let i = 0; i < chars.length; ) {
    let len = Math.min(4, chars.length - i);
    while (len > 0 && !vocab.has(chars.slice(i, i + len).join(""))) len--;
    if (len > 0) found.push(chars.slice(i, i + len).join(""));
    i += Math.max(len, 1);
  }
  return [...new Set(found)];
}
