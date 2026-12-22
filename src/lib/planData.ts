// Đọc kế hoạch và tiến độ hôm nay từ DB. Chỉ dùng ở server.
import { prisma } from "@/lib/db";
import { PLAN_KEYS, parsePlan, todayProgress } from "@/lib/plan";

export async function getToday(userId: number, now: Date) {
  // Lấy dư 25 giờ rồi lọc theo ngày của người học.
  const since = new Date(now.getTime() - 25 * 3600_000);
  const [settings, attempts, lessons, due] = await Promise.all([
    prisma.setting.findMany({ where: { userId, key: { in: Object.values(PLAN_KEYS) } } }),
    prisma.attempt.findMany({ where: { userId, createdAt: { gte: since }, cardId: { not: null } }, select: { cardId: true, createdAt: true } }),
    prisma.lessonDone.findMany({ where: { userId, doneAt: { gte: since } }, select: { doneAt: true } }),
    prisma.reviewCard.count({ where: { userId, due: { lte: now }, suspended: false, itemType: "word" } }),
  ]);
  const plan = parsePlan(settings);
  return { plan, due, ...todayProgress(plan, { attempts, lessonsDone: lessons.map((l) => l.doneAt), due }, now) };
}
