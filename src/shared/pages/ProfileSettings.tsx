
import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "../../features/auth/context/AuthContext";

import {
  getProfile,
  updateProfile,
  changePassword,
  type Profile,
} from "../../features/auth/services/profileService";

import NotificationPreferencesForm from "../components/NotificationPreferencesForm";
import PasswordField from "../components/PasswordField";

export default function ProfileSettings() {
  const { user } = useAuth();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState("Profile");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Fetch logged-in customer's profile
  useEffect(() => {
    const controller = new AbortController();

    const loadProfile = async () => {
      if (!user?.id) {
        setProfile(null);
        setError("Unable to identify the logged-in customer.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const result = await getProfile(
          user.id,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setProfile(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Profile loading failed:", err);
          setError("Unable to load profile details.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => controller.abort();
  }, [user?.id]);

  // Handle form submission
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!user?.id || !profile) {
      setError("Customer information is unavailable.");
      return;
    }

    const form = event.currentTarget;
    const values = new FormData(form);

    setNotice("");
    setError("");

    // PROFILE UPDATE
    if (tab === "Profile") {
      const name = String(values.get("name") || "").trim();
      const phone = String(values.get("phone") || "").trim();

      if (name.length < 2) {
        setError("Please enter a valid name.");
        return;
      }

      if (!/^\+?[0-9\-\s]{10,18}$/.test(phone)) {
        setError("Please enter a valid phone number.");
        return;
      }

      try {
        setSaving(true);

        const updatedProfile = await updateProfile(user.id, {
          name,
          phone,
        });

        setProfile(updatedProfile);
        setNotice("Profile details updated successfully.");
      } catch (err) {
        console.error("Profile update failed:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to update profile. Please try again."
        );
      } finally {
        setSaving(false);
      }

      return;
    }

    // SECURITY / PASSWORD UPDATE
    if (tab === "Security") {
      const current = String(values.get("current") || "");
      const password = String(values.get("password") || "");
      const confirm = String(values.get("confirm") || "");

      if (!current || !password || !confirm) {
        setError("Please complete all password fields.");
        return;
      }

      if (password.length < 8) {
        setError("New password must contain at least 8 characters.");
        return;
      }

      if (password !== confirm) {
        setError("The new password and confirmation must match.");
        return;
      }

      if (password === current) {
        setError(
          "New password must be different from the current password."
        );
        return;
      }

      try {
        setSaving(true);

        await changePassword(user.id, current, password);

        // Update the locally loaded profile with the new password
        setProfile((previous) =>
          previous
            ? { ...previous, password }
            : previous
        );

        setNotice("Password updated successfully.");
        setError("");

        form.reset();
      } catch (err) {
        console.error("Password update failed:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to update password. Please try again."
        );
      } finally {
        setSaving(false);
      }

      return;
    }

    setError("Notification preferences are managed separately.");
  }

  // Loading state
  if (loading) {
    return (
      <div className="mdms-page">
        Loading profile...
      </div>
    );
  }

  // Error state
  if (!profile) {
    return (
      <div className="mdms-page">
        <p
          role="alert"
          className="mdms-notice mdms-notice-error"
        >
          {error || "Profile information unavailable."}
        </p>
      </div>
    );
  }

  return (
    <div className="mdms-page">
      {/* Page Header */}
      <header className="mdms-page-header">
        <div>
          <h1>Profile & Settings</h1>

          <p>
            {profile.name} |{" "}
            {profile.zoneName ||
              profile.zoneId ||
              "Zone unavailable"}
          </p>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav
        className="mdms-tabs"
        aria-label="Profile sections"
      >
        {["Profile", "Security", "Notifications"].map(
          (name) => (
            <button
              key={name}
              type="button"
              className={tab === name ? "active" : ""}
              onClick={() => {
                setTab(name);
                setNotice("");
                setError("");
              }}
            >
              {name}
            </button>
          )
        )}
      </nav>

      {/* Success Message */}
      {notice && (
        <p
          role="status"
          className="mdms-notice"
        >
          {notice}
        </p>
      )}

      {/* Error Message */}
      {error && (
        <p
          role="alert"
          className="mdms-notice mdms-notice-error"
        >
          {error}
        </p>
      )}

      {/* Settings Form */}
      {tab === "Notifications" && user ? <NotificationPreferencesForm key={user.id} userId={user.id} /> : <form
        className="mdms-card mdms-form"
        key={tab}
        onSubmit={handleSubmit}
      >
        {/* PROFILE TAB */}
        {tab === "Profile" && (
          <>
            <label>
              User ID
              <input
                value={profile.id}
                readOnly
              />
            </label>

            <label>
              Name
              <input
                name="name"
                type="text"
                required
                minLength={2}
                defaultValue={profile.name}
              />
            </label>

            <label>
              Email
              <input
                name="email"
                type="email"
                value={profile.email}
                readOnly
              />
            </label>

            <label>
              Phone
              <input
                name="phone"
                type="tel"
                required
                pattern="\+?[0-9\-\s]{10,18}"
                defaultValue={profile.phone || ""}
              />
            </label>

            <label>
              Zone
              <input
                value={
                  profile.zoneName ||
                  profile.zoneId ||
                  "Not available"
                }
                readOnly
              />
            </label>
          </>
        )}

        {/* SECURITY TAB */}
        {tab === "Security" && (
          <>
            <PasswordField
              label="Current password"
              name="current"
            />

            <PasswordField
              label="New password"
              name="password"
              rules
            />

            <PasswordField
              label="Confirm password"
              name="confirm"
            />
          </>
        )}

        {/* NOTIFICATIONS TAB */}
        {tab === "Notifications" && (
          <p>
            Manage your email and SMS notification
            preferences in the Notifications section.
          </p>
        )}

        {/* Form Actions */}
        <div className="mdms-form-actions">
          {tab !== "Notifications" && (
            <button
              className="mdms-primary"
              type="submit"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : tab === "Profile"
                  ? "Save Changes"
                  : "Update Password"}
            </button>
          )}
        </div>
      </form>}
    </div>
  );
}
