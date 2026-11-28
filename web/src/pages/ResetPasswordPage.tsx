import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, ApiError } from "../api/client";
import { AuthHeader, AuthSwitch } from "../components/AuthLayout";
import { Icon } from "../components/Icon";
import { Alert, Button, PasswordField, StrengthMeter } from "../components/ui";

const valid = (p: string) => p.length >= 10 && /[a-zA-Z]/.test(p) && /\d/.test(p);

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <>
        <AuthHeader title="Invalid reset link" subtitle="This link is missing its token. Request a new one to continue." />
        <div className="form">
          <Link to="/forgot-password" className="btn btn-primary btn-lg btn-block">
            <span>Request a new link</span>
          </Link>
        </div>
      </>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!valid(password)) return setError("Use at least 10 characters with a letter and a number.");
    if (password !== confirm) return setError("Passwords don't match.");
    setSubmitting(true);
    try {
      await api.resetPassword(token, password);
      navigate("/login", { replace: true, state: { notice: "Password updated. Sign in with your new password." } });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AuthHeader title="Set a new password" subtitle="Choose a strong password you haven't used before." />
      <form className="form" onSubmit={onSubmit} noValidate>
        {error && <Alert>{error}</Alert>}
        <PasswordField
          label="New password"
          icon="lock"
          name="new-password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={<StrengthMeter password={password} />}
          maxLength={128}
          autoFocus
        />
        <PasswordField
          label="Confirm password"
          icon="lock"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Repeat your new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={confirm && confirm !== password ? "Passwords don't match." : undefined}
          maxLength={128}
        />
        <Button type="submit" size="lg" block loading={submitting} iconRight="arrowRight">
          {submitting ? "Updating…" : "Update password"}
        </Button>
      </form>
      <AuthSwitch>
        <Link to="/login" className="back-link">
          <Icon name="arrowLeft" size={16} /> Back to sign in
        </Link>
      </AuthSwitch>
    </>
  );
}
