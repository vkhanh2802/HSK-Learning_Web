"use client";

import { useState, useTransition } from "react";
import { selfGradeMock } from "@/app/actions";
import { useT } from "./LangProvider";

const btn = "rounded border border-border px-3 py-1.5 hover:bg-muted disabled:opacity-40";

/** Hai nút tự chấm Đạt / Chưa đạt sau khi so với bài mẫu. `save` ghi kết quả; lỗi thì cho bấm lại. */
export function SelfGradeButtons({ save }: { save: (correct: boolean) => Promise<unknown> }) {
  const t = useT();
  const [done, setDone] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  if (done !== null) return <p role="status">{done ? t("✓ Đã ghi: Đạt.", "✓ Saved: good enough.") : t("✗ Đã ghi: Chưa đạt.", "✗ Saved: not yet.")}</p>;
  const mark = (correct: boolean) =>
    start(async () => {
      try {
        await save(correct);
        setDone(correct);
        setError(false);
      } catch {
        setError(true);
      }
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm">{t("So với bài mẫu, bạn tự chấm:", "Compared with the model answer, grade yourself:")}</span>
      <button type="button" disabled={pending} onClick={() => mark(true)} className={btn}>
        {t("✓ Đạt", "✓ Good enough")}
      </button>
      <button type="button" disabled={pending} onClick={() => mark(false)} className={btn}>
        {t("✗ Chưa đạt", "✗ Not yet")}
      </button>
      {error && (
        <span role="alert" className="text-sm font-semibold">
          {t("Không lưu được, thử lại.", "Could not save, please try again.")}
        </span>
      )}
    </div>
  );
}

/** Tự chấm một câu viết trong kết quả thi thử. */
export default function SelfGradeMock({ resultId, itemRef }: { resultId: number; itemRef: string }) {
  return <SelfGradeButtons save={(correct) => selfGradeMock({ resultId, ref: itemRef, correct })} />;
}
