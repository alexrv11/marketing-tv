import { useEffect, useRef, useState } from "react";
import { TOKEN_KEY } from "../../pages/AdminLogin";

const API_URL = import.meta.env.VITE_API_URL ?? "";

function authHeader(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface AdGroup {
  id: string;
  title: string;
  description: string;
  imageUrls: string[];
  status: string;
}

function compressImage(file: File, maxWidth = 1920, quality = 0.85): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) { resolve(file); return; }
        resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
      }, "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "8px 12px", background: "#1a1a1a", border: "1px solid #2e2e2e",
  borderRadius: "6px", color: "#fff", fontSize: "0.9rem", boxSizing: "border-box",
};
const labelStyle: React.CSSProperties = { display: "block", marginBottom: "6px", fontSize: "0.8rem", color: "#888" };

function ImageMosaic({ urls }: { urls: string[] }) {
  const cols = urls.length === 1 ? 1 : urls.length <= 4 ? 2 : 3;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 4, borderRadius: 6, overflow: "hidden" }}>
      {urls.map((url, i) => (
        <img key={i} src={url} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", display: "block" }} />
      ))}
    </div>
  );
}

export default function GroupsSection() {
  const [groups, setGroups] = useState<AdGroup[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadGroups = async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/my/groups`, { headers: authHeader() });
      const data = await res.json();
      if (!res.ok) { setLoadError(data.error ?? `Error ${res.status}`); return; }
      setLoadError("");
      setGroups(Array.isArray(data) ? data : []);
    } catch { /* ignore */ }
  };

  useEffect(() => { loadGroups(); }, []);

  const handleFiles = (newFiles: File[]) => {
    const images = newFiles.filter((f) => f.type.startsWith("image/"));
    setFiles((prev) => [...prev, ...images]);
    setPreviews((prev) => [...prev, ...images.map((f) => URL.createObjectURL(f))]);
  };

  const removeImage = (i: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== i));
    setPreviews((prev) => prev.filter((_, idx) => idx !== i));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(Array.from(e.dataTransfer.files));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Title is required"); return; }
    if (files.length === 0) { setError("Add at least one image"); return; }
    setError("");
    setSubmitting(true);
    try {
      // Upload each image (compressed)
      const imageKeys: string[] = [];
      for (const file of files) {
        const compressed = await compressImage(file);
        const uploadRes = await fetch(`${API_URL}/api/v1/upload`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeader() },
          body: JSON.stringify({ filename: compressed.name, contentType: compressed.type }),
        });
        const { uploadUrl, key } = await uploadRes.json();
        await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": compressed.type }, body: compressed });
        imageKeys.push(key);
      }
      // Create group
      const groupRes = await fetch(`${API_URL}/api/v1/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ title, description, imageKeys }),
      });
      if (!groupRes.ok) {
        const errData = await groupRes.json().catch(() => ({}));
        throw new Error(errData.error ?? `Server error ${groupRes.status}`);
      }
      setTitle("");
      setDescription("");
      setFiles([]);
      setPreviews([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadGroups();
    } catch (err: any) {
      setError(err.message ?? "Failed to save group");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!confirmId) return;
    setDeleting(true);
    try {
      await fetch(`${API_URL}/api/v1/groups/${confirmId}`, { method: "DELETE", headers: authHeader() });
      await loadGroups();
    } finally {
      setDeleting(false);
      setConfirmId(null);
    }
  };

  const cols = previews.length === 1 ? 1 : previews.length <= 4 ? 2 : 3;

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden", height: "100%" }}>
      {/* Left: form */}
      <div style={{ width: 380, overflowY: "auto", padding: "2rem", borderRight: "1px solid #1e1e1e", flexShrink: 0 }}>
        <h3 style={{ marginTop: 0, fontSize: "1rem", color: "#eee" }}>Create Group</h3>
        <p style={{ marginTop: 0, marginBottom: "1.5rem", fontSize: "0.8rem", color: "#555" }}>
          A group shows all its images simultaneously as a full-screen mosaic.
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={labelStyle}>Title</label>
            <input style={inputStyle} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Before & After" />
          </div>

          <div>
            <label style={labelStyle}>Short description</label>
            <input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional description shown on screen" />
          </div>

          {/* Drop zone */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            style={{ border: "2px dashed #2e2e2e", borderRadius: "8px", padding: "1.5rem", textAlign: "center", cursor: "pointer", color: "#555", fontSize: "0.85rem", background: "#111" }}
          >
            Drop images here or click to browse
            <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={(e) => handleFiles(Array.from(e.target.files ?? []))} style={{ display: "none" }} />
          </div>

          {/* Selected images */}
          {previews.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 4 }}>
              {previews.map((src, i) => (
                <div key={i} style={{ position: "relative" }}>
                  <img src={src} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", borderRadius: 4, display: "block" }} />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    style={{ position: "absolute", top: 4, right: 4, background: "rgba(0,0,0,0.7)", border: "none", borderRadius: "50%", width: 20, height: 20, color: "#fff", cursor: "pointer", fontSize: "0.7rem", display: "flex", alignItems: "center", justifyContent: "center" }}
                  >×</button>
                </div>
              ))}
            </div>
          )}

          {error && <p style={{ color: "#f87171", margin: 0, fontSize: "0.8rem" }}>{error}</p>}

          <button type="submit" disabled={submitting} style={{
            padding: "9px", background: submitting ? "#333" : "#fff", color: "#0f0f0f",
            border: "none", borderRadius: "6px", fontWeight: 700, fontSize: "0.9rem", cursor: submitting ? "not-allowed" : "pointer",
          }}>
            {submitting ? "Saving..." : "Save Group"}
          </button>
        </form>

        {/* Groups list */}
        {loadError && <p style={{ color: "#f87171", marginTop: "1.5rem", fontSize: "0.8rem" }}>Failed to load groups: {loadError}</p>}
        {groups.length > 0 && (
          <div style={{ marginTop: "2rem" }}>
            <h4 style={{ color: "#888", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 0.75rem" }}>Existing Groups</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {groups.map((g) => (
                <div key={g.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#1a1a1a", borderRadius: "6px", border: "1px solid #222" }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>{g.title}</span>
                    <span style={{ marginLeft: 8, fontSize: "0.7rem", color: "#555" }}>{g.imageUrls.length} image{g.imageUrls.length !== 1 ? "s" : ""}</span>
                  </div>
                  <button onClick={() => setConfirmId(g.id)} style={{ background: "transparent", border: "none", color: "#f87171", cursor: "pointer", fontSize: "0.8rem" }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: preview */}
      <div style={{ flex: 1, overflowY: "auto", padding: "2rem", background: "#111" }}>
        <h3 style={{ marginTop: 0, fontSize: "1rem", color: "#eee" }}>Full-screen Preview</h3>

        <div style={{ background: "#0f0f0f", borderRadius: 8, padding: "2rem", border: "1px solid #1e1e1e", minHeight: 300, display: "flex", flexDirection: "column", gap: "1rem" }}>
          {title || description ? (
            <>
              <div style={{ textAlign: "center" }}>
                {title && <h2 style={{ margin: 0, fontSize: "clamp(1.2rem, 3vw, 2.2rem)", color: "#fff", fontWeight: 700 }}>{title}</h2>}
                {description && <p style={{ margin: "0.5rem 0 0", fontSize: "clamp(0.8rem, 1.5vw, 1.1rem)", color: "rgba(255,255,255,0.6)" }}>{description}</p>}
              </div>
              {previews.length > 0 && <ImageMosaic urls={previews} />}
            </>
          ) : previews.length > 0 ? (
            <ImageMosaic urls={previews} />
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#333", fontSize: "0.85rem" }}>
              Fill in a title and add images to preview
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation modal */}
      {confirmId !== null && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <div style={{ background: "#1a1a1a", border: "1px solid #2e2e2e", borderRadius: "10px", padding: "2rem", width: 320, textAlign: "center" }}>
            <p style={{ margin: "0 0 1.5rem", fontSize: "0.95rem", color: "#eee" }}>Delete this group?<br /><span style={{ fontSize: "0.8rem", color: "#555" }}>This action cannot be undone.</span></p>
            <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
              <button onClick={() => setConfirmId(null)} disabled={deleting} style={{ flex: 1, padding: "8px", background: "transparent", border: "1px solid #2e2e2e", borderRadius: "6px", color: "#888", cursor: "pointer", fontSize: "0.9rem" }}>Cancel</button>
              <button onClick={confirmDelete} disabled={deleting} style={{ flex: 1, padding: "8px", background: "#f87171", border: "none", borderRadius: "6px", color: "#fff", fontWeight: 700, cursor: deleting ? "not-allowed" : "pointer", fontSize: "0.9rem" }}>{deleting ? "Deleting..." : "Delete"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
