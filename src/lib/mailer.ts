// src/lib/mailer.ts

import nodemailer from "nodemailer";

export const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,

  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendOtpEmail(
  to: string,
  otp: string
) {
  await mailer.sendMail({
    from: `"WazaShop" <${process.env.SMTP_USER}>`,
    to,

    subject:
      "Votre code de vérification WazaShop",

    html: `
      <div
        style="
          font-family: Arial, sans-serif;
          max-width: 480px;
          margin: 40px auto;
          padding: 24px;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
        "
      >

        <h2 style="color: #1a2e2a;">
          Bienvenue sur WazaShop
        </h2>

        <p>
          Voici votre code de vérification :
        </p>

        <div
          style="
            font-size: 32px;
            font-weight: bold;
            letter-spacing: 8px;
            color: #3dbea3;
            margin: 24px 0;
          "
        >
          ${otp}
        </div>

        <p style="color: #666;">
          Ce code expire dans 5 minutes.
        </p>

        <p style="color: #666; font-size: 13px;">
          Si vous n'avez pas demandé ce code,
          vous pouvez ignorer cet email.
        </p>

      </div>
    `,
  });
}