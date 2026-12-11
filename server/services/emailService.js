
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const missingSettings = [
  "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM",
].filter((name) => !process.env[name]?.trim());

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  requireTLS: true,
});

export const verifyEmailConnection = async () => {
  if (missingSettings.length) {
    console.warn(`Email delivery is not configured. Set ${missingSettings.join(", ")} in .env.`);
    return false;
  }
  try {
    await transporter.verify();
    console.log("SMTP connection successful!");
    return true;
  } catch (error) {
    console.error("SMTP connection failed:", error.message);
    return false;
  }
};

export const sendEmail = async ({ to, subject, html, text }) => {
  if (missingSettings.length) {
    throw new Error("Email delivery is not configured. Complete the SMTP settings in .env.");
  }
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject,
    html,
    text,
  });

  console.log("Email sent:", info.messageId);
  console.log("Preview URL:", nodemailer.getTestMessageUrl(info));

  return info;
};
