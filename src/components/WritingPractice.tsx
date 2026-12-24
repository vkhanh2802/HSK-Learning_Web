"use client";

import { useState, useTransition } from "react";
import { gradeWriting, selfGrade, submitExercise } from "@/app/actions";
import { ReorderSentence } from "@/components/GrammarPractice";
import { ItemBody } from "@/components/MockTestRunner";
import { SelfGradeButtons } from "@/components/SelfGrade";
import { useT } from "./LangProvider";
import { meetsTask, type Line, type WritingExercise } from "@/lib/exercises";
import type { GradeResult } from "@/lib/grader";
import type { Response } from "@/lib/mockData";
import { stripTone } from "@/lib/pinyin";

export type ImeWord = { hanzi: string; pinyin: string; vi: string };

type Tab = "ime" | WritingExercise["type"];
const TABS: { id: Tab; label: [string, string] }[] = [
  { id: "ime", label: ["Gõ pinyin chọn chữ", "Type pinyin, pick characters"] },
  { id: "component", label: ["Bộ phận chữ", "Character parts"] },
  { id: "fill", label: ["Điền chữ", "Fill in the character"] },
  { id: "reorder", label: ["Sắp xếp câu", "Reorder sentence"] },
  { id: "compose", label: ["Đặt câu", "Write a sentence"] },
  { id: "essay", label: ["Viết đoạn", "Write a passage"] },
];

const primary = "rounded bg-accent px-4 py-2 font-semibold text-background disabled:opacity-40";
const plain = (p: string) => stripTone(p.toLowerCase()).replace(/[\s'’]/g, "");

/** Luyện bộ gõ: đọc nghĩa, gõ pinyin không dấu, chọn đúng chữ trong danh sách gợi ý như bộ gõ thật. */
function ImePractice({ words }: { words: ImeWord[] }) {
  const t = useT();
  const [target, setTarget] = useState<ImeWord | null>(null);
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState({ ok: 0, total: 0 });

  const next = () => {
    setTarget(words[Math.floor(Math.random() * words.length)]);
    setTyped("");
    setPicked(null);
  };
  if (!target)
    return (
      <button type="button" className={primary} onClick={next}>
        {t("Bắt đầu", "Start")}
      </button>
    );

  const q = plain(typed).replace(/v/g, "ü");
  const candidates = q ? words.filter((w) => plain(w.pinyin).startsWith(q)).slice(0, 9) : [];

  return (
    <div>
      <p className="text-sm opacity-75">
        {t("Đúng", "Correct")} {score.ok}/{score.total}
      </p>
      <p className="mt-2 text-lg">
        {t("Gõ từ có nghĩa:", "Type the word meaning:")} <strong>{target.vi}</strong>
      </p>
      <label className="mt-2 block text-sm" htmlFor="ime-input">
        {t("Pinyin (không cần dấu, ü gõ v):", "Pinyin (no tone marks needed; type v for ü):")}
      </label>
      <input
        id="ime-input"
        value={typed}
        disabled={!!picked}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        className="mt-1 w-full max-w-sm rounded border border-border bg-background px-3 py-2"
      />
      <ol aria-label={t("Chữ gợi ý", "Suggested characters")} className="mt-2 flex flex-wrap gap-2" lang="zh-CN">
        {candidates.map((w, i) => (
          <li key={w.hanzi}>
            <button
              type="button"
              disabled={!!picked}
              onClick={() => {
                setPicked(w.hanzi);
                setScore((s) => ({ ok: s.ok + (w.hanzi === target.hanzi ? 1 : 0), total: s.total + 1 }));
              }}
              className={`rounded border border-border px-3 py-1.5 text-xl ${
                picked && w.hanzi === target.hanzi ? "border-green-600 bg-green-600/15" : picked === w.hanzi ? "border-accent bg-accent/15" : "hover:bg-muted"
              }`}
            >
              <span className="mr-1 text-xs opacity-60">{i + 1}</span>
              {w.hanzi}
            </button>
          </li>
        ))}
      </ol>
      {q && candidates.length === 0 && <p className="mt-2 text-sm opacity-75">{t(`Không có chữ nào khớp “${typed}”.`, `No characters match “${typed}”.`)}</p>}
      {picked && (
        <div role="status" className="mt-3">
          <p>
            {picked === target.hanzi ? t("✓ Đúng! ", "✓ Correct! ") : t("✗ Chưa đúng. ", "✗ Not quite. ")}
            <span lang="zh-CN" className="text-xl">
              {target.hanzi}
            </span>{" "}
            · {target.pinyin}
          </p>
          <button type="button" className={`${primary} mt-2`} onClick={next}>
            {t("Từ tiếp →", "Next word →")}
          </button>
        </div>
      )}
    </div>
  );
}

function FillItem({ ex }: { ex: Extract<WritingExercise, { type: "fill" }> }) {
  const t = useT();
  const [text, setText] = useState("");
  const [r, setR] = useState<{ correct: boolean; answer: unknown } | null>(null);
  const [pending, start] = useTransition();
  const [before, after] = ex.payload.sentence.split("___");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setR(await submitExercise({ exerciseId: ex.id, response: text })));
      }}
    >
      <p className="text-sm opacity-75">{ex.payload.pinyin}</p>
      <p lang="zh-CN" className="flex flex-wrap items-center gap-1 text-2xl">
        {before}
        <input
          aria-label={t("Chữ còn thiếu", "Missing character")}
          value={text}
          maxLength={2}
          disabled={!!r || pending}
          onChange={(e) => setText(e.target.value)}
          className="w-14 rounded border border-border bg-background px-2 py-1 text-center"
        />
        {after}
      </p>
      <p className="text-sm">{ex.payload.vi}</p>
      {!r ? (
        <button type="submit" disabled={!text.trim() || pending} className={`${primary} mt-2`}>
          {t("Kiểm tra", "Check")}
        </button>
      ) : (
        <p role="status" className="mt-2">
          {r.correct ? t("✓ Chính xác!", "✓ Correct!") : t("✗ Chưa đúng.", "✗ Not quite.")} {t("Chữ đúng:", "Right character:")} <span lang="zh-CN">{String(r.answer)}</span>
        </p>
      )}
    </form>
  );
}

function ReorderItem({ ex }: { ex: Extract<WritingExercise, { type: "reorder" }> }) {
  const t = useT();
  const [r, setR] = useState<{ correct: boolean; answer: unknown } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <p className="mb-2 text-sm">{t("Nghĩa:", "Meaning:")} {ex.payload.vi}</p>
      <ReorderSentence
        words={ex.payload.words}
        disabled={!!r || pending}
        onSubmit={(order) => start(async () => setR(await submitExercise({ exerciseId: ex.id, response: order })))}
      />
      {r && (
        <p role="status" className="mt-2">
          {r.correct ? t("✓ Chính xác!", "✓ Correct!") : t("✗ Chưa đúng.", "✗ Not quite.")} {t("Đáp án:", "Answer:")} <span lang="zh-CN">{(r.answer as string[])[0]}</span>
        </p>
      )}
    </div>
  );
}

/** Vẽ đề và chỗ trả lời giống hệt trong đề thi thử. */
function Body({ ex, value, set }: { ex: WritingExercise; value: Response | undefined; set: (v: Response) => void }) {
  return <ItemBody item={{ ref: `ex:${ex.id}`, kind: "ex", exercise: ex }} value={value} set={set} showPinyin={false} playsLeft={0} play={() => {}} />;
}

function ComponentItem({ ex }: { ex: Extract<WritingExercise, { type: "component" }> }) {
  const t = useT();
  const [value, setValue] = useState<Response>();
  const [r, setR] = useState<{ correct: boolean; answer: unknown } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <fieldset disabled={!!r || pending} className="min-w-0">
        <Body ex={ex} value={value} set={setValue} />
      </fieldset>
      <p className="mt-2 text-sm">{ex.payload.vi}</p>
      {!r ? (
        <button
          type="button"
          disabled={value === undefined || pending}
          onClick={() => start(async () => setR(await submitExercise({ exerciseId: ex.id, response: value! })))}
          className={`${primary} mt-2`}
        >
          {t("Kiểm tra", "Check")}
        </button>
      ) : (
        <p role="status" className="mt-2">
          {r.correct ? t("✓ Chính xác!", "✓ Correct!") : t("✗ Chưa đúng.", "✗ Not quite.")}{" "}
          <span lang="zh-CN" className="text-lg">
            {ex.payload.shape.replace("▢", ex.payload.options[r.answer as number])}
          </span>
        </p>
      )}
    </div>
  );
}

/** Đặt câu / viết đoạn: có AI thì AI chấm, chưa có thì so với bài mẫu và tự chấm. */
function FreeWritingItem({ ex }: { ex: Extract<WritingExercise, { type: "compose" | "essay" }> }) {
  const t = useT();
  const [text, setText] = useState("");
  const [r, setR] = useState<{ configured: boolean; result?: GradeResult; sample: Line } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          try {
            setR(await gradeWriting({ exerciseId: ex.id, text }));
            setError(null);
          } catch {
            setError(t("Không chấm được, thử lại.", "Could not grade, please try again."));
          }
        });
      }}
    >
      {/* Khoá bài sau khi hiện bài mẫu: phần tự chấm phải ứng với bài đã viết. */}
      <fieldset disabled={!!r || pending} className="min-w-0">
        <Body ex={ex} value={text} set={(v) => setText(v as string)} />
        {!r && (
          <button type="submit" disabled={!meetsTask(ex.payload, text) || pending} className={`${primary} mt-2`}>
            {pending ? t("Đang gửi…", "Sending…") : t("Xong, xem bài mẫu", "Done, show the model")}
          </button>
        )}
      </fieldset>
      <div>
        {error && (
          <p role="alert" className="mt-2 font-semibold">
            {error}
          </p>
        )}
        {r && (
          <div role="status" className="mt-3 space-y-2 rounded bg-muted p-3 text-sm">
            {r.configured && r.result ? (
              <>
                <p className="text-base font-semibold">{t("Điểm:", "Score:")} {r.result.score}/10</p>
                <p>
                  {t("Câu sửa:", "Corrected:")} <span lang="zh-CN" className="text-lg">{r.result.corrected}</span>
                </p>
                {r.result.errors.map((er, i) => (
                  <p key={i}>
                    ✗ <span lang="zh-CN">{er.wrong}</span> → ✓ <span lang="zh-CN">{er.right}</span>: {er.explanationVi}
                  </p>
                ))}
                <p>{r.result.explanationVi}</p>
              </>
            ) : (
              <SelfGradeButtons save={(correct) => selfGrade({ exerciseId: ex.id, text, correct })} />
            )}
            <p>
              {t("Bài mẫu:", "Model:")} <span lang="zh-CN" className="text-lg">{r.sample.hanzi}</span> · {r.sample.pinyin} — {r.sample.vi}
            </p>
          </div>
        )}
      </div>
    </form>
  );
}

export default function WritingPractice({
  exercises,
  words,
}: {
  exercises: WritingExercise[];
  words: ImeWord[];
}) {
  const t = useT();
  const [tab, setTab] = useState<Tab>("ime");
  const items = exercises.filter((e) => e.type === tab);

  return (
    <div className="mt-4">
      <div role="tablist" aria-label={t("Dạng bài viết", "Exercise type")} className="flex flex-wrap gap-2">
        {TABS.filter((tb) => tb.id === "ime" || exercises.some((e) => e.type === tb.id)).map((tb) => {
          return (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={tab === tb.id}
              onClick={() => setTab(tb.id)}
              className={`rounded border border-border px-3 py-1.5 ${tab === tb.id ? "bg-accent font-semibold text-background" : "hover:bg-muted"}`}
            >
              {t(tb.label[0], tb.label[1])}
            </button>
          );
        })}
      </div>
      <div key={tab} role="tabpanel" className="animate-card-swap mt-4">
        {tab === "ime" ? (
          <div className="rounded border border-border bg-muted/25 p-4">
            <ImePractice words={words} />
          </div>
        ) : (
          <ol className="motion-stagger space-y-4">
            {items.map((ex) => (
              <li key={ex.id} className="motion-enter rounded border border-border bg-muted/25 p-4">
                {ex.type === "fill" && <FillItem ex={ex} />}
                {ex.type === "reorder" && <ReorderItem ex={ex} />}
                {ex.type === "component" && <ComponentItem ex={ex} />}
                {(ex.type === "compose" || ex.type === "essay") && <FreeWritingItem ex={ex} />}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
