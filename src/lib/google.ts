// Đăng nhập Google (OAuth 2.0 authorization code + PKCE, OpenID Connect). Chỉ dùng ở server.
import { createHash } from "node:crypto";
import { z } from "zod";
import { appUrl } from "@/lib/auth";

export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const OAUTH_COOKIE = "google_oauth";
const redirectUri = () => `${appUrl()}/api/auth/google/callback`;

export function googleAuthUrl({ state, verifier, nonce }: { state: string; verifier: string; nonce: string }): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email",
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  })}`;
}

/** `trustedEmail`: chỉ có khi Google là bên cấp địa chỉ đó (Gmail hoặc Google Workspace). */
export type GoogleProfile = { sub: string; trustedEmail: string | null };

const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  hd: z.string().optional(),
});

/**
 * Đọc và kiểm tra id_token. Không cần kiểm chữ ký vì token lấy thẳng từ Google qua HTTPS chứ không qua trình duyệt.
 * Email ngoài Gmail/Workspace không được tin để ghép tài khoản: địa chỉ có thể đã đổi chủ từ lúc Google xác nhận.
 */
export function parseIdToken(idToken: string, expected: { clientId: string; nonce: string }, now = Date.now()): GoogleProfile {
  const c = claimsSchema.parse(JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")));
  if (c.aud !== expected.clientId || c.nonce !== expected.nonce || c.exp * 1000 < now) throw new Error("id_token không hợp lệ");
  const email = c.email?.toLowerCase();
  const trusted = c.email_verified && email && (email.endsWith("@gmail.com") || c.hd);
  return { sub: c.sub, trustedEmail: trusted ? email : null };
}

export async function googleProfile(code: string, verifier: string, nonce: string): Promise<GoogleProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID!;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google token: HTTP ${res.status}`);
  return parseIdToken(z.object({ id_token: z.string() }).parse(await res.json()).id_token, { clientId, nonce });
}
