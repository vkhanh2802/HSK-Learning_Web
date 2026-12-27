"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useT } from "@/components/LangProvider";

/** Chọn kỹ năng để ôn, giữ nguyên phần đang chọn (`scope` rỗng = đang ở danh sách phần). Bấm là đổi ngay. */
export default function ReviewFilter({ skill, scope, skills }: { skill: string; scope: string; skills: { value: string; label: string }[] }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useOptimistic(skill);

  return (
    <div aria-busy={pending} className="mt-4">
      <div role="group" aria-label={t("Kỹ năng", "Skill")} className="flex flex-wrap gap-1.5 text-sm sm:gap-2">
        {skills.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={s.value === picked}
            onClick={() =>
              startTransition(() => {
                setPicked(s.value);
                router.push(`/review?${new URLSearchParams({ skill: s.value, scope })}`);
              })
            }
            className={`rounded border border-border px-2 py-1.5 sm:px-3 ${s.value === picked ? "bg-accent text-background" : "hover:bg-muted"}`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">
        {pending ? t("Đang tải…", "Loading…") : ""}
      </p>
    </div>
  );
}
