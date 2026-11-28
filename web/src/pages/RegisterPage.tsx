import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthHeader, AuthLegal, AuthSwitch } from "../components/AuthLayout";
import { Icon } from "../components/Icon";
import { Alert, Button, PasswordField, StrengthMeter, TextField } from "../components/ui";

// Mirrors the backend's passwordSchema so users see problems before submitting.
const rules = [
  { test: (p: string) => p.length >= 10, label: "10+ characters" },
  { test: (p: string) => /[a-zA-Z]/.test(p), label: "A letter" },
  { test: (p: string) => /\d/.test(p), label: "A number" },
];

type Errors = Partial<Record<"name" | "email" | "password", string>>;

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function validate(): Errors {
    const errs: Errors = {};
    if (!name.trim()) errs.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = "Enter a valid email address.";
    if (!rules.every((r) => r.test(password))) errs.password = "Password doesn't meet the requirements yet.";
    return errs;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setFieldErrors({ email: "An account with this email already exists." });
      } else if (err instanceof ApiError && err.status === 400 && err.details?.length) {
        const mapped: Errors = {};
        for (const d of err.details) {
          if (d.path === "name" || d.path === "email" || d.path === "password") mapped[d.path] = d.message;
        }
        setFieldErrors(mapped);
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Too many attempts. Please wait a minute and try again.");
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AuthHeader title="Create your account" subtitle="Start free — it takes less than a minute." />
      <form className="form" onSubmit={onSubmit} noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Full name"
          icon="user"
          name="name"
          autoComplete="name"
          placeholder="Jane Doe"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          maxLength={100}
          autoFocus
        />
        <TextField
          label="Email address"
          icon="mail"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          label="Password"
          icon="lock"
          name="password"
          autoComplete="new-password"
          placeholder="Create a strong password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          maxLength={128}
          hint={
            <>
              <StrengthMeter password={password} />
              <ul className="rules">
                {rules.map((r) => {
                  const ok = r.test(password);
                  return (
                    <li key={r.label} className={ok ? "ok" : ""}>
                      <span className="rule-dot" aria-hidden="true">
                        {ok && <Icon name="check" size={11} strokeWidth={3.5} />}
                      </span>
                      {r.label}
                      <span className="sr-only">{ok ? " (met)" : " (not met)"}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          }
        />
        <Button type="submit" size="lg" block loading={submitting} iconRight="arrowRight">
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <AuthSwitch>
        Already have an account? <Link to="/login">Sign in</Link>
      </AuthSwitch>
      <AuthLegal />
    </>
  );
}
