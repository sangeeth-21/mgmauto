import { motion } from "motion/react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { fadeUp, spotlight, stagger } from "../components/motion";
import { Button } from "../components/ui";
import { formatDate, initials } from "../lib/format";

export function AccountPage() {
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"one" | "all" | null>(null);
  if (!user) return null;

  async function run(kind: "one" | "all") {
    setBusy(kind);
    await (kind === "one" ? logout() : logoutAll());
    navigate("/login", { replace: true });
  }

  return (
    <motion.div className="page" variants={stagger(0.08)} initial="hidden" animate="show">
      <motion.header className="page-head" variants={fadeUp}>
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Account</h1>
          <p className="page-sub">Your profile and active sessions.</p>
        </div>
      </motion.header>

      <motion.section className="profile-card" variants={fadeUp}>
        <div className="profile-cover" aria-hidden="true">
          <div className="aurora aurora-soft">
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="profile-body">
          <span className="avatar avatar-xl">{initials(user.name)}</span>
          <div className="profile-id">
            <h2>{user.name}</h2>
            <p>{user.email}</p>
          </div>
          <span className={`badge ${user.role === "admin" ? "badge-solid" : ""}`}>{user.role}</span>
        </div>
        <dl className="details">
          <div>
            <dt>
              <Icon name="user" size={15} /> Full name
            </dt>
            <dd>{user.name}</dd>
          </div>
          <div>
            <dt>
              <Icon name="mail" size={15} /> Email
            </dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>
              <Icon name="key" size={15} /> Role
            </dt>
            <dd className="cap">{user.role}</dd>
          </div>
          <div>
            <dt>
              <Icon name="calendar" size={15} /> Member since
            </dt>
            <dd>{formatDate(user.created_at, { dateStyle: "long" })}</dd>
          </div>
        </dl>
      </motion.section>

      <motion.section className="panel spot" variants={fadeUp} onMouseMove={spotlight}>
        <header className="panel-head">
          <div>
            <h2>Sessions</h2>
            <p>Sign out here, or everywhere you're signed in.</p>
          </div>
        </header>
        <div className="session-actions">
          <div className="session-item">
            <span className="stat-icon">
              <Icon name="logout" size={20} />
            </span>
            <div>
              <strong>This device</strong>
              <p>End your current session.</p>
            </div>
            <Button variant="secondary" onClick={() => run("one")} loading={busy === "one"} disabled={busy !== null}>
              Sign out
            </Button>
          </div>
          <div className="session-item">
            <span className="stat-icon danger">
              <Icon name="globe" size={20} />
            </span>
            <div>
              <strong>All devices</strong>
              <p>Revoke every session, including other browsers and the mobile app.</p>
            </div>
            <Button variant="danger" onClick={() => run("all")} loading={busy === "all"} disabled={busy !== null}>
              Sign out everywhere
            </Button>
          </div>
        </div>
      </motion.section>
    </motion.div>
  );
}
