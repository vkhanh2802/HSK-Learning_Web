// Tài khoản: giới hạn số lần thử, link đặt mật khẩu qua email, tạo/nhận tài khoản. Chỉ dùng ở server.
import { checkPassword, hashIp, hashPassword, hashToken, newToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { GoogleProfile } from "@/lib/google";

const HOUR = 3600_000;
export const TOKEN_HOURS = 1;
const LIMITS = {
  mail: { windowMs: HOUR, email: 3, ip: 10 },
  login: { windowMs: HOUR / 4, email: 20, ip: 50 },
};

/** Ghi một lần thử rồi đếm: ghi trước nên nhiều request gửi cùng lúc cũng không vượt được giới hạn. */
async function overLimit(kind: keyof typeof LIMITS, email: string, rawIp: string, now: Date): Promise<boolean> {
  const { windowMs, ...max } = LIMITS[kind];
  const ip = hashIp(rawIp);
  await prisma.authEvent.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 24 * HOUR) } } });
  await prisma.authEvent.create({ data: { kind, email, ip, createdAt: now } });
  const since = { gte: new Date(now.getTime() - windowMs) };
  const [byEmail, byIp] = await Promise.all([
    prisma.authEvent.count({ where: { kind, email, createdAt: since } }),
    prisma.authEvent.count({ where: { kind, ip, createdAt: since } }),
  ]);
  return byEmail > max.email || byIp > max.ip;
}

const account = { id: true, sessionVersion: true } as const;
export type Account = { id: number; sessionVersion: number };

/** Đăng nhập bằng mật khẩu. Không phân biệt "sai mật khẩu" với "không có tài khoản". */
export async function loginWithPassword(email: string, password: string, ip: string, now = new Date()): Promise<Account | "limited" | "wrong"> {
  if (await overLimit("login", email, ip, now)) return "limited";
  const user = await prisma.user.findUnique({ where: { email } });
  if (!(await checkPassword(password, user?.passwordHash)) || !user) return "wrong";
  await prisma.authEvent.deleteMany({ where: { kind: "login", email } });
  return { id: user.id, sessionVersion: user.sessionVersion };
}

/** Tạo token đặt mật khẩu để gửi qua email; null khi vượt giới hạn. Chưa tạo tài khoản: bấm link mới tạo. */
export async function createEmailToken(email: string, ip: string, now = new Date()): Promise<string | null> {
  if (await overLimit("mail", email, ip, now)) return null;
  const token = newToken();
  await prisma.emailToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.emailToken.create({ data: { hash: hashToken(token), email, expiresAt: new Date(now.getTime() + TOKEN_HOURS * HOUR) } });
  return token;
}

/** Email của một token còn hạn; null nếu sai, hết hạn hoặc đã dùng. */
export async function tokenEmail(token: string, now = new Date()): Promise<string | null> {
  const row = await prisma.emailToken.findUnique({ where: { hash: hashToken(token) } });
  return row && row.expiresAt > now ? row.email : null;
}

type Db = Pick<typeof prisma, "user">;

/** Tài khoản của một email ĐÃ xác nhận; chưa có thì tạo. OWNER_EMAIL nhận người dùng 1 cùng tiến độ có từ trước. */
async function accountFor(db: Db, email: string): Promise<Account> {
  const found = await db.user.findUnique({ where: { email }, select: account });
  if (found) return found;
  if (email === process.env.OWNER_EMAIL?.trim().toLowerCase()) {
    const { count } = await db.user.updateMany({ where: { id: 1, email: null }, data: { email } });
    if (count) return db.user.findUniqueOrThrow({ where: { id: 1 }, select: account });
  }
  return db.user.create({ data: { email }, select: account });
}

/** Dùng token (một lần) để đặt mật khẩu: tạo tài khoản nếu chưa có, đăng xuất các thiết bị khác. null nếu token hỏng. */
export async function setPasswordWithToken(token: string, password: string, now = new Date()): Promise<Account | null> {
  const passwordHash = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    const row = await tx.emailToken.findUnique({ where: { hash: hashToken(token) } });
    if (!row || row.expiresAt <= now) return null;
    // Xoá mọi link còn lại của email này; hai request cùng lúc thì chỉ một request xoá được.
    if (!(await tx.emailToken.deleteMany({ where: { email: row.email } })).count) return null;
    const { id } = await accountFor(tx, row.email);
    return tx.user.update({ where: { id }, data: { passwordHash, sessionVersion: { increment: 1 } }, select: account });
  });
}

/** Đăng nhập bằng Google: theo mã Google trước, rồi theo email. null khi Google không bảo đảm được email. */
export async function loginWithGoogle(p: GoogleProfile): Promise<Account | null> {
  const linked = await prisma.user.findUnique({ where: { googleId: p.sub }, select: account });
  if (linked) return linked;
  if (!p.trustedEmail) return null;
  return prisma.$transaction(async (tx) => {
    const { id } = await accountFor(tx, p.trustedEmail!);
    return tx.user.update({ where: { id }, data: { googleId: p.sub }, select: account });
  });
}
