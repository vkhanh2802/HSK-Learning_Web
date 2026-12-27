import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { voiceFile, type Speaker } from "@/lib/voice";
import files from "@/lib/voiceFiles.json";

const lines = readdirSync("data/exercises")
  .filter((f) => f.endsWith("-listening.json"))
  .flatMap((f) => JSON.parse(readFileSync(`data/exercises/${f}`, "utf8")) as { audio: { hanzi: string; speaker?: Speaker }[] }[])
  .flatMap((x) => x.audio);

test("mỗi câu nghe có tên file riêng", () => {
  const texts = new Set(lines.map((l) => `${l.speaker === "nam" ? "nam" : "nữ"}|${l.hanzi}`));
  expect(new Set(lines.map((l) => voiceFile(l.hanzi, l.speaker))).size).toBe(texts.size);
});

test("câu nói của nam và nữ dùng file khác nhau", () => {
  expect(voiceFile("你好", "nam")).not.toBe(voiceFile("你好", "nữ"));
  expect(voiceFile("你好")).toBe(voiceFile("你好", "nữ"));
});

test("mọi file trong danh sách đều có trong public/audio", () => {
  expect((files as string[]).filter((id) => !existsSync(`public/audio/${id}.mp3`))).toEqual([]);
});
