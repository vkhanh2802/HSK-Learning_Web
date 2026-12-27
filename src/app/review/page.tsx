import Form from "next/form";
import Link from "next/link";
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

  // Chọn bài/chủ đề thì ôn cả thẻ chưa đến hạn (thẻ đến hạn ra trước); còn lại chỉ ôn thẻ đến hạn.
  const found = await prisma.reviewCard.findMany({
    where: {
      userId,
      suspended: false,
      itemType: "word",
      ...(scope ? { itemId: { in: scope.wordIds } } : { due: { lte: now } }),
      ...(skill && { mode: { in: [...SKILL_MODES[skill]] } }),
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
      <h1 className="text-2xl font-bold">{t("Ôn tập", "Review")}</h1>
      {learned.length > 0 && (
        // key: đổi URL (nút Quay lại, link "Ôn thêm") thì ô chọn khớp lại với phần đang ôn.
        <Form key={`${skill}-${scope?.value}`} action="/review" className="mt-4 max-w-xl space-y-3">
          <fieldset className="flex flex-wrap gap-1.5 text-sm sm:gap-2">
            <legend className="sr-only">{t("Kỹ năng", "Skill")}</legend>
            {([undefined, ...REVIEW_SKILLS] as const).map((s) => (
              <label key={s ?? "all"} className="cursor-pointer">
                <input type="radio" name="skill" value={s ?? ""} defaultChecked={s === skill} className="peer sr-only" />
                <span className="block rounded border border-border px-2 py-1.5 sm:px-3 hover:bg-muted peer-checked:bg-accent peer-checked:text-background peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brush">
                  {s ? t(SKILL_NAMES[s], SKILL_NAMES_EN[s]) : t("Tất cả", "All")}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex gap-2">
            <select
              name="scope"
              defaultValue={scope?.value ?? ""}
              aria-label={t("Bài hoặc chủ đề", "Lesson or topic")}
              className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2"
            >
              <option value="">{t("Mọi bài (thẻ đến hạn)", "All lessons (due cards)")}</option>
              <optgroup label={t("Chủ đề", "Topics")}>
                {scopes.topics.map((s) => (
                  <option key={s.value} value={s.value}>
                    {t(s.topic.vi, s.topic.en)} ({s.wordIds.length} {t("từ", "words")})
                  </option>
                ))}
              </optgroup>
              {[...Map.groupBy(scopes.lessons, (s) => s.lesson.levelId)].map(([level, list]) => (
                <optgroup key={level} label={`HSK${level}`}>
                  {list.map((s) => (
                    <option key={s.value} value={s.value}>
                      {t("Bài", "Lesson")} {s.lesson.order}: {s.lesson.title} ({s.wordIds.length} {t("từ", "words")})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button type="submit" className="shrink-0 rounded bg-accent px-4 py-2 font-semibold text-background hover:opacity-90">
              {t("Ôn", "Review")}
            </button>
          </div>
        </Form>
      )}
      {items.length === 0 && found.length > 0 ? (
        <p className="mt-4">
          {t(`✓ Đã đủ chỉ tiêu ${today.plan.reviews} thẻ hôm nay. Còn ${found.length} thẻ đến hạn, để ngày mai cũng được.`, `✓ You reached today’s goal of ${today.plan.reviews} cards. ${found.length} cards are still due; they can wait until tomorrow.`)}{" "}
          <Link href="/review?more=1" className="underline decoration-brush decoration-2 underline-offset-4">
            {t("Ôn thêm", "Review more")}
          </Link>
        </p>
      ) : items.length === 0 && skill ? (
        <p className="mt-4">
          {t("Kỹ năng này không có thẻ nào đến hạn. Chọn một bài hoặc chủ đề để ôn trước hạn.", "No cards are due for this skill. Pick a lesson or topic to review ahead of time.")}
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
