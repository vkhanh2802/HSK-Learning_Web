// Chọn phần để ôn: theo bài, theo chủ đề, theo kỹ năng. File thuần (không đụng DB) để test được.

/** Chủ đề lớn, gộp từ `topic` của bài học ở cả 4 cấp. Thêm bài có `topic` mới thì thêm vào đây (có test canh). */
export const TOPICS: { id: string; vi: string; en: string; lessons: string }[] = [
  { id: "people", vi: "Con người, gia đình", en: "People and family", lessons: "greeting introduction country-language pronouns family family2 people appearance social society professions" },
  { id: "food", vi: "Ăn uống", en: "Food", lessons: "food restaurant meals eating-out" },
  { id: "shopping", vi: "Mua sắm, tiền bạc", en: "Shopping and money", lessons: "shopping shopping2 clothes money payment" },
  { id: "home", vi: "Nhà cửa, đồ vật", en: "Home and objects", lessons: "objects-position home housework household" },
  { id: "travel", vi: "Đi lại, du lịch", en: "Transport and travel", lessons: "transport travel journey traffic vacation position directions places regions city-life" },
  { id: "health", vi: "Sức khỏe, cơ thể", en: "Health and body", lessons: "health health-amount body body-mind" },
  { id: "nature", vi: "Thời tiết, thiên nhiên", en: "Weather and nature", lessons: "weather seasons nature temperature" },
  { id: "study", vi: "Học tập", en: "Study", lessons: "school school2 classroom learning study-work university exams" },
  { id: "work", vi: "Công việc", en: "Work", lessons: "work work-home work2 working office" },
  { id: "feelings", vi: "Cảm xúc, ý kiến", en: "Feelings and opinions", lessons: "feelings emotions opinions" },
  { id: "leisure", vi: "Sở thích, giải trí", en: "Hobbies and leisure", lessons: "hobbies sports recreation leisure arts competition" },
  { id: "media", vi: "Liên lạc, trò chuyện", en: "Media and communication", lessons: "devices media internet chatting communication" },
  { id: "time", vi: "Con số, thời gian", en: "Numbers and time", lessons: "numbers numbers-time dates dates2 time time2 time-points amounts" },
  { id: "daily", vi: "Sinh hoạt hằng ngày", en: "Daily life", lessons: "daily daily-life habits in-progress requests actions" },
  { id: "linking", vi: "Từ nối, phó từ, miêu tả", en: "Linking and describing words", lessons: "demonstratives description connectors connectives connectives2 linking adverbs adverbs2 adverbs3 change change2 changes qualities" },
];

/**
 * Kỹ năng -> chế độ thẻ; mỗi kỹ năng một bộ thẻ riêng, không trùng nhau.
 * Nói dùng thẻ nhớ lại (nhìn nghĩa, tự nhớ ra từ) nhưng trả lời bằng miệng; gõ từ chỉ có khi ôn "Tất cả".
 */
export const SKILL_MODES = { listening: "listen", speaking: "recall", reading: "recognize", writing: "write" } as const;
export type ReviewSkill = keyof typeof SKILL_MODES;
export const REVIEW_SKILLS = Object.keys(SKILL_MODES) as ReviewSkill[];

type LessonWords = { id: number; topic: string; items: { itemId: number }[] };

/** Các bài và chủ đề có từ đang ôn (`learned`), kèm id các từ đó. `value` là giá trị trên URL. */
export function reviewScopes<L extends LessonWords>(lessons: L[], learned: Set<number>) {
  const mine = lessons
    .map((lesson) => ({ value: `lesson-${lesson.id}`, lesson, wordIds: lesson.items.map((i) => i.itemId).filter((id) => learned.has(id)) }))
    .filter((l) => l.wordIds.length > 0);
  const topics = TOPICS.map((topic) => {
    const slugs = topic.lessons.split(" ");
    return { value: `topic-${topic.id}`, topic, wordIds: mine.filter((l) => slugs.includes(l.lesson.topic)).flatMap((l) => l.wordIds) };
  }).filter((x) => x.wordIds.length > 0);
  return { lessons: mine, topics };
}
