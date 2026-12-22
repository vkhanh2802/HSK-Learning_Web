"use client";

import { useState, useTransition } from "react";
import { addWordToReview } from "@/app/actions";
import { useT } from "./LangProvider";

/** Thêm một từ vào ôn tập; từ đã có thẻ thì chỉ hiện trạng thái. */
export default function AddWordButton({ wordId, inReview }: { wordId: number; inReview: boolean }) {
  const t = useT();
  const [added, setAdded] = useState(inReview);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  if (added)
    return (
      <span role="status" className="text-sm opacity-75">
        {t("✓ Trong ôn tập", "✓ In review")}
      </span>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              await addWordToReview(wordId);
              setAdded(true);
            } catch {
              setError(true);
            }
          })
        }
        className="rounded border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-40"
      >
        {t("+ Thêm vào ôn tập", "+ Add to review")}
      </button>
      {error && (
        <span role="alert" className="text-sm">
          {t("Không thêm được, thử lại.", "Could not add, please try again.")}
        </span>
      )}
    </span>
  );
}
