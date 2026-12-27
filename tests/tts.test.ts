import { beforeEach, expect, test, vi } from "vitest";
import { voiceFile } from "@/lib/voice";

const lines = [
  { text: "你去哪儿？", speaker: "nam" as const },
  { text: "我去学校。", speaker: "nữ" as const },
];
const files = lines.map((l) => voiceFile(l.text, l.speaker));

let played: string[];
let device: string[];
let audio: { src: string; onended: () => void };
let playError: string | null;

beforeEach(() => {
  vi.resetModules();
  played = [];
  device = [];
  playError = null;
  class FakeAudio {
    src = "";
    onended = () => {};
    constructor() {
      audio = this; // eslint-disable-line @typescript-eslint/no-this-alias
    }
    pause() {}
    play() {
      played.push(this.src);
      return playError ? Promise.reject(Object.assign(new Error(), { name: playError })) : Promise.resolve();
    }
  }
  const speechSynthesis = {
    getVoices: () => [{ lang: "zh-CN" }],
    cancel() {},
    speak: (u: { text: string }) => device.push(u.text),
  };
  vi.stubGlobal("window", { speechSynthesis });
  vi.stubGlobal("speechSynthesis", speechSynthesis);
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
});

test("phát lần lượt từng câu, dừng rồi thì không phát tiếp", async () => {
  const { speakLines, stopSpeaking } = await import("@/lib/tts");
  expect(await speakLines(lines)).toBe(true);
  expect(played).toEqual([`/audio/${files[0]}.mp3`]);
  audio.onended();
  expect(played).toEqual(files.map((f) => `/audio/${f}.mp3`));

  speakLines(lines);
  stopSpeaking();
  audio.onended();
  expect(played).toHaveLength(3);
  expect(device).toEqual([]);
});

test("tải file lỗi thì đọc nốt bằng giọng máy, máy không có giọng thì báo false", async () => {
  const { speakLines } = await import("@/lib/tts");
  playError = "NotSupportedError";
  expect(await speakLines(lines)).toBe(true);
  expect(device).toEqual(lines.map((l) => l.text));

  vi.stubGlobal("window", {});
  expect(await speakLines(lines)).toBe(false);
});

test("trình duyệt chặn tự phát thì im lặng", async () => {
  const { speakLines } = await import("@/lib/tts");
  playError = "NotAllowedError";
  expect(await speakLines(lines)).toBe(true);
  expect(device).toEqual([]);
});
