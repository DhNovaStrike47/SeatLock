import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api, { errorMessage, newIdempotencyKey, formatINR, naturalCompare } from "../api/client";
import useSocket from "../hooks/useSocket";
import SeatMap from "../components/SeatMap.jsx";
import SectionPicker from "../components/SectionPicker.jsx";
import CheckoutPanel from "../components/CheckoutPanel.jsx";

const SHOW_ID = "show-1";
const MAX_SEATS = 6;

export default function ShowPage({ user, onLogout }) {
  const [summary, setSummary] = useState({});
  const [section, setSection] = useState(null);
  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState({}); // { label: price }
  const [booking, setBooking] = useState(null);
  const [notice, setNotice] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [simulateFail, setSimulateFail] = useState(false);

  // Refs hold the latest values for callbacks that must stay stable.
  const sectionRef = useRef(null);
  const selectedRef = useRef({});
  const holdingRef = useRef(false);
  const summaryTimer = useRef(null);

  useEffect(() => {
    sectionRef.current = section;
    selectedRef.current = selected;
  });

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await api.get("/seats/summary", { params: { showId: SHOW_ID } });
      setSummary(data.sections);
      setSection((cur) => cur ?? Object.keys(data.sections).sort(naturalCompare)[0] ?? null);
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    }
  }, []);

  const loadSeats = useCallback(async (sec) => {
    if (!sec) return;
    setLoading(true);
    try {
      const { data } = await api.get("/seats", { params: { showId: SHOW_ID, section: sec } });
      if (sectionRef.current === sec) setSeats(data.seats); // ignore stale responses
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (section) loadSeats(section);
  }, [section, loadSeats]);

  // Real-time seat changes from other users
  const handleSeatsUpdate = useCallback(
    ({ showId, labels, status }) => {
      if (showId !== SHOW_ID) return;
      const changed = new Set(labels);

      setSeats((prev) =>
        prev.some((s) => changed.has(s.label))
          ? prev.map((s) =>
              changed.has(s.label) && s.status !== status ? { ...s, status } : s
            )
          : prev
      );

      // A seat I had selected was just taken by someone else
      if (status !== "available" && !holdingRef.current) {
        const lost = labels.filter((l) => l in selectedRef.current);
        if (lost.length) {
          setSelected((prev) => {
            const next = { ...prev };
            lost.forEach((l) => delete next[l]);
            return next;
          });
          setNotice({
            type: "error",
            text: `Seat ${lost.join(", ")} was just taken by someone else.`,
          });
        }
      }

      // Refresh counts, but not more than about once a second
      clearTimeout(summaryTimer.current);
      summaryTimer.current = setTimeout(loadSummary, 1000);
    },
    [loadSummary]
  );

  const handleResync = useCallback(() => {
    loadSummary();
    if (sectionRef.current) loadSeats(sectionRef.current);
  }, [loadSummary, loadSeats]);

  useSocket(SHOW_ID, handleSeatsUpdate, handleResync);

  const toggleSeat = useCallback((label, price) => {
    if (label in selectedRef.current) {
      setSelected((prev) => {
        const next = { ...prev };
        delete next[label];
        return next;
      });
      return;
    }
    if (Object.keys(selectedRef.current).length >= MAX_SEATS) {
      setNotice({ type: "info", text: `You can select at most ${MAX_SEATS} seats.` });
      return;
    }
    setNotice(null);
    setSelected((prev) => ({ ...prev, [label]: price }));
  }, []);

  const refreshAll = useCallback(() => {
    loadSummary();
    if (sectionRef.current) loadSeats(sectionRef.current);
  }, [loadSummary, loadSeats]);

  async function handleHold() {
    const labels = Object.keys(selected);
    if (!labels.length || busy) return;
    setBusy(true);
    holdingRef.current = true;
    setNotice(null);
    try {
      const { data } = await api.post(
        "/bookings/hold",
        { showId: SHOW_ID, seats: labels },
        { headers: { "Idempotency-Key": newIdempotencyKey() } }
      );
      setBooking(data.booking);
      setSelected({});
    } catch (err) {
      if (err.response?.status === 409) {
        const taken = err.response.data?.details?.unavailable || [];
        setSelected((prev) => {
          const next = { ...prev };
          taken.forEach((l) => delete next[l]);
          return next;
        });
        setNotice({
          type: "error",
          text: `Seat ${taken.join(", ") || "some seats"} just got taken. Please pick other seats.`,
        });
        refreshAll();
      } else {
        setNotice({ type: "error", text: errorMessage(err) });
      }
    } finally {
      holdingRef.current = false;
      setBusy(false);
    }
  }

  async function handlePay() {
    if (!booking || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { data } = await api.post(`/bookings/${booking._id}/pay`, {
        forceFail: simulateFail,
      });
      setReceipt(data.booking);
      setBooking(null);
      setSimulateFail(false);
    } catch (err) {
      // 402 payment failed, 410 hold expired, 409 hold lost: the booking is over
      setBooking(null);
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
      refreshAll();
    }
  }

  async function handleCancel() {
    if (!booking || busy) return;
    setBusy(true);
    try {
      await api.post(`/bookings/${booking._id}/cancel`);
      setNotice({ type: "info", text: "Hold cancelled. Seats are back on sale." });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setBooking(null);
      setBusy(false);
      refreshAll();
    }
  }

  const handleExpire = useCallback(() => {
    setBooking(null);
    setNotice({ type: "error", text: "Hold expired. Your seats were released." });
    refreshAll();
  }, [refreshAll]);

  const mine = useMemo(() => new Set(booking?.seats || []), [booking]);
  const current = summary[section];

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1>🎤 Concert Seat Booking</h1>
          <span className="muted">Show: {SHOW_ID}</span>
        </div>
        <div className="user">
          <span>
            Signed in as <strong>{user.name}</strong>
          </span>
          <button className="btn small ghost" onClick={onLogout}>
            Log out
          </button>
        </div>
      </header>

      <main className="layout">
        <section className="left">
          <p className="muted picker-help">
            Pick a section. Rows A to J run from closest to the stage to furthest. Green = many seats
            free, red = almost full, grey = sold out.
          </p>
          <SectionPicker summary={summary} section={section} onSelect={setSection} />

          <div className="legend">
            <span><i className="seat available" /> Available</span>
            <span><i className="seat selected" /> Selected</span>
            <span><i className="seat mine" /> Held by you</span>
            <span><i className="seat held" /> Held by others</span>
            <span><i className="seat sold" /> Sold</span>
          </div>

          {section && (
            <h2 className="map-title">
              Section {section}
              <span className="muted">
                {" "}
                · {current ? `${current.available} of ${current.total} free` : ""}
                {seats[0] ? ` · ${formatINR(seats[0].price)} per seat` : ""}
              </span>
            </h2>
          )}

          {loading && seats.length === 0 ? (
            <p className="muted">Loading seats...</p>
          ) : (
            <SeatMap seats={seats} selected={selected} mine={mine} onToggle={toggleSeat} />
          )}
        </section>

        <CheckoutPanel
          selected={selected}
          booking={booking}
          busy={busy}
          notice={notice}
          simulateFail={simulateFail}
          onSimulateFailChange={setSimulateFail}
          onHold={handleHold}
          onPay={handlePay}
          onCancel={handleCancel}
          onClear={() => setSelected({})}
          onExpire={handleExpire}
        />
      </main>

      {receipt && (
        <div className="overlay">
          <div className="receipt">
            <div className="tick">✓</div>
            <h2>Booking confirmed</h2>
            <dl>
              <dt>Booking id</dt>
              <dd>{receipt._id}</dd>
              <dt>Seats</dt>
              <dd>{receipt.seats.join(", ")}</dd>
              <dt>Amount</dt>
              <dd>{formatINR(receipt.amount)}</dd>
              <dt>Payment ref</dt>
              <dd>{receipt.paymentRef}</dd>
            </dl>
            <button className="btn primary" onClick={() => setReceipt(null)}>
              Book more seats
            </button>
          </div>
        </div>
      )}
    </div>
  );
}