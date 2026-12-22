// Sổ câu sai: suy ra từ lịch sử Attempt, không cần bảng riêng. File thuần để test được.

export type AttemptRow = { exerciseId: number | null; response: string | null; correct: boolean };
export type KeyMaps = { passages: Map<string, number>; points: Map<string, number> };

/** Ref của câu (cùng dạng với đề thi thử, xem src/lib/mock.ts) mà một lượt làm thuộc về; null nếu không phải câu làm lại được. */
export function attemptRef(a: AttemptRow, maps: KeyMaps): string | null {
  if (a.exerciseId !== null) return `ex:${a.exerciseId}`;
  if (!a.response) return null;
  let r: Record<string, unknown> | null;
  try {
    r = JSON.parse(a.response);
  } catch {
    return null;
  }
  if (!r || typeof r !== "object") return null;
  if (typeof r.ref === "string") return r.ref; // thi thử
  const at = (prefix: string, id: number | undefined, index: unknown) => (id === undefined ? null : `${prefix}:${id}:${index}`);
  if (typeof r.passage === "string") return at("pq", maps.passages.get(r.passage), r.question);
  if (typeof r.point === "string") return at("gr", maps.points.get(r.point), r.exercise);
  return null; // luyện nói
}

/** Các câu mà lần làm gần nhất bị sai, câu lâu chưa làm lại đứng trước. `attempts` xếp từ cũ đến mới. */
export function openMistakes(attempts: AttemptRow[], maps: KeyMaps): string[] {
  const open = new Set<string>();
  for (const a of attempts) {
    const ref = attemptRef(a, maps);
    if (!ref) continue;
    open.delete(ref);
    if (!a.correct) open.add(ref);
  }
  return [...open];
}
