import { motion } from "motion/react";
import { useState } from "react";
import { api, type StoredFile } from "../api/client";
import { fileKind, formatBytes, timeAgo } from "../lib/format";
import { Icon } from "./Icon";
import { EASE } from "./motion";

export function FileRow({ file, onDeleted, onError, compact = false, index = 0 }: {
  file: StoredFile;
  onDeleted?: (id: string) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  index?: number;
}) {
  const [busy, setBusy] = useState<"download" | "delete" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const kind = fileKind(file.content_type);

  async function download() {
    setBusy("download");
    try {
      await api.files.download(file);
    } catch (e) {
      onError?.(e instanceof Error ? e.message : "Download failed");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("delete");
    try {
      await api.files.remove(file.id);
      onDeleted?.(file.id);
    } catch (e) {
      onError?.(e instanceof Error ? e.message : "Delete failed");
      setBusy(null);
      setConfirming(false);
    }
  }

  return (
    <motion.li
      layout
      className="file-row"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE, delay: Math.min(index, 10) * 0.05 } }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
    >
      <span className={`file-badge kind-${kind.toLowerCase()}`} aria-hidden="true">
        {kind}
      </span>
      <div className="file-main">
        <span className="file-name" title={file.file_name}>
          {file.file_name}
        </span>
        <span className="file-meta">
          {formatBytes(file.size)} · {timeAgo(file.created_at)}
        </span>
      </div>
      {!compact && (
        <>
          <span className="file-col file-size">{formatBytes(file.size)}</span>
          <span className="file-col file-date">{timeAgo(file.created_at)}</span>
        </>
      )}
      <div className="file-actions">
        {confirming ? (
          <motion.div className="confirm" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
            <button className="chip-btn danger" onClick={remove} disabled={busy === "delete"}>
              {busy === "delete" ? <span className="spinner" aria-hidden="true" /> : "Delete"}
            </button>
            <button className="chip-btn" onClick={() => setConfirming(false)} disabled={busy === "delete"}>
              Cancel
            </button>
          </motion.div>
        ) : (
          <>
            <button
              className="icon-btn"
              onClick={download}
              disabled={busy !== null}
              aria-label={`Download ${file.file_name}`}
              title="Download"
            >
              {busy === "download" ? <span className="spinner" aria-hidden="true" /> : <Icon name="download" size={18} />}
            </button>
            {onDeleted && (
              <button
                className="icon-btn icon-btn-danger"
                onClick={() => setConfirming(true)}
                aria-label={`Delete ${file.file_name}`}
                title="Delete"
              >
                <Icon name="trash" size={18} />
              </button>
            )}
          </>
        )}
      </div>
    </motion.li>
  );
}
