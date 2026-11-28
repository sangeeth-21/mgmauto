import { motion } from "motion/react";
import { Link } from "react-router";
import { MAX_UPLOAD_BYTES } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { FileRow } from "../components/FileRow";
import { Icon, type IconName } from "../components/Icon";
import { CountUp, fadeUp, spotlight, stagger } from "../components/motion";
import { Alert } from "../components/ui";
import { useFiles } from "../hooks/useFiles";
import { firstName, formatBytes, formatDate, greeting } from "../lib/format";

export function OverviewPage() {
  const { user } = useAuth();
  const { files, loading, error, totalBytes } = useFiles();
  if (!user) return null;

  const today = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());

  return (
    <motion.div className="page" variants={stagger(0.08)} initial="hidden" animate="show">
      <motion.section className="hero-banner" variants={fadeUp}>
        <div className="aurora aurora-soft" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="hero-banner-text">
          <p className="hero-date">
            <Icon name="calendar" size={15} /> {today}
          </p>
          <h1>
            {greeting()}, {firstName(user.name)}
            <span className="wave" aria-hidden="true">
              👋
            </span>
          </h1>
          <p>Here's what's happening in your workspace today.</p>
        </div>
        <div className="hero-banner-actions">
          <Link to="/files" className="btn btn-on-red btn-md">
            <Icon name="upload" size={18} />
            <span>Upload file</span>
          </Link>
        </div>
      </motion.section>

      <motion.section className="stats" aria-label="Summary" variants={stagger(0.07)}>
        <Stat
          icon="folder"
          label="Files stored"
          value={loading ? "—" : <CountUp value={files.length} />}
          foot="in your private bucket"
        />
        <Stat
          icon="database"
          label="Storage used"
          value={loading ? "—" : <CountUp value={totalBytes} format={formatBytes} />}
          foot={`Max ${formatBytes(MAX_UPLOAD_BYTES)} per file`}
        />
        <Stat icon="key" label="Role" value={user.role === "admin" ? "Admin" : "Member"} foot="Access level" />
        <Stat icon="shield" label="Session" value="Secure" foot="Auto-refreshing token" accent />
      </motion.section>

      <div className="grid-2">
        <motion.section className="panel spot" variants={fadeUp} onMouseMove={spotlight}>
          <header className="panel-head">
            <div>
              <h2>Recent files</h2>
              <p>Your latest uploads</p>
            </div>
            <Link to="/files" className="link-arrow">
              View all <Icon name="arrowRight" size={16} />
            </Link>
          </header>
          {error && <Alert>{error}</Alert>}
          {loading ? (
            <SkeletonList />
          ) : files.length === 0 ? (
            <div className="empty">
              <span className="empty-icon">
                <Icon name="folder" size={26} />
              </span>
              <strong>No files yet</strong>
              <p>Upload your first file to see it here.</p>
              <Link to="/files" className="btn btn-primary btn-sm">
                <Icon name="upload" size={16} />
                <span>Upload</span>
              </Link>
            </div>
          ) : (
            <ul className="file-list compact">
              {files.slice(0, 5).map((f, i) => (
                <FileRow key={f.id} file={f} compact index={i} />
              ))}
            </ul>
          )}
        </motion.section>

        <motion.section className="panel spot" variants={fadeUp} onMouseMove={spotlight}>
          <header className="panel-head">
            <div>
              <h2>Security</h2>
              <p>Protections on your account</p>
            </div>
          </header>
          <motion.ul className="checklist" variants={stagger(0.08, 0.2)}>
            <Check title="Encrypted password" text="Salted PBKDF2 hashing — never stored in plain text." />
            <Check title="Rotating sessions" text="Refresh tokens rotate on every use with reuse detection." />
            <Check title="Brute-force lockout" text="Rate limiting and temporary lockout after failed sign-ins." />
            <Check title="Private files" text={`Only you can access your files. Member since ${formatDate(user.created_at)}.`} />
          </motion.ul>
        </motion.section>
      </div>
    </motion.div>
  );
}

function Stat({ icon, label, value, foot, accent }: {
  icon: IconName;
  label: string;
  value: React.ReactNode;
  foot: string;
  accent?: boolean;
}) {
  return (
    <motion.div className={`stat spot ${accent ? "stat-accent" : ""}`} variants={fadeUp} onMouseMove={spotlight}>
      <span className="stat-icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      <span className="stat-foot">{foot}</span>
    </motion.div>
  );
}

function Check({ title, text }: { title: string; text: string }) {
  return (
    <motion.li variants={fadeUp}>
      <span className="check-icon">
        <Icon name="check" size={14} strokeWidth={3} />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    </motion.li>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="file-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="file-row skeleton-row">
          <span className="skeleton sk-badge" />
          <div className="file-main">
            <span className="skeleton sk-line" />
            <span className="skeleton sk-line short" />
          </div>
        </li>
      ))}
    </ul>
  );
}
