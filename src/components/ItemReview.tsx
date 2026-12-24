// Hiện lại một câu đã làm: dùng ở trang kết quả thi thử (server) và sổ câu sai (client).
import { SELF_GRADED, type Line } from "@/lib/exercises";
import type { FullItem } from "@/lib/mockData";

type T = (vi: string, en: string) => string;
const yesNo = (v: unknown, tx: T) => (v === true ? tx("Đúng", "True") : v === false ? tx("Sai", "False") : "—");

/** Đổi một câu trả lời (của người làm hoặc đáp án) thành chữ để hiện. */
export function showAnswer(item: FullItem, v: unknown, tx: T): string {
  if (v === null || v === undefined || v === "") return tx("(bỏ trống)", "(blank)");
  if (Array.isArray(v)) return v.join("");
  if (typeof v === "boolean") return yesNo(v, tx);
  if (typeof v === "string") return v;
  const i = v as number;
  if (item.kind === "gr") return item.ex.type === "reorder" ? "" : item.ex.options[i] ?? "?";
  if (item.kind === "pq") {
    const q = item.q;
    return q.type === "mcq" ? (q.options[i]?.hanzi ?? "?") : q.type === "picture" ? (q.options[i]?.label ?? "?") : "?";
  }
  const p = item.exercise.payload as { options?: (string | { hanzi: string } | { label: string })[] };
  const o = p.options?.[i];
  if (typeof o === "string") return o;
  return o ? ("hanzi" in o ? o.hanzi : o.label) : "?";
}

/** Đáp án đúng dạng chữ. */
export function correctAnswer(item: FullItem, tx: T): string {
  if (item.kind === "gr") return item.ex.type === "reorder" ? item.ex.answers[0] : showAnswer(item, item.ex.answer, tx);
  if (item.kind === "pq") return showAnswer(item, item.q.answer, tx);
  const t = item.exercise.type;
  if (t === "dictation") return (item.exercise.payload as { audio: Line[] }).audio[0].hanzi;
  if (t === "reorder") return (item.answer as string[])[0];
  if (SELF_GRADED.includes(t)) return (item.answer as Line).hanzi;
  return showAnswer(item, item.answer, tx);
}

/** Đề bài kèm lời thoại, nghĩa và giải thích (có lộ đáp án: chỉ hiện sau khi làm xong). */
export function ItemPrompt({ item, tx }: { item: FullItem; tx: T }) {
  if (item.kind === "gr") {
    const ex = item.ex;
    return (
      <p>
        {ex.type === "choose" && (
          <>
            <span lang="zh-CN">{ex.prompt.hanzi}</span> <span className="text-sm opacity-75">— {ex.prompt.vi}</span>
          </>
        )}
        {ex.type === "reorder" && <>{tx("Sắp xếp:", "Reorder:")} {ex.vi}</>}
        {ex.type === "error" && (
          <>
            {tx("Chọn câu sai", "Pick the wrong sentence")} — <span className="opacity-75">{ex.explain}</span>
          </>
        )}
        <span className="ml-2 text-sm opacity-60">({item.title})</span>
      </p>
    );
  }
  if (item.kind === "pq") {
    const q = item.q;
    const t = q.type === "tf" ? q.statement : q.type === "mcq" ? q.question : q.sentence;
    return (
      <p>
        <span className="text-sm opacity-60">{tx("Bài đọc", "Reading")} “{item.passage.title}”: </span>
        <span lang="zh-CN">{t.hanzi}</span> <span className="text-sm opacity-75">— {t.vi}</span>
      </p>
    );
  }
  const p = item.exercise.payload as { audio?: Line[]; question?: { hanzi: string }; prompt?: Line; sentence?: string; shape?: string; words?: string[]; vi?: string };
  return (
    <div>
      {p.audio && (
        <div className="rounded bg-muted p-2 text-sm">
          {p.audio.map((l, i) => (
            <p key={i}>
              {l.speaker && <span className="mr-1 opacity-75">{l.speaker === "nam" ? tx("Nam:", "Man:") : tx("Nữ:", "Woman:")}</span>}
              <span lang="zh-CN" className="text-base">
                {l.hanzi}
              </span>{" "}
              <span className="opacity-75">{l.pinyin}</span> — {l.vi}
            </p>
          ))}
        </div>
      )}
      {p.question && (
        <p className="mt-1" lang="zh-CN">
          {p.question.hanzi}
        </p>
      )}
      {p.prompt && (
        <p>
          <span lang="zh-CN">{p.prompt.hanzi}</span> <span className="text-sm opacity-75">— {p.prompt.vi}</span>
        </p>
      )}
      {p.sentence && (
        <p lang="zh-CN">
          {p.sentence} {p.shape && `(${p.shape})`}
        </p>
      )}
      {item.exercise.type === "compose" && (
        <p>
          {tx("Đặt câu với:", "Write a sentence with:")} <span lang="zh-CN">{p.words?.join("、")}</span>
        </p>
      )}
      {item.exercise.type === "reorder" && <p>{tx("Sắp xếp:", "Reorder:")} {p.vi}</p>}
    </div>
  );
}
