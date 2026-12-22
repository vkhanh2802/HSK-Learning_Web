// Phần đăng nhập không đụng tới DB (proxy.ts cũng dùng): cookie phiên ký HMAC, băm mật khẩu, token email.
// Bật khi có AUTH_SECRET; không có (chạy local) thì web mở và dùng người dùng số 1.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { PASSWORD_MAX, PASSWORD_MIN } from "./authPaths";

export const SESSION_COOKIE = "session";
export const SESSION_DAYS = 30;

/** Bản deploy (Vercel hoặc dùng Turso) luôn bật: quên đặt AUTH_SECRET thì báo lỗi chứ không mở web cho mọi người. */
export const authEnabled = () => !!(process.env.AUTH_SECRET || process.env.VERCEL || process.env.TURSO_DATABASE_URL);

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("Thiếu AUTH_SECRET (≥ 32 ký tự) — bắt buộc khi bật đăng nhập");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");
const sameBytes = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export type Session = { userId: number; version: number };

/** Giá trị cookie: "<user id>.<phiên bản phiên>.<hạn ms>.<chữ ký>". */
export function createSessionValue({ userId, version }: Session, now = Date.now()): string {
  const payload = `${userId}.${version}.${now + SESSION_DAYS * 86_400_000}`;
  return `${payload}.${sign(payload)}`;
}

/** Kiểm chữ ký và hạn. `version` phải so tiếp với DB (xem session.ts) để biết phiên đã bị thu hồi chưa. */
export function verifySessionValue(value: string | undefined, now = Date.now()): Session | null {
  const m = /^(\d+)\.(\d+)\.(\d+)\.([\w-]+)$/.exec(value ?? "");
  if (!m || Number(m[3]) < now) return null;
  if (!sameBytes(Buffer.from(m[4]), Buffer.from(sign(`${m[1]}.${m[2]}.${m[3]}`)))) return null;
  return { userId: Number(m[1]), version: Number(m[2]) };
}

// Tham số scrypt theo khuyến nghị OWASP (32 MB mỗi lần băm).
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    // NFKC: bàn phím tiếng Việt có thể gõ cùng một chữ có dấu bằng các dãy ký tự khác nhau.
    scrypt(password.normalize("NFKC"), salt, 32, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** "<muối>.<băm>" (base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`;
}

/** `stored` null (không có tài khoản / chỉ dùng Google) vẫn băm một lần để thời gian trả lời không lộ email nào có tài khoản. */
export async function checkPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [salt, hash] = (stored ?? ".").split(".");
  const got = await derive(password, Buffer.from(salt, "base64url"));
  return !!stored && sameBytes(got, Buffer.from(hash, "base64url"));
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");
/** Băm IP có khoá: DB không chứa IP thật. */
export const hashIp = (ip: string) => sign(`ip:${ip}`);

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const passwordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

/** Địa chỉ web dùng trong link email và Google. Không lấy từ header Host vì người gửi request sửa được. */
export function appUrl(): string {
  const { APP_URL, VERCEL_PROJECT_PRODUCTION_URL, NODE_ENV, PORT } = process.env;
  if (APP_URL) return APP_URL.replace(/\/+$/, "");
  if (VERCEL_PROJECT_PRODUCTION_URL) return `https://${VERCEL_PROJECT_PRODUCTION_URL}`;
  if (NODE_ENV === "production") throw new Error("Thiếu APP_URL (địa chỉ web, vd. https://ten-mien.com)");
  return `http://localhost:${PORT ?? 3000}`;
}

/** Chỉ cho chuyển hướng tới đường dẫn nội bộ ("/..." nhưng không phải "//..." sang trang khác). */
export const safeNext = (next: string | null | undefined) => (next && /^\/(?![/\\])/.test(next) ? next : "/");
