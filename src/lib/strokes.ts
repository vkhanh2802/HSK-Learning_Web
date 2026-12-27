/**
 * File nét chữ của một chữ Hán trong public/, chép nguyên từ gói npm hanzi-writer-data 2.0.1 (giấy phép: public/strokes/ARPHICPL.TXT).
 * Thêm chữ mới vào data/ thì chép thêm `<chữ>.json` của gói đó sang tên này (có test canh thiếu).
 */
export const strokeFile = (char: string) => `/strokes/${char.codePointAt(0)!.toString(16)}.json`;

/** Tải nét chữ từ chính web; chữ ngoài danh sách của web (gõ thẳng /write/<chữ>) thì lấy từ jsDelivr. */
export async function loadStrokes(char: string) {
  let res = await fetch(strokeFile(char));
  if (res.status === 404) res = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encodeURIComponent(char)}.json`);
  if (!res.ok) throw new Error(`Không tải được nét chữ ${char}: ${res.status}`);
  return res.json();
}
