import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { strokeFile } from "../src/lib/strokes";

it("mọi chữ có link sang trang tập viết đều có file nét chữ", () => {
  const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
  const words = [1, 2, 3, 4].flatMap((n) => Object.keys(read(`data/vocab/hsk${n}.json`)));
  const examples = (read("data/radicals.json") as { examples: string[] }[]).flatMap((r) => r.examples);
  const chars = [...new Set([...words, ...examples].join(""))].filter((c) => /\p{Script=Han}/u.test(c));
  expect(chars.length).toBeGreaterThan(1000);
  expect(chars.filter((c) => !existsSync(`public${strokeFile(c)}`))).toEqual([]);
});
