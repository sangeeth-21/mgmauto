import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useOutlet } from "react-router";
import { Icon, type IconName } from "./Icon";
import { EASE, fadeUp, stagger } from "./motion";
import { ThemeToggle } from "./ThemeToggle";
import { Brand } from "./ui";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL as string | undefined;

const features: { title: string; text: string }[] = [
  { title: "Secure sign-in", text: "Encrypted sessions with automatic token rotation." },
  { title: "Private file storage", text: "Your files live in Cloudflare R2, visible only to you." },
  { title: "Built-in protection", text: "Rate limiting and lockout stop brute-force attempts." },
];

const facts: { icon: IconName; label: string }[] = [
  { icon: "globe", label: "Cloudflare edge" },
  { icon: "lock", label: "TLS everywhere" },
  { icon: "shield", label: "Audit logged" },
];

/**
 * Persistent auth layout (route element).
 *  ≥1024px  brand panel (left) | form column (right)
 *  <1024px  single column with compact brand bar
 */
export function AuthLayout() {
  const location = useLocation();
  const outlet = useOutlet();

  return (
    <div className="auth">
      <aside className="auth-aside">
        <div className="auth-aside-bg" aria-hidden="true" />
        <motion.div className="auth-aside-inner" variants={stagger(0.08, 0.05)} initial="hidden" animate="show">
          <motion.div variants={fadeUp}>
            <Link to="/login" className="brand-link" aria-label="MGM Auto home">
              <Brand size={40} />
            </Link>
          </motion.div>

          <div className="aside-copy">
            <motion.p className="pill" variants={fadeUp}>
              <span className="pill-dot" /> Secure workspace platform
            </motion.p>
            <motion.h2 variants={fadeUp}>
              Powering smarter teams, <span className="accent">one file at a time.</span>
            </motion.h2>
            <motion.p className="aside-sub" variants={fadeUp}>
              Accounts, sessions, private storage and audit logs — all in one beautifully simple workspace.
            </motion.p>

            <motion.ul className="feature-list" variants={stagger(0.08)}>
              {features.map((f) => (
                <motion.li key={f.title} variants={fadeUp} whileHover={{ y: -2 }}>
                  <span className="feature-check">
                    <Icon name="check" size={16} strokeWidth={2.5} />
                  </span>
                  <div>
                    <strong>{f.title}</strong>
                    <p>{f.text}</p>
                  </div>
                </motion.li>
              ))}
            </motion.ul>
          </div>

          <motion.ul className="facts" variants={fadeUp}>
            {facts.map((f) => (
              <li key={f.label}>
                <span className="fact-dot" /> {f.label}
              </li>
            ))}
          </motion.ul>
        </motion.div>
      </aside>

      <main className="auth-main">
        <header className="auth-top">
          <Link to="/login" className="auth-top-brand" aria-label="MGM Auto home">
            <Brand size={32} />
          </Link>
          <div className="auth-top-actions">
            <HelpMenu />
            <ThemeToggle />
          </div>
        </header>

        <div className="auth-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              className="auth-form-wrap"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
            >
              {outlet}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="auth-copy">© {new Date().getFullYear()} MGM Auto. All rights reserved.</footer>
      </main>
    </div>
  );
}

export function AuthHeader({ title, subtitle }: { title: string; subtitle: ReactNode }) {
  return (
    <header className="auth-header">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  );
}

export function AuthSwitch({ children }: { children: ReactNode }) {
  return <p className="auth-switch">{children}</p>;
}

export function AuthLegal() {
  return (
    <p className="auth-legal">
      By continuing, you agree to MGM Auto's <Link to="/terms">Terms of Service</Link> and{" "}
      <Link to="/privacy">Privacy Policy</Link>.
    </p>
  );
}

function HelpMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="help" ref={ref}>
      <button type="button" className="help-trigger" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        Need help?
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="help-menu"
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
          >
            <Link to="/forgot-password" role="menuitem" onClick={() => setOpen(false)}>
              <Icon name="key" size={16} />
              <span>
                <strong>Reset your password</strong>
                <small>Get a link to choose a new one</small>
              </span>
            </Link>
            <Link to="/register" role="menuitem" onClick={() => setOpen(false)}>
              <Icon name="user" size={16} />
              <span>
                <strong>Create an account</strong>
                <small>New here? It's free to start</small>
              </span>
            </Link>
            {SUPPORT_EMAIL && (
              <a href={`mailto:${SUPPORT_EMAIL}`} role="menuitem">
                <Icon name="mail" size={16} />
                <span>
                  <strong>Contact support</strong>
                  <small>{SUPPORT_EMAIL}</small>
                </span>
              </a>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
