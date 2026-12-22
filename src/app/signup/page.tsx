import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, RequestLinkForm } from "@/components/LoginForm";
import { authEnabled } from "@/lib/auth";
import { googleEnabled } from "@/lib/google";
import { getT } from "@/lib/lang-server";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!authEnabled()) redirect("/");
  const t = await getT();
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Tạo tài khoản hoặc đặt lại mật khẩu", "Create an account or reset your password")}</h1>
      <p className="mt-1 max-w-md text-sm opacity-75">
        {t("Nhập email, bấm link trong mail để xác nhận rồi đặt mật khẩu.", "Enter your email, open the link we send to confirm it, then choose a password.")}
      </p>
      {googleEnabled() && <GoogleButton next="/" />}
      <RequestLinkForm />
      <p className="mt-4 text-sm">
        <Link href="/login" className="underline decoration-brush decoration-2 underline-offset-4">
          {t("Đã có tài khoản? Đăng nhập", "Already have an account? Sign in")}
        </Link>
      </p>
    </main>
  );
}
