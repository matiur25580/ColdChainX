import { useEffect, useMemo, useState } from "react";
import ColdChainRegistry from "./ColdChainRegistry.js";
import ShipmentWorkspace from "./ShipmentWorkspace.js";
import TemperatureQualityWorkspace from "./TemperatureQualityWorkspace.js";
import RecallAnalyticsWorkspace from "./RecallAnalyticsWorkspace.js";
import RecallResponseReviewWorkspace from "./RecallResponseReviewWorkspace.js";
import ShipmentExcursionWorkspace from "./ShipmentExcursionWorkspace.js";
import QualityCapaWorkspace from "./QualityCapaWorkspace.js";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api/v1";
type User = { id: string; email: string; displayName: string };
type Organization = { _id: string; name: string; slug: string; status: string };
type Membership = { _id: string; organization: Organization; role: string; status: string };
type Session = { user: User; memberships: Membership[] };
let accessToken: string | null = null;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API}${path}`, { ...init, headers, credentials: "include" });
  if (response.status === 204) return undefined as T;
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? "Request failed");
  return payload.data as T;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selected = useMemo(() => session?.memberships.find(item => item.organization?._id === selectedId), [session, selectedId]);

  async function loadProfile() {
    const profile = await api<Session>("/auth/me");
    setSession(profile);
    setSelectedId(current => current || profile.memberships[0]?.organization?._id || "");
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const refreshed = await api<{ accessToken: string }>("/auth/refresh", { method: "POST" });
        accessToken = refreshed.accessToken;
        const profile = await api<Session>("/auth/me");
        if (active) {
          setSession(profile);
          setSelectedId(profile.memberships[0]?.organization?._id || "");
        }
      } catch { accessToken = null; }
    })();
    return () => { active = false; };
  }, []);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const path = mode === "register" ? "/auth/register" : "/auth/login";
      const result = await api<{ accessToken: string; user: User }>(path, {
        method: "POST", body: JSON.stringify(mode === "register" ? { email, password, displayName } : { email, password })
      });
      accessToken = result.accessToken;
      await loadProfile();
      setPassword("");
      setNotice(mode === "register" ? "Account created. Create or join an organization workspace." : "Signed in successfully.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to authenticate"); }
    finally { setBusy(false); }
  }

  async function createOrganization(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api("/organizations", { method: "POST", body: JSON.stringify({ name: organizationName }) });
      await loadProfile();
      setOrganizationName("");
      setNotice("Organization workspace created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create workspace"); }
    finally { setBusy(false); }
  }

  async function signOut() {
    try { await api("/auth/logout", { method: "POST" }); }
    finally { accessToken = null; setSession(null); setSelectedId(""); setNotice("Signed out."); }
  }

  if (!session) {
    return <main className="auth-shell">
      <section className="auth-panel">
        <div className="brand"><span className="logo">C</span><span>ColdChainX</span></div>
        <p className="eyebrow">SECURE PARTNER WORKSPACE</p>
        <h1>{mode === "login" ? "Welcome back." : "Create your account."}</h1>
        <p className="muted">Identity and organization access for temperature-controlled logistics teams.</p>
        <form onSubmit={submitAuth} className="auth-form">
          {mode === "register" && <label>Full name<input value={displayName} onChange={e => setDisplayName(e.target.value)} minLength={2} maxLength={100} required autoComplete="name" /></label>}
          <label>Work email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={mode === "register" ? 12 : 1} required autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
          {mode === "register" && <small>Use at least 12 characters.</small>}
          {error && <p className="error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        <p className="switch-mode">{mode === "login" ? "New to ColdChainX?" : "Already registered?"} <button className="text-button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}> {mode === "login" ? "Create account" : "Sign in"}</button></p>
        <p className="security-note">Refresh credentials are stored in an HttpOnly cookie. Access tokens remain in memory only.</p>
      </section>
    </main>;
  }

  return <main className="layout">
    <aside className="sidebar">
      <div className="brand"><span className="logo">C</span>ColdChainX</div>
      <p className="section-label">WORKSPACE</p>
      <div className="sidebar-item active">Overview</div>
      <a className="sidebar-item" href="#shipments">Shipments & custody <small>Lifecycle</small></a>
      <a className="sidebar-item" href="#registry">Facilities & inventory <small>Registry</small></a>
      <a className="sidebar-item" href="#temperature-quality">Temperature & quality <small>Monitoring & review</small></a>
      <a className="sidebar-item" href="#recall-analytics">Recall & intelligence <small>Traceability & SLA</small></a>
      <a className="sidebar-item" href="#quality-capa">Quality CAPA <small>Corrective actions</small></a>
      <a className="sidebar-item" href="#excursion-review">Excursion disposition <small>Product release review</small></a>
      <div className="side-bottom"><span className="avatar">{session.user.displayName.slice(0, 1).toUpperCase()}</span><span>{session.user.displayName}<small>{session.user.email}</small></span><button className="signout" onClick={signOut}>Sign out</button></div>
    </aside>
    <section className="main">
      <header><span>Partner operations workspace</span><b>IDENTITY ENABLED</b></header>
      <div className="hero">
        <p className="eyebrow">COLD-CHAIN OPERATIONS</p>
        <h1>Protect every shipment.<br />Preserve every handoff.</h1>
        <span>Welcome, {session.user.displayName}. Your access is determined by active organization membership.</span>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <section className="workspace-card">
        <div><p className="eyebrow">YOUR ORGANIZATIONS</p><h2>Partner workspaces</h2><p className="muted">Switch between organizations you actively belong to. Membership roles are resolved by the API.</p></div>
        {session.memberships.length > 0 ? <div className="workspace-controls">
          <select value={selectedId} onChange={e => setSelectedId(e.target.value)} aria-label="Select organization">
            {session.memberships.map(item => <option key={item._id} value={item.organization._id}>{item.organization.name}</option>)}
          </select>
          {selected && <div className="role-chip">{selected.role.replaceAll("_", " ")}</div>}
        </div> : <p className="empty-state">You are not a member of an organization yet. Create a workspace or ask an organization owner to add your existing account.</p>}
        {selected && <div className="org-detail"><strong>{selected.organization.name}</strong><span>Organization slug: {selected.organization.slug}</span><span>Membership status: {selected.status}</span></div>}
      </section>
      <section className="workspace-card create-card">
        <div><p className="eyebrow">GET STARTED</p><h2>Create an organization</h2><p className="muted">Set up a shipper, carrier, warehouse or quality-team workspace. You will become its owner.</p></div>
        <form className="create-form" onSubmit={createOrganization}><input value={organizationName} onChange={e => setOrganizationName(e.target.value)} placeholder="Organization name" minLength={2} maxLength={120} required /><button disabled={busy}>Create workspace</button></form>
      </section>
      {selected && accessToken && <ShipmentWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} />}
      {selected && accessToken && selected.role !== "carrier_user" && <ColdChainRegistry token={accessToken} organizationId={selected.organization._id} role={selected.role} />}
      {selected && accessToken && selected.role !== "carrier_user" && <TemperatureQualityWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} />}
      {selected && accessToken && selected.role !== "carrier_user" && <RecallAnalyticsWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} />}
      {selected && accessToken && selected.role !== "carrier_user" && <QualityCapaWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} userId={session.user.id} />}
      {selected && accessToken && selected.role !== "carrier_user" && <RecallResponseReviewWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} />}
      {selected && accessToken && selected.role !== "carrier_user" && <ShipmentExcursionWorkspace token={accessToken} organizationId={selected.organization._id} role={selected.role} userId={session.user.id} />}
      <div className="cards">
        <article><label>Shipment registry</label><strong>Enabled</strong><small>Tenant-scoped shipment lifecycle with shipment-specific partner grants and custody history.</small></article>
        <article><label>Facility & lot registry</label><strong>Enabled</strong><small>Tenant-scoped facilities, product requirements and inventory lots.</small></article>
        <article><label>Sensor connectivity</label><strong>Not connected</strong><small>No live temperature devices or telemetry are connected.</small></article>
        <article><label>Recall & intelligence</label><strong>Operational workflow</strong><small>Lot-to-shipment recall snapshots, action audit and server-calculated performance indicators.</small></article>
      </div>
      <footer>ColdChainX · Shipment, quality, recall and performance operations · No live sensor feed</footer>
    </section>
  </main>;
}
