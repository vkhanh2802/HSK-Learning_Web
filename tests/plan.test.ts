import { describe, expect, it } from "vitest";
import { parsePlan, spreadSiblings, todayProgress } from "../src/lib/plan";

describe("spreadSiblings", () => {
  it("mỗi vòng một thẻ mỗi từ, giữ thứ tự từ, không mất thẻ", () => {
    const cards = [1, 1, 1, 2, 2, 3].map((itemId, id) => ({ itemId, id }));
    expect(spreadSiblings(cards).map((c) => c.itemId)).toEqual([1, 2, 3, 1, 2, 1]);
    expect(new Set(spreadSiblings(cards).map((c) => c.id)).size).toBe(6);
    expect(spreadSiblings([])).toEqual([]);
  });
});

describe("parsePlan", () => {
  it("thiếu, hỏng hoặc ngoài khoảng thì dùng mặc định", () => {
    expect(parsePlan([])).toEqual({ lessons: 1, reviews: 100 });
    expect(parsePlan([{ key: "plan.lessonsPerDay", value: "abc" }, { key: "plan.reviewsPerDay", value: "9999" }])).toEqual({ lessons: 1, reviews: 100 });
    expect(parsePlan([{ key: "plan.lessonsPerDay", value: "0" }, { key: "plan.reviewsPerDay", value: "20" }])).toEqual({ lessons: 0, reviews: 20 });
  });
});

describe("todayProgress", () => {
  const now = new Date("2026-01-02T03:00:00Z"); // 10:00 ngày 2/1 ở Việt Nam
  it("đếm theo ngày người học, thẻ ôn lại chỉ tính một", () => {
    const at = (s: string, cardId: number | null) => ({ cardId, createdAt: new Date(s) });
    const attempts = [
      at("2026-01-01T16:59:00Z", 1), // 23:59 hôm qua
      at("2026-01-01T17:01:00Z", 2), // 00:01 hôm nay
      at("2026-01-02T01:00:00Z", 2),
      at("2026-01-02T01:00:00Z", null),
    ];
    const r = todayProgress({ lessons: 1, reviews: 10 }, { attempts, lessonsDone: [now], due: 50 }, now);
    expect(r).toEqual({ reviewed: 1, lessons: 1, reviewLeft: 9 });
  });
  it("vượt chỉ tiêu thì không còn thẻ nào, không âm", () => {
    const attempts = [1, 2, 3].map((cardId) => ({ cardId, createdAt: now }));
    expect(todayProgress({ lessons: 1, reviews: 2 }, { attempts, lessonsDone: [], due: 5 }, now).reviewLeft).toBe(0);
  });
});
