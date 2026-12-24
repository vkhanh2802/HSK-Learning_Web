import Link from "next/link";
import SpeakExam, { type SpeakExamItem } from "@/components/SpeakExam";
import SpeakingPractice, { type SpeakLesson } from "@/components/SpeakingPractice";
import { prisma } from "@/lib/db";
import type { Line, SpeakingExercise } from "@/lib/exercises";
import { getT } from "@/lib/lang-server";
import { SPEAK_BLUEPRINT, shuffle } from "@/lib/mock";
import { charSounds } from "@/lib/syllables";
import { getWords } from "@/lib/words";

export const dynamic = "force-dynamic";

/** Bốc một đề nói theo cấu trúc đề thi. Người học tự chấm nên gửi luôn bài mẫu xuống. */
async function speakExam(level: number): Promise<SpeakExamItem[]> {
  const rows = await prisma.exercise.findMany({ where: { skill: "speaking", levelId: level } });
  const pool = shuffle(rows, Math.random).map((r) => ({
    exercise: { id: r.id, type: r.type, payload: JSON.parse(r.payload) } as SpeakingExercise,
    sample: JSON.parse(r.answer) as Line,
  }));
  return SPEAK_BLUEPRINT[level].flatMap((spec) => pool.filter((p) => p.exercise.payload.task === spec.task).slice(0, spec.count).map((p) => ({ ...p, spec })));
}

export default async function Page({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  const t = await getT();
  const exam = Number((await searchParams).exam);
  if (Object.hasOwn(SPEAK_BLUEPRINT, exam))
    return (
      <main className="p-8">
        <Link href="/speaking" className="text-sm opacity-75">
          ← {t("Luyện nói", "Speaking practice")}
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{t("Đề nói", "Speaking test")} HSK{exam}</h1>
        <p className="mt-1 max-w-2xl text-sm opacity-75">
          {t("Câu nghe chỉ phát một lần. Nói xong, nghe lại bản ghi, so với bài mẫu rồi tự chấm. Bản ghi không được lưu.", "Listening items play once. After speaking, replay your recording, compare it with the model answer and grade yourself. Recordings are not saved.")}
        </p>
        <SpeakExam level={exam} items={await speakExam(exam)} />
      </main>
    );
  const rows = await prisma.lesson.findMany({
    orderBy: [{ levelId: "asc" }, { order: "asc" }],
    include: { items: { where: { itemType: "word" }, orderBy: { order: "asc" } } },
  });
  const words = new Map((await getWords(rows.flatMap((l) => l.items.map((i) => i.itemId)))).map((w) => [w.id, w]));
  const lessons: SpeakLesson[] = rows.map((l) => {
    const ws = l.items.flatMap((i) => words.get(i.itemId) ?? []);
    return {
      id: l.id,
      title: `HSK${l.levelId} · ${t("Bài", "Lesson")} ${l.order}: ${l.title}`,
      words: ws.map((w) => ({ hanzi: w.hanzi, pinyin: w.pinyin, vi: w.meaning })),
      sentences: ws.flatMap((w) => (w.example ? [w.example] : [])),
    };
  });

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">{t("Luyện nói", "Speaking practice")}</h1>
      <p className="mt-1 max-w-2xl text-sm opacity-75">
        {t(
          "Nghe mẫu, bấm 🎙 rồi nói theo. Máy nhận diện giọng nói của trình duyệt (Chrome/Edge, cần mạng) sẽ tô đỏ chữ chưa nghe ra. Máy chấm theo chữ nhận được, chưa chấm được thanh điệu — hãy nghe lại bản ghi để tự so với mẫu.",
          "Listen to the model, press 🎙 and repeat. The browser's speech recognition (Chrome/Edge, needs internet) highlights in red the words it did not hear. It scores the recognised characters only, not tones — replay your recording to compare it with the model yourself.",
        )}
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {t("Theo dạng đề thi:", "Exam format:")}
        {Object.keys(SPEAK_BLUEPRINT).map((l) => (
          <Link key={l} href={`/speaking?exam=${l}`} className="rounded border border-border px-3 py-1 hover:bg-muted">
            {t("Đề nói", "Speaking test")} HSK{l}
          </Link>
        ))}
      </p>
      <SpeakingPractice lessons={lessons} sounds={charSounds()} />
    </main>
  );
}
