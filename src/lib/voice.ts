export type Speaker = "nam" | "nữ";

/** Tên file giọng đọc của một câu (không có đuôi .mp3). Script tạo file và trình phát dùng chung nên phải luôn khớp nhau. */
export function voiceFile(text: string, speaker?: Speaker): string {
  // FNV-1a 32 bit; tests/voice.test.ts kiểm tra không có hai câu nào trùng tên.
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return `${speaker === "nam" ? "m" : "f"}-${h.toString(16).padStart(8, "0")}`;
}
