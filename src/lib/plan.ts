// Kế hoạch mỗi ngày: chỉ tiêu số bài mới, số thẻ ôn và thứ tự ôn. File thuần (không đụng DB) để test được.
import { dayKey } from "@/lib/time";

export type Plan = { lessons: number; reviews: number };
export const PLAN_KEYS = { lessons: "plan.lessonsPerDay", reviews: "plan.reviewsPerDay" } as const;
export const PLAN_LIMITS = { lessons: { min: 0, max: 10 }, reviews: { min: 10, max: 500 } } as const;
const DEFAULTS: Plan = { lessons: 1, reviews: 100 };

/** Đọc chỉ tiêu từ bảng Setting; thiếu hoặc hỏng (vd. từ file backup sửa tay) thì dùng mặc định. */
export function parsePlan(rows: { key: string; value: string }[]): Plan {
  const read = (k: keyof Plan) => {
    const row = rows.find((r) => r.key === PLAN_KEYS[k]);
    const n = row && /^\d+$/.test(row.value) ? Number(row.value) : NaN;
    return n >= PLAN_LIMITS[k].min && n <= PLAN_LIMITS[k].max ? n : DEFAULTS[k];
  };
  return { lessons: read("lessons"), reviews: read("reviews") };
}

/** Tiến độ hôm nay (theo múi giờ người học). Một thẻ ôn lại nhiều lần trong ngày chỉ tính một. */
export function todayProgress(
  plan: Plan,
  data: { attempts: { cardId: number | null; createdAt: Date }[]; lessonsDone: Date[]; due: number },
  now: Date,
) {
  const today = dayKey(now);
  const reviewed = new Set(data.attempts.filter((a) => a.cardId !== null && dayKey(a.createdAt) === today).map((a) => a.cardId)).size;
  return {
    reviewed,
    lessons: data.lessonsDone.filter((d) => dayKey(d) === today).length,
    /** Số thẻ còn nên ôn hôm nay: không vượt số thẻ đến hạn và chỉ tiêu còn lại. */
    reviewLeft: Math.min(data.due, Math.max(0, plan.reviews - reviewed)),
  };
}

/**
 * Tách các thẻ của cùng một từ ra xa nhau: lấy lần lượt mỗi từ một thẻ, hết vòng mới quay lại.
 * Đứng liền nhau thì đáp án thẻ trước làm lộ thẻ sau. Từ quá hạn lâu nhất (đứng đầu `cards`) vẫn ra trước.
 */
export function spreadSiblings<T extends { itemId: number }>(cards: T[]): T[] {
  const groups = [...Map.groupBy(cards, (c) => c.itemId).values()];
  const rounds = Math.max(0, ...groups.map((g) => g.length));
  return Array.from({ length: rounds }, (_, r) => groups.flatMap((g) => g[r] ?? [])).flat();
}
