import Form from "next/form";
import Link from "next/link";
import AddWordButton from "@/components/AddWordButton";
import AudioButton from "@/components/AudioButton";
import { prisma } from "@/lib/db";
import { meaning, tr } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
import { searchWords } from "@/lib/search";
import { requireUserId } from "@/lib/session";
import { getWords } from "@/lib/words";

export const dynamic = "force-dynamic";

const LIMIT = 50;

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const lang = await getLang();
  const userId = await requireUserId();
  const t = tr(lang);
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 100);

  // Kho chỉ ~1.200 từ nên lọc ở JS: SQLite không so được pinyin/tiếng Việt bỏ dấu.
  const rows = q
    ? await prisma.word.findMany({ select: { id: true, hanzi: true, pinyin: true, meaningVi: true, meaningEn: true, levelId: true }, orderBy: { id: "asc" } })
    : [];
  const ids = searchWords(rows.map((w) => ({ ...w, meaning: meaning(lang, w) })), q);
  const shown = ids.slice(0, LIMIT);
  const [words, cards] = await Promise.all([
    getWords(shown),
    prisma.reviewCard.findMany({ where: { userId, itemType: "word", itemId: { in: shown } }, distinct: ["itemId"], select: { itemId: true } }),
  ]);
  const inReview = new Set(cards.map((c) => c.itemId));
  const levelOf = new Map(rows.map((w) => [w.id, w.levelId]));

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Tra từ", "Dictionary")}</h1>
      <Form action="/search" role="search" className="mt-4 flex max-w-xl gap-2">
        <input
          key={q}
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          autoFocus={!q}
          autoComplete="off"
          aria-label={t("Chữ Hán, pinyin hoặc nghĩa", "Characters, pinyin or meaning")}
          placeholder={t("喜欢, xihuan, thích…", "喜欢, xihuan, to like…")}
          className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2 text-lg"
        />
        <button type="submit" className="rounded bg-accent px-4 py-2 font-semibold text-background">
          {t("Tra", "Search")}
        </button>
      </Form>

      {q ? (
        <p role="status" className="mt-4 text-sm opacity-75">
          {ids.length === 0
            ? t(`Không có từ nào khớp “${q}” trong vốn từ HSK1–4.`, `No HSK1–4 word matches “${q}”.`)
            : ids.length > LIMIT
              ? t(`${ids.length} từ khớp, hiện ${LIMIT} từ sát nhất.`, `${ids.length} matches, showing the closest ${LIMIT}.`)
              : t(`${ids.length} từ khớp.`, `${ids.length} ${ids.length === 1 ? "match" : "matches"}.`)}
        </p>
      ) : (
        <p className="mt-4 text-sm opacity-75">
          {t("Pinyin gõ có dấu, không dấu hoặc kèm số thanh (xi3huan) đều được. Dán cả câu chữ Hán để tách từ.", "Type pinyin with tone marks, without them, or with tone numbers (xi3huan). Paste a Chinese sentence to split it into words.")}
        </p>
      )}

      <ul className="mt-4 grid gap-3">
        {words.map((w) => (
          <li key={w.id} className="rounded border border-border bg-muted/35 p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span lang="zh-CN" className="text-3xl">
                {w.hanzi}
              </span>
              <AudioButton text={w.hanzi} />
              <span className="text-lg">{w.pinyin}</span>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs">HSK{levelOf.get(w.id)}</span>
              <span className="ml-auto">
                <AddWordButton wordId={w.id} inReview={inReview.has(w.id)} />
              </span>
            </div>
            <p className="mt-1">
              {w.meaning} {w.pos && <span className="text-sm opacity-75">({w.pos})</span>}
            </p>
            {w.example && (
              <p className="mt-2 text-sm">
                <span lang="zh-CN" className="text-base">
                  {w.example.hanzi}
                </span>{" "}
                <span className="opacity-75">{w.example.pinyin}</span> {w.example.vi}
              </p>
            )}
            <p className="mt-2 text-sm">
              {t("Tập viết:", "Practise writing:")}{" "}
              {w.chars.map((c, i) => (
                <Link key={i} href={`/write/${c.char}`} lang="zh-CN" className="mr-2 text-lg underline decoration-brush decoration-2 underline-offset-4">
                  {c.char}
                </Link>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
