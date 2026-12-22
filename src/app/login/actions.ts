"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { TOKEN_HOURS, createEmailToken, loginWithPassword, setPasswordWithToken } from "@/lib/accounts";
import { SESSION_COOKIE, appUrl, authEnabled, emailSchema, passwordSchema, safeNext } from "@/lib/auth";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/authPaths";
import { getT } from "@/lib/lang-server";
import { buttonMail, sendMail } from "@/lib/mail";
import { startSession } from "@/lib/session";

export type FormState = { error?: string; sentTo?: string; email?: string };

// Vercel tự đặt x-forwarded-for nên người gửi không giả được; tự host thì proxy phía trước phải ghi đè header này.
const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  if (!authEnabled()) redirect("/");
  const t = await getT();
  const email = emailSchema.safeParse(field(form, "email"));
  const password = field(form, "password");
  const wrong = { error: t("Sai email hoặc mật khẩu.", "Wrong email or password."), email: email.data };
  if (!email.success || password.length > PASSWORD_MAX) return wrong;
  const user = await loginWithPassword(email.data, password, await clientIp());
  if (user === "limited") return { error: t("Thử quá nhiều lần. Đợi 15 phút rồi thử lại.", "Too many attempts. Wait 15 minutes and try again."), email: email.data };
  if (user === "wrong") return wrong;
  await startSession(user);
  redirect(safeNext(field(form, "next")));
}

/** Gửi link đặt mật khẩu: dùng cho cả tạo tài khoản và quên mật khẩu, trả lời như nhau dù email đã có tài khoản hay chưa. */
export async function requestLink(_prev: FormState, form: FormData): Promise<FormState> {
  if (!authEnabled()) redirect("/");
  const t = await getT();
  const email = emailSchema.safeParse(field(form, "email"));
  if (!email.success) return { error: t("Email không hợp lệ.", "That email address is not valid.") };
  const token = await createEmailToken(email.data, await clientIp());
  if (!token) return { error: t("Đã gửi quá nhiều mail. Đợi 1 giờ rồi thử lại.", "Too many emails sent. Wait an hour and try again."), email: email.data };
  try {
    await sendMail({
      to: email.data,
      subject: t("Xác nhận email – Học tiếng Trung HSK", "Confirm your email – Learn Chinese HSK"),
      ...buttonMail({
        intro: t("Bấm nút dưới đây để xác nhận email, rồi đặt mật khẩu cho tài khoản của bạn.", "Press the button below to confirm your email, then choose a password for your account."),
        button: t("Xác nhận email", "Verify email"),
        url: `${appUrl()}/set-password?token=${token}`,
        outro: t(`Nút dùng được một lần, trong ${TOKEN_HOURS} giờ. Nếu bạn không yêu cầu, hãy bỏ qua thư này.`, `The button works once, for ${TOKEN_HOURS} hour. If you did not ask for this, ignore this email.`),
      }),
    });
  } catch (e) {
    console.error("Gửi mail lỗi:", e);
    return { error: t("Chưa gửi được mail. Hãy thử lại sau.", "The email could not be sent. Try again later."), email: email.data };
  }
  return { sentTo: email.data };
}

export async function setPassword(_prev: FormState, form: FormData): Promise<FormState> {
  if (!authEnabled()) redirect("/");
  const t = await getT();
  const password = passwordSchema.safeParse(field(form, "password"));
  if (!password.success) return { error: t(`Mật khẩu cần từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự.`, `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`) };
  const user = await setPasswordWithToken(field(form, "token"), password.data);
  if (!user) return { error: t("Link đã hết hạn hoặc đã dùng. Hãy yêu cầu link mới.", "This link has expired or was already used. Request a new one.") };
  await startSession(user);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
