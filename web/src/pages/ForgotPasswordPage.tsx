import { motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, ApiError } from "../api/client";
import { AuthHeader, AuthSwitch } from "../components/AuthLayout";
import { Icon } from "../components/Icon";
import { Alert, Button, TextField } from "../components/ui";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ devResetUrl?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await api.forgotPassword(email.trim());
      setSent({ devResetUrl: r.devResetUrl });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Too many requests. Please wait a minute and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    const devPath = sent.devResetUrl ? new URL(sent.devResetUrl).pathname + new URL(sent.devResetUrl).search : null;
    return (
      <>
        <motion.span
          className="status-icon"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 20 }}
        >
          <Icon name="inbox" size={26} />
        </motion.span>
        <AuthHeader
          title="Check your email"
          subtitle={
            <>
              If an account exists for <strong>{email.trim()}</strong>, we've sent a link to reset your password. It
              expires in 30 minutes.
            </>
          }
        />
        {devPath && (
          <div className="dev-note">
            <strong>Development mode</strong>
            <p>No email service is configured, so here is the reset link (it's also in the backend logs):</p>
            <Link to={devPath}>Open reset link →</Link>
          </div>
        )}
        <div className="form">
          <Button variant="secondary" size="lg" block onClick={() => setSent(null)}>
            Use a different email
          </Button>
        </div>
        <AuthSwitch>
          <Link to="/login" className="back-link">
            <Icon name="arrowLeft" size={16} /> Back to sign in
          </Link>
        </AuthSwitch>
      </>
    );
  }

  return (
    <>
      <AuthHeader title="Forgot password?" subtitle="Enter your email and we'll send you a link to reset it." />
      <form className="form" onSubmit={onSubmit} noValidate>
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
        />
        <Button type="submit" size="lg" block loading={submitting} iconRight="arrowRight">
          {submitting ? "Sending…" : "Send reset link"}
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
