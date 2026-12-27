// Tạo file mp3 cho phần nghe bằng Azure Speech. Chạy: npx tsx scripts/make-audio.ts
// Cần AZURE_SPEECH_KEY và AZURE_SPEECH_REGION trong .env. Câu đã có file thì bỏ qua, nên dừng giữa chừng rồi chạy lại được.
// Đổi giọng: sửa VOICE, xoá các file mp3 trong public/audio rồi chạy lại.
import "dotenv/config";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { voiceFile, type Speaker } from "../src/lib/voice";

const VOICE = { nữ: "zh-CN-XiaoxiaoNeural", nam: "zh-CN-YunxiNeural" };
const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
if (!key || !region) throw new Error("Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION trong .env");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function synthesize(text: string, speaker: Speaker): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key!,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "tts-script",
      },
      body: `<speak version="1.0" xml:lang="zh-CN"><voice name="${VOICE[speaker]}">${escapeXml(text)}</voice></speak>`,
    });
    if (res.ok) {
      const audio = Buffer.from(await res.arrayBuffer());
      if (audio.length === 0) throw new Error(`Azure trả về file rỗng: ${text}`);
      return audio;
    }
    if ((res.status !== 429 && res.status < 500) || attempt === 5) throw new Error(`Azure báo lỗi ${res.status} ${res.statusText}: ${text}`);
    await sleep(attempt * 10_000);
  }
}

type Item = { audio?: { hanzi: string; speaker?: Speaker }[] };
const lines = new Map(
  readdirSync("data/exercises")
    .filter((f) => f.endsWith("-listening.json"))
    .flatMap((f) => JSON.parse(readFileSync(`data/exercises/${f}`, "utf8")) as Item[])
    .flatMap((x) => x.audio ?? [])
    .map((l) => [voiceFile(l.hanzi, l.speaker), l] as const),
);
const path = (id: string) => `public/audio/${id}.mp3`;
const missing = [...lines].filter(([id]) => !existsSync(path(id)));
console.log(`${lines.size} câu, cần tạo ${missing.length}`);

try {
  for (const [i, [id, line]] of missing.entries()) {
    writeFileSync(path(id), await synthesize(line.hanzi, line.speaker ?? "nữ"));
    if ((i + 1) % 20 === 0) console.log(`${i + 1}/${missing.length}`);
    await sleep(3_100); // gói miễn phí F0 cho 20 lượt mỗi phút
  }
} finally {
  // Danh sách file đã có: trình phát chỉ dùng mp3 cho các câu này.
  const ready = [...lines.keys()].filter((id) => existsSync(path(id))).sort();
  writeFileSync("src/lib/voiceFiles.json", JSON.stringify(ready) + "\n");
  console.log(`Có ${ready.length}/${lines.size} file`);
}
