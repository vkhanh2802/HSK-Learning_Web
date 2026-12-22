import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appUrl, authEnabled, checkPassword, createSessionValue, emailSchema, hashPassword, safeNext, verifySessionValue } from "../src/lib/auth";
import { isAuthPage } from "../src/lib/authPaths";
import { parseIdToken } from "../src/lib/google";

beforeEach(() => void vi.stubEnv("AUTH_SECRET", "a".repeat(40)));
afterEach(() => void vi.unstubAllEnvs());

describe("session cookie", () => {
  const me = { userId: 7, version: 2 };
  it("cookie vừa tạo hợp lệ; hết hạn, bị sửa hoặc sai secret thì không", () => {
    const now = Date.now();
    const v = createSessionValue(me, now);
    expect(verifySessionValue(v, now)).toEqual(me);
    expect(verifySessionValue(v, now + 31 * 86_400_000)).toBeNull();
    const [, version, exp, sig] = v.split(".");
    expect(verifySessionValue(`1.${version}.${exp}.${sig}`, now)).toBeNull(); // đổi sang người khác
    expect(verifySessionValue(`7.${version}.${Number(exp) + 1}.${sig}`, now)).toBeNull();
    expect(verifySessionValue(undefined)).toBeNull();
    expect(verifySessionValue("rac")).toBeNull();
    vi.stubEnv("AUTH_SECRET", "b".repeat(40));
    expect(verifySessionValue(v, now)).toBeNull();
  });

  it("thiếu AUTH_SECRET: local thì mở, bản deploy thì báo lỗi chứ không mở", () => {
    vi.stubEnv("AUTH_SECRET", "ngan");
    expect(() => createSessionValue(me)).toThrow();
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TURSO_DATABASE_URL", "");
    expect(authEnabled()).toBe(false);
    vi.stubEnv("VERCEL", "1");
    expect(authEnabled()).toBe(true);
    expect(() => verifySessionValue(`1.0.${Date.now() + 1000}.abc`)).toThrow();
  });
});

describe("mật khẩu và email", () => {
  it("băm có muối, so đúng, không có tài khoản thì luôn sai", async () => {
    const [a, b] = await Promise.all([hashPassword("mật khẩu thử"), hashPassword("mật khẩu thử")]);
    expect(a).not.toBe(b);
    expect(await checkPassword("mật khẩu thử".normalize("NFD"), a)).toBe(true);
    expect(await checkPassword("mat khau sai", a)).toBe(false);
    expect(await checkPassword("", null)).toBe(false);
  });
  it("chuẩn hoá email, chặn chuỗi chèn header", () => {
    expect(emailSchema.parse("  An@Gmail.com ")).toBe("an@gmail.com");
    expect(emailSchema.safeParse("a@b.com\nBcc: x@y.com").success).toBe(false);
  });
});

describe("đường dẫn", () => {
  it("safeNext chỉ cho đường dẫn nội bộ", () => {
    expect(safeNext("/review?x=1")).toBe("/review?x=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", null]) expect(safeNext(bad)).toBe("/");
  });
  it("chỉ các trang đăng nhập mở được khi chưa đăng nhập", () => {
    expect(isAuthPage("/set-password")).toBe(true);
    for (const p of ["/", "/login/x", "/api/backup", "/review"]) expect(isAuthPage(p)).toBe(false);
  });
  it("production thiếu APP_URL thì báo lỗi", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("APP_URL", "");
    expect(() => appUrl()).toThrow();
    vi.stubEnv("APP_URL", "https://hsk.example/");
    expect(appUrl()).toBe("https://hsk.example");
  });
});

describe("id_token của Google", () => {
  const exp = Math.floor(Date.now() / 1000) + 600;
  const base = { iss: "https://accounts.google.com", aud: "me", exp, nonce: "n", sub: "123", email: "An@gmail.com", email_verified: true };
  const parse = (c: object) => parseIdToken(`x.${Buffer.from(JSON.stringify({ ...base, ...c })).toString("base64url")}.y`, { clientId: "me", nonce: "n" });
  it("nhận Gmail và Workspace, không tin email ngoài", () => {
    expect(parse({})).toEqual({ sub: "123", trustedEmail: "an@gmail.com" });
    expect(parse({ email: "a@cty.vn", hd: "cty.vn" }).trustedEmail).toBe("a@cty.vn");
    expect(parse({ email: "a@outlook.com" }).trustedEmail).toBeNull();
    expect(parse({ email_verified: false }).trustedEmail).toBeNull();
  });
  it("từ chối sai người nhận, nonce, nơi phát hành hoặc hết hạn", () => {
    for (const c of [{ aud: "khac" }, { nonce: "khac" }, { iss: "https://evil.com" }, { exp: 1 }]) expect(() => parse(c)).toThrow();
  });
});
