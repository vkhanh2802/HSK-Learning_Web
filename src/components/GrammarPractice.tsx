"use client";

import { useState, useTransition } from "react";
import { submitGrammar } from "@/app/actions";
import type { ClientGrammarExercise } from "@/lib/grammar";
import { useT } from "./LangProvider";

type Result = { correct: boolean; answer: number | string; explain?: string };

const optionClass = (r: Result | undefined, i: number, picked: number | undefined) =>
  !r
    ? "hover:bg-muted hover:-translate-y-0.5"
    : r.answer === i
      ? "animate-pop border-green-600 bg-green-600/15"
      : picked === i
        ? "animate-shake border-accent bg-accent/15"
        : "opacity-50";

/** Sắp xếp câu: bấm từ ở dưới để ghép lên trên, bấm từ đã ghép để trả về. Dùng được bằng bàn phím. */
/** Đổi các từ đã ghép về chỉ số trong `words`; từ lặp lại lấy lần lượt từng vị trí. */
function orderToIndexes(words: string[], order: string[]): number[] {
  const used: number[] = [];
  for (const w of order) {
    const i = words.findIndex((x, k) => x === w && !used.includes(k));
    if (i >= 0) used.push(i);
  }
  return used;
}

export function ReorderSentence({
  words,
  disabled,
  onSubmit,
  onChange,
  initial = [],
}: {
  words: string[];
  disabled: boolean;
  onSubmit?: (order: string[]) => void;
  /** Có onChange (dùng trong đề thi): báo mỗi lần ghép/bỏ từ và không hiện nút Kiểm tra. */
  onChange?: (order: string[]) => void;
  /** Các từ đã ghép trước đó (mở lại đề thi đang làm dở). */
  initial?: string[];
}) {
  // Lưu chỉ số để từ lặp lại (vd. 几 … 几) vẫn phân biệt được.
  const t = useT();
  const [chosen, setChosen] = useState<number[]>(() => orderToIndexes(words, initial));
  const remaining = words.map((w, i) => ({ w, i })).filter(({ i }) => !chosen.includes(i));
  const chip = "rounded border border-border px-3 py-1.5 text-xl disabled:opacity-40";
  const update = (next: number[]) => {
    setChosen(next);
    onChange?.(next.map((i) => words[i]));
  };

  return (
    <div>
      <div
        aria-label={t("Câu đang ghép", "Sentence so far")}
        className="flex min-h-14 flex-wrap items-center gap-2 rounded border border-dashed border-border p-2"
        lang="zh-CN"
      >
        {chosen.length === 0 && <span className="text-sm opacity-60">{t("Bấm các từ bên dưới theo đúng thứ tự…", "Tap the words below in the right order…")}</span>}
        {chosen.map((i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={t(`Bỏ ${words[i]}`, `Remove ${words[i]}`)}
            onClick={() => update(chosen.filter((x) => x !== i))}
            className={`${chip} animate-chip bg-muted hover:border-brush/50`}
          >
            {words[i]}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2" lang="zh-CN">
        {remaining.map(({ w, i }) => (
          <button key={i} type="button" disabled={disabled} onClick={() => update([...chosen, i])} className={`${chip} animate-chip hover:bg-muted hover:-translate-y-0.5`}>
            {w}
          </button>
        ))}
      </div>
      {!onChange && (
        <button
          type="button"
          disabled={disabled || remaining.length > 0}
          onClick={() => onSubmit?.(chosen.map((i) => words[i]))}
          className="mt-3 rounded bg-accent px-4 py-2 font-semibold text-background disabled:opacity-40"
        >
          {t("Kiểm tra", "Check")}
        </button>
      )}
    </div>
  );
}

/** Bài tập của một điểm ngữ pháp; chấm từng câu ở server. */
export default function GrammarPractice({ pointId, exercises }: { pointId: number; exercises: ClientGrammarExercise[] }) {
  const t = useT();
  const [results, setResults] = useState<Record<number, Result>>({});
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const answer = (ei: number, response: number | string[]) => {
    if (typeof response === "number") setPicked((p) => ({ ...p, [ei]: response }));
    startTransition(async () => {
      try {
        const r = await submitGrammar({ pointId, exercise: ei, response });
        setResults((rs) => ({ ...rs, [ei]: r }));
        setError(null);
      } catch {
        setError(t("Không chấm được, thử lại.", "Could not grade, please try again."));
      }
    });
  };

  const done = Object.keys(results).length;
  const score = Object.values(results).filter((r) => r.correct).length;

  return (
    <section className="mt-8">
      <h2 className="text-2xl">{t("Bài tập", "Exercises")}</h2>
      <ol className="motion-stagger mt-3 space-y-4">
        {exercises.map((ex, ei) => {
          const r = results[ei];
          const locked = !!r || pending;
          return (
            <li key={ei} className="motion-enter rounded border border-border bg-muted/25 p-4">
              <p className="mb-2 text-sm opacity-75">
                {t("Câu", "Question")} {ei + 1} ·{" "}
                {ex.type === "choose" ? t("Chọn đáp án đúng", "Choose the right answer") : ex.type === "reorder" ? t("Sắp xếp thành câu", "Reorder into a sentence") : t("Tìm câu SAI", "Find the WRONG sentence")}
              </p>

              {ex.type === "choose" && (
                <>
                  <p lang="zh-CN" className="text-xl">
                    {ex.prompt.hanzi}
                  </p>
                  <p className="text-sm opacity-75">{ex.prompt.vi}</p>
                </>
              )}
              {ex.type === "reorder" && <p className="mb-2 text-sm">{t("Nghĩa:", "Meaning:")} {ex.vi}</p>}

              {ex.type === "reorder" ? (
                <ReorderSentence words={ex.words} disabled={locked} onSubmit={(order) => answer(ei, order)} />
              ) : (
                <div className="mt-3 flex flex-wrap gap-2" lang="zh-CN">
                  {ex.options.map((o, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={locked}
                      onClick={() => answer(ei, i)}
                      className={`rounded border border-border px-4 py-2 text-lg ${optionClass(r, i, picked[ei])}`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              )}

              {r && (
                <p role="status" className="animate-pop mt-2 text-sm">
                  {r.correct ? t("✓ Chính xác! ", "✓ Correct! ") : t("✗ Chưa đúng. ", "✗ Not quite. ")}
                  {ex.type === "reorder" && (
                    <>
                      {t("Đáp án:", "Answer:")} <span lang="zh-CN">{r.answer}</span>
                    </>
                  )}
                  {r.explain}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <p role="alert" className="mt-2 font-semibold">
          {error}
        </p>
      )}
      {done === exercises.length && (
        <p role="status" className="mt-4 text-lg font-semibold">
          {t(`Kết quả: ${score}/${exercises.length} câu đúng`, `Result: ${score}/${exercises.length} correct`)}
        </p>
      )}
    </section>
  );
}
