import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { newToken, safeNext } from "@/lib/auth";
import { OAUTH_COOKIE, googleAuthUrl, googleEnabled } from "@/lib/google";

export const dynamic = "force-dynamic";

/** Bắt đầu đăng nhập Google: nhớ state/PKCE/nonce trong cookie rồi chuyển sang trang của Google. */
export async function GET(request: Request) {
  if (!googleEnabled()) redirect("/login");
  const flow = { state: newToken(), verifier: newToken(), nonce: newToken() };
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  (await cookies()).set(OAUTH_COOKIE, JSON.stringify({ ...flow, next }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  redirect(googleAuthUrl(flow));
}
