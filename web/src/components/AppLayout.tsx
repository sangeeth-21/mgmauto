import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { initials } from "../lib/format";
import { Icon, type IconName } from "./Icon";
import { pageTransition, pillSpring } from "./motion";
import { ThemeToggle } from "./ThemeToggle";
import { Brand, BrandMark } from "./ui";

const nav: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: "/", label: "Overview", icon: "dashboard", end: true },
  { to: "/files", label: "Files", icon: "folder" },
  { to: "/account", label: "Account", icon: "account" },
];

/**
 * Responsive app shell.
 *  ≥1180px  full sidebar · 720–1179 icon rail · <720px top bar + bottom tabs
 * Active nav items use a shared-layout pill that springs between items.
 */
export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();
  const [signingOut, setSigningOut] = useState(false);
  if (!user) return null;

  async function onLogout() {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-full">
            <Brand size={32} />
          </span>
          <span className="brand-compact">
            <BrandMark size={36} />
          </span>
        </div>

        <nav className="side-nav" aria-label="Main">
          <p className="side-label">Menu</p>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="side-link" title={n.label}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="side-pill" className="nav-pill" transition={pillSpring} />}
                  <Icon name={n.icon} size={20} />
                  <span className="side-text">{n.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="side-theme">
            <span className="side-text">Appearance</span>
            <ThemeToggle />
          </div>
          <div className="side-user">
            <span className="avatar">{initials(user.name)}</span>
            <span className="side-user-text">
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </span>
          </div>
          <button className="side-link side-logout" onClick={onLogout} disabled={signingOut} title="Sign out">
            {signingOut ? <span className="spinner" aria-hidden="true" /> : <Icon name="logout" size={20} />}
            <span className="side-text">Sign out</span>
          </button>
        </div>
      </aside>

      <header className="appbar">
        <Brand size={30} />
        <div className="appbar-actions">
          <ThemeToggle />
          <NavLink to="/account" className="avatar avatar-link" aria-label="Account">
            {initials(user.name)}
          </NavLink>
        </div>
      </header>

      <main className="content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} {...pageTransition}>
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="tabbar" aria-label="Main">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="tab">
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab-pill" className="nav-pill" transition={pillSpring} />}
                <Icon name={n.icon} size={22} />
                <span>{n.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
