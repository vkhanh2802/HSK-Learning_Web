"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/components/LangProvider";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useT();
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="p-8">
      <p className="text-sm font-medium text-brush">{t("Đã xảy ra lỗi", "Something went wrong")}</p>
      <h1 className="mt-1 text-3xl">{t("Không thể tải trang này", "Couldn’t load this page")}</h1>
      <p className="mt-2 max-w-lg text-sm opacity-75">
        {t(
          "Có sự cố tạm thời khi tải dữ liệu. Bạn có thể thử tải lại hoặc quay về trang chủ.",
          "There was a temporary problem loading this page. Try again or head back to the home page.",
        )}
      </p>
      {digest && <p className="mt-2 font-mono text-xs opacity-60">#{digest}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded bg-accent px-5 py-2.5 font-semibold text-background"
        >
          {t("Thử lại", "Try again")}
        </button>
        <Link
          href="/"
          className="rounded border border-border px-5 py-2.5 font-medium hover:bg-muted"
        >
          {t("Về trang chủ", "Back to home")}
        </Link>
      </div>
    </main>
  );
}
