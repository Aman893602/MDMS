
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import nodemailer from "nodemailer";

import {
  verifyEmailConnection,
  sendEmail,
} from "./services/emailService.js";

import authRoutes from "./routes/authRoutes.js";
import activityRoutes from './routes/activityRoutes.js';
import { startScheduler } from './services/scheduler.js';
import enterpriseRoutes from "./routes/enterpriseRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.AUTH_PORT || 4000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  })
);

app.use(express.json());

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "MDMS Authentication Server is running!",
  });
});

// Temporary test email route
app.get("/test-email", async (req, res) => {
  try {
    const info = await sendEmail({
      to: process.env.SMTP_USER,
      subject: "MDMS Test Email",
      html: "<h2>Welcome to MDMS!</h2><p>Email service is working.</p>",
    });

    res.json({
      message: "Test email sent successfully!",
      previewUrl: nodemailer.getTestMessageUrl(info),
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to send test email.",
    });
  }
});

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/enterprise", enterpriseRoutes);
app.use("/api/activity", activityRoutes);

app.listen(PORT, async () => {
  console.log(`MDMS Auth Server running at http://localhost:${PORT}`);

  if (process.env.ENABLE_SCHEDULED_JOBS !== "false") startScheduler();
  await verifyEmailConnection();
});
