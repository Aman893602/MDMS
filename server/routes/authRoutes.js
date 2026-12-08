
import express from "express";
import crypto from "crypto";
import dotenv from "dotenv";
import { sendEmail } from "../services/emailService.js";

dotenv.config();

const router = express.Router();

const DB_URL = process.env.DB_URL || "http://localhost:3000";
const RESET_TOKEN_EXPIRY = 30 * 60 * 1000;

// =====================================
// FORGOT PASSWORD
// =====================================

router.post("/forgot-password", async (req, res) => {
  try {
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();

    if (!email) {
      return res.status(400).json({
        message: "Email address is required.",
      });
    }

    // Find user
    const usersResponse = await fetch(
      `${DB_URL}/users?email=${encodeURIComponent(email)}`
    );

    if (!usersResponse.ok) {
      throw new Error("Unable to access users database.");
    }

    const users = await usersResponse.json();

    // Generic response for unknown email
    if (users.length === 0) {
      return res.json({
        message: "Check your email if an account exists.",
      });
    }

    const user = users[0];

    // Generate secure token
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Store only token hash
    const tokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    const expiresAt = new Date(
      Date.now() + RESET_TOKEN_EXPIRY
    ).toISOString();

    // Save reset token
    const tokenResponse = await fetch(
      `${DB_URL}/passwordResetTokens`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: user.id,
          tokenHash,
          expiresAt,
          used: false,
          createdAt: new Date().toISOString(),
        }),
      }
    );

    if (!tokenResponse.ok) {
      throw new Error("Unable to save reset token.");
    }

    // Reset URL
    const resetUrl =
      `${process.env.FRONTEND_URL || "http://localhost:5173"}` +
      `/reset-password/${resetToken}`;

    // Send reset email
    await sendEmail({
      to: user.email,
      subject: "Reset Your MDMS Password",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2>MDMS Password Reset</h2>

          <p>Hello ${user.name || "Customer"},</p>

          <p>We received a request to reset your MDMS account password.</p>

          <p>
            <a href="${resetUrl}"
               style="display: inline-block; padding: 12px 24px;
               background: #0d9488; color: white;
               text-decoration: none; border-radius: 6px;">
              Reset Password
            </a>
          </p>

          <p>This link expires in 30 minutes and can only be used once.</p>

          <p>If you did not request this, please ignore this email.</p>

          <p>Regards,<br>MDMS Support Team</p>
        </div>
      `,
    });

    return res.json({
      message: "Check your email if an account exists.",
    });
  } catch (error) {
    console.error("Forgot password error:", error.message);

    return res.status(500).json({
      message: "Unable to process your request. Please try again.",
    });
  }
});
// RESET PASSWORD
router.post("/reset-password", async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    const password = String(req.body.password || "");

    if (!token || !password) {
      return res.status(400).json({
        message: "Reset token and new password are required.",
      });
    }

    // Server-side password validation
    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      return res.status(400).json({
        message:
          "Password must contain at least 8 characters, including uppercase, lowercase, and a number.",
      });
    }

    // Hash the token received from the reset link
    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    // Find matching token
    const tokenResponse = await fetch(
      `${DB_URL}/passwordResetTokens?tokenHash=${encodeURIComponent(tokenHash)}`
    );

    if (!tokenResponse.ok) {
      throw new Error("Unable to verify reset token.");
    }

    const tokens = await tokenResponse.json();
    const resetRecord = tokens[0];

    if (!resetRecord) {
      return res.status(400).json({
        message: "Invalid password reset link.",
      });
    }

    if (resetRecord.used) {
      return res.status(400).json({
        message: "This password reset link has already been used.",
      });
    }

    if (new Date(resetRecord.expiresAt).getTime() <= Date.now()) {
      return res.status(400).json({
        message: "This password reset link has expired. Please request a new one.",
      });
    }

    // Update the user's password
    const userResponse = await fetch(
      `${DB_URL}/users/${encodeURIComponent(resetRecord.userId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      }
    );

    if (!userResponse.ok) {
      throw new Error("Unable to update user password.");
    }

    // Mark token as used
    const updateTokenResponse = await fetch(
      `${DB_URL}/passwordResetTokens/${encodeURIComponent(resetRecord.id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          used: true,
          usedAt: new Date().toISOString(),
        }),
      }
    );

    if (!updateTokenResponse.ok) {
      throw new Error("Unable to update reset token.");
    }

    return res.json({
      message: "Password reset successfully.",
    });
  } catch (error) {
    console.error("Reset password error:", error.message);

    return res.status(500).json({
      message: "Unable to reset password. Please try again.",
    });
  }
});
export default router;
