import { describe, expect, it } from "vitest";
import { openMistakes, type AttemptRow } from "../src/lib/mistakes";

const maps = { passages: new Map([["p1", 7]]), points: new Map([["g1", 9]]) };
const at = (correct: boolean, response: unknown, exerciseId: number | null = null): AttemptRow => ({
  exerciseId,
  correct,
  response: typeof response === "string" ? response : JSON.stringify(response),
});

describe("openMistakes", () => {
  it("lấy câu có lần làm gần nhất bị sai; làm đúng thì rời sổ, sai lại thì vào lại", () => {
    expect(openMistakes([at(false, 1, 1), at(false, 1, 2), at(true, 0, 1)], maps)).toEqual(["ex:2"]);
    expect(openMistakes([at(true, 0, 1), at(false, 1, 1)], maps)).toEqual(["ex:1"]);
  });
  it("gộp cùng một câu làm ở phần luyện và ở đề thi", () => {
    const wrong = at(false, { passage: "p1", question: 2, response: 1 });
    expect(openMistakes([wrong], maps)).toEqual(["pq:7:2"]);
    expect(openMistakes([wrong, at(true, { mock: 3, ref: "pq:7:2", response: 0 })], maps)).toEqual([]);
    expect(openMistakes([at(false, { point: "g1", exercise: 0, response: 1 })], maps)).toEqual(["gr:9:0"]);
  });
  it("câu vừa sai lại xếp cuối", () => {
    expect(openMistakes([at(false, 1, 1), at(false, 1, 2), at(false, 1, 1)], maps)).toEqual(["ex:2", "ex:1"]);
  });
  it("bỏ qua luyện nói, bài đã xoá, dữ liệu hỏng", () => {
    const rows = [at(false, { text: "你好", heard: "", score: 0 }), at(false, { passage: "x", question: 0 }), at(false, "{hỏng"), at(false, "null"), at(false, { mock: 1, ref: null })];
    expect(openMistakes(rows, maps)).toEqual([]);
  });
});
