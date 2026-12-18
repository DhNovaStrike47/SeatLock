import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import api, { errorMessage, formatDateTime, formatTime, parseLabel } from "../api/client";
import Splash from "../components/Splash.jsx";
import Spinner from "../components/Spinner.jsx";

const RESULT = {
  ok: { icon: "✅", title: "VALID TICKET", tone: "ok" },
  used: { icon: "⛔", title: "ALREADY USED", tone: "bad" },
  expired: { icon: "⌛", title: "TICKET EXPIRED", tone: "bad" },
  wrong_show: { icon: "🎫", title: "WRONG CONCERT", tone: "bad" },
  invalid: { icon: "❌", title: "INVALID TICKET", tone: "bad" },
  error: { icon: "⚠️", title: "COULD NOT CHECK", tone: "warn" },
};

// Staff screen at the gate (admins only): scan the QR with the camera, or type the ticket number.
export default function ScanPage({ user }) {
  const isAdmin = user?.role === "admin";

  const [shows, setShows] = useState(null);
  const [showId, setShowId] = useState("");
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [loadError, setLoadError] = useState("");

  const videoRef = useRef(null);
  const showIdRef = useRef("");
  const busyRef = useRef(false);
  const checkRef = useRef(null);
  const lastRef = useRef({ code: "", at: 0 });

  useEffect(() => {
    showIdRef.current = showId;
  });

  // published concerts, the one closest to today first
  useEffect(() => {
    if (!isAdmin) return;
    api
      .get("/admin/shows")
      .then(({ data }) => {
        const now = Date.now();
        const list = data.shows
          .filter((s) => s.status === "published")
          .sort((a, b) => Math.abs(new Date(a.startsAt) - now) - Math.abs(new Date(b.startsAt) - now));
        setShows(list);
        setShowId(list[0]?.showId || "");
      })
      .catch((err) => {
        setLoadError(errorMessage(err));
        setShows([]);
      });
  }, [isAdmin]);

  const check = useCallback(async (raw) => {
    const value = String(raw || "").trim();
    if (!value || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data } = await api.post("/tickets/scan", { code: value, showId: showIdRef.current || undefined });
      setResult(data);
      setHistory((h) =>
        [{ at: Date.now(), result: data.result, label: data.ticket?.label || "-", ticketNo: data.ticket?.ticketNo || "" }, ...h].slice(0, 8)
      );
      setCode("");
      navigator.vibrate?.(data.result === "ok" ? 80 : [120, 60, 120]);
    } catch (err) {
      setResult({ result: "error", message: errorMessage(err) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    checkRef.current = check;
  });

  // camera: read a frame a few times a second and look for a QR code in it
  useEffect(() => {
    if (!cameraOn) return undefined;
    let stream;
    let raf;
    let stopped = false;
    let lastTick = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no-camera-api");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();

        const tick = (time) => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          if (time - lastTick < 200 || video.readyState < 2 || !video.videoWidth) return;
          lastTick = time;

          const scale = Math.min(1, 640 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
          if (!found?.data) return;

          const now = Date.now();
          if (found.data === lastRef.current.code && now - lastRef.current.at < 4000) return; // same QR still in view
          lastRef.current = { code: found.data, at: now };
          checkRef.current?.(found.data);
        };
        raf = requestAnimationFrame(tick);
      } catch (err) {
        setCameraError(
          err?.name === "NotAllowedError"
            ? "Camera permission was denied. Allow it in the browser address bar, or type the ticket number."
            : "The camera could not be started here (it needs https or localhost). Type the ticket number instead."
        );
        setCameraOn(false);
      }
    }
    start();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn]);

  if (!isAdmin) {
    return (
      <div className="empty-page">
        <div className="empty-icon">🔒</div>
        <p>This page is for staff (admins) only.</p>
      </div>
    );
  }
  if (!shows) return <Splash inline text="Loading concerts..." />;

  const view = result ? RESULT[result.result] || RESULT.error : null;
  const seat = result?.ticket?.label ? parseLabel(result.ticket.label) : null;

  return (
    <main className="scan">
      <h2 className="page-title">Scan tickets</h2>
      {loadError && <div className="closed-note">{loadError}</div>}

      <label className="field scan-concert">
        Concert at this gate
        <select className="input" value={showId} onChange={(e) => setShowId(e.target.value)}>
          {shows.length === 0 && <option value="">No published concerts</option>}
          {shows.map((s) => (
            <option key={s.showId} value={s.showId}>
              {s.title} · {formatDateTime(s.startsAt)}
            </option>
          ))}
        </select>
      </label>

      <div className="scan-grid">
        <section className="scan-left">
          <div className="scan-cam">
            {cameraOn ? (
              <>
                <video ref={videoRef} className="scan-video" muted playsInline />
                <span className="scan-frame" aria-hidden="true" />
              </>
            ) : (
              <div className="scan-cam-off">
                <span>📷</span>
                <p>Camera is off</p>
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setCameraError("");
              setCameraOn((on) => !on);
            }}
          >
            {cameraOn ? "Stop camera" : "Start camera"}
          </button>
          {cameraError && <p className="img-error">{cameraError}</p>}

          <form
            className="scan-manual"
            onSubmit={(e) => {
              e.preventDefault();
              check(code);
            }}
          >
            <label className="field">
              Or type the ticket number
              <input
                className="input"
                placeholder="SL-1A2B3C4D-1"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <button className="btn ghost" type="submit" disabled={busy || !code.trim()}>
              {busy ? <Spinner /> : "Check ticket"}
            </button>
          </form>
        </section>

        <section className={`scan-result ${view ? view.tone : ""}`} aria-live="polite">
          {!view ? (
            <div className="scan-idle">
              <span>🎟️</span>
              <p>Point the camera at a ticket QR code, or type the ticket number.</p>
            </div>
          ) : (
            <>
              <div className="scan-icon">{view.icon}</div>
              <h3>{view.title}</h3>
              <p className="scan-msg">{result.message}</p>

              {result.ticket && (
                <dl className="scan-ticket">
                  <dt>Seat</dt>
                  <dd>{seat ? `Section ${seat.section} · Row ${seat.row} · Seat ${seat.number}` : result.ticket.label}</dd>
                  {result.ticket.attendee && (
                    <>
                      <dt>Name</dt>
                      <dd>{result.ticket.attendee}</dd>
                    </>
                  )}
                  {result.ticket.concert && (
                    <>
                      <dt>Concert</dt>
                      <dd>{result.ticket.concert}</dd>
                    </>
                  )}
                  <dt>Ticket no.</dt>
                  <dd>{result.ticket.ticketNo}</dd>
                </dl>
              )}
              {result.usedAt && <p className="scan-extra">Used at {formatDateTime(result.usedAt)}</p>}
              {result.result === "ok" && result.admitted != null && (
                <p className="scan-extra">Let in so far: {result.admitted.toLocaleString("en-IN")}</p>
              )}
            </>
          )}
        </section>
      </div>

      {history.length > 0 && (
        <>
          <h3 className="section-title">Recent scans</h3>
          <ul className="scan-history">
            {history.map((h) => (
              <li key={h.at}>
                <span className={`chip-status ${h.result === "ok" ? "open" : "closed"}`}>
                  {(RESULT[h.result] || RESULT.error).title}
                </span>
                <strong>{h.label}</strong>
                <span className="muted small">{h.ticketNo}</span>
                <span className="muted small">{formatTime(new Date(h.at).toISOString())}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}