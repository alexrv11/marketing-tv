import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL ?? "";
const FADE_DURATION = 800; // ms for crossfade

interface Ad {
  id: string;
  title: string;
  type: "image" | "document";
  side: "left" | "right";
  content?: string;
  imageUrl?: string;
  status: string;
}

interface AdGroup {
  id: string;
  title: string;
  description: string;
  imageUrls: string[];
}

const GROUP_DURATION = 20000; // ms each group is shown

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

const DEFAULT_SETTINGS: Settings = {
  left:  { duration: 30000, logoDuration: 20000, backgroundColor: "#0f0f0f", textColor: "#ffffff" },
  right: { duration: 6000,  logoDuration: 20000, backgroundColor: "#0f0f0f", textColor: "#ffffff" },
};

// ── Loading dots ─────────────────────────────────────────────────────────────
function LoadingDots() {
  return (
    <div style={{ width: "100%", height: "100%", background: "#0f0f0f", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{`
        @keyframes dot-bounce {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.3; }
          40% { transform: scale(1); opacity: 1; }
        }
      `}</style>
      <div style={{ display: "flex", gap: 10 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{
            width: 10, height: 10, borderRadius: "50%", background: "#fff",
            animation: `dot-bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
          }} />
        ))}
      </div>
    </div>
  );
}

// ── Logo shown when no ads are assigned to a side ───────────────────────────
function Logo() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <img
        src="/logo.jpeg"
        alt=""
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </div>
  );
}

// ── Single ad rendered ───────────────────────────────────────────────────────
function AdView({ ad, config }: { ad: Ad; config: SideConfig }) {
  if (ad.type === "image" && ad.imageUrl) {
    return (
      <div style={{ width: "100%", height: "100%", background: config.backgroundColor, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <img
          src={ad.imageUrl}
          alt={ad.title}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      </div>
    );
  }
  if (ad.type === "document" && ad.content) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: config.backgroundColor,
          overflowY: "auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "3rem",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{ width: "100%", fontFamily: "sans-serif", fontSize: "clamp(0.85rem, 2vw, 1.5rem)", lineHeight: 1.7, color: config.textColor }}
          dangerouslySetInnerHTML={{ __html: ad.content }}
        />
      </div>
    );
  }
  return <Logo />;
}

// ── Crossfading carousel ─────────────────────────────────────────────────────
// idx === -1 means "showing logo"; 0..n-1 means showing ads[idx]
function Carousel({ ads, config }: { ads: Ad[]; config: SideConfig }) {
  const [idx, setIdx] = useState(-1);
  const [visible, setVisible] = useState(true);

  const duration = idx === -1 ? config.logoDuration : config.duration;

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(() => {
        setIdx((i) => {
          if (ads.length === 0) return -1;        // no ads → keep showing logo
          if (i === -1) return 0;                 // logo → first ad
          if (i >= ads.length - 1) return -1;     // last ad → back to logo
          return i + 1;                           // next ad
        });
        setVisible(true);
      }, FADE_DURATION);
    }, duration);

    return () => clearTimeout(timer);
  }, [idx, duration, ads.length]);

  const showingLogo = idx === -1 || idx >= ads.length;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          opacity: visible ? 1 : 0,
          transition: `opacity ${FADE_DURATION}ms ease-in-out`,
        }}
      >
        {showingLogo ? <Logo /> : <AdView ad={ads[idx]} config={config} />}
      </div>

      {/* Dot indicators */}
      {ads.length > 1 && !showingLogo && (
        <div
          style={{
            position: "absolute",
            bottom: 16,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            gap: 6,
            pointerEvents: "none",
          }}
        >
          {ads.map((_, i) => (
            <div
              key={i}
              style={{
                width: i === idx ? 20 : 6,
                height: 6,
                borderRadius: 3,
                background: i === idx ? "#fff" : "rgba(255,255,255,0.35)",
                transition: "width 0.4s ease, background 0.4s ease",
                boxShadow: "0 1px 3px rgba(0,0,0,.4)",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Group full-screen overlay ─────────────────────────────────────────────────
function GroupOverlay({ group, visible }: { group: AdGroup; visible: boolean }) {
  const cols = group.imageUrls.length === 1 ? 1 : group.imageUrls.length <= 4 ? 2 : 3;
  return (
    <div style={{
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "linear-gradient(135deg, #071a2e 0%, #0b2545 50%, #0d3060 100%)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      padding: "3rem", boxSizing: "border-box", gap: "1.5rem",
      opacity: visible ? 1 : 0,
      transition: `opacity ${FADE_DURATION}ms ease-in-out`,
      zIndex: 10,
    }}>
      <div style={{ textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 3rem)", color: "#fff", fontWeight: 700, lineHeight: 1.2 }}>
          {group.title}
        </h1>
        {group.description && (
          <p style={{ margin: "0.75rem 0 0", fontSize: "clamp(0.9rem, 2vw, 1.4rem)", color: "rgba(255,255,255,0.55)", fontFamily: "sans-serif" }}>
            {group.description}
          </p>
        )}
      </div>
      {group.imageUrls.length > 0 && (
        <div style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gap: 8,
          width: "100%",
          maxWidth: "min(90vw, 160vh)",
          flex: 1,
          maxHeight: "70vh",
        }}>
          {group.imageUrls.map((url, i) => (
            <img key={i} src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 8, display: "block" }} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Home page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [leftAds, setLeftAds] = useState<Ad[]>([]);
  const [rightAds, setRightAds] = useState<Ad[]>([]);
  const [groups, setGroups] = useState<AdGroup[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  // Group overlay state
  const [groupIdx, setGroupIdx] = useState<number | null>(null);
  const [groupVisible, setGroupVisible] = useState(false);

  useEffect(() => {
    if (!API_URL) { setLoading(false); return; }

    const safe = (p: Promise<unknown>) => p.catch(() => undefined);

    const preloadImages = (ads: Ad[]) => {
      ads.forEach((ad) => {
        if (ad.type === "image" && ad.imageUrl) {
          const img = new Image();
          img.src = ad.imageUrl;
        }
      });
    };

    const fetchAll = () => Promise.all([
      safe(fetch(`${API_URL}/api/v1/ads`)
        .then((r) => r.json())
        .then((data: Ad[]) => {
          if (!Array.isArray(data)) return;
          const active = data.filter((a) => a.status === "active");
          const left = active.filter((a) => a.side === "left");
          const right = active.filter((a) => a.side === "right");
          setLeftAds(left);
          setRightAds(right);
          preloadImages([...left, ...right]);
        })),
      safe(fetch(`${API_URL}/api/v1/settings`)
        .then((r) => r.json())
        .then((data) => {
          setSettings({
            left:  { ...DEFAULT_SETTINGS.left,  ...data.left },
            right: { ...DEFAULT_SETTINGS.right, ...data.right },
          });
        })),
      safe(fetch(`${API_URL}/api/v1/groups`)
        .then((r) => r.json())
        .then((data: AdGroup[]) => {
          if (!Array.isArray(data)) return;
          setGroups(data);
          data.forEach((g) => g.imageUrls.forEach((url) => { const img = new Image(); img.src = url; }));
        })),
    ]);

    fetchAll().then(() => setLoading(false)).catch(() => setLoading(false));

    // Refresh ads/groups/settings every 5 minutes so new content appears without a page reload
    const interval = setInterval(fetchAll, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Group overlay cycle: starts after the initial logo phase, then repeats every left-side cycle
  useEffect(() => {
    if (loading || groups.length === 0) return;

    const leftCycleMs = settings.left.logoDuration + Math.max(leftAds.length, 1) * settings.left.duration;

    let cancelled = false;

    const showGroups = async () => {
      for (let i = 0; i < groups.length; i++) {
        if (cancelled) return;
        setGroupIdx(i);
        // fade in
        await new Promise((r) => setTimeout(r, 50));
        if (cancelled) return;
        setGroupVisible(true);
        // hold
        await new Promise((r) => setTimeout(r, GROUP_DURATION - FADE_DURATION));
        if (cancelled) return;
        // fade out
        setGroupVisible(false);
        await new Promise((r) => setTimeout(r, FADE_DURATION));
      }
      if (!cancelled) setGroupIdx(null);
    };

    // Start after the initial logo, then every leftCycle
    const schedule = async () => {
      await new Promise((r) => setTimeout(r, settings.left.logoDuration));
      while (!cancelled) {
        await showGroups();
        await new Promise((r) => setTimeout(r, leftCycleMs));
      }
    };

    schedule();
    return () => { cancelled = true; };
  }, [loading, groups.length, settings.left.logoDuration, settings.left.duration, leftAds.length]);

  if (loading) {
    return (
      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <div style={{ flex: 1, borderRight: "1px solid #1a1a1a" }}><LoadingDots /></div>
        <div style={{ flex: 1 }}><LoadingDots /></div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", position: "relative" }}>
      {/* Left panel */}
      <div style={{ flex: 1, position: "relative", background: settings.left.backgroundColor, borderRight: "1px solid #1a1a1a" }}>
        <Carousel ads={leftAds} config={settings.left} />
      </div>

      {/* Right panel */}
      <div style={{ flex: 1, position: "relative", background: settings.right.backgroundColor }}>
        <Carousel ads={rightAds} config={settings.right} />
      </div>

      {/* Group full-screen overlay */}
      {groupIdx !== null && (
        <GroupOverlay group={groups[groupIdx]} visible={groupVisible} />
      )}

      {/* Admin link — subtle overlay */}
      <Link
        to="/admin"
        style={{
          position: "fixed",
          bottom: 16,
          right: 20,
          fontSize: "0.75rem",
          color: "rgba(255,255,255,0.4)",
          textDecoration: "none",
          letterSpacing: "0.05em",
          mixBlendMode: "difference",
        }}
      >
        admin
      </Link>
    </div>
  );
}
