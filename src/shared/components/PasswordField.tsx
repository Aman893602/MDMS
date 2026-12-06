
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordField({
  label,
  name,
  rules = false,
  defaultValue = "",
}: {
  label: string;
  name: string;
  rules?: boolean;
  defaultValue?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label>
      {label}

      <span className="mdms-password">
        <input
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={rules ? 8 : undefined}
          pattern={
            rules
              ? "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}"
              : undefined
          }
          title={
            rules
              ? "At least 8 characters, with uppercase, lowercase and a number"
              : undefined
          }
          autoComplete={
            rules ? "new-password" : "current-password"
          }
          defaultValue={defaultValue}
        />

        <button
          type="button"
          className="mdms-icon-button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}
