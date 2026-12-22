// Gửi email qua SMTP (Gmail, Resend, Brevo…). Chỉ dùng ở server.
import nodemailer from "nodemailer";

/** SMTP_URL vd. smtps://ten%40gmail.com:mat-khau-ung-dung@smtp.gmail.com:465 */
export async function sendMail(mail: { to: string; subject: string; text: string }) {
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
