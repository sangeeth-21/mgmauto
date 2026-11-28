import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthHeader, AuthLegal, AuthSwitch } from "../components/AuthLayout";
import { Alert, Button, Checkbox, PasswordField, TextField } from "../components/ui";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { from?: string; notice?: string } | null;
  const from = state?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password, remember);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError("Too many sign-in attempts. Please wait a minute and try again.");
      } else if (err instanceof ApiError && err.status === 401) {
        setError("Incorrect email or password.");
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AuthHeader title="Welcome back" subtitle="Sign in to your MGM Auto account to continue." />
      <form className="form" onSubmit={onSubmit} noValidate>
        {state?.notice && !error && <Alert tone="success">{state.notice}</Alert>}
        {error && <Alert>{error}</Alert>}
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
          autoFocus
          required
        />
        <PasswordField
          label="Password"
          icon="lock"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="form-row">
          <Checkbox label="Remember me" checked={remember} onChange={setRemember} />
          <Link to="/forgot-password" className="link-strong">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" block loading={submitting} iconRight="arrowRight">
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <AuthSwitch>
        Don't have an account? <Link to="/register">Start free</Link>
      </AuthSwitch>
      <AuthLegal />
    </>
  );
}
