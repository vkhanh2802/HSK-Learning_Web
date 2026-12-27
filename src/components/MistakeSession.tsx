"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { redoMistake } from "@/app/actions";
import { ItemPrompt, correctAnswer } from "@/components/ItemReview";
import { useT } from "@/components/LangProvider";
import { ItemBody, PassageText } from "@/components/MockTestRunner";
import type { ClientMockItem, FullItem, Response } from "@/lib/mockData";
import { speakLines } from "@/lib/tts";

const primary = "rounded bg-accent px-4 py-2 font-semibold text-background hover:opacity-90 disabled:opacity-40";

const isBlank = (v: Response | undefined) => v === undefined || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

/** Làm lại từng câu sai; chấm ở server, đáp án chỉ về sau khi trả lời. */
export default function MistakeSession({ items }: { items: ClientMockItem[] }) {
  const t = useT();
  const router = useRouter();
  const [i, setI] = useState(0);
  const [value, setValue] = useState<Response | undefined>();
  const [result, setResult] = useState<{ correct: boolean; item: FullItem } | null>(null);
  const [fixed, setFixed] = useState(0);
  const [showPinyin, setShowPinyin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const item = items[i];
  if (!item)
    return (
      <div role="status" className="animate-pop mt-6 max-w-2xl rounded border border-border bg-muted/60 p-5">
        <p className="text-lg font-medium">{t(`Xong lượt này: đúng ${fixed}/${items.length} câu.`, `Round finished: ${fixed}/${items.length} correct.`)}</p>
        <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={`${primary} mt-3`}>
          {t("Xem các câu còn lại", "See what’s left")}
        </button>
      </div>
    );

  const audio = item.kind === "ex" && "audio" in item.exercise.payload ? item.exercise.payload.audio : null;

  const check = () =>
    startTransition(async () => {
      try {
        const r = await redoMistake({ ref: item.ref, response: value! });
        setResult(r);
        if (r.correct) setFixed((n) => n + 1);
        setError(null);
      } catch {
        setError(t("Không chấm được, thử lại.", "Could not grade, please try again."));
      }
    });

  const next = () => {
    setResult(null);
    setValue(undefined);
    setError(null);
    setI(i + 1);
  };

  return (
    <section className="mt-6 max-w-2xl">
      <div className="flex items-center justify-between text-sm">
        <span className="opacity-75">
          {t("Câu", "Question")} {i + 1}/{items.length} · {t("Đúng", "Correct")} {fixed}
        </span>
        <button
          type="button"
          aria-pressed={showPinyin}
          onClick={() => setShowPinyin(!showPinyin)}
          className={`rounded border border-border px-3 py-1 ${showPinyin ? "bg-accent text-background" : "hover:bg-muted"}`}
        >
          Pinyin
        </button>
      </div>

      <div key={item.ref} className="animate-card-swap mt-3 rounded border border-border bg-muted/25 p-5">
        {item.kind === "pq" && <PassageText lines={item.passage.lines} showPinyin={showPinyin} />}
        {/* fieldset khoá mọi nút và ô nhập sau khi đã chấm. */}
        <fieldset disabled={pending || result !== null} className="min-w-0">
          <ItemBody
            item={item}
            value={value}
            set={setValue}
            showPinyin={showPinyin}
            playsLeft={Infinity}
            play={async () => {
              const ok = audio && await speakLines(audio.map((l) => ({ text: l.hanzi, speaker: l.speaker })));
              setError(ok ? null : t("Máy chưa có giọng đọc tiếng Trung.", "This device has no Chinese voice."));
            }}
          />
        </fieldset>

        {result && (
          <div className="animate-pop mt-4 rounded-lg bg-muted/70 p-3.5">
            <p role="status" className="font-semibold">
              {result.correct ? t("✓ Chính xác! Câu này rời khỏi sổ.", "✓ Correct! It leaves the list.") : t("✗ Chưa đúng, câu này ở lại sổ.", "✗ Not quite, it stays on the list.")}
            </p>
            {!result.correct && (
              <p className="mt-1">
                {t("Đáp án:", "Correct answer:")} <strong lang="zh-CN">{correctAnswer(result.item, t)}</strong>
              </p>
            )}
            <div className="mt-2">
              <ItemPrompt item={result.item} tx={t} />
            </div>
            {result.item.kind === "gr" && (
              <Link href={`/grammar/${result.item.pointId}`} target="_blank" className="mt-2 inline-block text-sm underline decoration-brush decoration-2 underline-offset-4">
                {t("Xem lại điểm ngữ pháp", "Review this grammar point")}
              </Link>
            )}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 font-semibold">
          {error}
        </p>
      )}
      {result ? (
        <button type="button" onClick={next} className={`${primary} mt-4`}>
          {i < items.length - 1 ? t("Câu tiếp →", "Next question →") : t("Xem kết quả", "See results")}
        </button>
      ) : (
        <button type="button" disabled={pending || isBlank(value)} onClick={check} className={`${primary} mt-4`}>
          {t("Kiểm tra", "Check")}
        </button>
      )}
    </section>
  );
}
