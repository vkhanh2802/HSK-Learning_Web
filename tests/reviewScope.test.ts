import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOPICS, reviewScopes } from "../src/lib/reviewScope";

describe("TOPICS", () => {
  it("mỗi topic của bài học thuộc đúng một chủ đề, không có topic thừa", () => {
    const used = [1, 2, 3, 4].flatMap((n) => (JSON.parse(readFileSync(`data/lessons/hsk${n}.json`, "utf8")) as { topic: string }[]).map((l) => l.topic));
    expect(TOPICS.flatMap((t) => t.lessons.split(" ")).sort()).toEqual([...new Set(used)].sort());
  });
});

describe("reviewScopes", () => {
  const lesson = (id: number, topic: string, ids: number[]) => ({ id, topic, items: ids.map((itemId) => ({ itemId })) });
  it("chỉ lấy từ đang ôn, gộp bài cùng chủ đề, bỏ phần chưa học", () => {
    const r = reviewScopes([lesson(1, "food", [1, 2]), lesson(2, "meals", [3]), lesson(3, "weather", [4])], new Set([1, 3, 99]));
    expect(r.lessons.map((l) => [l.value, l.wordIds])).toEqual([["lesson-1", [1]], ["lesson-2", [3]]]);
    expect(r.topics.map((t) => [t.value, t.wordIds])).toEqual([["topic-food", [1, 3]]]);
  });
});
