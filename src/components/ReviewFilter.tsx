"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useT } from "@/components/LangProvider";

type Option = { value: string; label: string };

/** Chọn kỹ năng và bài/chủ đề để ôn. Bấm là đổi bộ thẻ ngay, không cần nút xác nhận. */
export default function ReviewFilter({ skill, scope, skills, groups }: { skill: string; scope: string; skills: Option[]; groups: { label: string; options: Option[] }[] }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useOptimistic({ skill, scope });

  const go = (next: { skill: string; scope: string }) =>
    startTransition(() => {
      setPicked(next);
      router.push(`/review?${new URLSearchParams(next)}`);
    });

  return (
    <div aria-busy={pending} className="mt-4 max-w-xl space-y-3">
      <div role="group" aria-label={t("Kỹ năng", "Skill")} className="flex flex-wrap gap-1.5 text-sm sm:gap-2">
        {skills.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={s.value === picked.skill}
            onClick={() => go({ ...picked, skill: s.value })}
            className={`rounded border border-border px-2 py-1.5 sm:px-3 ${s.value === picked.skill ? "bg-accent text-background" : "hover:bg-muted"}`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <select
        value={picked.scope}
        onChange={(e) => go({ ...picked, scope: e.target.value })}
        aria-label={t("Bài hoặc chủ đề", "Lesson or topic")}
        className="w-full rounded border border-border bg-background px-3 py-2"
      >
        <option value="">{t("Mọi bài (thẻ đến hạn)", "All lessons (due cards)")}</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p role="status" className="sr-only">
        {pending ? t("Đang đổi bộ thẻ…", "Loading cards…") : ""}
      </p>
    </div>
  );
}
