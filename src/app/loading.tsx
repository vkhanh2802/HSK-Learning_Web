"use client";

import { useT } from "@/components/LangProvider";

export default function Loading() {
  const t = useT();
  return (
    <main aria-busy="true" role="status" className="p-8">
      <span className="sr-only">{t("Đang tải trang…", "Loading page…")}</span>
      <div aria-hidden="true" className="animate-pulse space-y-6">
        <div className="space-y-2.5">
          <div className="h-8 w-48 rounded-lg bg-muted" />
          <div className="h-4 w-72 max-w-full rounded bg-muted" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-24 rounded-2xl border border-border bg-muted/60" />
          <div className="h-24 rounded-2xl border border-border bg-muted/60" />
          <div className="h-24 rounded-2xl border border-border bg-muted/60" />
          <div className="h-24 rounded-2xl border border-border bg-muted/60" />
        </div>
      </div>
    </main>
  );
}
