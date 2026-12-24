import Link from "next/link";
import { getT } from "@/lib/lang-server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="p-8">
      <p className="font-mono text-sm font-medium text-brush">404</p>
      <h1 className="mt-1 text-3xl">{t("Không tìm thấy trang", "Page not found")}</h1>
      <p className="mt-2 max-w-lg text-sm opacity-75">
        {t(
          "Đường dẫn này không tồn tại hoặc nội dung đã được chuyển đi.",
          "This link doesn’t exist or the content has moved.",
        )}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/"
          className="rounded bg-accent px-5 py-2.5 font-semibold text-background"
        >
          {t("Về trang chủ", "Back to home")}
        </Link>
        <Link
          href="/learn/1"
          className="rounded border border-border px-5 py-2.5 font-medium hover:bg-muted"
        >
          {t("Học HSK1", "Learn HSK1")}
        </Link>
      </div>
    </main>
  );
}
