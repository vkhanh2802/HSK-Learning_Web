import { describe, expect, it } from "vitest";
import { searchWords } from "../src/lib/search";

const all = [
  { id: 1, hanzi: "你", pinyin: "nǐ", meaning: "bạn, anh, chị" },
  { id: 2, hanzi: "你好", pinyin: "nǐ hǎo", meaning: "xin chào" },
  { id: 3, hanzi: "爱", pinyin: "ài", meaning: "yêu, thích" },
  { id: 4, hanzi: "女儿", pinyin: "nǚ'ér", meaning: "con gái" },
  { id: 5, hanzi: "读", pinyin: "dú", meaning: "đọc" },
  { id: 6, hanzi: "妈妈", pinyin: "māma", meaning: "mẹ" },
  { id: 7, hanzi: "喜欢", pinyin: "xǐhuan", meaning: "thích (ai đó)" },
];

describe("searchWords", () => {
  it.each([
    ["你", [1, 2]],
    ["你好", [2]],
    ["nihao", [2]],
    ["nǐ hǎo", [2]],
    ["ni3hao3", [2]],
    ["ni2hao3", []],
    ["nver", [4]],
    ["ni", [1, 2]],
    ["yêu", [3]],
    ["yeu", [3]],
    ["doc", [5]],
    ["thích", [3, 7]],
    ["XIN CHÀO", [2]],
    ["zzz", []],
    ["  ", []],
    ["?", []],
  ])("%s", (q, ids) => expect(searchWords(all, q)).toEqual(ids));

  it("dán cả câu thì tách từ", () => expect(searchWords(all, "妈妈，你好！我爱你")).toEqual([6, 2, 3, 1]));
});
