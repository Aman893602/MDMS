
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Zap } from "lucide-react";

import PasswordField from "../../../shared/components/PasswordField";
import { useAuth } from "../context/AuthContext";

import "../../../shared/styles/workspace.css";

function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="mdms-auth">
      <section className="mdms-auth-card">
        <div className="mdms-brand">
          <span>
            <Zap />
          </span>
          <div>
            MDMS
            <small>METER DATA MANAGEMENT</small>
          </div>
        </div>

        <h1>{title}</h1>
        <p>{subtitle}</p>

        {children}
      </section>
    </main>
  );
}

// =====================================
// LOGIN PAGE
// =====================================

export function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");

    const formData = new FormData(event.currentTarget);

    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      setIsSubmitting(true);

      const authenticatedUser = await login(email, password);

      localStorage.setItem("mdms.role", authenticatedUser.role);

      if (authenticatedUser.role === "zone" && authenticatedUser.zoneId) {
        localStorage.setItem("mdms.zoneId", authenticatedUser.zoneId);
      }

      navigate(`/${authenticatedUser.role}/dashboard`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to your meter management workspace."
    >
      <form className="mdms-form" onSubmit={handleLogin}>
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>

        <PasswordField label="Password" name="password" />

        <label className="mdms-check">
          <input type="checkbox" name="rememberMe" />
          Remember me
        </label>

        {error && (
          <p className="mdms-notice mdms-notice-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="mdms-primary"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in..." : "Continue"}
        </button>

        <Link className="mdms-text-link" to="/forgot-password">
          Forgot password?
        </Link>
      </form>
    </AuthCard>
  );
}

// =====================================
// FORGOT PASSWORD PAGE
// =====================================

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <AuthCard
      title={sent ? "Check your email" : "Forgot password?"}
      subtitle={
        sent
          ? "If an account exists with that email, you will receive a password reset link."
          : "Enter your registered email address to receive a password reset link."
      }
    >
      {sent ? (
        <div className="mdms-form">
          <button
            className="mdms-button"
            type="button"
            onClick={() =>
              setNotice("Please check your email for the reset link.")
            }
          >
            Resend
          </button>
        </div>
      ) : (
        <form
          className="mdms-form"
          onSubmit={(event) => {
            event.preventDefault();
            setSent(true);
          }}
        >
          <label>
            Email address
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>

          <button className="mdms-primary" type="submit">
            Send reset link
          </button>
        </form>
      )}

      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}

      <div className="mdms-demo-links">
        <Link className="mdms-text-link" to="/login">
          Back to Login
        </Link>
      </div>
    </AuthCard>
  );
}

// =====================================
// RESET PASSWORD PAGE
// =====================================

export function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const values = new FormData(event.currentTarget);

    const password = String(values.get("password") ?? "");
    const confirmPassword = String(values.get("confirm") ?? "");

    if (!token) {
      setError("Invalid password reset link.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The two passwords must match.");
      return;
    }

    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      setError(
        "Password must contain at least 8 characters, uppercase, lowercase and a number."
      );
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await fetch(
        "http://localhost:4000/api/auth/reset-password",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to reset password. Please try again."
        );
      }

      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title={success ? "Password updated" : "Reset password"}
      subtitle={
        success
          ? "Your password has been successfully updated. You can now sign in."
          : "Create a new password for your MDMS account."
      }
    >
      {success ? (
        <div className="mdms-form">
          <button
            className="mdms-primary"
            type="button"
            onClick={() => navigate("/login", { replace: true })}
          >
            Back to Login
          </button>
        </div>
      ) : (
        <form className="mdms-form" onSubmit={handleReset}>
          <PasswordField
            label="New password"
            name="password"
            rules
          />

          <PasswordField
            label="Confirm password"
            name="confirm"
          />

          {error && (
            <p className="mdms-notice mdms-notice-error" role="alert">
              {error}
            </p>
          )}

          <button
            className="mdms-primary"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Updating password..." : "Reset Password"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
