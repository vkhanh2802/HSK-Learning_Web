"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { selfGrade } from "@/app/actions";
import AudioButton from "@/components/AudioButton";
import { useT } from "@/components/LangProvider";
import Picture from "@/components/Picture";
import { SelfGradeButtons } from "@/components/SelfGrade";
import { useRecorder } from "@/components/SpeakingPractice";
import type { Line, SpeakingExercise } from "@/lib/exercises";
import type { SpeakSpec } from "@/lib/mock";
import { speakLines, stopSpeaking } from "@/lib/tts";

export type SpeakExamItem = { exercise: SpeakingExercise; sample: Line; spec: SpeakSpec };

const TASK: Record<SpeakSpec["task"], [string, string]> = {
  repeat: ["Nghe rồi nhắc lại nguyên câu.", "Listen, then repeat the sentence."],
  retell: ["Nghe rồi kể lại nội dung bằng lời của bạn.", "Listen, then retell it in your own words."],
  picture: ["Nhìn tranh và nói.", "Look at the picture and talk about it."],
  answer: ["Trả lời câu hỏi.", "Answer the question."],
};
const primary = "rounded bg-accent px-4 py-2 font-semibold text-background";
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Đồng hồ đếm ngược; hết giờ gọi onEnd một lần. */
function Countdown({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    const stopAt = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((stopAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(timer);
        end.current();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [seconds]);
  return (
    <span role="timer" className="font-mono text-lg">
      ⏱ {fmt(left)}
    </span>
  );
}

function SpeakItemCard({ item: { exercise, sample, spec }, onNext }: { item: SpeakExamItem; onNext: () => void }) {
  const t = useT();
  const [step, setStep] = useState<"ready" | "listen" | "prep" | "speak" | "done">("ready");
  const [error, setError] = useState<string | null>(null);
  const recorder = useRecorder();
  const { audio, picture, question } = exercise.payload;

  const speak = async () => {
    if (!(await recorder.start())) setError(t("Không dùng được micro: vẫn nói được, nhưng không có bản ghi để nghe lại.", "Cannot use the microphone: you can still speak, but there will be no recording."));
    setStep("speak");
  };
  const begin = async () => {
    if (audio) {
      if (!(await speakLines([{ text: audio[0].hanzi }]))) return setError(t("Máy chưa có giọng đọc tiếng Trung.", "This device has no Chinese voice."));
      setStep("listen");
    } else if (spec.prep) setStep("prep");
    else speak();
  };
  const finish = () => {
    recorder.stop();
    setStep("done");
  };

  return (
    <div className="animate-card-swap rounded border border-border bg-muted/25 p-5">
      <p className="text-sm opacity-75">
        {t(TASK[spec.task][0], TASK[spec.task][1])} {spec.prep > 0 && t(`Chuẩn bị ${fmt(spec.prep)}. `, `Prepare ${fmt(spec.prep)}. `)}
        {t(`Nói ${fmt(spec.seconds)}.`, `Speak ${fmt(spec.seconds)}.`)}
      </p>
      {step !== "ready" && picture && (
        <div className="mt-3">
          <Picture picture={picture} size={200} />
        </div>
      )}
      {step !== "ready" && question && (
        <p lang="zh-CN" className="mt-3 text-2xl">
          {question.hanzi}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {step === "ready" && (
          <button type="button" onClick={begin} className={primary}>
            {t("Bắt đầu câu này", "Start this item")}
          </button>
        )}
        {step === "listen" && (
          <button type="button" onClick={speak} className={primary}>
            {t("🎙 Nghe xong, nói", "🎙 Finished listening, speak")}
          </button>
        )}
        {step === "prep" && (
          <>
            <Countdown key="prep" seconds={spec.prep} onEnd={speak} />
            <button type="button" onClick={speak} className={primary}>
              {t("🎙 Nói luôn", "🎙 Speak now")}
            </button>
          </>
        )}
        {step === "speak" && (
          <>
            <Countdown key="speak" seconds={spec.seconds} onEnd={finish} />
            <button type="button" onClick={finish} className={`${primary} animate-mic-pulse`}>
              {t("⏹ Nói xong", "⏹ Done")}
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold">
          {error}
        </p>
      )}

      {step === "done" && (
        <div className="animate-pop mt-2 space-y-3">
          {recorder.url && <audio controls src={recorder.url} aria-label={t("Bản ghi của bạn", "Your recording")} />}
          <div className="rounded bg-muted p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              {t("Bài mẫu", "Model answer")} <AudioButton text={sample.hanzi} />
            </p>
            <p lang="zh-CN" className="mt-1 text-lg">
              {sample.hanzi}
            </p>
            <p className="opacity-75">{sample.pinyin}</p>
            <p>{sample.vi}</p>
          </div>
          <SelfGradeButtons save={(correct) => selfGrade({ exerciseId: exercise.id, correct })} />
          <button type="button" onClick={onNext} className={primary}>
            {t("Câu tiếp →", "Next item →")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Một đề nói HSK3/HSK4: từng câu có giờ chuẩn bị và giờ nói, ghi âm để nghe lại, tự chấm theo bài mẫu. */
export default function SpeakExam({ level, items }: { level: number; items: SpeakExamItem[] }) {
  const t = useT();
  const [i, setI] = useState(0);
  // Rời trang giữa chừng thì ngừng đọc.
  useEffect(() => stopSpeaking, []);

  if (i >= items.length)
    return (
      <div role="status" className="animate-pop mt-4 rounded border border-border bg-muted/60 p-5">
        <p className="text-lg font-medium">{t(`Xong đề nói HSK${level}.`, `HSK${level} speaking test finished.`)}</p>
        <Link href="/speaking" className="mt-2 inline-block underline decoration-brush decoration-2 underline-offset-4">
          {t("Về trang Luyện nói", "Back to speaking practice")}
        </Link>
      </div>
    );
  return (
    <div className="mt-4 max-w-2xl space-y-3">
      <p className="text-sm opacity-75">
        {t("Câu", "Item")} {i + 1}/{items.length}
      </p>
      <SpeakItemCard key={items[i].exercise.id} item={items[i]} onNext={() => setI(i + 1)} />
    </div>
  );
}
