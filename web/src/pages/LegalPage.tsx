import { Link } from "react-router";
import { Icon } from "../components/Icon";
import { ThemeToggle } from "../components/ThemeToggle";
import { Brand } from "../components/ui";

/**
 * Placeholder legal pages so the links on the sign-in screen resolve.
 * Replace the body with your real Terms of Service / Privacy Policy before launch.
 */
export function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const title = kind === "terms" ? "Terms of Service" : "Privacy Policy";
  return (
    <div className="legal">
      <header className="legal-top">
        <Link to="/login" aria-label="MGM Auto home">
          <Brand size={32} />
        </Link>
        <ThemeToggle />
      </header>
      <main className="legal-body">
        <Link to="/login" className="back-link">
          <Icon name="arrowLeft" size={16} /> Back to sign in
        </Link>
        <h1>{title}</h1>
        <div className="legal-placeholder">
          <Icon name="file" size={20} />
          <p>
            This is a placeholder. Add your organisation's {title.toLowerCase()} here before going live —{" "}
            <code>web/src/pages/LegalPage.tsx</code>.
          </p>
        </div>
      </main>
    </div>
  );
}
