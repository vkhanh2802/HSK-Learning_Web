// Gửi email qua SMTP (Gmail, Resend, Brevo…). Chỉ dùng ở server.
import nodemailer from "nodemailer";

/** Thư xác nhận: nút bấm (HTML) kèm bản chữ cho ứng dụng thư không hiện HTML. Các chuỗi truyền vào là của web, không phải người dùng gõ. */
export const buttonMail = (m: { intro: string; button: string; url: string; outro: string }) => ({
  text: `${m.intro}\n\n${m.button}: ${m.url}\n\n${m.outro}`,
  html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222;max-width:480px">
<p>${m.intro}</p>
<p style="margin:24px 0"><a href="${m.url}" style="display:inline-block;padding:12px 24px;border-radius:8px;background:#b4532a;color:#fff;font-weight:bold;text-decoration:none">${m.button}</a></p>
<p style="font-size:13px;color:#666">${m.outro}</p>
</div>`,
});

/** SMTP_URL vd. smtps://ten%40gmail.com:mat-khau-ung-dung@smtp.gmail.com:465 */
export async function sendMail(mail: { to: string; subject: string; text: string; html: string }) {
  const url = process.env.SMTP_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("Thiếu SMTP_URL — chưa gửi được email");
    console.log(`[mail — chưa có SMTP_URL nên chỉ in ra] ${mail.to}\n${mail.text}`);
    return;
  }
  await nodemailer
    .createTransport({ url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 })
    .sendMail({ from: process.env.MAIL_FROM, ...mail });
}
