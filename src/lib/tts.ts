// Đọc tiếng Trung: phát file mp3 tạo sẵn (scripts/make-audio.ts), thiếu file hoặc mất mạng thì dùng giọng của trình duyệt (Web Speech API).
// Chỉ gọi ở client.
import { voiceFile, type Speaker } from "./voice";

function chineseVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === "zh-CN") ?? voices.find((v) => v.lang.startsWith("zh"));
}

const VOLUME_KEY = "volume";

/** Âm lượng 0–1 người dùng chọn ở thanh trượt trên header; mặc định 1. */
export function getVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY) ?? 1);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  } catch {
    return 1;
  }
}

export function setVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {} // trình duyệt chặn storage: giữ nguyên âm lượng cũ
  window.dispatchEvent(new Event("volume-change"));
}

export type SpeakLine = { text: string; speaker?: Speaker };

let player: HTMLAudioElement | null = null;
let turn = 0; // tăng mỗi lần phát/dừng, để file mp3 của lượt cũ không chạy tiếp

export function stopSpeaking() {
  turn++;
  player?.pause();
  window.speechSynthesis?.cancel();
}

/**
 * Đọc lần lượt nhiều câu (hội thoại).
 * Trả về false nếu câu đầu không phát được: không tải được file và máy chưa cài giọng zh.
 */
export async function speakLines(lines: SpeakLine[], rate = 0.9): Promise<boolean> {
  stopSpeaking();
  const mine = turn;
  // Dùng lại một thẻ audio: iOS chỉ cho phát tiếp câu sau trên thẻ mà người dùng đã bấm phát.
  const audio = (player ??= new Audio());
  const playFrom = async (i: number): Promise<boolean> => {
    if (i >= lines.length || mine !== turn) return true;
    audio.src = `/audio/${voiceFile(lines[i].text, lines[i].speaker)}.mp3`;
    audio.volume = getVolume();
    audio.defaultPlaybackRate = audio.playbackRate = rate;
    audio.onended = () => void playFrom(i + 1);
    try {
      await audio.play();
      return true;
    } catch (e) {
      // NotAllowedError: trình duyệt chặn tự phát, người dùng bấm nút Nghe là được. Lỗi tải file: đọc nốt bằng giọng máy.
      if (mine !== turn || (e as DOMException).name === "NotAllowedError") return true;
      return speakWithDevice(lines.slice(i), rate);
    }
  };
  return playFrom(0);
}

/** Người nói nam/nữ đổi cao độ để dễ phân biệt vì máy thường chỉ có một giọng. */
function speakWithDevice(lines: SpeakLine[], rate: number): boolean {
  if (!("speechSynthesis" in window)) return false;
  const voice = chineseVoice();
  // getVoices() có thể rỗng lúc trang mới tải; khi đó vẫn thử đọc với lang zh-CN.
  if (!voice && speechSynthesis.getVoices().length > 0) return false;
  stopSpeaking();
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line.text);
    u.lang = "zh-CN";
    u.rate = rate;
    u.volume = getVolume();
    u.pitch = line.speaker === "nam" ? 0.8 : line.speaker === "nữ" ? 1.3 : 1;
    if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }
  return true;
}

export function speak(text: string, rate = 0.9): Promise<boolean> {
  return speakLines([{ text }], rate);
}
