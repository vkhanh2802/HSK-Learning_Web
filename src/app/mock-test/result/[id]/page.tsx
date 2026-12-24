import Link from "next/link";
import { notFound } from "next/navigation";
import { mistakeWords } from "@/app/actions";
import AddMistakes from "@/components/AddMistakes";
import SelfGradeMock from "@/components/SelfGrade";
import { ItemPrompt, correctAnswer, showAnswer } from "@/components/ItemReview";
import { prisma } from "@/lib/db";
import { getLang } from "@/lib/lang-server";
import { tr } from "@/lib/lang";
import { requireUserId } from "@/lib/session";
import { formatDateTime } from "@/lib/time";
import { SKILL_EN, SKILL_VI, type SectionScore } from "@/lib/mock";
import { loadItems, type Response, type Section } from "@/lib/mockData";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const lang = await getLang();
  const userId = await requireUserId();
  const t = tr(lang);
  const skillName = (k: "listening" | "reading" | "writing") => t(SKILL_VI[k], SKILL_EN[k]);
  const id = Number((await params).id);
  const result = Number.isInteger(id) ? await prisma.mockResult.findFirst({ where: { id, mockTest: { userId } }, include: { mockTest: true } }) : null;
  if (!result) notFound();

  const level = result.mockTest.levelId;
  const scores = JSON.parse(result.scores) as { sections: SectionScore[]; total: number; max: number; pass: number; passed: boolean };
  const answers = new Map(
    (JSON.parse(result.answers) as { ref: string; response: Response | null; correct: boolean; pending?: true }[]).map((a) => [a.ref, a]),
  );
  const sections = JSON.parse(result.mockTest.sections) as Section[];
  const items = new Map((await loadItems(sections.flatMap((s) => s.items))).map((i) => [i.ref, i]));
  const words = await mistakeWords(id);
  const waiting = [...answers.values()].filter((a) => a.pending).length;
  let n = 0;

  return (
    <main className="p-8">
      <Link href={`/mock-test/${level}`} className="text-sm opacity-75">
        ← {t("Thi thử", "Mock test")} HSK{level}
      </Link>
      <h1 className="mt-1 text-2xl font-bold">{t("Kết quả thi thử", "Mock test result")} HSK{level}</h1>
      <p className="text-sm opacity-75">{formatDateTime(result.createdAt, lang)}</p>

      <div className="motion-stagger mt-4 flex flex-wrap gap-4">
        {scores.sections.map((s) => (
          <div key={s.skill} className="motion-enter ui-card rounded border border-border bg-muted/35 p-4">
            <p className="text-sm opacity-75">{skillName(s.skill)}</p>
            <p className="text-2xl font-bold tabular-nums">{s.score}</p>
            <p className="text-sm opacity-75">
              {t(`${s.correct}/${s.total} câu đúng`, `${s.correct}/${s.total} correct`)}
            </p>
          </div>
        ))}
        <div className="motion-enter ui-card rounded border border-border bg-muted/35 p-4">
          <p className="text-sm opacity-75">{t("Tổng", "Total")}</p>
          <p className="text-2xl font-bold">
            {scores.total}/{scores.max}
          </p>
          <p className={`font-semibold ${scores.passed ? "text-green-600" : "text-accent"}`}>
            {scores.passed ? t("Đỗ", "Passed") : t("Chưa đỗ", "Not passed")} ({t("cần", "need")} {scores.pass})
          </p>
        </div>
      </div>

      {waiting > 0 && (
        <p role="status" className="mt-4 max-w-2xl rounded border border-accent p-3">
          {t(
            `Điểm tạm tính: còn ${waiting} câu viết chờ bạn tự chấm ở cuối trang, đang tính là sai.`,
            `Provisional score: ${waiting} writing item(s) at the bottom of the page are waiting for you to grade and count as wrong for now.`,
          )}
        </p>
      )}

      <section className="mt-6">
        <h2 className="text-2xl">{t("Từ trong các câu làm sai (chưa có trong ôn tập)", "Words in the questions you missed (not yet in review)")}</h2>
        {words.length === 0 ? (
          <p className="mt-1 opacity-75">{t("Không có từ nào cần thêm.", "No words to add.")}</p>
        ) : (
          <>
            <p lang="zh-CN" className="mt-1 text-lg">
              {words.map((w) => w.hanzi).join("、")}
            </p>
            <AddMistakes resultId={id} count={words.length} />
          </>
        )}
      </section>

      {[...answers.values()].some((a) => !a.correct && !a.pending) && (
        <p className="mt-6">
          <Link href="/mistakes" className="underline decoration-brush decoration-2 underline-offset-4">
            {t("Làm lại các câu sai", "Redo the questions you missed")}
          </Link>
        </p>
      )}

      {sections.map((s) => (
        <section key={s.skill} className="mt-8">
          <h2 className="text-2xl">{t("Phần", "Section:")} {skillName(s.skill)}</h2>
          <ol className="mt-2 space-y-3">
            {s.items.map((ref) => {
              const item = items.get(ref);
              if (!item) return null;
              const a = answers.get(ref);
              n++;
              return (
                <li key={ref} className={`rounded border p-3 ${a?.correct ? "border-border" : "border-accent"}`}>
                  <p className="mb-1 text-sm font-semibold">
                    {t("Câu", "Question")} {n} {a?.pending ? "…" : a?.correct ? "✓" : "✗"}
                  </p>
                  <ItemPrompt item={item} tx={t} />
                  <p className="mt-1 text-sm">
                    {t("Bạn chọn:", "Your answer:")} <span lang="zh-CN">{showAnswer(item, a?.response, t)}</span>
                    {!a?.correct && (
                      <>
                        {" "}
                        · {t("Đáp án:", "Correct:")} <strong lang="zh-CN">{correctAnswer(item, t)}</strong>
                      </>
                    )}
                  </p>
                  {a?.pending && (
                    <div className="mt-2">
                      <SelfGradeMock resultId={id} itemRef={ref} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </main>
  );
}
