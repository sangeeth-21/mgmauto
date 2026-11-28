import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  icon?: IconName;
  error?: string;
  hint?: ReactNode;
  trailing?: ReactNode;
}

function FieldShell({ id, label, icon, error, hint, trailing, children }: Omit<FieldProps, "id"> & { id: string; children: ReactNode }) {
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="control">
        {icon && <Icon name={icon} size={18} className="control-icon" />}
        {children}
        {trailing}
      </div>
      {error ? (
        <p id={`${id}-msg`} className="field-error" role="alert">
          <Icon name="alert" size={14} /> {error}
        </p>
      ) : hint ? (
        <div id={`${id}-msg`} className="field-hint">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

export function TextField({ label, icon, error, hint, trailing, ...input }: FieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} icon={icon} error={error} hint={hint} trailing={trailing}>
      <input
        id={id}
        className={icon ? "with-icon" : undefined}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        {...input}
      />
    </FieldShell>
  );
}

export function PasswordField(props: Omit<FieldProps, "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className="control-action"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
        </button>
      }
    />
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "on-red";
  size?: "md" | "lg" | "sm";
  icon?: IconName;
  iconRight?: IconName;
  block?: boolean;
}

export function Button({
  loading,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  block,
  children,
  disabled,
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn btn-${variant} btn-${size} ${block ? "btn-block" : ""} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={18} /> : null}
      {children && <span>{children}</span>}
      {iconRight && !loading && <Icon name={iconRight} size={18} className="btn-icon-right" />}
    </button>
  );
}

export function Alert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "success" }) {
  return (
    <div className={`alert alert-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={tone === "error" ? "alert" : "check"} size={18} />
      <span>{children}</span>
    </div>
  );
}

export function BrandMark({ size = 36, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="brand-mark">
      <rect width="32" height="32" rx="7" fill={inverted ? "#fff" : "var(--red)"} />
      <path
        d="M8.5 22V10l7.5 7 7.5-7v12"
        fill="none"
        stroke={inverted ? "var(--red)" : "#fff"}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ inverted = false, size = 34 }: { inverted?: boolean; size?: number }) {
  return (
    <span className={`brand ${inverted ? "brand-inverted" : ""}`}>
      <BrandMark size={size} inverted={inverted} />
      <span className="brand-name">
        MGM<span className="brand-accent">Auto</span>
      </span>
    </span>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="checkbox-box" aria-hidden="true">
        <Icon name="check" size={13} strokeWidth={3.5} />
      </span>
      <span>{label}</span>
    </label>
  );
}

export function FullPageSpinner() {
  return (
    <div className="page-center" aria-live="polite">
      <BrandMark size={48} />
      <span className="loader-bar" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

// ---------- password strength ----------

export function scorePassword(p: string): number {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 10) s++;
  if (p.length >= 14) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^a-zA-Z0-9]/.test(p)) s++;
  return Math.max(1, s);
}

const strengthLabels = ["", "Weak", "Fair", "Good", "Strong"];

export function StrengthMeter({ password }: { password: string }) {
  const score = scorePassword(password);
  return (
    <div className="strength" data-score={score} aria-live="polite">
      <div className="strength-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={i <= score ? "on" : ""} />
        ))}
      </div>
      <span className="strength-label">{password ? strengthLabels[score] : "Password strength"}</span>
    </div>
  );
}
