import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type DragEvent } from "react";
import { api, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "../api/client";
import { FileRow } from "../components/FileRow";
import { Icon } from "../components/Icon";
import { EASE, fadeUp, stagger } from "../components/motion";
import { Alert, Button } from "../components/ui";
import { useFiles } from "../hooks/useFiles";
import { formatBytes } from "../lib/format";
import { SkeletonList } from "./OverviewPage";

export function FilesPage() {
  const { files, setFiles, loading, error: loadError, totalBytes } = useFiles();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function uploadAll(list: FileList | File[]) {
    setError(null);
    setNotice(null);
    const accepted: File[] = [];
    const problems: string[] = [];
    for (const f of Array.from(list)) {
      if (!UPLOAD_TYPES[f.type]) problems.push(`${f.name}: file type not allowed`);
      else if (f.size === 0) problems.push(`${f.name}: file is empty`);
      else if (f.size > MAX_UPLOAD_BYTES) problems.push(`${f.name}: larger than ${formatBytes(MAX_UPLOAD_BYTES)}`);
      else accepted.push(f);
    }
    if (problems.length) setError(problems.join(" · "));
    if (!accepted.length) return;

    setUploading((u) => [...u, ...accepted.map((f) => f.name)]);
    let ok = 0;
    await Promise.all(
      accepted.map(async (f) => {
        try {
          const saved = await api.files.upload(f);
          setFiles((prev) => [saved, ...prev]);
          ok++;
        } catch (e) {
          setError((prev) => [prev, `${f.name}: ${e instanceof Error ? e.message : "upload failed"}`].filter(Boolean).join(" · "));
        } finally {
          setUploading((u) => {
            const i = u.indexOf(f.name);
            return i === -1 ? u : [...u.slice(0, i), ...u.slice(i + 1)];
          });
        }
      }),
    );
    if (ok) setNotice(`${ok} file${ok > 1 ? "s" : ""} uploaded`);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) void uploadAll(e.dataTransfer.files);
  }

  return (
    <motion.div className="page" variants={stagger(0.08)} initial="hidden" animate="show">
      <motion.header className="page-head" variants={fadeUp}>
        <div>
          <p className="eyebrow">Storage</p>
          <h1>Files</h1>
          <p className="page-sub">
            {files.length} file{files.length === 1 ? "" : "s"} · {formatBytes(totalBytes)} used
          </p>
        </div>
        <Button icon="upload" onClick={() => inputRef.current?.click()}>
          Upload
        </Button>
      </motion.header>

      <motion.div
        variants={fadeUp}
        className={`dropzone ${dragging ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="dropzone-icon">
          <Icon name="upload" size={26} />
        </span>
        <div>
          <strong>
            Drag & drop files here, or{" "}
            <button type="button" className="text-btn" onClick={() => inputRef.current?.click()}>
              browse
            </button>
          </strong>
          <p>
            {Object.values(UPLOAD_TYPES).join(", ")} · up to {formatBytes(MAX_UPLOAD_BYTES)} each
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={Object.keys(UPLOAD_TYPES).join(",")}
          onChange={(e) => {
            if (e.target.files?.length) void uploadAll(e.target.files);
            e.target.value = "";
          }}
        />
      </motion.div>

      <AnimatePresence>
        {(error || loadError) && (
          <motion.div key="err" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <Alert>{error ?? loadError}</Alert>
          </motion.div>
        )}
        {notice && (
          <motion.div key="ok" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <Alert tone="success">{notice}</Alert>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.section className="panel panel-flush" variants={fadeUp}>
        <div className="file-table-head" aria-hidden="true">
          <span>Name</span>
          <span>Size</span>
          <span>Uploaded</span>
          <span />
        </div>
        {uploading.length > 0 && (
          <ul className="file-list">
            {uploading.map((name, i) => (
              <motion.li
                key={`${name}-${i}`}
                className="file-row uploading"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } }}
              >
                <span className="file-badge">
                  <span className="spinner" aria-hidden="true" />
                </span>
                <div className="file-main">
                  <span className="file-name">{name}</span>
                  <span className="file-meta">Uploading…</span>
                </div>
                <span className="progress" aria-hidden="true" />
              </motion.li>
            ))}
          </ul>
        )}
        {loading ? (
          <SkeletonList rows={4} />
        ) : files.length === 0 && uploading.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">
              <Icon name="file" size={26} />
            </span>
            <strong>Your storage is empty</strong>
            <p>Files you upload are stored privately in Cloudflare R2.</p>
          </div>
        ) : (
          <ul className="file-list">
            <AnimatePresence initial={true}>
              {files.map((f, i) => (
                <FileRow
                  key={f.id}
                  file={f}
                  index={i}
                  onDeleted={(id) => setFiles((prev) => prev.filter((x) => x.id !== id))}
                  onError={setError}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </motion.section>
    </motion.div>
  );
}
