import Link from "next/link";
import ReviewFilter from "@/components/ReviewFilter";
import ReviewSession, { type ReviewItem } from "@/components/ReviewSession";
import { prisma } from "@/lib/db";
import { getT } from "@/lib/lang-server";
import { spreadSiblings } from "@/lib/plan";
import { getToday } from "@/lib/planData";
import { REVIEW_SKILLS, SKILL_MODES, reviewScopes } from "@/lib/reviewScope";
import { requireUserId } from "@/lib/session";
import { SKILL_NAMES, SKILL_NAMES_EN } from "@/lib/stats";
import { charSounds } from "@/lib/syllables";
import { getWords } from "@/lib/words";

export const dynamic = "force-dynamic";

const LIMIT = 100; // số thẻ tối đa một lượt

/** Trang mở ra là danh sách phần để chọn; có ?scope=due | topic-… | lesson-… mới ra thẻ. */
export default async function Page({ searchParams }: { searchParams: Promise<{ more?: string; skill?: string; scope?: string }> }) {
  const t = await getT();
  const userId = await requireUserId();
  const now = new Date();
  const query = await searchParams;
  // ?more=1: người học muốn ôn thêm dù đã đủ chỉ tiêu hôm nay.
  const more = query.more === "1";
  const skill = REVIEW_SKILLS.find((s) => s === query.skill);
  const [today, lessons, learned] = await Promise.all([
    getToday(userId, now),
    prisma.lesson.findMany({
      orderBy: [{ levelId: "asc" }, { order: "asc" }],
      select: { id: true, levelId: true, order: true, title: true, topic: true, items: { where: { itemType: "word" }, select: { itemId: true } } },
    }),
    prisma.reviewCard.findMany({ where: { userId, itemType: "word", suspended: false }, distinct: ["itemId"], select: { itemId: true } }),
  ]);
  const scopes = reviewScopes(lessons, new Set(learned.map((c) => c.itemId)));
  const scope = [...scopes.topics, ...scopes.lessons].find((s) => s.value === query.scope);

  const header = (
    <>
      <h1 className="text-2xl font-bold">{t("Ôn tập", "Review")}</h1>
      {learned.length > 0 && (
        <ReviewFilter
          skill={skill ?? ""}
          scope={scope?.value ?? (query.scope === "due" ? "due" : "")}
          skills={[{ value: "", label: t("Tất cả", "All") }, ...REVIEW_SKILLS.map((s) => ({ value: s, label: t(SKILL_NAMES[s], SKILL_NAMES_EN[s]) }))]}
        />
      )}
    </>
  );
  const href = (value: string) => `/review?${new URLSearchParams({ ...(skill && { skill }), scope: value })}`;

  if (!scope && query.scope !== "due") {
    const due = await prisma.reviewCard.findMany({
      where: { userId, suspended: false, itemType: "word", due: { lte: now }, ...(skill && { mode: SKILL_MODES[skill] }) },
      select: { itemId: true },
    });
    const tile = (value: string, title: string, wordIds: number[], sub?: string) => {
      const ids = new Set(wordIds);
      const n = due.filter((c) => ids.has(c.itemId)).length;
      return (
        <li key={value}>
          <Link href={href(value)} className="flex h-full items-center justify-between gap-3 rounded border border-border bg-muted/35 p-4 hover:bg-muted">
            <span>
              {sub && <span className="text-sm opacity-75">{sub}</span>}
              <span className="block font-semibold">{title}</span>
              <span className="text-sm opacity-75">
                {wordIds.length} {t("từ", "words")}
              </span>
            </span>
            {n > 0 && <span className="shrink-0 whitespace-nowrap rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-medium text-accent">{t(`${n} thẻ đến hạn`, `${n} due`)}</span>}
          </Link>
        </li>
      );
    };
    return (
      <main className="p-8">
        {header}
        {learned.length === 0 ? (
          <p className="mt-4">
            {t("Bạn chưa có từ nào để ôn.", "You have no words to review yet.")}{" "}
            <Link href="/learn/1" className="underline decoration-brush decoration-2 underline-offset-4">
              {t("Học bài mới", "Learn a new lesson")}
            </Link>
          </p>
        ) : (
          <>
            <Link href={href("due")} className="mt-4 block rounded border border-border bg-muted/60 p-4 hover:bg-muted">
              <span className="block font-semibold">{t("Thẻ đến hạn", "Due cards")}</span>
              <span className="text-sm opacity-75">{due.length > 0 ? t(`${due.length} thẻ, từ mọi bài đã học`, `${due.length} cards from every lesson you studied`) : t("Không có thẻ nào đến hạn", "No cards are due")}</span>
            </Link>
            <h2 className="mt-6 text-lg font-semibold">{t("Theo chủ đề", "By topic")}</h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">{scopes.topics.map((s) => tile(s.value, t(s.topic.vi, s.topic.en), s.wordIds))}</ul>
            {[...Map.groupBy(scopes.lessons, (s) => s.lesson.levelId)].map(([level, list]) => (
              <section key={level}>
                <h2 className="mt-6 text-lg font-semibold">
                  {t("Theo bài", "By lesson")} · HSK{level}
                </h2>
                <ul className="mt-2 grid gap-3 sm:grid-cols-2">{list.map((s) => tile(s.value, s.lesson.title, s.wordIds, `${t("Bài", "Lesson")} ${s.lesson.order}`))}</ul>
              </section>
            ))}
          </>
        )}
      </main>
    );
  }

  // Chọn bài/chủ đề thì ôn cả thẻ chưa đến hạn (thẻ đến hạn ra trước); còn lại chỉ ôn thẻ đến hạn.
  const found = await prisma.reviewCard.findMany({
    where: {
      userId,
      suspended: false,
      itemType: "word",
      ...(scope ? { itemId: { in: scope.wordIds } } : { due: { lte: now } }),
      ...(skill && { mode: SKILL_MODES[skill] }),
    },
    orderBy: [{ due: "asc" }, { id: "asc" }],
    select: { id: true, itemId: true, mode: true, due: true },
  });
  const ordered = [...spreadSiblings(found.filter((c) => c.due <= now)), ...spreadSiblings(found.filter((c) => c.due > now))];
  // Tự chọn phần để ôn thì không áp chỉ tiêu ngày.
  const cards = ordered.slice(0, more || scope || skill ? LIMIT : Math.min(LIMIT, today.reviewLeft));
  const left = found.length - cards.length;
  const words = new Map((await getWords([...new Set(cards.map((c) => c.itemId))])).map((w) => [w.id, w]));

  // Thẻ nghe: 3 phương án nhiễu là từ cùng cấp, cùng số chữ nếu đủ (khó đoán theo độ dài).
  // Bốc ngẫu nhiên ở server để client không bị lệch khi hydrate.
  const pool = await prisma.word.findMany({ select: { id: true, hanzi: true, levelId: true } });
  const distractors = (word: { id: number; hanzi: string }) => {
    const level = pool.find((p) => p.id === word.id)?.levelId;
    const same = pool.filter((p) => p.levelId === level && p.id !== word.id);
    const sameLen = same.filter((p) => [...p.hanzi].length === [...word.hanzi].length);
    const from = sameLen.length >= 3 ? sameLen : same;
    return [...from].sort(() => Math.random() - 0.5).slice(0, 3).map((p) => p.hanzi);
  };

  const items: ReviewItem[] = cards.flatMap((c) => {
    const word = words.get(c.itemId);
    if (!word) return [];
    const mode = skill === "speaking" ? "speak" : (c.mode as ReviewItem["mode"]);
    const options =
      mode === "listen" ? [word.hanzi, ...distractors(word)].sort(() => Math.random() - 0.5) : undefined;
    return [{ cardId: c.id, mode, word, options }];
  });

  return (
    <main className="p-8">
      {header}
      <p className="mt-4 flex flex-wrap items-baseline gap-x-3">
        <Link href={skill ? `/review?skill=${skill}` : "/review"} className="text-sm opacity-75">
          ← {t("Chọn phần khác", "Choose another set")}
        </Link>
        <span className="font-semibold">
          {!scope ? t("Thẻ đến hạn", "Due cards") : "topic" in scope ? t(scope.topic.vi, scope.topic.en) : `HSK${scope.lesson.levelId} · ${t("Bài", "Lesson")} ${scope.lesson.order}: ${scope.lesson.title}`}
        </span>
      </p>
      {items.length === 0 && found.length > 0 ? (
        <p className="mt-4">
          {t(`✓ Đã đủ chỉ tiêu ${today.plan.reviews} thẻ hôm nay. Còn ${found.length} thẻ đến hạn, để ngày mai cũng được.`, `✓ You reached today’s goal of ${today.plan.reviews} cards. ${found.length} cards are still due; they can wait until tomorrow.`)}{" "}
          <Link href="/review?scope=due&more=1" className="underline decoration-brush decoration-2 underline-offset-4">
            {t("Ôn thêm", "Review more")}
          </Link>
        </p>
      ) : items.length === 0 && skill ? (
        <p className="mt-4">
          {t("Kỹ năng này không có thẻ nào đến hạn. Chọn phần khác để ôn trước hạn.", "No cards are due for this skill. Choose another set to review ahead of time.")}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-4">
          {t("Không có thẻ nào đến hạn.", "No cards are due.")}{" "}
          <Link href="/learn/1" className="underline decoration-brush decoration-2 underline-offset-4">
            {t("Học bài mới", "Learn a new lesson")}
          </Link>
        </p>
      ) : (
        <ReviewSession
          // Có `due` để ôn lại đúng các thẻ vừa xong vẫn bắt đầu lượt mới.
          key={`${skill}-${cards.map((c) => `${c.id}.${c.due.getTime()}`).join()}`}
          items={items}
          left={left}
          again={!!scope || (!!skill && left > 0)}
          sounds={skill === "speaking" ? charSounds() : undefined}
        />
      )}
    </main>
  );
}
