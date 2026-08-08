import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdsSection from "../components/admin/AdsSection";
import GroupsSection from "../components/admin/GroupsSection";
import SettingsSection from "../components/admin/SettingsSection";
import { isLoggedIn, logout } from "./AdminLogin";

type NavItem = "ads" | "groups" | "settings";

const NAV_ITEMS: { id: NavItem; label: string; color: string; icon: React.ReactNode }[] = [
  {
    id: "ads",
    label: "Ads",
    color: "#60a5fa",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M9 21V9" />
      </svg>
    ),
  },
  {
    id: "groups",
    label: "Groups",
    color: "#34d399",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="2" width="9" height="9" rx="1" />
        <rect x="13" y="2" width="9" height="9" rx="1" />
        <rect x="2" y="13" width="9" height="9" rx="1" />
        <rect x="13" y="13" width="9" height="9" rx="1" />
      </svg>
    ),
  },
  {
    id: "settings",
    label: "Display Settings",
    color: "#c084fc",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
      </svg>
    ),
  },
];

export default function Admin() {
  const [active, setActive] = useState<NavItem>("ads");
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoggedIn()) navigate("/admin/login", { replace: true });
  }, []);

  if (!isLoggedIn()) return null;

  const handleLogout = () => {
    logout();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", fontFamily: "sans-serif", background: "#0f0f0f", color: "#fff" }}>
      {/* Header */}
      <div style={{ padding: "0.875rem 1.5rem", borderBottom: "1px solid #1e1e1e", display: "flex", alignItems: "center", gap: "1rem", flexShrink: 0 }}>
        <Link to="/" style={{ color: "#555", textDecoration: "none", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "4px" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
          Home
        </Link>
        <span style={{ color: "#2e2e2e" }}>|</span>
        <h2 style={{ margin: 0, fontSize: "0.95rem", color: "#eee", fontWeight: 600 }}>Admin</h2>
        <div style={{ flex: 1 }} />
        <button onClick={handleLogout} style={{ background: "transparent", border: "1px solid #2e2e2e", borderRadius: "6px", color: "#555", fontSize: "0.8rem", padding: "4px 12px", cursor: "pointer" }}>
          Salir
        </button>
      </div>

      {/* Body */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Sidebar */}
        <div style={{ width: 200, borderRight: "1px solid #1e1e1e", padding: "1rem 0.75rem", display: "flex", flexDirection: "column", gap: "2px", flexShrink: 0 }}>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => setActive(item.id)}
              style={{
                display: "flex", alignItems: "center", gap: "10px",
                padding: "8px 12px", borderRadius: "6px", border: "none", cursor: "pointer",
                background: active === item.id ? "#1e1e1e" : "transparent",
                color: active === item.id ? "#fff" : "#666",
                fontSize: "0.85rem", fontWeight: active === item.id ? 600 : 400,
                textAlign: "left", width: "100%", transition: "all 0.15s",
              }}
            >
              <span style={{ flexShrink: 0, color: active === item.id ? item.color : "#444" }}>
                {item.icon}
              </span>
              {item.label}
            </button>
          ))}
        </div>

        {/* Content area */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          {active === "ads" && <AdsSection />}
          {active === "groups" && <GroupsSection />}
          {active === "settings" && <SettingsSection />}
        </div>
      </div>
    </div>
  );
}
