import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { TOKEN_KEY } from "./AdminLogin";

const API_URL = import.meta.env.VITE_API_URL ?? "";

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  background: "#1a1a1a",
  border: "1px solid #2e2e2e",
  borderRadius: "8px",
  color: "#fff",
  fontSize: "0.95rem",
  boxSizing: "border-box",
  outline: "none",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  marginBottom: "6px",
  fontSize: "0.8rem",
  color: "#888",
};

export default function AdminRegister() {
  const [form, setForm] = useState({
    companyName: "",
    email: "",
    password: "",
    invitationCode: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al registrar");
        return;
      }
      localStorage.setItem(TOKEN_KEY, data.token);
      navigate("/admin");
    } catch {
      setError("Error de conexión. Intente de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        alignItems: "center",
        justifyContent: "center",
        background: "#0f0f0f",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          width: 400,
          background: "#111",
          border: "1px solid #1e1e1e",
          borderRadius: "12px",
          padding: "2.5rem 2rem",
        }}
      >
        <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.2rem", color: "#eee", fontWeight: 700 }}>
          Crear cuenta
        </h2>
        <p style={{ margin: "0 0 2rem", fontSize: "0.8rem", color: "#555" }}>
          Registra tu empresa para empezar
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={labelStyle}>Nombre de la empresa</label>
            <input
              type="text"
              value={form.companyName}
              onChange={set("companyName")}
              placeholder="Mi Empresa S.A."
              required
              style={inputStyle}
              autoFocus
            />
          </div>

          <div>
            <label style={labelStyle}>Correo electrónico</label>
            <input
              type="email"
              value={form.email}
              onChange={set("email")}
              placeholder="admin@miempresa.com"
              required
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Contraseña</label>
            <input
              type="password"
              value={form.password}
              onChange={set("password")}
              placeholder="••••••••"
              required
              minLength={6}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Código de invitación</label>
            <input
              type="text"
              value={form.invitationCode}
              onChange={set("invitationCode")}
              placeholder="XXXX-XXXX"
              required
              style={inputStyle}
            />
          </div>

          {error && (
            <p style={{ margin: 0, fontSize: "0.8rem", color: "#f87171" }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: "0.5rem",
              padding: "10px",
              background: loading ? "#333" : "#fff",
              color: "#0f0f0f",
              border: "none",
              borderRadius: "8px",
              fontWeight: 700,
              fontSize: "0.95rem",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "background 0.15s",
            }}
          >
            {loading ? "Registrando..." : "Registrar"}
          </button>
        </form>

        <p style={{ marginTop: "1.5rem", textAlign: "center", fontSize: "0.8rem", color: "#555" }}>
          ¿Ya tienes cuenta?{" "}
          <Link to="/admin/login" style={{ color: "#aaa", textDecoration: "none" }}>
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
