"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { matchesDictation } from "@/lib/compare";
import { prisma } from "@/lib/db";
import { SELF_GRADED, gradeExercise, meetsTask, type ExerciseData, type Line } from "@/lib/exercises";
import { GraderNotConfigured, gradeComposition } from "@/lib/grader";
import { gradeGrammar, revealGrammar, type GrammarExercise } from "@/lib/grammar";
import { BLUEPRINT, findWords, pickSection, scoreSections } from "@/lib/mock";
import { buildPool, gradeItem, itemText, loadItems, needsSelfGrade, recentRefs, type Response, type Section } from "@/lib/mockData";
import type { Question } from "@/lib/passages";
import { PLAN_KEYS, PLAN_LIMITS } from "@/lib/plan";
import { requireUserId } from "@/lib/session";
import { newCard, review, type Grade } from "@/lib/srs";

// Chế độ thẻ cho mỗi từ; recall (gõ pinyin/chữ) bật ở Phase 9.
const MODES = ["recognize", "listen", "write", "recall"] as const;

/** Tạo thẻ ôn cho một từ ở mọi chế độ còn thiếu; không đụng thẻ đã có. Trả về số thẻ mới tạo. */
async function createWordCards(userId: number, itemId: number, now: Date) {
  let created = 0;
  for (const mode of MODES) {
    const key = { userId_itemType_itemId_mode: { userId, itemType: "word", itemId, mode } };
    if (await prisma.reviewCard.findUnique({ where: key })) continue;
    await prisma.reviewCard.create({ data: { userId, itemType: "word", itemId, mode, ...(await newCard(now)) } });
    created++;
  }
  return created;
}

/** Học xong bài: tạo thẻ ôn cho mọi từ trong bài và đánh dấu bài đã học. */
export async function completeLesson(lessonId: number) {
  const userId = await requireUserId();
  const id = z.number().int().positive().parse(lessonId);
  const lesson = await prisma.lesson.findUnique({ where: { id }, include: { items: true } });
  if (!lesson) throw new Error("Không tìm thấy bài học");

  const now = new Date();
  for (const i of lesson.items) if (i.itemType === "word") await createWordCards(userId, i.itemId, now);
  await prisma.lessonDone.upsert({
    where: { userId_lessonId: { userId, lessonId: id } },
    update: {},
    create: { userId, lessonId: id, doneAt: now },
  });
}

/** Thêm một từ (tra trong bài đọc) vào ôn tập. Trả về số thẻ mới tạo (0 = đã có sẵn). */
export async function addWordToReview(wordId: number) {
  const userId = await requireUserId();
  const id = z.number().int().positive().parse(wordId);
  if (!(await prisma.word.findUnique({ where: { id } }))) throw new Error("Không tìm thấy từ");
  return createWordCards(userId, id, new Date());
}

const readingInput = z.object({
  passageId: z.number().int().positive(),
  question: z.number().int().min(0).max(50),
  response: z.union([z.boolean(), z.number().int().min(0).max(20)]),
});

/** Chấm một câu hỏi đọc hiểu ở server, ghi Attempt (skill reading), trả kết quả + đáp án. */
export async function submitReading(input: z.input<typeof readingInput>) {
  const userId = await requireUserId();
  const { passageId, question, response } = readingInput.parse(input);
  const passage = await prisma.passage.findUnique({ where: { id: passageId } });
  const q = passage && (JSON.parse(passage.questions) as Question[])[question];
  if (!q) throw new Error("Không tìm thấy câu hỏi");

  const correct = response === q.answer;
  await prisma.attempt.create({
    data: { userId, skill: "reading", correct, response: JSON.stringify({ passage: passage.key, question, response }) },
  });
  return { correct, answer: q.answer };
}

const reviewInput = z.object({
  cardId: z.number().int().positive(),
  grade: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  durationMs: z.number().int().min(0).max(3_600_000),
  spoken: z.boolean().optional(), // thẻ recall trả lời bằng miệng: tính vào kỹ năng nói
});

/** Chấm một thẻ: cập nhật lịch FSRS, ghi Attempt, trả về hạn ôn tiếp theo (ISO). */
export async function reviewCard(input: z.input<typeof reviewInput>) {
  const userId = await requireUserId();
  const { cardId, grade, durationMs, spoken } = reviewInput.parse(input);
  const card = await prisma.reviewCard.findFirst({ where: { id: cardId, userId } });
  if (!card) throw new Error("Không tìm thấy thẻ");

  const next = await review(card.fsrs, grade as Grade, new Date());
  await prisma.$transaction([
    prisma.reviewCard.update({ where: { id: cardId }, data: next }),
    prisma.attempt.create({
      data: {
        userId,
        cardId,
        skill: spoken && card.mode === "recall" ? "speaking" : card.mode === "listen" ? "listening" : card.mode === "write" || card.mode === "recall" ? "writing" : "reading",
        correct: grade > 1,
        rating: grade,
        durationMs,
      },
    }),
  ]);
  return next.due.toISOString();
}

const submitInput = z.object({
  exerciseId: z.number().int().positive(),
  response: z.union([
    z.boolean(),
    z.number().int().min(0).max(20),
    z.string().max(200),
    z.array(z.string().max(20)).max(30),
  ]),
  durationMs: z.number().int().min(0).max(3_600_000).optional(),
});

/** Chấm một bài tập ở server (đáp án không gửi xuống client trước), ghi Attempt, trả kết quả. */
export async function submitExercise(input: z.input<typeof submitInput>) {
  const userId = await requireUserId();
  const { exerciseId, response, durationMs } = submitInput.parse(input);
  const ex = await prisma.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || SELF_GRADED.includes(ex.type)) throw new Error("Không tìm thấy bài tập");

  const answer = JSON.parse(ex.answer) as boolean | number | string | string[] | null;
  const payload = JSON.parse(ex.payload) as { audio?: Line[] };
  const correct = gradeExercise(ex.type as ExerciseData["type"], answer, payload, response, matchesDictation);

  await prisma.attempt.create({
    data: { userId, exerciseId, skill: ex.skill, correct, response: JSON.stringify(response), durationMs },
  });
  return { correct, answer };
}

const writingInput = z.object({ exerciseId: z.number().int().positive(), text: z.string().trim().min(1).max(500) });

/**
 * Chấm bài tự viết (compose, essay) bằng AI. Chưa cấu hình AI thì trả `configured: false` kèm bài mẫu để tự so và tự chấm (selfGrade).
 * Đạt khi điểm ≥ 7/10.
 */
export async function gradeWriting(input: z.input<typeof writingInput>) {
  const userId = await requireUserId();
  const { exerciseId, text } = writingInput.parse(input);
  const ex = await prisma.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || (ex.type !== "compose" && ex.type !== "essay")) throw new Error("Không tìm thấy bài tập");
  const sample = JSON.parse(ex.answer) as Line;
  const { words = [], hint, prompt } = JSON.parse(ex.payload) as { words?: string[]; hint?: string; prompt?: Line };

  try {
    const result = await gradeComposition({ words, hint: hint ?? prompt!.vi, sample: sample.hanzi }, text);
    await prisma.attempt.create({
      data: { userId, exerciseId, skill: ex.skill, correct: result.score >= 7, response: JSON.stringify({ text, result }) },
    });
    return { configured: true as const, result, sample };
  } catch (e) {
    if (e instanceof GraderNotConfigured) return { configured: false as const, sample };
    throw e;
  }
}

const selfGradeInput = z.object({ exerciseId: z.number().int().positive(), text: z.string().trim().max(500).default(""), correct: z.boolean() });

/** Ghi kết quả người học tự chấm một bài đặt câu, viết đoạn hoặc nói. */
export async function selfGrade(input: z.input<typeof selfGradeInput>) {
  const userId = await requireUserId();
  const { exerciseId, text, correct } = selfGradeInput.parse(input);
  const ex = await prisma.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex || !SELF_GRADED.includes(ex.type)) throw new Error("Không tìm thấy bài tập");
  if (correct && ex.type !== "speak" && !meetsTask(JSON.parse(ex.payload), text)) throw new Error("Bài viết chưa đủ yêu cầu đề");
  await prisma.attempt.create({ data: { userId, exerciseId, skill: ex.skill, correct, response: JSON.stringify({ text, self: true }) } });
}

const grammarInput = z.object({
  pointId: z.number().int().positive(),
  exercise: z.number().int().min(0).max(50),
  response: z.union([z.number().int().min(0).max(20), z.array(z.string().max(20)).max(30)]),
});

/** Chấm một bài tập ngữ pháp ở server, ghi Attempt (skill grammar), trả kết quả + đáp án/giải thích. */
export async function submitGrammar(input: z.input<typeof grammarInput>) {
  const userId = await requireUserId();
  const { pointId, exercise, response } = grammarInput.parse(input);
  const point = await prisma.grammarPoint.findUnique({ where: { id: pointId } });
  const ex = point && (JSON.parse(point.exercises) as GrammarExercise[])[exercise];
  if (!ex) throw new Error("Không tìm thấy bài tập");

  const correct = gradeGrammar(ex, response);
  await prisma.attempt.create({
    data: { userId, skill: "grammar", correct, response: JSON.stringify({ point: point.key, exercise, response }) },
  });
  return { correct, ...revealGrammar(ex) };
}

/**
 * Làm lại một câu trong sổ câu sai: giao cho action chấm của đúng loại câu (tự kiểm tra dữ liệu và ghi Attempt),
 * rồi trả cả câu kèm đáp án để hiện giải thích.
 */
export async function redoMistake(input: { ref: string; response: Response }) {
  await requireUserId();
  const ref = z.string().regex(/^(ex:\d+|(pq|gr):\d+:\d+)$/).parse(input.ref);
  const [kind, a, b] = ref.split(":");
  const id = Number(a);
  const { correct } =
    kind === "ex"
      ? await submitExercise({ exerciseId: id, response: input.response })
      : kind === "pq"
        ? await submitReading({ passageId: id, question: Number(b), response: input.response as boolean | number })
        : await submitGrammar({ pointId: id, exercise: Number(b), response: input.response as number | string[] });
  const [item] = await loadItems([ref]);
  return { correct, item };
}

/** Tạo đề thi thử mới cho cấp `level` rồi chuyển sang trang làm bài. */
export async function startMockTest(level: number) {
  const userId = await requireUserId();
  const lv = z.number().int().min(1).max(4).parse(level);
  const spec = BLUEPRINT[lv];
  const [pool, recent] = await Promise.all([buildPool(lv), recentRefs(userId, lv)]);
  const sections: Section[] = spec.sections.map((s) => ({
    skill: s.skill,
    minutes: s.minutes,
    items: pickSection(pool[s.skill], s, lv, recent, Math.random),
  }));
  const test = await prisma.mockTest.create({ data: { userId, levelId: lv, sections: JSON.stringify(sections) } });
  redirect(`/mock-test/run/${test.id}`);
}

const mockInput = z.object({
  testId: z.number().int().positive(),
  answers: z.record(
    z.string().max(20),
    z.union([z.boolean(), z.number().int().min(0).max(20), z.string().max(500), z.array(z.string().max(20)).max(30)]),
  ),
});

/** Nộp bài thi thử: chấm ở server, lưu MockResult + Attempt cho từng câu, trả id kết quả. Mỗi đề chỉ nộp 1 lần. */
export async function submitMockTest(input: z.input<typeof mockInput>) {
  const userId = await requireUserId();
  const { testId, answers } = mockInput.parse(input);
  const test = await prisma.mockTest.findFirst({ where: { id: testId, userId }, include: { results: { select: { id: true } } } });
  if (!test) throw new Error("Không tìm thấy đề");
  if (test.results.length) return test.results[0].id;

  const sections = JSON.parse(test.sections) as Section[];
  const items = new Map((await loadItems(sections.flatMap((s) => s.items))).map((i) => [i.ref, i]));
  const graded = sections.map((s) => ({
    skill: s.skill,
    items: s.items.flatMap((ref) => {
      const item = items.get(ref);
      return item ? [{ item, response: answers[ref] ?? null, correct: gradeItem(item, answers[ref]), pending: needsSelfGrade(item, answers[ref]) }] : [];
    }),
  }));
  const scores = scoreSections(
    graded.map((g) => ({ skill: g.skill, results: g.items.map((i) => i.correct) })),
    BLUEPRINT[test.levelId].pass,
  );

  const [result] = await prisma.$transaction([
    prisma.mockResult.create({
      data: {
        mockTestId: testId,
        scores: JSON.stringify(scores),
        answers: JSON.stringify(
          graded.flatMap((g) => g.items.map(({ item, response, correct, pending }) => ({ ref: item.ref, response, correct, ...(pending && { pending }) }))),
        ),
      },
    }),
    prisma.attempt.createMany({
      data: graded.flatMap((g) =>
        // Câu chờ tự chấm: selfGradeMock ghi Attempt sau.
        g.items.filter((i) => !i.pending).map(({ item, response, correct }) => ({
          userId,
          exerciseId: item.kind === "ex" ? item.exerciseId : null,
          skill: g.skill,
          correct,
          response: JSON.stringify({ mock: testId, ref: item.ref, response }),
        })),
      ),
    }),
  ]);
  return result.id;
}

const selfGradeMockInput = z.object({ resultId: z.number().int().positive(), ref: z.string().max(20), correct: z.boolean() });

/** Tự chấm một câu viết đang chờ trong kết quả thi thử: tính lại điểm và ghi Attempt. Mỗi câu chấm một lần. */
export async function selfGradeMock(input: z.input<typeof selfGradeMockInput>) {
  const userId = await requireUserId();
  const { resultId, ref, correct } = selfGradeMockInput.parse(input);
  const result = await prisma.mockResult.findFirst({ where: { id: resultId, mockTest: { userId } }, include: { mockTest: true } });
  const answers = result ? (JSON.parse(result.answers) as { ref: string; response: Response | null; correct: boolean; pending?: true }[]) : [];
  const answer = answers.find((a) => a.ref === ref && a.pending);
  if (!result || !answer) throw new Error("Không tìm thấy câu chờ chấm");
  answer.correct = correct;
  delete answer.pending;

  const byRef = new Map(answers.map((a) => [a.ref, a]));
  const sections = (JSON.parse(result.mockTest.sections) as Section[]).map((s) => ({
    skill: s.skill,
    results: s.items.flatMap((r) => byRef.get(r)?.correct ?? []),
  }));
  const scores = scoreSections(sections, BLUEPRINT[result.mockTest.levelId].pass);
  // Điều kiện answers cũ: hai lượt chấm chạy cùng lúc thì lượt sau báo lỗi thay vì ghi đè lượt trước.
  const saved = await prisma.mockResult.updateMany({
    where: { id: resultId, answers: result.answers },
    data: { answers: JSON.stringify(answers), scores: JSON.stringify(scores) },
  });
  if (!saved.count) throw new Error("Kết quả vừa thay đổi, thử lại");
  await prisma.attempt.create({
    data: {
      userId,
      exerciseId: Number(ref.split(":")[1]),
      skill: "writing", // chỉ phần Viết có câu tự chấm
      correct,
      response: JSON.stringify({ mock: result.mockTestId, ref, response: answer.response }),
    },
  });
  revalidatePath(`/mock-test/result/${resultId}`);
}

/** Từ vựng (cấp ≤ cấp đề) xuất hiện trong các câu làm sai của một lần thi. */
export async function mistakeWords(resultId: number) {
  const userId = await requireUserId();
  const result = await prisma.mockResult.findFirst({ where: { id: resultId, mockTest: { userId } }, include: { mockTest: true } });
  if (!result) return [];
  const wrong = (JSON.parse(result.answers) as { ref: string; correct: boolean; pending?: true }[]).filter((a) => !a.correct && !a.pending).map((a) => a.ref);
  const text = (await loadItems(wrong)).map(itemText).join(" ");
  const words = await prisma.word.findMany({ where: { levelId: { lte: result.mockTest.levelId } }, select: { id: true, hanzi: true } });
  const byHanzi = new Map(words.map((w) => [w.hanzi, w.id]));
  const found = findWords(text, new Set(byHanzi.keys())).map((hanzi) => ({ hanzi, id: byHanzi.get(hanzi)! }));
  // Chỉ giữ từ chưa có trong ôn tập.
  const carded = new Set(
    (
      await prisma.reviewCard.findMany({
        where: { userId, itemType: "word", itemId: { in: found.map((w) => w.id) } },
        distinct: ["itemId"],
        select: { itemId: true },
      })
    ).map((c) => c.itemId),
  );
  return found.filter((w) => !carded.has(w.id));
}

/** Đưa từ trong các câu làm sai vào ôn tập. Trả về số từ có thẻ mới. */
export async function addMockMistakes(resultId: number) {
  const userId = await requireUserId();
  const id = z.number().int().positive().parse(resultId);
  const now = new Date();
  let added = 0;
  for (const w of await mistakeWords(id)) if ((await createWordCards(userId, w.id, now)) > 0) added++;
  return added;
}

/** "Học lại" một từ hay quên: đưa mọi thẻ của từ về hạn ngay (giữ lịch sử FSRS, bỏ tạm hoãn). Trả số thẻ. */
export async function relearnWord(wordId: number) {
  const userId = await requireUserId();
  const id = z.number().int().positive().parse(wordId);
  const r = await prisma.reviewCard.updateMany({
    where: { userId, itemType: "word", itemId: id },
    data: { due: new Date(), suspended: false },
  });
  return r.count;
}

const goal = ({ min, max }: { min: number; max: number }) => z.coerce.number().int().min(min).max(max);
const planInput = z.object({ lessons: goal(PLAN_LIMITS.lessons), reviews: goal(PLAN_LIMITS.reviews) });

/** Lưu chỉ tiêu mỗi ngày (form ở trang chủ). */
export async function savePlan(form: FormData) {
  const userId = await requireUserId();
  const plan = planInput.parse({ lessons: form.get("lessons"), reviews: form.get("reviews") });
  await prisma.$transaction(
    (["lessons", "reviews"] as const).map((k) => {
      const value = String(plan[k]);
      return prisma.setting.upsert({ where: { userId_key: { userId, key: PLAN_KEYS[k] } }, update: { value }, create: { userId, key: PLAN_KEYS[k], value } });
    }),
  );
  revalidatePath("/");
}

const speakingInput = z.object({
  text: z.string().min(1).max(100),
  heard: z.string().max(200),
  score: z.number().min(0).max(1),
});

/** Ghi một lần luyện nói (chấm ở client bằng nhận diện giọng nói của trình duyệt): đạt khi khớp ≥ 80%. */
export async function recordSpeaking(input: z.input<typeof speakingInput>) {
  const userId = await requireUserId();
  const { text, heard, score } = speakingInput.parse(input);
  await prisma.attempt.create({
    data: { userId, skill: "speaking", correct: score >= 0.8, response: JSON.stringify({ text, heard, score }) },
  });
}
