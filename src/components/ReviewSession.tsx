"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { reviewCard } from "@/app/actions";
import AudioButton from "@/components/AudioButton";
import { useT } from "@/components/LangProvider";
import StrokeQuiz from "@/components/StrokeQuiz";
import { alignSpeech, matchesDictation } from "@/lib/compare";
import { recognizeOnce, speechErrorMessage, speechRecognitionSupported } from "@/lib/speech";
import { writeGrade, type Grade } from "@/lib/srs";
import { speak } from "@/lib/tts";
import type { WordView } from "@/lib/words";

export type ReviewItem = {
  cardId: number;
  mode: "recognize" | "listen" | "write" | "recall" | "speak"; // speak: thẻ recall trả lời bằng miệng
  word: WordView;
  options?: string[]; // thẻ nghe: các chữ để chọn (đã gồm đáp án)
};

/** Thẻ nhớ lại: xem nghĩa, gõ chữ Hán hoặc pinyin (dấu thanh tuỳ ý). */
function RecallFront({ word, onDone }: { word: WordView; onDone: (input: string, ok: boolean) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onDone(text, matchesDictation(text, word));
      }}
    >
      <p className="text-sm opacity-75">{t("Gõ từ có nghĩa", "Type the word meaning")}</p>
      <p className="mt-1 text-2xl">{word.meaning}</p>
      {word.pos && <p className="text-sm opacity-75">({word.pos})</p>}
      <label htmlFor="recall-input" className="sr-only">
        {t("Chữ Hán hoặc pinyin", "Characters or pinyin")}
      </label>
      <input
        id="recall-input"
        autoFocus
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("chữ Hán hoặc pinyin", "characters or pinyin")}
        className="mt-3 w-full max-w-xs rounded border border-border bg-background px-3 py-2 text-center text-xl"
      />
      <button type="submit" disabled={!text.trim()} className="mt-2 block w-full rounded border border-border px-4 py-2 hover:bg-muted disabled:opacity-40">
        {t("Kiểm tra", "Check")} <kbd className="text-sm opacity-75">Enter</kbd>
      </button>
    </form>
  );
}

const noSubscribe = () => () => {};

/**
 * Thẻ nói: xem nghĩa, nói từ đó. Máy nghe ra thì tính đúng; nghe không ra thì cho nói lại hoặc lật thẻ tự chấm,
 * vì nhận diện từ ngắn hay sai.
 */
function SpeakFront({ word, sounds, onHeard }: { word: WordView; sounds: Record<string, string[]>; onHeard: () => void }) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const alive = useRef(true);
  const stop = useRef<() => void>(() => {});
  // Server không biết trình duyệt có hỗ trợ không: giả định có, client đọc giá trị thật sau hydrate.
  const canRecognize = useSyncExternalStore(noSubscribe, speechRecognitionSupported, () => true);

  // Lật thẻ giữa lúc đang nghe: tắt micro và bỏ kết quả.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current();
    };
  }, []);

  const listen = async () => {
    setNote(null);
    setListening(true);
    try {
      const r = recognizeOnce();
      stop.current = r.stop;
      const heard = await r.result;
      if (!alive.current) return;
      if (alignSpeech(word.hanzi, heard, sounds).score === 1) return onHeard();
      setNote(heard ? t(`Máy nghe được “${heard}”. Nói lại, hoặc hiện đáp án để tự chấm.`, `Heard “${heard}”. Try again, or show the answer and grade yourself.`) : speechErrorMessage("no-speech", t));
    } catch (e) {
      if (alive.current) setNote(speechErrorMessage((e as Error).message, t));
    }
    setListening(false);
  };

  return (
    <div>
      <p className="text-sm opacity-75">{t("Nói từ có nghĩa", "Say the word meaning")}</p>
      <p className="mt-1 text-2xl">{word.meaning}</p>
      {word.pos && <p className="text-sm opacity-75">({word.pos})</p>}
      {canRecognize ? (
        <button
          type="button"
          onClick={() => (listening ? stop.current() : listen())}
          className={`${listening ? "animate-mic-pulse " : ""}mt-4 rounded bg-accent px-4 py-2 font-semibold text-background`}
        >
          {listening ? t("⏹ Đang nghe… bấm để dừng", "⏹ Listening… tap to stop") : t("🎙 Nói", "🎙 Speak")}
        </button>
      ) : (
        <p className="mt-4 text-sm opacity-75">
          {t("Trình duyệt này không nhận diện được giọng nói. Nói to từ đó, rồi hiện đáp án để tự chấm.", "This browser has no speech recognition. Say the word aloud, then show the answer and grade yourself.")}
        </p>
      )}
      {note && (
        <p role="status" className="mt-3 text-sm">
          {note}
        </p>
      )}
    </div>
  );
}

/** Thẻ viết: viết lần lượt từng chữ của từ, không có mẫu; báo tổng số lần sai khi xong. */
function WriteFront({ word, onDone }: { word: WordView; onDone: (mistakes: number) => void }) {
  const t = useT();
  const chars = [...word.hanzi];
  const [i, setI] = useState(0);
  const [total, setTotal] = useState(0);
  return (
    <div>
      <p className="text-sm opacity-75">{t("Viết từ này", "Write this word")}</p>
      <p className="mt-1 text-xl">{word.pinyin}</p>
      <p className="text-lg">{word.meaning}</p>
      {chars.length > 1 && (
        <p className="mt-2 text-sm opacity-75">
          {t("Chữ", "Character")} {i + 1}/{chars.length}
        </p>
      )}
      <div className="mt-2 flex justify-center">
        <StrokeQuiz
          key={i}
          char={chars[i]}
          mode="blind"
          size={220}
          onComplete={(m) => {
            const sum = total + m;
            setTotal(sum);
            if (i < chars.length - 1) setI(i + 1);
            else onDone(sum);
          }}
        />
      </div>
    </div>
  );
}

// Thẻ có làm bài (gõ, chọn, viết) lấy điểm từ kết quả; thẻ chỉ xem thì máy không biết nên người học tự bấm Quên/Nhớ.
const FORGOT: Grade = 1;
const GOT_IT: Grade = 3;

// Thẻ chấm xong mà FSRS hẹn lại trong khoảng này thì ôn lại ngay trong lượt hiện tại.
const REQUEUE_MS = 10 * 60_000;

/**
 * `left`: số thẻ còn lại ngoài lượt này. `again`: đang ôn một phần tự chọn, làm xong thì mời ôn tiếp phần đó.
 * `sounds`: chữ -> âm, chỉ cần cho thẻ nói.
 */
export default function ReviewSession({ items, left, again = false, sounds = {} }: { items: ReviewItem[]; left: number; again?: boolean; sounds?: Record<string, string[]> }) {
  const t = useT();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [queue, setQueue] = useState(items);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [suggested, setSuggested] = useState<{ grade: Grade; note: string } | null>(null);
  const shownAt = useRef(0);

  // Lật thẻ; thẻ viết/nghe mà lật trước khi làm xong coi như chưa nhớ.
  const flip = useCallback(() => {
    setFlipped(true);
    const mode = queue[0]?.mode;
    setSuggested(
      (s) =>
        s ??
        (mode === "write" || mode === "recall"
          ? { grade: 1, note: mode === "write" ? t("Chưa viết xong.", "Not finished.") : t("Chưa trả lời.", "No answer.") }
          : mode === "listen" && queue[0]?.options
            ? { grade: 1, note: t("Chưa chọn.", "Nothing chosen.") }
            : null),
    );
  }, [queue, t]);

  const current = queue[0];

  useEffect(() => {
    shownAt.current = Date.now();
    if (current?.mode === "listen") speak(current.word.hanzi);
  }, [current, reviewed]); // reviewed: chạy lại cả khi thẻ duy nhất được xếp lại cuối hàng

  const rate = useCallback(
    async (grade: 1 | 2 | 3 | 4) => {
      if (!current || busy) return;
      setBusy(true);
      try {
        const due = await reviewCard({ cardId: current.cardId, grade, durationMs: Date.now() - shownAt.current, spoken: current.mode === "speak" });
        const soon = new Date(due).getTime() - Date.now() < REQUEUE_MS;
        setQueue((q) => (soon ? [...q.slice(1), q[0]] : q.slice(1)));
        setReviewed((n) => n + 1);
        setFlipped(false);
        setSuggested(null);
        setError(null);
      } catch {
        setError(t("Không lưu được kết quả, thử lại.", "Could not save the result, please try again."));
      } finally {
        setBusy(false);
      }
    },
    [current, busy, t],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; // đang gõ đáp án
      if (e.key === " " && !flipped) {
        e.preventDefault();
        flip();
      } else if (flipped && !suggested && (e.key === "1" || e.key === "ArrowLeft")) {
        e.preventDefault();
        rate(FORGOT);
      } else if (flipped && (e.key === " " || e.key === "ArrowRight" || (!suggested && e.key === "2"))) {
        // Đang focus nút Quên/Nhớ thì Space bấm đúng nút đó.
        if (e.key === " " && e.target instanceof HTMLElement && e.target.dataset.grade) return;
        e.preventDefault();
        rate(suggested?.grade ?? GOT_IT);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate, flip, suggested]);

  if (!current)
    return (
      <div role="status" className="animate-pop mt-6 rounded border border-border bg-muted/60 p-5 text-lg font-medium">
        <p>{t(`✓ Xong! Bạn đã ôn ${reviewed} lượt thẻ.`, `✓ Done! You reviewed ${reviewed} cards.`)}</p>
        {again ? (
          <p className="mt-2 text-base font-normal">
            {left > 0 && t(`Còn ${left} thẻ khác trong phần này. `, `${left} other cards in this set. `)}
            <button type="button" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())} className="underline decoration-brush decoration-2 underline-offset-4 disabled:opacity-40">
              {left > 0 ? t("Ôn tiếp", "Keep going") : t("Ôn lại phần này", "Review this set again")}
            </button>
          </p>
        ) : left > 0 && (
          <p className="mt-2 text-base font-normal">
            {t(`Còn ${left} thẻ đến hạn.`, `${left} more cards are due.`)}{" "}
            <Link href="/review?scope=due&more=1" className="underline decoration-brush decoration-2 underline-offset-4">
              {t("Ôn thêm", "Review more")}
            </Link>
          </p>
        )}
      </div>
    );

  const w = current.word;
  const totalSession = reviewed + queue.length;
  const pct = totalSession ? (reviewed / totalSession) * 100 : 0;
  return (
    <section className="mt-6 max-w-xl">
      <div className="flex items-center justify-between text-sm opacity-75">
        <span>{t(`Còn ${queue.length} thẻ · Đã ôn ${reviewed}`, `${queue.length} left · ${reviewed} reviewed`)}</span>
        <span className="tabular-nums">{Math.round(pct)}%</span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="progress-fill h-full rounded-full bg-brush" style={{ width: `${pct}%` }} />
      </div>
      {/* Thẻ dạng cuốn sách: bìa (mặt trước) mở ra khi lật thẻ. Dựa trên "Card" của eslam-hany (Uiverse.io, MIT). */}
      <div key={`${current.cardId}-${reviewed}`} className={`uv-book mt-4 ${flipped ? "is-open" : ""}`}>
        <div className="uv-book-page">
        {flipped && (
          <div className="animate-pop">
            {suggested && (
              <p
                role="status"
                className={`mb-2 inline-block rounded-full px-3 py-0.5 text-sm font-medium ${
                  suggested.grade === 1 ? "animate-shake bg-accent/15 text-accent" : "bg-green-600/15 text-green-700 dark:text-green-400"
                }`}
              >
                {suggested.note}
              </p>
            )}
            <p lang="zh-CN" className="text-5xl">
              {w.hanzi}
            </p>
            <p className="mt-2 flex items-center justify-center gap-2 text-xl">
              {w.pinyin} {(current.mode === "recognize" || current.mode === "speak") && <AudioButton key={current.cardId} text={w.hanzi} />}
            </p>
            <p className="mt-1 text-lg">{w.meaning}</p>
            {w.example && (
              <div className="mt-3 border-t border-border/70 pt-3 text-sm">
                <p lang="zh-CN">{w.example.hanzi}</p>
                <p className="opacity-75">{w.example.pinyin}</p>
                <p>{w.example.vi}</p>
              </div>
            )}
          </div>
        )}
        </div>
        <div className="uv-book-cover" inert={flipped}>
        {current.mode === "recognize" ? (
          <div>
            <p className="text-sm opacity-75">{t("Đọc chữ, nhớ cách đọc và nghĩa", "Read it, recall the sound and meaning")}</p>
            <p lang="zh-CN" className="mt-3 text-6xl">
              {w.hanzi}
            </p>
          </div>
        ) : current.mode === "speak" ? (
          !flipped && (
            <SpeakFront
              key={`${current.cardId}-${reviewed}`}
              word={w}
              sounds={sounds}
              onHeard={() => {
                setSuggested({ grade: 3, note: t("✓ Đúng", "✓ Correct") });
                setFlipped(true);
              }}
            />
          )
        ) : current.mode === "write" ? (
          (
            <WriteFront
              key={`${current.cardId}-${reviewed}`}
              word={w}
              onDone={(mistakes) => {
                const grade = writeGrade(mistakes);
                setSuggested({ grade, note: t(`Sai ${mistakes} lần.`, `${mistakes} mistakes.`) });
                setFlipped(true);
              }}
            />
          )
        ) : current.mode === "recall" ? (
          (
            <RecallFront
              key={`${current.cardId}-${reviewed}`}
              word={w}
              onDone={(input, ok) => {
                setSuggested(
                  ok
                    ? { grade: 3, note: t("✓ Đúng", "✓ Correct") }
                    : { grade: 1, note: t(`✗ Bạn gõ “${input}”`, `✗ You typed “${input}”`) },
                );
                setFlipped(true);
              }}
            />
          )
        ) : (
          <div>
            <p className="text-sm opacity-75">{current.options ? t("Nghe và chọn từ đúng", "Listen and pick the right word") : t("Nghe và nhớ lại từ", "Listen and recall the word")}</p>
            <div className="mt-3 flex justify-center">
              <AudioButton key={current.cardId} text={w.hanzi} hideText />
            </div>
            {current.options && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                {current.options.map((h) => (
                  <button
                    key={h}
                    type="button"
                    lang="zh-CN"
                    className="rounded border border-border px-3 py-3 text-2xl hover:bg-muted"
                    onClick={() => {
                      setSuggested(
                        h === w.hanzi
                          ? { grade: 3, note: t("✓ Chọn đúng", "✓ Right choice") }
                          : { grade: 1, note: t(`✗ Bạn chọn ${h}`, `✗ You chose ${h}`) },
                      );
                      setFlipped(true);
                    }}
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        </div>
      </div>

      {!flipped ? (
        <button
          type="button"
          className="mt-4 w-full rounded bg-accent px-4 py-3 font-semibold text-background hover:opacity-90"
          onClick={flip}
        >
          {t("Hiện đáp án", "Show answer")} <kbd className="ml-2 text-sm opacity-75">Space</kbd>
        </button>
      ) : !suggested ? (
        <div role="group" aria-label={t("Bạn có nhớ từ này không?", "Did you remember this word?")} className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            data-grade={FORGOT}
            disabled={busy}
            className="rounded border border-border bg-muted px-4 py-3 font-semibold hover:border-brush disabled:opacity-40"
            onClick={() => rate(FORGOT)}
          >
            {t("Quên", "Forgot")} <kbd className="ml-2 text-sm opacity-75">1</kbd>
          </button>
          <button
            type="button"
            data-grade={GOT_IT}
            disabled={busy}
            className="rounded bg-accent px-4 py-3 font-semibold text-background hover:opacity-90 disabled:opacity-40"
            onClick={() => rate(GOT_IT)}
          >
            {t("Nhớ", "Got it")} <kbd className="ml-2 text-sm opacity-75">2</kbd>
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          className="mt-4 w-full rounded bg-accent px-4 py-3 font-semibold text-background hover:opacity-90 disabled:opacity-40"
          onClick={() => rate(suggested.grade)}
        >
          {t("Thẻ tiếp theo", "Next card")} <kbd className="ml-2 text-sm opacity-75">Space</kbd>
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 font-semibold">
          {error}
        </p>
      )}
    </section>
  );
}
