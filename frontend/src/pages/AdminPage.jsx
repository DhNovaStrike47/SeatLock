import { useCallback, useEffect, useState } from "react";
import api, { errorMessage, formatDateTime, formatINR, buildMapUrl, posterUrl } from "../api/client";
import ShowForm, { emptyForm, formFromShow } from "../components/ShowForm.jsx";
import PosterImage from "../components/PosterImage.jsx";
import Splash from "../components/Splash.jsx";
import Toast from "../components/Toast.jsx";

const layoutKey = (layout = []) => layout.map((g) => [g.prefix, +g.count, +g.rows, +g.seatsPerRow, +g.price]);

export default function AdminPage({ user }) {
  const [shows, setShows] = useState(null);
  const [mode, setMode] = useState(null); // null | "create" | a showId being edited
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const closeNotice = useCallback(() => setNotice(null), []);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/shows");
      setShows(data.shows);
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
      setShows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (user.role !== "admin") {
    return (
      <div className="empty-page">
        <div className="empty-icon">🔒</div>
        <p>This page is for admins only.</p>
      </div>
    );
  }
  if (!shows) return <Splash inline text="Loading concerts..." />;

  async function save(payload, imageChange) {
    setBusy(true);
    let showId = mode;

    // 1) the concert itself
    try {
      if (mode === "create") {
        const { data } = await api.post("/admin/shows", payload, { timeout: 120000 }); // creating many seats takes a while
        showId = data.show.showId;
      } else {
        await api.patch(`/admin/shows/${mode}`, payload);
      }
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
      setBusy(false);
      return;
    }

    // 2) seat capacity, only when the layout was changed while editing
    let capacityText = "";
    let capacityProblem = "";
    if (mode !== "create") {
      const before = JSON.stringify(layoutKey(shows.find((s) => s.showId === mode)?.layout));
      const after = JSON.stringify(layoutKey(payload.layout));
      if (before !== after) {
        try {
          const { data } = await api.put(`/admin/shows/${mode}/layout`, { layout: payload.layout }, { timeout: 120000 });
          capacityText = ` Seats: ${data.added} added, ${data.removed} removed.`;
          if (data.leftover) capacityText += ` ${data.leftover} could not be removed because customers just held them.`;
        } catch (err) {
          capacityProblem = errorMessage(err);
        }
      }
    }

    // 3) the picture (a failure here must not lose the saved concert)
    let imageProblem = "";
    try {
      if (imageChange?.blob) {
        await api.put(`/admin/shows/${showId}/image`, imageChange.blob, {
          headers: { "Content-Type": imageChange.blob.type || "image/jpeg" },
          timeout: 60000,
        });
      } else if (imageChange?.remove) {
        await api.delete(`/admin/shows/${showId}/image`);
      }
    } catch (err) {
      imageProblem = errorMessage(err);
    }

    const problems = [
      capacityProblem && `the seat changes were not applied: ${capacityProblem}`,
      imageProblem && `the image was not saved: ${imageProblem}`,
    ].filter(Boolean);

    setNotice(
      problems.length
        ? { type: "error", text: `Concert saved, but ${problems.join(" and ")}. Open Edit to try again.` }
        : {
            type: "success",
            text: mode === "create" ? "Concert created and all seats generated." : `Concert updated.${capacityText}`,
          }
    );
    setMode(null);
    await load();
    setBusy(false);
  }

  async function setStatus(showId, status) {
    try {
      await api.patch(`/admin/shows/${showId}/status`, { status });
      await load();
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    }
  }

  const editing = mode && mode !== "create" ? shows.find((s) => s.showId === mode) : null;

  return (
    <main>
      <Toast notice={notice} onClose={closeNotice} />

      <div className="admin-head">
        <h2 className="page-title">Admin · Concerts</h2>
        {!mode && (
          <button className="btn primary small" onClick={() => setMode("create")}>
            + New concert
          </button>
        )}
      </div>

      {mode === "create" && (
        <ShowForm initial={emptyForm()} editing={false} busy={busy} onSubmit={save} onCancel={() => setMode(null)} />
      )}
      {editing && (
        <ShowForm
          key={editing.showId}
          initial={formFromShow(editing)}
          existingImage={posterUrl(editing)}
          editing
          busy={busy}
          onSubmit={save}
          onCancel={() => setMode(null)}
        />
      )}

      {!mode && shows.length === 0 && (
        <div className="empty-page">
          <div className="empty-icon">🎤</div>
          <p>No concerts yet. Create your first one.</p>
        </div>
      )}

      {!mode &&
        shows.map((s) => (
          <div className="admin-card" key={s.showId}>
            <div className="admin-row">
              <div className="admin-left">
                {posterUrl(s) && (
                  <div className="admin-thumb">
                    <PosterImage src={posterUrl(s)} alt={s.title} />
                  </div>
                )}
                <div>
                  <h3>
                    {s.title}{" "}
                    <span className={`chip-status ${s.status === "published" ? "open" : "closed"}`}>{s.status}</span>
                  </h3>
                  <p className="muted small">
                    {s.artist}
                    {s.coArtist ? ` with ${s.coArtist}` : ""} · {formatDateTime(s.startsAt)} · {s.venueName}, {s.city},{" "}
                    {s.country || "India"}
                  </p>
                  <p className="muted small">
                    Booking: {formatDateTime(s.bookingOpensAt)} → <strong>{formatDateTime(s.bookingDeadline)}</strong>{" "}
                    (state: {s.bookingStatus}) · up to {s.maxSeatsPerBooking} seats each
                  </p>
                </div>
              </div>
              <div className="admin-stats">
                <div>
                  <strong>{s.stats.sold.toLocaleString("en-IN")}</strong>
                  <span>sold</span>
                </div>
                <div>
                  <strong>{s.stats.held.toLocaleString("en-IN")}</strong>
                  <span>held</span>
                </div>
                <div>
                  <strong>{s.totalSeats.toLocaleString("en-IN")}</strong>
                  <span>total</span>
                </div>
                <div>
                  <strong>{formatINR(s.stats.revenue)}</strong>
                  <span>revenue</span>
                </div>
              </div>
            </div>

            <div className="admin-actions">
              <button className="btn small ghost" onClick={() => setMode(s.showId)}>Edit</button>
              {s.status !== "published" && (
                <button className="btn small ghost" onClick={() => setStatus(s.showId, "published")}>Publish</button>
              )}
              {s.status === "published" && (
                <button className="btn small ghost" onClick={() => setStatus(s.showId, "draft")}>Unpublish</button>
              )}
              {s.status !== "cancelled" && (
                <button
                  className="btn small ghost danger"
                  onClick={() =>
                    window.confirm("Cancel this concert? Booking will stop immediately.") && setStatus(s.showId, "cancelled")
                  }
                >
                  Cancel concert
                </button>
              )}
              <a className="btn small ghost" href={`#/show/${s.showId}`}>Open page</a>
              <a className="btn small ghost" href={buildMapUrl(s)} target="_blank" rel="noopener noreferrer">🗺 Map</a>
            </div>
          </div>
        ))}
    </main>
  );
}