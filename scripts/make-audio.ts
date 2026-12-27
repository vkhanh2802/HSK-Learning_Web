// Tạo file mp3 cho mọi câu chữ có nút đọc trên web bằng Azure Speech. Chạy: npx tsx scripts/make-audio.ts
// Cần AZURE_SPEECH_KEY, AZURE_SPEECH_REGION trong .env và ffmpeg trong PATH.
// Câu đã có file thì bỏ qua, nên dừng giữa chừng rồi chạy lại được. Đổi giọng: sửa VOICE, xoá mp3 trong public/audio rồi chạy lại.
import "dotenv/config";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { stripTone, toneOf } from "../src/lib/pinyin";
import { audioTexts, type AudioText } from "./audio-texts";

const VOICE = { nữ: "zh-CN-XiaoxiaoNeural", nam: "zh-CN-YunxiNeural" };
const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
if (!key || !region) throw new Error("Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION trong .env");

// Gói miễn phí F0 cho 20 lượt mỗi phút, nên mỗi lượt đọc nhiều câu cách nhau một khoảng lặng dài rồi cắt ra.
const BATCH = 40; // Azure giới hạn 50 thẻ <voice> và 10 phút âm thanh mỗi lượt
const BREAK_MS = 1500;
const GAP_MS = 1200; // dài hơn mọi chỗ ngắt trong câu (khoảng 0,6 giây)
const FRAME = 240; // 10 ms ở 24 kHz
const QUIET = 200; // biên độ dưới mức này là im lặng

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function ssml({ text, speaker, pinyin }: AudioText) {
  const syllable = pinyin && stripTone(pinyin).toLowerCase().replace("ü", "v");
  // Âm lạ như "ǹg" (嗯) thì để Azure tự đọc.
  const body =
    syllable && /^[a-z]+$/.test(syllable) ? `<phoneme alphabet="sapi" ph="${syllable} ${toneOf(pinyin!)}">${text}</phoneme>` : escapeXml(text);
  return `<voice name="${VOICE[speaker]}">${body}<break time="${BREAK_MS}ms"/></voice>`;
}

/** PCM 24 kHz 16 bit mono. */
async function synthesize(items: AudioText[]): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      signal: AbortSignal.timeout(60_000), // Azure treo giữa chừng khi gặp pinyin không có thật
      headers: {
        "Ocp-Apim-Subscription-Key": key!,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "raw-24khz-16bit-mono-pcm",
        "User-Agent": "tts-script",
      },
      body: `<speak version="1.0" xml:lang="zh-CN">${items.map(ssml).join("")}</speak>`,
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if ((res.status !== 429 && res.status < 500) || attempt === 5) throw new Error(`Azure báo lỗi ${res.status} ${res.statusText}`);
    await sleep(attempt * 10_000);
  }
}

/** Cắt ở các khoảng lặng dài, chừa một chút im lặng ở hai đầu. */
function split(pcm: Buffer): Buffer[] {
  const loud: number[] = [];
  const frames = Math.floor(pcm.length / 2 / FRAME);
  for (let f = 0; f < frames; f++)
    for (let i = 0; i < FRAME; i++)
      if (Math.abs(pcm.readInt16LE((f * FRAME + i) * 2)) >= QUIET) {
        loud.push(f);
        break;
      }
  const parts: [number, number][] = [];
  for (const f of loud) {
    const last = parts.at(-1);
    if (last && (f - last[1]) * 10 < GAP_MS) last[1] = f;
    else parts.push([f, f]);
  }
  return parts.map(([a, b]) => pcm.subarray(Math.max(0, a - 12) * FRAME * 2, Math.min(frames, b + 25) * FRAME * 2));
}

const saveMp3 = (pcm: Buffer, path: string) =>
  new Promise<void>((resolve, reject) => {
    const args = "-v error -y -f s16le -ar 24000 -ac 1 -i pipe:0 -b:a 48k -map_metadata -1 -id3v2_version 0".split(" ");
    const p = spawn("ffmpeg", [...args, path], { stdio: ["pipe", "ignore", "inherit"] });
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg lỗi ${code}: ${path}`))));
    p.stdin.end(pcm);
  });

/** Trả về các câu của lượt này không làm được. */
async function makeBatch(batch: [string, AudioText][]): Promise<string[]> {
  try {
    const parts = split(await synthesize(batch.map(([, t]) => t)));
    // Số đoạn lệch thì không biết đoạn nào của câu nào: bỏ cả lượt, không ghi nhầm.
    if (parts.length !== batch.length) throw new Error(`cắt ra ${parts.length} đoạn thay vì ${batch.length}`);
    for (const [i, [id]] of batch.entries()) await saveMp3(parts[i], `public/audio/${id}.mp3`);
    return [];
  } catch (e) {
    const texts = batch.map(([, t]) => t.text);
    console.error(`Lỗi: ${(e as Error).message}\n  ${texts.join(" | ")}`);
    return texts;
  }
}

const all = audioTexts();
const missing = [...all].filter(([id]) => !existsSync(`public/audio/${id}.mp3`));
const batches = Array.from({ length: Math.ceil(missing.length / BATCH) }, (_, i) => missing.slice(i * BATCH, (i + 1) * BATCH));
console.log(`${all.size} câu, cần tạo ${missing.length} (${batches.length} lượt)`);

const failed: string[] = [];
let next = 0;
let done = 0;
const worker = async () => {
  while (next < batches.length) {
    failed.push(...(await Promise.all([makeBatch(batches[next++]), sleep(13_000)]))[0]);
    if (++done % 10 === 0) console.log(`${done}/${batches.length}`);
  }
};
await Promise.all([worker(), worker(), worker(), worker()]); // 4 lượt mỗi 13 giây < 20 lượt mỗi phút
console.log(failed.length ? `Còn ${failed.length} câu chưa có file, chạy lại để thử tiếp` : "Xong, đủ file");
if (failed.length) process.exitCode = 1;
