import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { voiceFile } from "@/lib/voice";
import { audioTexts } from "../scripts/audio-texts";

const texts = [...audioTexts()];

test("gom đủ câu, không có hai câu khác nhau trùng tên file", () => {
  expect(texts.length).toBeGreaterThan(4000); // audioTexts báo lỗi nếu trùng tên
});

test("giọng nam và nữ dùng file khác nhau", () => {
  expect(voiceFile("你好", "nam")).not.toBe(voiceFile("你好", "nữ"));
  expect(voiceFile("你好")).toBe(voiceFile("你好", "nữ"));
});

test("mọi câu có nút đọc đều có file mp3 (thiếu thì chạy: npx tsx scripts/make-audio.ts)", () => {
  expect(texts.filter(([id]) => !existsSync(`public/audio/${id}.mp3`)).map(([, t]) => t.text)).toEqual([]);
});
