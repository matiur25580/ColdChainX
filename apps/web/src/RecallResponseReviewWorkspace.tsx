import { useEffect, useState, type FormEvent } from "react";

type Recall = { _id: string; recallNumber: string; status: string; severity: string; product?: { name: string; sku: string } };
type RecallEvent = { _id: string; action: string; note: string; occurredAt: string; actorUser?: { displayName: string; email: string }; lot?: { lotNumber: string }; shipment?: { reference: string } };
type Review = { _id: string; decision: "accepted" | "rework_required"; reviewNote: string; reviewedAt: string; reviewerUser?: { displayName: string; email: string }; event: RecallEvent | string };
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api/v1";
async function call<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...init.headers } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error?.message || "Request failed");
  return payload.data as T;
}
const eligible = new Set(["shipment_hold_confirmed", "inventory_secured", "return_received", "disposal_recorded"]);

export default function RecallResponseReviewWorkspace({ token, organizationId, role }: { token: string; organizationId: string; role: string }) {
  const base = "/organizations/" + organizationId;
  const canReview = ["owner", "operations_administrator", "quality_reviewer"].includes(role);
  const [recalls, setRecalls] = useState<Recall[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [events, setEvents] = useState<RecallEvent[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [eventId, setEventId] = useState("");
  const [decision, setDecision] = useState<"accepted" | "rework_required">("accepted");
  const [reviewNote, setReviewNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let live = true;
    call<{ items: Recall[] }>(base + "/recalls?limit=50", token).then(result => {
      if (!live) return;
      setRecalls(result.items);
      setSelectedId(current => current || result.items.find(item => item.status === "active")?._id || result.items[0]?._id || "");
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Unable to load recall campaigns"); });
    return () => { live = false; };
  }, [base, token, refresh]);

  useEffect(() => {
    if (!selectedId) { setEvents([]); setReviews([]); return; }
    let live = true;
    Promise.all([
      call<{ events: RecallEvent[] }>(base + "/recalls/" + selectedId, token),
      call<{ items: Review[] }>(base + "/recalls/" + selectedId + "/response-reviews", token)
    ]).then(([detail, history]) => {
      if (live) { setEvents(detail.events.filter(event => eligible.has(event.action))); setReviews(history.items); }
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Unable to load response review history"); });
    return () => { live = false; };
  }, [base, token, selectedId, refresh]);

  const selectedRecall = recalls.find(item => item._id === selectedId);
  const selectedEvent = events.find(event => event._id === eventId);
  const reviewedEvents = new Set(reviews.map(review => typeof review.event === "string" ? review.event : review.event?._id).filter(Boolean));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !eventId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await call(base + "/recalls/" + selectedId + "/response-reviews/" + eventId, token, {
        method: "POST", body: JSON.stringify({ decision, reviewNote })
      });
      setReviewNote(""); setRefresh(value => value + 1);
      setNotice("Independent response review recorded in the append-only history.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record response review"); }
    finally { setBusy(false); }
  }

  return <section className="workspace-card" id="recall-response-review">
    <div><p className="eyebrow">MILESTONE 10 · QUALITY GOVERNANCE</p><h2>Recall response verification</h2>
      <p className="muted">Independent quality review is required before operator-entered response records count toward campaign closure. The review does not prove external execution.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {recalls.length === 0 ? <p className="empty-state">No recall campaigns are available in this organization.</p> : <>
      <label>Recall campaign<select value={selectedId} onChange={e => { setSelectedId(e.target.value); setEventId(""); }}>
        {recalls.map(recall => <option key={recall._id} value={recall._id}>{recall.recallNumber} · {recall.status}</option>)}
      </select></label>
      {selectedRecall && <div className="org-detail"><strong>{selectedRecall.recallNumber}</strong><span>{selectedRecall.product?.name || "Product"} · {selectedRecall.severity} severity · {selectedRecall.status}</span></div>}
      <div className="table-wrap"><table><thead><tr><th>Response event</th><th>Target</th><th>Recorded by</th><th>Latest review state</th></tr></thead><tbody>
        {events.map(event => <tr key={event._id}><td>{event.action.replaceAll("_", " ")}<small>{new Date(event.occurredAt).toLocaleString()}</small></td><td>{event.lot?.lotNumber || event.shipment?.reference || "—"}</td><td>{event.actorUser?.displayName || event.actorUser?.email || "Operator"}</td><td>{reviewedEvents.has(event._id) ? "Review history exists" : "Awaiting review"}</td></tr>)}
      </tbody></table></div>
      {canReview && selectedRecall?.status === "active" && <form className="create-form" onSubmit={submit}>
        <label>Response to review<select value={eventId} onChange={e => setEventId(e.target.value)} required>
          <option value="">Select a response event</option>
          {events.map(event => <option key={event._id} value={event._id}>{event.action.replaceAll("_", " ")} · {event.lot?.lotNumber || event.shipment?.reference || event._id.slice(-6)}</option>)}
        </select></label>
        {selectedEvent && <p className="muted">Submitted by {selectedEvent.actorUser?.displayName || selectedEvent.actorUser?.email || "the operator"}. The API enforces that the reviewer is a different user.</p>}
        <label>Decision<select value={decision} onChange={e => setDecision(e.target.value as "accepted" | "rework_required")}><option value="accepted">Accept response</option><option value="rework_required">Request rework</option></select></label>
        <label>Review note<textarea value={reviewNote} onChange={e => setReviewNote(e.target.value)} minLength={10} maxLength={2000} required placeholder="Record the evidence basis, discrepancy, or required follow-up." /></label>
        <button disabled={busy || !eventId}>{busy ? "Saving…" : "Record independent review"}</button>
      </form>}
      <h3>Append-only review history</h3>
      {reviews.length === 0 ? <p className="muted">No independent reviews have been recorded yet.</p> : <ul>{reviews.map(item => <li key={item._id}><strong>{item.decision.replaceAll("_", " ")}</strong> — {item.reviewNote}<small>{item.reviewerUser?.displayName || item.reviewerUser?.email || "Reviewer"} · {new Date(item.reviewedAt).toLocaleString()}</small></li>)}</ul>}
    </>}
  </section>;
}
