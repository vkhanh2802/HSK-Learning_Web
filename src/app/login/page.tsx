import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, LoginForm } from "@/components/LoginForm";
import { authEnabled, safeNext } from "@/lib/auth";
import { googleEnabled } from "@/lib/google";
import { getT } from "@/lib/lang-server";
import { currentUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[]; error?: string }> }) {
  if (!authEnabled() || (await currentUserId())) redirect("/");
  const t = await getT();
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const error =
    params.error === "google-email"
      ? t("Tài khoản Google này không dùng Gmail. Hãy tạo tài khoản bằng email.", "This Google account does not use Gmail. Create an account with your email instead.")
      : params.error
        ? t("Chưa đăng nhập được bằng Google. Hãy thử lại.", "Google sign-in did not finish. Try again.")
        : null;
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Đăng nhập", "Sign in")}</h1>
      {error && (
        <p role="alert" className="mt-2 text-accent">
          {error}
        </p>
      )}
      {googleEnabled() && <GoogleButton next={next} />}
      <LoginForm next={next} />
      <p className="mt-4 text-sm">
        <Link href="/signup" className="underline decoration-brush decoration-2 underline-offset-4">
          {t("Tạo tài khoản hoặc quên mật khẩu", "Create an account or reset your password")}
        </Link>
      </p>
    </main>
  );
}
