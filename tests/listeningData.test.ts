import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exerciseSchema } from "../src/lib/exercises";
import { BLUEPRINT } from "../src/lib/mock";

describe.each([1, 2, 3, 4])("dữ liệu nghe HSK%i", (level) => {
  const items = z.array(exerciseSchema).parse(JSON.parse(readFileSync(`data/exercises/hsk${level}-listening.json`, "utf8")));

  it("đủ câu đúng cấp cho một đề thi thử", () => {
    const need = BLUEPRINT[level].sections.find((s) => s.skill === "listening")!.count;
    expect(items.length).toBeGreaterThanOrEqual(need);
  });

  it("không trùng key, không trùng bài nghe cùng dạng", () => {
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    const heard = items.map((i) => i.type + ("audio" in i && i.audio ? i.audio.map((a) => a.hanzi).join("") : ""));
    expect(heard.filter((h, i) => heard.indexOf(h) !== i)).toEqual([]);
  });

  it("đáp án nằm trong phương án, phương án không trùng, ảnh có thật", () => {
    for (const i of items) {
      if ("options" in i) {
        expect(i.answer, i.key).toBeLessThan(i.options.length);
        expect(new Set(i.options.map((o) => JSON.stringify(o))).size, i.key).toBe(i.options.length);
      }
      for (const [, path] of JSON.stringify(i).matchAll(/"image":"([^"]+)"/g)) expect(existsSync(`public${path}`), path).toBe(true);
    }
  });
});
