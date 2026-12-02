import { useEffect, useMemo, useState, type FormEvent } from "react";

type Product = { _id: string; sku: string; name: string };
type Lot = { _id: string; lotNumber: string; status: string; expiryDate: string; product?: { _id: string; sku: string; name: string } };
type Recall = { _id: string; recallNumber: string; severity: string; source: string; reason: string; status: string; initiatedAt: string; product?: Product; lots: Lot[]; impactedLotCount: number; impactedShipmentCount: number; closureSummary?: string };
type RecallEvent = { _id: string; action: string; note: string; occurredAt: string; actorUser?: { displayName: string; email: string }; shipment?: { reference: string }; lot?: { lotNumber: string } };
type RecallShipment = { _id: string; reference: string; status: string };
type Reconciliation = { lots: { id: string; lotNumber: string; responseRecorded: boolean }[]; shipments: { id: string; reference: string; responseRecorded: boolean }[]; summary: { totalLots: number; securedLots: number; totalShipments: number; heldShipments: number; canClose: boolean; lotsTruncated: boolean; shipmentsTruncated: boolean } };
type Analytics = { period: { from: string; to: string }; metrics: { totalShipments: number; deliveredShipments: number; lateDeliveries: number; inTransitShipments: number; cancelledShipments: number; onTimeDeliveryRatePct: number; lateDeliveryRatePct: number; temperatureObservations: number; temperatureExcursions: number; temperatureExcursionObservationRatePct: number; qualityIncidents: number; openQualityIncidents: number; averageTransitHours: number | null; averageDeliveryVarianceHours: number | null }; trend: { month: string; shipments: number; delivered: number; late: number; observations: number; excursions: number }[]; interpretation: { deliveryCohort: string; temperatureCoverage: string; scope: string } };
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api/v1";
async function call<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...init.headers } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error?.message || "Request failed");
  return payload.data as T;
}
const dateInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function RecallAnalyticsWorkspace({ token, organizationId, role }: { token: string; organizationId: string; role: string }) {
  const base = "/organizations/" + organizationId;
  const canManage = ["owner", "operations_administrator", "quality_reviewer"].includes(role);
  const [products, setProducts] = useState<Product[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [recalls, setRecalls] = useState<Recall[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [productId, setProductId] = useState("");
  const [lotIds, setLotIds] = useState<string[]>([]);
  const [recallNumber, setRecallNumber] = useState("");
  const [severity, setSeverity] = useState("high");
  const [source, setSource] = useState("internal_quality");
  const [reason, setReason] = useState("");
  const [from, setFrom] = useState(() => dateInput(new Date(Date.now() - 29 * 86400000)).slice(0, 10));
  const [to, setTo] = useState(() => dateInput(new Date()).slice(0, 10));
  const [eventsByRecall, setEventsByRecall] = useState<Record<string, RecallEvent[]>>({});
  const [actionByRecall, setActionByRecall] = useState<Record<string, string>>({});
  const [noteByRecall, setNoteByRecall] = useState<Record<string, string>>({});
  const [closureByRecall, setClosureByRecall] = useState<Record<string, string>>({});
  const [shipmentByRecall, setShipmentByRecall] = useState<Record<string, string>>({});
  const [lotByRecall, setLotByRecall] = useState<Record<string, string>>({});
  const [reconciliationByRecall, setReconciliationByRecall] = useState<Record<string, Reconciliation>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  const availableLots = useMemo(() => lots.filter(lot => lot.product?._id === productId), [lots, productId]);
  const selectedProduct = products.find(product => product._id === productId);

  useEffect(() => {
    let live = true;
    const fromDate = new Date(from + "T00:00:00.000Z").toISOString();
    const toDate = new Date(to + "T23:59:59.999Z").toISOString();
    Promise.all([
      call<{ items: Product[] }>(base + "/products?limit=100", token),
      call<{ items: Lot[] }>(base + "/lots?limit=100", token),
      call<{ items: Recall[] }>(base + "/recalls?limit=50", token),
      call<Analytics>(base + "/operations-analytics?from=" + encodeURIComponent(fromDate) + "&to=" + encodeURIComponent(toDate), token)
    ]).then(([p, l, r, a]) => {
      if (live) { setProducts(p.items); setLots(l.items); setRecalls(r.items); setAnalytics(a); }
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Unable to load recall and analytics workspace"); });
    return () => { live = false; };
  }, [base, token, refresh, from, to]);

  async function createRecall(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await call(base + "/recalls", token, { method: "POST", body: JSON.stringify({ recallNumber, productId, lotIds, severity, source, reason }) });
      setRecallNumber(""); setLotIds([]); setReason(""); setRefresh(v => v + 1);
      setNotice("Recall draft created with a server-resolved snapshot of affected lots and shipment references.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create recall"); }
    finally { setBusy(false); }
  }
  async function changeStatus(id: string, status: "active" | "closed") {
    setBusy(true); setError(""); setNotice("");
    try {
      await call(base + "/recalls/" + id + "/status", token, { method: "PATCH", body: JSON.stringify({ status, closureSummary: closureByRecall[id] }) });
      setRefresh(v => v + 1); setNotice(status === "active" ? "Recall campaign activated. Record containment and partner-contact actions as they occur." : "Recall campaign closed with a recorded closure summary.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update recall"); }
    finally { setBusy(false); }
  }
  async function recordAction(id: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await call(base + "/recalls/" + id + "/actions", token, { method: "POST", body: JSON.stringify({ action: actionByRecall[id] || "note", note: noteByRecall[id] || "", ...(shipmentByRecall[id] ? { shipmentId: shipmentByRecall[id] } : {}), ...(lotByRecall[id] ? { lotId: lotByRecall[id] } : {}) }) });
      setNoteByRecall(v => ({ ...v, [id]: "" })); await loadTimeline(id);
      setNotice("Recall action appended to the audit timeline.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record recall action"); }
    finally { setBusy(false); }
  }
  async function loadTimeline(id: string) {
    try {
      const [detail, reconciliation] = await Promise.all([
        call<{ events: RecallEvent[] }>(base + "/recalls/" + id, token),
        call<Reconciliation>(base + "/recalls/" + id + "/reconciliation", token)
      ]);
      setEventsByRecall(v => ({ ...v, [id]: detail.events }));
      setReconciliationByRecall(v => ({ ...v, [id]: reconciliation }));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load recall response reconciliation"); }
  }
  const metrics = analytics?.metrics;

  return <section className="panel cold-registry-panel" id="recall-analytics">
    <div className="registry-heading"><div><p className="eyebrow">MILESTONES 7–8 · TRACEABILITY & INTELLIGENCE</p><h2>Recall command & cold-chain performance</h2><p className="muted">Trace selected product lots into known shipment records, document recall actions, and review operational delivery and observation metrics.</p></div><span className="role-chip">{role.replaceAll("_", " ")}</span></div>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}

    <div className="lots-section">
      <div className="lots-heading"><h3>Cold-chain performance</h3><div className="analytics-range"><label>From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label></div></div>
      {metrics && <div className="registry-metrics analytics-metrics">
        <article><strong>{metrics.totalShipments}</strong><span>Shipment cohort</span></article>
        <article><strong>{metrics.onTimeDeliveryRatePct}%</strong><span>On-time delivery · delivered only</span></article>
        <article><strong>{metrics.lateDeliveries}</strong><span>Late deliveries</span></article>
        <article><strong>{metrics.inTransitShipments}</strong><span>Currently in transit</span></article>
        <article><strong>{metrics.temperatureExcursionObservationRatePct}%</strong><span>Out-of-range observations</span></article>
        <article><strong>{metrics.openQualityIncidents}</strong><span>Open quality incidents</span></article>
      </div>}
      {metrics && <div className="analytics-detail"><span>Average transit: <b>{metrics.averageTransitHours === null ? "—" : metrics.averageTransitHours + " h"}</b></span><span>Average delivery variance: <b>{metrics.averageDeliveryVarianceHours === null ? "—" : metrics.averageDeliveryVarianceHours + " h"}</b></span><span>Observations: <b>{metrics.temperatureObservations}</b></span><span>Excursions: <b>{metrics.temperatureExcursions}</b></span><span>Cancelled: <b>{metrics.cancelledShipments}</b></span><span>Quality incidents: <b>{metrics.qualityIncidents}</b></span></div>}
      {analytics?.trend.map(item => <div className="analytics-trend" key={item.month}><strong>{item.month}</strong><span>{item.shipments} shipments · {item.late} late · {item.excursions}/{item.observations} excursion observations</span></div>)}
      {analytics && <p className="analytics-note">{analytics.interpretation.deliveryCohort} {analytics.interpretation.temperatureCoverage}</p>}
    </div>

    {canManage && <form className="registry-form recall-create-form" onSubmit={createRecall}>
      <h3>Create product recall draft</h3>
      <div className="registry-form-grid">
        <label>Recall reference<input required minLength={3} maxLength={50} value={recallNumber} onChange={e => setRecallNumber(e.target.value)} placeholder="e.g. REC-2026-001" /></label>
        <label>Product<select required value={productId} onChange={e => { setProductId(e.target.value); setLotIds([]); }}><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.sku} · {product.name}</option>)}</select></label>
        <label>Severity<select value={severity} onChange={e => setSeverity(e.target.value)}><option value="critical">Critical</option><option value="high">High</option><option value="moderate">Moderate</option><option value="low">Low</option></select></label>
        <label>Recall source<select value={source} onChange={e => setSource(e.target.value)}><option value="internal_quality">Internal quality</option><option value="manufacturer">Manufacturer</option><option value="regulator">Regulator</option><option value="customer">Customer</option></select></label>
      </div>
      <label>Reason / scope rationale<textarea required minLength={10} maxLength={3000} value={reason} onChange={e => setReason(e.target.value)} rows={3} /></label>
      <div className="recall-lot-picker"><b>Impacted product lots · {selectedProduct?.sku || "Select a product first"}</b>{availableLots.map(lot => <label key={lot._id}><input type="checkbox" checked={lotIds.includes(lot._id)} onChange={e => setLotIds(v => e.target.checked ? [...v, lot._id] : v.filter(id => id !== lot._id))} /><span>{lot.lotNumber} · {lot.status} · expires {new Date(lot.expiryDate).toLocaleDateString()}</span></label>)}{productId && !availableLots.length && <small>No lots are currently registered for this product.</small>}</div>
      <button disabled={busy || !productId || lotIds.length === 0}>Create recall draft</button>
    </form>}

    <div className="lots-section"><h3>Recall register</h3>
      {recalls.map(recall => <article className="registry-row recall-card" key={recall._id}>
        <div className="recall-card-heading"><strong>{recall.recallNumber} · {recall.product?.sku || "Product"}</strong><span className={"recall-status recall-" + recall.status}>{recall.status}</span></div>
        <span>{recall.product?.name || "Product"} · {recall.severity} severity · {recall.source.replaceAll("_", " ")}</span>
        <small>{recall.impactedLotCount} lots · {recall.impactedShipmentCount} known shipments · initiated {new Date(recall.initiatedAt).toLocaleDateString()}</small>
        <p>{recall.reason}</p>
        {canManage && recall.status === "draft" && <button disabled={busy} onClick={() => changeStatus(recall._id, "active")}>Activate recall</button>}
        {canManage && recall.status === "active" && <div className="recall-actions">
          <label>Record action<select value={actionByRecall[recall._id] || "note"} onChange={e => setActionByRecall(v => ({ ...v, [recall._id]: e.target.value }))}><option value="partner_contact_recorded">Partner contact recorded</option><option value="shipment_hold_confirmed">Shipment hold confirmed</option><option value="inventory_secured">Inventory secured</option><option value="return_received">Return received</option><option value="disposal_recorded">Disposal recorded</option><option value="note">General note</option></select></label>
          {(actionByRecall[recall._id] || "note") === "shipment_hold_confirmed" && <label>Impacted shipment<select value={shipmentByRecall[recall._id] || ""} onChange={e => setShipmentByRecall(v => ({ ...v, [recall._id]: e.target.value }))}><option value="">Select shipment</option>{(reconciliationByRecall[recall._id]?.shipments || []).map(item => <option key={item.id} value={item.id}>{item.reference}</option>)}</select></label>}
          {["inventory_secured", "return_received", "disposal_recorded"].includes(actionByRecall[recall._id] || "note") && <label>Impacted lot<select value={lotByRecall[recall._id] || ""} onChange={e => setLotByRecall(v => ({ ...v, [recall._id]: e.target.value }))}><option value="">Select lot</option>{(reconciliationByRecall[recall._id]?.lots || []).map(item => <option key={item.id} value={item.id}>{item.lotNumber}</option>)}</select></label>}
          <label>Action note<input value={noteByRecall[recall._id] || ""} onChange={e => setNoteByRecall(v => ({ ...v, [recall._id]: e.target.value }))} minLength={3} maxLength={2000} /></label>
          <button disabled={busy || (noteByRecall[recall._id] || "").trim().length < 3 || ((actionByRecall[recall._id] || "note") === "shipment_hold_confirmed" && !shipmentByRecall[recall._id]) || (["inventory_secured", "return_received", "disposal_recorded"].includes(actionByRecall[recall._id] || "note") && !lotByRecall[recall._id])} onClick={() => recordAction(recall._id)}>Add response event</button>
          <div className="analytics-note">{reconciliationByRecall[recall._id] ? `Inventory response: ${reconciliationByRecall[recall._id].summary.securedLots}/${reconciliationByRecall[recall._id].summary.totalLots} lots · Shipment holds: ${reconciliationByRecall[recall._id].summary.heldShipments}/${reconciliationByRecall[recall._id].summary.totalShipments} shipments` : "Open the audit timeline to load response coverage."}</div>
          <label>Closure summary<input value={closureByRecall[recall._id] || ""} onChange={e => setClosureByRecall(v => ({ ...v, [recall._id]: e.target.value }))} minLength={10} maxLength={3000} placeholder="Required to close the campaign" /></label>
          <button className="secondary-action" disabled={busy || (closureByRecall[recall._id] || "").trim().length < 10 || !reconciliationByRecall[recall._id]?.summary.canClose} onClick={() => changeStatus(recall._id, "closed")}>Close recall</button>
        </div>}
        <button className="secondary-action" onClick={() => eventsByRecall[recall._id] ? setEventsByRecall(v => { const next = { ...v }; delete next[recall._id]; return next; }) : loadTimeline(recall._id)}>{eventsByRecall[recall._id] ? "Hide audit timeline" : "View response reconciliation & timeline"}</button>
        {reconciliationByRecall[recall._id] && <div className="recall-event"><b>Response reconciliation</b><span>{reconciliationByRecall[recall._id].lots.map(item => item.lotNumber + (item.responseRecorded ? " · response recorded" : " · response pending")).join(" | ")}</span><span>{reconciliationByRecall[recall._id].shipments.map(item => item.reference + (item.responseRecorded ? " · hold recorded" : " · hold pending")).join(" | ")}</span></div>}
        {eventsByRecall[recall._id]?.map(event => <div className="recall-event" key={event._id}><b>{event.action.replaceAll("_", " ")}</b><span>{event.note}</span><small>{new Date(event.occurredAt).toLocaleString()} · {event.actorUser?.displayName || "Authorized user"}</small></div>)}
      </article>)}
      {!recalls.length && <p className="empty-state">No recall campaigns recorded for this organization.</p>}
    </div>
    <p className="analytics-note">Operational boundaries: no automatic regulator/customer notification, physical shipment interception, return logistics, product destruction, sensor telemetry or regulatory recall certification is performed. Recorded actions are operator-entered evidence, not proof of external execution.</p>
  </section>;
}
