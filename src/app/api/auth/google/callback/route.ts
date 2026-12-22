import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loginWithGoogle } from "@/lib/accounts";
import { safeNext } from "@/lib/auth";
import { OAUTH_COOKIE, googleEnabled, googleProfile } from "@/lib/google";
import { startSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const flowSchema = z.object({ state: z.string(), verifier: z.string(), nonce: z.string(), next: z.string() });

/** Google chuyển về đây kèm mã; `state` phải khớp cookie để trang khác không ép đăng nhập được. */
export async function GET(request: Request) {
  if (!googleEnabled()) redirect("/login");
  const jar = await cookies();
  const params = new URL(request.url).searchParams;
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete({ name: OAUTH_COOKIE, path: "/api/auth/google" });

  let to = "/login?error=google";
  try {
    const flow = flowSchema.parse(JSON.parse(raw ?? "null"));
    const code = params.get("code");
    if (code && params.get("state") === flow.state) {
      const user = await loginWithGoogle(await googleProfile(code, flow.verifier, flow.nonce));
      if (user) {
        await startSession(user);
        to = safeNext(flow.next);
      } else to = "/login?error=google-email";
    }
  } catch (e) {
    console.error("Đăng nhập Google lỗi:", e);
  }
  redirect(to);
}
