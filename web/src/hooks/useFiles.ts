import { useCallback, useEffect, useState } from "react";
import { api, type StoredFile } from "../api/client";

export function useFiles() {
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setFiles(await api.files.list());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load files");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  return { files, setFiles, loading, error, reload, totalBytes };
}
