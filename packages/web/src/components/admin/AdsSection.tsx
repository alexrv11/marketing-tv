import { useEffect, useRef, useState } from "react";
import RichEditor from "../RichEditor";
import { TOKEN_KEY } from "../../pages/AdminLogin";

const API_URL = import.meta.env.VITE_API_URL ?? "";

function authHeader(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type AdType = "image" | "document";
type AdSide = "left" | "right";

interface Ad {
  id: string;
  title: string;
  type: AdType;
  side: AdSide;
  content?: string;
  imageKey?: string;
  imageUrl?: string;
  status: string;
  createdAt: string;
}

interface FormState {
  title: string;
  type: AdType;
  side: AdSide;
  content: string;
  imageFile: File | null;
  imagePreview: string;
}

const EMPTY_FORM: FormState = { title: "", type: "image", side: "left", content: "", imageFile: null, imagePreview: "" };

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

function ToggleGroup<T extends string>({ label, options, value, onChange }: {
  label: string; options: T[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div>
      <label style={{ display: "block", marginBottom: "6px", fontSize: "0.8rem", color: "#888" }}>{label}</label>
      <div style={{ display: "flex", gap: "6px" }}>
        {options.map((o) => (
          <button key={o} type="button" onClick={() => onChange(o)} style={{
            padding: "5px 16px", borderRadius: "6px", border: "1px solid #2e2e2e",
            background: value === o ? "#fff" : "#1a1a1a", color: value === o ? "#0f0f0f" : "#888",
            cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", textTransform: "capitalize",
          }}>{o}</button>
        ))}
      </div>
    </div>
  );
}

export default function AdsSection() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [ads, setAds] = useState<Ad[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAds = async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/my/ads`, { headers: authHeader() });
      const data = await res.json();
      if (!res.ok) { setLoadError(data.error ?? `Error ${res.status}`); return; }
      setLoadError("");
      setAds(Array.isArray(data) ? data : []);
    } catch { /* ignore */ }
  };

  useEffect(() => { loadAds(); }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm((f) => ({ ...f, imageFile: file, imagePreview: URL.createObjectURL(file) }));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file || !file.type.startsWith("image/")) return;
    setForm((f) => ({ ...f, imageFile: file, imagePreview: URL.createObjectURL(file) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError("Title is required"); return; }
    setError("");
    setSubmitting(true);
    try {
      if (form.type === "image") {
        if (!form.imageFile) { setError("Please select an image"); setSubmitting(false); return; }
        const compressed = await compressImage(form.imageFile);
        const uploadRes = await fetch(`${API_URL}/api/v1/upload`, {
          method: "POST", headers: { "Content-Type": "application/json", ...authHeader() },
          body: JSON.stringify({ filename: compressed.name, contentType: compressed.type }),
        });
        const { uploadUrl, key } = await uploadRes.json();
        await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": compressed.type }, body: compressed });
        const adRes = await fetch(`${API_URL}/api/v1/ads`, {
          method: "POST", headers: { "Content-Type": "application/json", ...authHeader() },
          body: JSON.stringify({ title: form.title, type: "image", side: form.side, imageKey: key }),
        });
        if (!adRes.ok) { const e = await adRes.json().catch(() => ({})); throw new Error(e.error ?? `Error ${adRes.status}`); }
      } else {
        if (!form.content.trim()) { setError("Content is required"); setSubmitting(false); return; }
        const adRes = await fetch(`${API_URL}/api/v1/ads`, {
          method: "POST", headers: { "Content-Type": "application/json", ...authHeader() },
          body: JSON.stringify({ title: form.title, type: "document", side: form.side, content: form.content }),
        });
        if (!adRes.ok) { const e = await adRes.json().catch(() => ({})); throw new Error(e.error ?? `Error ${adRes.status}`); }
      }
      setForm(EMPTY_FORM);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadAds();
    } catch (err: any) {
      setError(err.message ?? "Failed to save ad");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!confirmId) return;
    setDeleting(true);
    try {
      await fetch(`${API_URL}/api/v1/ads/${confirmId}`, { method: "DELETE", headers: authHeader() });
      await loadAds();
    } finally {
      setDeleting(false);
      setConfirmId(null);
    }
  };

  const hasContent = form.type === "image" ? !!form.imagePreview : !!form.content;

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden", height: "100%" }}>
      {/* Left: form */}
      <div style={{ width: 380, overflowY: "auto", padding: "2rem", borderRight: "1px solid #1e1e1e", flexShrink: 0 }}>
        <h3 style={{ marginTop: 0, fontSize: "1rem", color: "#eee" }}>Create Ad</h3>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={{ display: "block", marginBottom: "6px", fontSize: "0.8rem", color: "#888" }}>Title</label>
            <input style={inputStyle} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Ad title..." />
          </div>

          <ToggleGroup label="Ad Type" options={["image", "document"] as AdType[]} value={form.type}
            onChange={(t) => setForm((f) => ({ ...f, type: t, imageFile: null, imagePreview: "", content: "" }))} />

          <ToggleGroup label="Display Side" options={["left", "right"] as AdSide[]} value={form.side}
            onChange={(s) => setForm((f) => ({ ...f, side: s }))} />

          {form.type === "image" ? (
            <div onDrop={handleDrop} onDragOver={(e) => e.preventDefault()} onClick={() => fileInputRef.current?.click()}
              style={{ border: "2px dashed #2e2e2e", borderRadius: "8px", padding: "2rem", textAlign: "center", cursor: "pointer", color: "#555", fontSize: "0.85rem", background: "#111" }}>
              {form.imageFile ? <span style={{ color: "#4ade80" }}>{form.imageFile.name}</span> : "Drop an image or click to browse"}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageChange} style={{ display: "none" }} />
            </div>
          ) : (
            <RichEditor content={form.content} onChange={(html) => setForm((f) => ({ ...f, content: html }))} />
          )}

          {error && <p style={{ color: "#f87171", margin: 0, fontSize: "0.8rem" }}>{error}</p>}

          <button type="submit" disabled={submitting} style={{
            padding: "9px", background: submitting ? "#333" : "#fff", color: "#0f0f0f",
            border: "none", borderRadius: "6px", fontWeight: 700, fontSize: "0.9rem", cursor: submitting ? "not-allowed" : "pointer",
          }}>{submitting ? "Saving..." : "Save Ad"}</button>
        </form>

        {/* Ads list */}
        {loadError && <p style={{ color: "#f87171", marginTop: "1.5rem", fontSize: "0.8rem" }}>Failed to load ads: {loadError}</p>}
        {ads.length > 0 && (
          <div style={{ marginTop: "2rem" }}>
            <h4 style={{ color: "#888", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 0.75rem" }}>Existing Ads</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {ads.map((ad) => (
                <div key={ad.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#1a1a1a", borderRadius: "6px", border: "1px solid #222" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>{ad.title}</span>
                    <span style={{ fontSize: "0.7rem", padding: "2px 6px", borderRadius: "4px", background: ad.side === "left" ? "#1e3a5f" : "#3a1e5f", color: ad.side === "left" ? "#60a5fa" : "#c084fc", fontWeight: 600, textTransform: "uppercase" }}>{ad.side}</span>
                  </div>
                  <button onClick={() => setConfirmId(ad.id)} style={{ background: "transparent", border: "none", color: "#f87171", cursor: "pointer", fontSize: "0.8rem" }}>Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: preview */}
      <div style={{ flex: 1, overflowY: "auto", padding: "2rem", background: "#111" }}>
        <h3 style={{ marginTop: 0, fontSize: "1rem", color: "#eee" }}>Preview</h3>

        {/* Side diagram */}
        <div style={{ display: "flex", gap: "4px", marginBottom: "1.5rem", height: "44px", borderRadius: "6px", overflow: "hidden", border: "1px solid #222" }}>
          {(["left", "right"] as AdSide[]).map((side) => (
            <div key={side} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: form.side === side ? (side === "left" ? "#1e3a5f" : "#3a1e5f") : "#1a1a1a", color: form.side === side ? (side === "left" ? "#60a5fa" : "#c084fc") : "#333", transition: "background 0.2s" }}>
              {side}{form.side === side && " ✓"}
            </div>
          ))}
        </div>

        {!hasContent ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "260px", color: "#333", border: "1px dashed #222", borderRadius: "8px" }}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></svg>
            <span style={{ marginTop: "1rem", fontSize: "0.85rem" }}>{form.type === "image" ? "Upload an image to preview" : "Start writing to preview"}</span>
          </div>
        ) : form.type === "image" ? (
          <img src={form.imagePreview} alt="preview" style={{ maxWidth: "100%", borderRadius: "8px", display: "block" }} />
        ) : (
          <div style={{ background: "#fff", color: "#111", padding: "2rem", borderRadius: "8px", lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: form.content }} />
        )}
      </div>

      {/* Delete confirmation modal */}
      {confirmId !== null && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
          <div style={{ background: "#1a1a1a", border: "1px solid #2e2e2e", borderRadius: "10px", padding: "2rem", width: 320, textAlign: "center" }}>
            <p style={{ margin: "0 0 1.5rem", fontSize: "0.95rem", color: "#eee" }}>Delete this ad?<br /><span style={{ fontSize: "0.8rem", color: "#555" }}>This action cannot be undone.</span></p>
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
