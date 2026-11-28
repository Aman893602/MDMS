
import { useState, type FormEvent } from "react";
import {
  Activity,
  Bell,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Home,
  Info,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";
import "./ProfileSettings.css";

type Tab = "Profile" | "Security" | "Notifications";

const initialProfile = {
  name: "Aarav Shetty",
  phone: "+91 98765 43210",
};

const ProfileSettings = () => {
  const [activeTab, setActiveTab] = useState<Tab>("Profile");

  const [profile, setProfile] = useState(initialProfile);
  const [draftProfile, setDraftProfile] = useState(initialProfile);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(true);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setMessage(text);
    setMessageType(type);
  };

  const handleReset = () => {
    setDraftProfile(profile);
    showFeedback("Changes discarded.");
  };

  const handleProfileUpdate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setProfile({ ...draftProfile });
    showFeedback("Profile updated successfully in demo mode.");
  };

  const handlePasswordSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (newPassword.length < 8) {
      showFeedback("New password must contain at least 8 characters.", "error");
      return;
    }

    if (newPassword !== confirmPassword) {
      showFeedback("New password and confirmation do not match.", "error");
      return;
    }

    showFeedback("Demo mode: Password changes are not saved.");

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleNotificationUpdate = () => {
    showFeedback("Your notification preferences have been updated.");
  };

  const tabs = [
    { label: "Profile" as Tab, icon: UserRound },
    { label: "Security" as Tab, icon: ShieldCheck },
    { label: "Notifications" as Tab, icon: Bell },
  ];

  const initials = profile.name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="profile-page">
      <div className="profile-breadcrumb">
        <Home size={15} />
        <span>Home</span>
        <span className="breadcrumb-separator">›</span>
        <strong>Profile & Settings</strong>
      </div>

      <div className="profile-heading">
        <h1>Profile & Settings</h1>
        <p>
          Manage your personal information, security, and notification
          preferences.
        </p>
      </div>

      {/* Customer Profile Summary */}
      <section className="profile-summary-card">
        <div className="profile-summary-avatar">{initials}</div>

        <div className="profile-summary-details">
          <div className="profile-name-row">
            <h2>{profile.name}</h2>
            <span className="profile-active-badge">
              <CheckCircle2 size={14} />
              Active Customer
            </span>
          </div>

          <p className="profile-customer-id">Customer ID: C001</p>

          <div className="profile-contact-info">
            <span>
              <Mail size={15} />
              aarav.shetty@example.com
            </span>
            <span>
              <Phone size={15} />
              {profile.phone}
            </span>
            <span>
              <MapPin size={15} />
              Mangalore North
            </span>
          </div>
        </div>

        <div className="profile-meter-decoration">
          <div className="meter-icon-circle">
            <Gauge size={34} />
          </div>
          <div className="meter-live-indicator">
            <Activity size={14} />
            Smart Meter
          </div>
          <small>
            <Zap size={12} />
            Energy Monitoring
          </small>
        </div>
      </section>

      {/* Settings Tabs */}
      <section className="profile-settings-card">
        <div className="profile-tabs">
          {tabs.map(({ label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={`profile-tab ${activeTab === label ? "active" : ""}`}
              onClick={() => {
                setActiveTab(label);
                setMessage("");
              }}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>

        <div className="profile-tab-content">
          {message && (
            <div
              className={`profile-feedback ${messageType}`}
              role="status"
            >
              {messageType === "success" ? (
                <CheckCircle2 size={17} />
              ) : (
                <Info size={17} />
              )}
              <span>{message}</span>
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === "Profile" && (
            <form onSubmit={handleProfileUpdate}>
              <div className="profile-form-layout">
                <div className="profile-form-main">
                  <h2>Personal Information</h2>

                  <p className="profile-section-description">
                    Your registered customer information.
                  </p>

                  <div className="profile-form-grid">
                    <div className="profile-form-group">
                      <label htmlFor="fullName">Full Name *</label>
                      <input
                        id="fullName"
                        value={draftProfile.name}
                        onChange={(e) =>
                          setDraftProfile({
                            ...draftProfile,
                            name: e.target.value,
                          })
                        }
                        required
                      />
                    </div>

                    <div className="profile-form-group">
                      <label htmlFor="customerId">Customer ID</label>
                      <input id="customerId" value="C001" disabled />
                    </div>

                    <div className="profile-form-group">
                      <label htmlFor="email">Email Address</label>
                      <input
                        id="email"
                        type="email"
                        value="aarav.shetty@example.com"
                        disabled
                      />
                    </div>

                    <div className="profile-form-group">
                      <label htmlFor="phone">Phone Number *</label>
                      <input
                        id="phone"
                        type="tel"
                        value={draftProfile.phone}
                        onChange={(e) =>
                          setDraftProfile({
                            ...draftProfile,
                            phone: e.target.value,
                          })
                        }
                        required
                        pattern="[+0-9 ]{10,16}"
                        title="Enter a valid phone number"
                      />
                    </div>

                    <div className="profile-form-group">
                      <label htmlFor="accountStatus">Account Status</label>
                      <input
                        id="accountStatus"
                        value="Active"
                        disabled
                      />
                    </div>

                    <div className="profile-form-group">
                      <label htmlFor="zone">Zone</label>
                      <input
                        id="zone"
                        value="Mangalore North"
                        disabled
                      />
                    </div>
                  </div>
                </div>

                <aside className="profile-form-aside">
                  <div className="profile-demo-notice">
                    <strong>
                      <Info size={16} />
                      Demo Mode
                    </strong>
                    <p>
                      This is a demonstration account. Changes are not saved
                      to the server in Phase 1.
                    </p>
                  </div>

                  <div className="profile-action-buttons">
                    <button
                      type="button"
                      className="profile-reset-button"
                      onClick={handleReset}
                    >
                      <RotateCcw size={15} />
                      Reset
                    </button>

                    <button
                      type="submit"
                      className="profile-primary-button"
                    >
                      <Save size={16} />
                      Update Profile
                    </button>
                  </div>
                </aside>
              </div>
            </form>
          )}

          {/* SECURITY TAB */}
          {activeTab === "Security" && (
            <form onSubmit={handlePasswordSubmit}>
              <h2>Security Settings</h2>

              <p className="profile-section-description">
                Manage your account password and security preferences.
              </p>

              <div className="profile-security-form">
                <div className="profile-form-group">
                  <label htmlFor="currentPassword">Current Password</label>

                  <div className="profile-password-field">
                    <input
                      id="currentPassword"
                      type={showCurrent ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />

                    <button
                      type="button"
                      aria-label={showCurrent ? "Hide password" : "Show password"}
                      onClick={() => setShowCurrent(!showCurrent)}
                    >
                      {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="profile-form-group">
                  <label htmlFor="newPassword">New Password</label>

                  <div className="profile-password-field">
                    <input
                      id="newPassword"
                      type={showNew ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={8}
                      required
                    />

                    <button
                      type="button"
                      aria-label={showNew ? "Hide password" : "Show password"}
                      onClick={() => setShowNew(!showNew)}
                    >
                      {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="profile-form-group">
                  <label htmlFor="confirmPassword">Confirm New Password</label>

                  <div className="profile-password-field">
                    <input
                      id="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />

                    <button
                      type="button"
                      aria-label={showConfirm ? "Hide password" : "Show password"}
                      onClick={() => setShowConfirm(!showConfirm)}
                    >
                      {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>

              <p className="profile-demo-note">
                Demo mode: Password changes are not persisted.
              </p>

              <button type="submit" className="profile-primary-button">
                <ShieldCheck size={16} />
                Validate Password
              </button>
            </form>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === "Notifications" && (
            <div>
              <h2>Notification Preferences</h2>

              <p className="profile-section-description">
                Choose how you want to receive account updates.
              </p>

              <div className="profile-notification-item">
                <div>
                  <h3>
                    <Mail size={17} />
                    Email Notifications
                  </h3>
                  <p>
                    Receive billing updates, payment reminders and meter
                    alerts through email.
                  </p>
                </div>

                <label className="profile-toggle">
                  <input
                    type="checkbox"
                    checked={emailEnabled}
                    onChange={(e) => setEmailEnabled(e.target.checked)}
                  />
                  <span className="profile-toggle-slider" />
                </label>
              </div>

              <div className="profile-notification-item">
                <div>
                  <h3>
                    <Phone size={17} />
                    SMS Notifications
                  </h3>
                  <p>
                    Receive important updates and alerts on your registered
                    mobile number.
                  </p>
                </div>

                <label className="profile-toggle">
                  <input
                    type="checkbox"
                    checked={smsEnabled}
                    onChange={(e) => setSmsEnabled(e.target.checked)}
                  />
                  <span className="profile-toggle-slider" />
                </label>
              </div>

              <button
                type="button"
                className="profile-primary-button"
                onClick={handleNotificationUpdate}
              >
                <Save size={16} />
                Update Preferences
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default ProfileSettings;
