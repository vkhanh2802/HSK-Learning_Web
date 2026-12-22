// Hằng số đăng nhập dùng chung cho client, server và proxy (auth.ts có node:crypto nên client không import được).
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Các đường mở được khi chưa đăng nhập. */
const PUBLIC = new Set(["/login", "/signup", "/set-password", "/api/auth/google", "/api/auth/google/callback"]);
export const isAuthPage = (pathname: string) => PUBLIC.has(pathname);
