import Link from "next/link";
import { redirect } from "next/navigation";
import { SetPasswordForm } from "@/components/LoginForm";
import { tokenEmail } from "@/lib/accounts";
import { authEnabled } from "@/lib/auth";
import { getT } from "@/lib/lang-server";

export const dynamic = "force-dynamic";

/** Mở link chưa dùng mất token (trình quét mail hay mở thử link); chỉ bấm "Lưu" mới dùng. */
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  if (!authEnabled()) redirect("/");
  const t = await getT();
  const { token } = await searchParams;
  const email = typeof token === "string" ? await tokenEmail(token) : null;
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Đặt mật khẩu", "Set your password")}</h1>
      {email && typeof token === "string" ? (
        <SetPasswordForm token={token} email={email} />
      ) : (
        <p className="mt-4">
          {t("Link đã hết hạn hoặc đã dùng.", "This link has expired or was already used.")}{" "}
          <Link href="/signup" className="underline decoration-brush decoration-2 underline-offset-4">
            {t("Yêu cầu link mới", "Request a new link")}
          </Link>
        </p>
      )}
    </main>
  );
}
