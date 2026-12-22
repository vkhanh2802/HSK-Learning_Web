"use client";

import { usePathname } from "next/navigation";
import { useActionState, useEffect } from "react";
import { login, logout, requestLink, setPassword, type FormState } from "@/app/login/actions";
import { PASSWORD_MAX, PASSWORD_MIN, isAuthPage } from "@/lib/authPaths";
import { useT } from "./LangProvider";
import { clearOffline } from "./ServiceWorker";

function Field({ label, ...input }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="flex flex-col gap-1">
      {label}
      <input required className="rounded border border-border bg-background px-3 py-2" {...input} />
    </label>
  );
}

function Submit({ state, pending, label }: { state: FormState; pending: boolean; label: string }) {
  const t = useT();
  return (
    <>
      {state.error && (
        <p role="alert" className="text-accent">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="rounded bg-accent px-4 py-2 font-semibold text-background disabled:opacity-60">
        {pending ? t("Đang xử lý…", "Working…") : label}
      </button>
    </>
  );
}

const formClass = "mt-4 flex max-w-sm flex-col gap-3";

export function LoginForm({ next }: { next: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(login, {});
  // Trang này chỉ hiện khi đã đăng xuất: xoá trang offline của người trước trên máy dùng chung.
  useEffect(() => clearOffline(), []);
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="next" value={next} />
      <Field label="Email" type="email" name="email" maxLength={254} autoComplete="username" defaultValue={state.email} />
      <Field label={t("Mật khẩu", "Password")} type="password" name="password" maxLength={PASSWORD_MAX} autoComplete="current-password" />
      <Submit state={state} pending={pending} label={t("Đăng nhập", "Sign in")} />
    </form>
  );
}

export function RequestLinkForm() {
  const t = useT();
  const [state, action, pending] = useActionState(requestLink, {});
  if (state.sentTo)
    return (
      <p role="status" className="mt-4 max-w-md">
        {t(`Đã gửi link tới ${state.sentTo}. Không thấy mail thì xem cả mục Spam.`, `We sent a link to ${state.sentTo}. If you do not see it, check your spam folder.`)}
      </p>
    );
  return (
    <form action={action} className={formClass}>
      <Field label="Email" type="email" name="email" maxLength={254} autoComplete="email" defaultValue={state.email} />
      <Submit state={state} pending={pending} label={t("Gửi link xác nhận", "Send confirmation link")} />
    </form>
  );
}

export function SetPasswordForm({ token, email }: { token: string; email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(setPassword, {});
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="token" value={token} />
      <Field label="Email" type="email" value={email} readOnly autoComplete="username" />
      <Field
        label={t(`Mật khẩu mới (ít nhất ${PASSWORD_MIN} ký tự)`, `New password (at least ${PASSWORD_MIN} characters)`)}
        type="password"
        name="password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        autoFocus
        autoComplete="new-password"
      />
      <Submit state={state} pending={pending} label={t("Lưu và đăng nhập", "Save and sign in")} />
    </form>
  );
}

export function GoogleButton({ next }: { next: string }) {
  const t = useT();
  return (
    <div className="mt-4 flex max-w-sm flex-col gap-3 text-center">
      {/* Thẻ <a> thường: đây là route chuyển sang Google, không được tải trước như <Link>. */}
      <a href={`/api/auth/google?next=${encodeURIComponent(next)}`} className="rounded border border-border px-4 py-2 font-semibold hover:bg-muted">
        {t("Tiếp tục với Google", "Continue with Google")}
      </a>
      <span className="text-sm opacity-75">{t("hoặc dùng email", "or use your email")}</span>
    </div>
  );
}

/** Nút đăng xuất trên thanh đầu trang (chỉ hiện khi bật đăng nhập). */
export function LogoutButton() {
  const t = useT();
  if (isAuthPage(usePathname())) return null;
  return (
    <form action={logout}>
      <button type="submit" className="rounded px-2 py-1 text-sm hover:bg-muted">
        {t("Đăng xuất", "Sign out")}
      </button>
    </form>
  );
}
