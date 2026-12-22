// Chạy trên một file SQLite tạm, dựng từ chính các migration của dự án.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "web-chinese-"));
let acc: typeof import("../src/lib/accounts");
let prisma: (typeof import("../src/lib/db"))["prisma"];
let backup: typeof import("../src/lib/backup");

beforeAll(async () => {
  const url = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;
  const db = createClient({ url });
  for (const m of readdirSync("prisma/migrations").filter((d) => /^\d/.test(d)).sort())
    await db.executeMultiple(readFileSync(`prisma/migrations/${m}/migration.sql`, "utf8"));
  db.close();
  vi.stubEnv("TURSO_DATABASE_URL", "");
  vi.stubEnv("DATABASE_URL", url);
  vi.stubEnv("AUTH_SECRET", "a".repeat(40));
  vi.stubEnv("OWNER_EMAIL", "Chu@Web.vn");
  acc = await import("../src/lib/accounts");
  backup = await import("../src/lib/backup");
  ({ prisma } = await import("../src/lib/db"));
  await prisma.level.create({ data: { id: 1, name: "HSK1" } });
  await prisma.lesson.create({ data: { id: 1, levelId: 1, order: 1, title: "Bài 1", topic: "t" } });
  await prisma.word.create({ data: { id: 1, hanzi: "你", pinyin: "nǐ", meaningVi: "bạn", levelId: 1, examples: "[]" } });
});
beforeEach(async () => void (await prisma.authEvent.deleteMany()));
afterAll(async () => {
  await prisma.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const signUp = async (email: string, password: string) => (await acc.setPasswordWithToken((await acc.createEmailToken(email, "1.1.1.1"))!, password))!;

// Mỗi lần băm mật khẩu cố ý tốn vài trăm ms nên cần thời hạn dài hơn 5 giây mặc định.
describe("tạo tài khoản qua email", { timeout: 20_000 }, () => {
  it("chưa bấm link thì chưa có tài khoản; link dùng một lần và hết hạn sau 1 giờ", async () => {
    const token = (await acc.createEmailToken("an@x.vn", "ip"))!;
    expect(await prisma.user.count({ where: { email: "an@x.vn" } })).toBe(0);
    expect(await acc.tokenEmail(token)).toBe("an@x.vn");
    const late = new Date(Date.now() + 61 * 60_000);
    expect(await acc.tokenEmail(token, late)).toBeNull();
    expect(await acc.setPasswordWithToken(token, "matkhau-1", late)).toBeNull();

    const user = (await acc.setPasswordWithToken(token, "matkhau-1"))!;
    expect(await acc.setPasswordWithToken(token, "matkhau-2")).toBeNull();
    expect(await acc.loginWithPassword("an@x.vn", "matkhau-1", "ip")).toEqual(user);
    expect(await acc.loginWithPassword("an@x.vn", "matkhau-2", "ip")).toBe("wrong");
    expect(await acc.loginWithPassword("khong-co@x.vn", "matkhau-1", "ip")).toBe("wrong");
  });

  it("đặt lại mật khẩu giữ nguyên tài khoản, tăng phiên bản phiên", async () => {
    const before = await signUp("binh@x.vn", "matkhau-cu");
    const after = await signUp("binh@x.vn", "matkhau-moi");
    expect(after.id).toBe(before.id);
    expect(after.sessionVersion).toBe(before.sessionVersion + 1);
    expect(await acc.loginWithPassword("binh@x.vn", "matkhau-cu", "ip")).toBe("wrong");
  });

  it("OWNER_EMAIL nhận người dùng 1, người khác thì không", async () => {
    expect((await signUp("la@x.vn", "matkhau-1")).id).not.toBe(1);
    expect((await signUp("chu@web.vn", "matkhau-1")).id).toBe(1);
    expect((await signUp("chu@web.vn", "matkhau-2")).id).toBe(1);
  });
});

describe("Google", () => {
  it("ghép với tài khoản cùng email; email không bảo đảm thì từ chối", async () => {
    const user = await prisma.user.create({ data: { email: "cuong@gmail.com" } });
    expect((await acc.loginWithGoogle({ sub: "g1", trustedEmail: "cuong@gmail.com" }))!.id).toBe(user.id);
    expect((await acc.loginWithGoogle({ sub: "g1", trustedEmail: null }))!.id).toBe(user.id);
    expect(await acc.loginWithGoogle({ sub: "g2", trustedEmail: null })).toBeNull();
  });
});

describe("giới hạn số lần", () => {
  it("mail: 3 lần/giờ mỗi email, 10 lần/giờ mỗi IP", async () => {
    const sent = [];
    for (let i = 0; i < 4; i++) sent.push(await acc.createEmailToken("spam@x.vn", `ip${i}`));
    expect(sent.map(Boolean)).toEqual([true, true, true, false]);
    const many = await Promise.all(Array.from({ length: 12 }, (_, i) => acc.createEmailToken(`n${i}@x.vn`, "mot-ip")));
    expect(many.filter(Boolean).length).toBeLessThanOrEqual(10);
    expect(await acc.createEmailToken("spam@x.vn", "ip9", new Date(Date.now() + 61 * 60_000))).toBeTruthy();
  });
  it("đăng nhập: khoá sau 20 lần sai kể cả khi lần sau đúng", async () => {
    await prisma.user.create({ data: { email: "dung@x.vn" } });
    await prisma.authEvent.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ kind: "login", email: "dung@x.vn", ip: `${i}` })) });
    expect(await acc.loginWithPassword("dung@x.vn", "matkhau-1", "ip")).toBe("limited");
  });
});

describe("tách tiến độ", () => {
  it("khôi phục backup của một người không đụng tới người khác", async () => {
    const [a, b] = [await prisma.user.create({ data: { email: "a@x.vn" } }), await prisma.user.create({ data: { email: "b@x.vn" } })];
    for (const { id: userId } of [a, b]) {
      const card = await prisma.reviewCard.create({ data: { userId, itemType: "word", itemId: 1, mode: "listen", fsrs: "{}", due: new Date() } });
      await prisma.attempt.create({ data: { userId, cardId: card.id, skill: "listening", correct: userId === a.id } });
      await prisma.lessonDone.create({ data: { userId, lessonId: 1, doneAt: new Date() } });
      await prisma.setting.create({ data: { userId, key: "plan", value: String(userId) } });
      await prisma.mockTest.create({ data: { userId, levelId: 1, sections: "[]", results: { create: { scores: "{}", answers: "[]" } } } });
    }
    const strip = ({ exportedAt, ...rest }: Awaited<ReturnType<typeof backup.exportBackup>>) => (void exportedAt, rest);
    const [fileA, before] = [await backup.exportBackup(a.id), strip(await backup.exportBackup(b.id))];
    expect(fileA.attempts.map((x) => x.correct)).toEqual([true]);
    expect(fileA.settings).toEqual([{ key: "plan", value: String(a.id) }]);

    await backup.importBackup(a.id, { ...fileA, lessons: [], cards: [], attempts: [], mockTests: [] });
    expect(strip(await backup.exportBackup(b.id))).toEqual(before);
    expect((await backup.exportBackup(a.id)).cards).toEqual([]);
    await backup.importBackup(a.id, fileA);
    expect(strip(await backup.exportBackup(a.id))).toEqual(strip(fileA));
  });
});
