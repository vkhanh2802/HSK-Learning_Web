import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exerciseSchema, meetsTask } from "../src/lib/exercises";
import { BLUEPRINT, SPEAK_BLUEPRINT } from "../src/lib/mock";

const load = (level: number, skill: string) => {
  const file = `data/exercises/hsk${level}-${skill}.json`;
  return existsSync(file) ? z.array(exerciseSchema).parse(JSON.parse(readFileSync(file, "utf8"))) : [];
};

describe.each([1, 2, 3, 4])("dạng câu đề thi HSK%i", (level) => {
  const items = ["reading", "writing", "speaking"].flatMap((s) => load(level, s));

  it("mỗi dạng câu của đề có đủ bài đúng cấp", () => {
    for (const s of BLUEPRINT[level].sections)
      for (const p of s.parts)
        if (s.skill !== "listening" && !["grammar", "passage"].includes(p.types[0]))
          expect(items.filter((i) => p.types.includes(i.type)).length, p.types[0]).toBeGreaterThanOrEqual(p.count);
    for (const p of SPEAK_BLUEPRINT[level] ?? [])
      expect(items.filter((i) => i.type === "speak" && i.task === p.task).length, p.task).toBeGreaterThanOrEqual(p.count);
  });

  it("không trùng key; đáp án hợp lệ; bài mẫu đạt chính yêu cầu của đề; ảnh có thật", () => {
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    for (const i of items) {
      if ("options" in i) {
        expect(i.answer, i.key).toBeLessThan(i.options.length);
        expect(new Set(i.options.map((o) => JSON.stringify(o))).size, i.key).toBe(i.options.length);
      }
      if (i.type === "compose" || i.type === "essay") expect(meetsTask(i, i.answer.hanzi), i.key).toBe(true);
      if (i.type === "speak") expect(!!(i.audio ?? i.picture ?? i.question), i.key).toBe(true);
      for (const [, path] of JSON.stringify(i).matchAll(/"image":"([^"]+)"/g)) expect(existsSync(`public${path}`), path).toBe(true);
    }
  });
});
