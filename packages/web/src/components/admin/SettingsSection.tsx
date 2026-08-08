import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "";

interface SideConfig {
  duration: number;
  logoDuration: number;
  backgroundColor: string;
  textColor: string;
}

interface Settings {
  left: SideConfig;
  right: SideConfig;
}

const DEFAULTS: Settings = {
  left:  { duration: 30000, logoDuration: 20000, backgroundColor: "#0f0f0f", textColor: "#ffffff" },
  right: { duration: 6000,  logoDuration: 20000, backgroundColor: "#0f0f0f", textColor: "#ffffff" },
};

const labelStyle: React.CSSProperties = { display: "block", marginBottom: "6px", fontSize: "0.8rem", color: "#888" };
const inputStyle: React.CSSProperties = { width: "100%", padding: "8px 12px", background: "#1a1a1a", border: "1px solid #2e2e2e", borderRadius: "6px", color: "#fff", fontSize: "0.9rem", boxSizing: "border-box" };

function SideSettings({ side, config, onChange }: { side: "left" | "right"; config: SideConfig; onChange: (c: SideConfig) => void }) {
  const set = (key: keyof SideConfig, value: string | number) =>
    onChange({ ...config, [key]: value });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>

      <div style={{ padding: "1rem", background: "#1a1a1a", borderRadius: "8px", border: "1px solid #2e2e2e" }}>
        <h4 style={{ margin: "0 0 1rem", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", color: side === "left" ? "#60a5fa" : "#c084fc" }}>
          {side} display
        </h4>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          {/* Ad duration */}
          <div>
            <label style={labelStyle}>Ad duration (seconds)</label>
            <input
              type="number" min={1} style={inputStyle}
              value={Math.round(config.duration / 1000)}
              onChange={(e) => set("duration", Number(e.target.value) * 1000)}
            />
            <span style={{ fontSize: "0.75rem", color: "#555", marginTop: "4px", display: "block" }}>How long each ad stays on screen</span>
          </div>

          {/* Logo duration */}
          <div>
            <label style={labelStyle}>Logo duration (seconds)</label>
            <input
              type="number" min={1} style={inputStyle}
              value={Math.round(config.logoDuration / 1000)}
              onChange={(e) => set("logoDuration", Number(e.target.value) * 1000)}
            />
            <span style={{ fontSize: "0.75rem", color: "#555", marginTop: "4px", display: "block" }}>How long logo shows when no ads</span>
          </div>

          {/* Background color */}
          <div>
            <label style={labelStyle}>Background color</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input type="color" value={config.backgroundColor} onChange={(e) => set("backgroundColor", e.target.value)}
                style={{ width: 40, height: 36, border: "1px solid #2e2e2e", borderRadius: "6px", background: "none", cursor: "pointer", padding: 2 }} />
              <input style={{ ...inputStyle, flex: 1 }} value={config.backgroundColor}
                onChange={(e) => set("backgroundColor", e.target.value)} placeholder="#0f0f0f" />
            </div>
          </div>

          {/* Text color */}
          <div>
            <label style={labelStyle}>Text color</label>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <input type="color" value={config.textColor} onChange={(e) => set("textColor", e.target.value)}
                style={{ width: 40, height: 36, border: "1px solid #2e2e2e", borderRadius: "6px", background: "none", cursor: "pointer", padding: 2 }} />
              <input style={{ ...inputStyle, flex: 1 }} value={config.textColor}
                onChange={(e) => set("textColor", e.target.value)} placeholder="#ffffff" />
            </div>
          </div>
        </div>
      </div>

      {/* Live preview */}
      <div style={{ borderRadius: "8px", overflow: "hidden", border: "1px solid #2e2e2e" }}>
        <div style={{ padding: "6px 12px", background: "#1a1a1a", fontSize: "0.7rem", color: "#555", textTransform: "uppercase", letterSpacing: "0.06em" }}>Preview</div>
        <div style={{ background: config.backgroundColor, padding: "2rem", textAlign: "center" }}>
          <p style={{ color: config.textColor, margin: 0, fontFamily: "sans-serif", fontSize: "1.1rem", fontWeight: 600 }}>Sample Ad Text</p>
          <p style={{ color: config.textColor, margin: "0.5rem 0 0", fontFamily: "sans-serif", fontSize: "0.85rem", opacity: 0.7 }}>This is how your content will look</p>
        </div>
      </div>
    </div>
  );
}

export default function SettingsSection() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [activeTab, setActiveTab] = useState<"left" | "right">("left");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/v1/settings`)
      .then((r) => r.json())
      .then((data) => setSettings({ left: { ...DEFAULTS.left, ...data.left }, right: { ...DEFAULTS.right, ...data.right } }))
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch(`${API_URL}/api/v1/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "2rem", maxWidth: 700 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <h3 style={{ margin: 0, fontSize: "1rem", color: "#eee" }}>Display Settings</h3>
        <button onClick={handleSave} disabled={saving} style={{
          padding: "8px 20px", background: saved ? "#4ade80" : saving ? "#333" : "#fff",
          color: saved ? "#0f0f0f" : "#0f0f0f", border: "none", borderRadius: "6px",
          fontWeight: 700, fontSize: "0.85rem", cursor: saving ? "not-allowed" : "pointer", transition: "background 0.2s",
        }}>
          {saved ? "Saved!" : saving ? "Saving..." : "Save Settings"}
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "4px", marginBottom: "1.5rem", background: "#1a1a1a", padding: "4px", borderRadius: "8px", width: "fit-content" }}>
        {(["left", "right"] as const).map((side) => (
          <button key={side} onClick={() => setActiveTab(side)} style={{
            padding: "6px 20px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: 600, fontSize: "0.85rem", textTransform: "capitalize",
            background: activeTab === side ? "#fff" : "transparent",
            color: activeTab === side ? "#0f0f0f" : "#666",
            transition: "all 0.15s",
          }}>{side} Side</button>
        ))}
      </div>

      <SideSettings
        side={activeTab}
        config={settings[activeTab]}
        onChange={(c) => setSettings((s) => ({ ...s, [activeTab]: c }))}
      />
    </div>
  );
}
