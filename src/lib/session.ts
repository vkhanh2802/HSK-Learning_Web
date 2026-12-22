import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_COOKIE, SESSION_DAYS, authEnabled, createSessionValue, verifySessionValue } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Chủ web; cũng là người dùng duy nhất khi không bật đăng nhập. */
export const OWNER_ID = 1;

/** Id người đang đăng nhập, null nếu chưa. So `sessionVersion` với DB nên đổi mật khẩu là đăng xuất mọi thiết bị. */
export const currentUserId = cache(async (): Promise<number | null> => {
  if (!authEnabled()) return OWNER_ID;
  const session = verifySessionValue((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { sessionVersion: true } });
  return user?.sessionVersion === session.version ? session.userId : null;
});

/**
 * Lớp kiểm tra thứ hai ngoài proxy: server action được gọi theo mã action chứ không theo đường dẫn,
 * nên một POST tới /login (đường proxy cho qua) vẫn có thể gọi action khác. Mọi trang/action đọc hay ghi tiến độ
 * phải gọi hàm này và lọc theo id trả về.
 */
export async function requireUserId(): Promise<number> {
  return (await currentUserId()) ?? redirect("/login");
}

/** Đặt cookie đăng nhập (trong server action hoặc route handler). */
export async function startSession(user: { id: number; sessionVersion: number }) {
  (await cookies()).set(SESSION_COOKIE, createSessionValue({ userId: user.id, version: user.sessionVersion }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}
