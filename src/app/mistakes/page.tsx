import Link from "next/link";
import MistakeSession from "@/components/MistakeSession";
import { prisma } from "@/lib/db";
import { SELF_GRADED } from "@/lib/exercises";
import { tr } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { openMistakes } from "@/lib/mistakes";
import { loadItems, toClient, type FullItem } from "@/lib/mockData";
import { requireUserId } from "@/lib/session";
import { SKILL_NAMES, SKILL_NAMES_EN } from "@/lib/stats";

export const dynamic = "force-dynamic";

const PER_SESSION = 20;
const SKILLS = ["listening", "reading", "writing", "grammar"] as const;

function skillOf(item: FullItem): (typeof SKILLS)[number] {
  if (item.kind === "pq") return "reading";
  if (item.kind === "gr") return "grammar";
  if (item.exercise.type === "choice") return "reading";
  return ["fill", "reorder", "component"].includes(item.exercise.type) ? "writing" : "listening";
}

export default async function Page({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const lang = await getLang();
  const userId = await requireUserId();
  const t = tr(lang);
  const wanted = (await searchParams).skill;
  const skill = SKILLS.find((s) => s === wanted);

  const [attempts, passages, points] = await Promise.all([
    prisma.attempt.findMany({ where: { userId, cardId: null, skill: { not: "speaking" } }, orderBy: { id: "asc" }, select: { id: true, exerciseId: true, response: true, correct: true } }),
    prisma.passage.findMany({ select: { id: true, key: true } }),
    prisma.grammarPoint.findMany({ select: { id: true, key: true } }),
  ]);
  const byKey = (rows: { id: number; key: string }[]) => new Map(rows.map((r) => [r.key, r.id]));
  const refs = openMistakes(attempts, { passages: byKey(passages), points: byKey(points) });
  // Dạng tự chấm (đặt câu, viết đoạn) không có đáp án để máy chấm nên không làm lại ở đây.
  const all = (await loadItems(refs)).filter((i) => i.kind !== "ex" || !SELF_GRADED.includes(i.exercise.type));
  const items = skill ? all.filter((i) => skillOf(i) === skill) : all;

  const chip = (on: boolean) => `rounded border border-border px-3 py-1 ${on ? "bg-accent text-background" : "hover:bg-muted"}`;
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Sổ câu sai", "Mistakes")}</h1>
      <p className="mt-1 text-sm opacity-75">
        {t("Các câu bạn làm sai ở phần luyện tập và thi thử. Làm lại đúng thì câu rời khỏi sổ.", "Questions you missed in practice and mock tests. Answer one correctly and it leaves the list.")}
      </p>
      {all.length === 0 ? (
        <p className="mt-6">{t("✓ Không có câu sai nào cần làm lại.", "✓ No mistakes to redo.")}</p>
      ) : (
        <>
          <nav aria-label={t("Lọc theo kỹ năng", "Filter by skill")} className="mt-4 flex flex-wrap gap-2">
            <Link href="/mistakes" aria-current={!skill ? "page" : undefined} className={chip(!skill)}>
              {t("Tất cả", "All")} {all.length}
            </Link>
            {SKILLS.map((s) => {
              const n = all.filter((i) => skillOf(i) === s).length;
              return n || s === skill ? (
                <Link key={s} href={`/mistakes?skill=${s}`} aria-current={s === skill ? "page" : undefined} className={chip(s === skill)}>
                  {t(SKILL_NAMES[s], SKILL_NAMES_EN[s])} {n}
                </Link>
              ) : null;
            })}
          </nav>
          {items.length === 0 ? (
            <p className="mt-6">{t("✓ Kỹ năng này không còn câu sai.", "✓ No mistakes left for this skill.")}</p>
          ) : (
            // key theo lượt làm mới nhất: bấm "Làm tiếp" tải lại danh sách thì bắt đầu lượt mới.
            <MistakeSession key={`${skill}-${attempts.at(-1)?.id}`} items={items.slice(0, PER_SESSION).map(toClient)} />
          )}
        </>
      )}
    </main>
  );
}
