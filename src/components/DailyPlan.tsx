import { savePlan } from "@/app/actions";
import { getT } from "@/lib/lang-server";
import { PLAN_LIMITS, type Plan } from "@/lib/plan";

function Goal({ label, done, target, none }: { label: string; done: number; target: number; none: string }) {
  const ok = done >= target;
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{target === 0 ? none : `${ok ? "✓ " : ""}${done}/${target}`}</span>
      </div>
      <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-background/80">
        <div className="bar h-full rounded-full bg-accent" style={{ width: `${target ? Math.min(100, (done / target) * 100) : 100}%` }} />
      </div>
    </li>
  );
}

/** Tiến độ so với chỉ tiêu hôm nay, kèm form đổi chỉ tiêu. */
export default async function DailyPlan({ plan, reviewed, reviewLeft, lessons }: { plan: Plan; reviewed: number; reviewLeft: number; lessons: number }) {
  const t = await getT();
  const field = "mt-1 block w-full rounded border border-border bg-background px-3 py-2 tabular-nums";
  return (
    <section className="mt-6 rounded-2xl border border-border bg-muted/85 p-5">
      <h2 className="text-2xl">{t("Kế hoạch hôm nay", "Today’s plan")}</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        <Goal label={t("Thẻ ôn", "Reviews")} done={reviewed} target={reviewed + reviewLeft} none={t("Không có thẻ đến hạn", "No cards due")} />
        <Goal label={t("Bài mới", "New lessons")} done={lessons} target={plan.lessons} none={t("Hôm nay chỉ ôn", "Review only")} />
      </ul>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer opacity-75">{t("Đổi chỉ tiêu", "Change goals")}</summary>
        <form action={savePlan} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="w-44">
            {t("Bài mới mỗi ngày (≈10 từ/bài)", "New lessons a day (≈10 words each)")}
            <input type="number" name="lessons" required {...PLAN_LIMITS.lessons} defaultValue={plan.lessons} className={field} />
          </label>
          <label className="w-44">
            {t("Thẻ ôn tối đa mỗi ngày", "Maximum reviews a day")}
            <input type="number" name="reviews" required {...PLAN_LIMITS.reviews} defaultValue={plan.reviews} className={field} />
          </label>
          <button type="submit" className="rounded bg-accent px-4 py-2 font-semibold text-background">
            {t("Lưu", "Save")}
          </button>
        </form>
      </details>
    </section>
  );
}
