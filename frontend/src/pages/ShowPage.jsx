import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api, {
  errorMessage,
  newIdempotencyKey,
  formatINR,
  formatDateTime,
  naturalCompare,
  loadRazorpay,
  bookingStateOf,
} from "../api/client";
import useSocket from "../hooks/useSocket";
import useNow from "../hooks/useNow";
import useOffer from "../hooks/useOffer";
import SeatMap from "../components/SeatMap.jsx";
import SeatMapSkeleton from "../components/SeatMapSkeleton.jsx";
import SectionPicker from "../components/SectionPicker.jsx";
import CheckoutPanel from "../components/CheckoutPanel.jsx";
import OtpDialog from "../components/OtpDialog.jsx";
import OfferBanner from "../components/OfferBanner.jsx";
import ShowBanner from "../components/ShowBanner.jsx";
import TicketCard from "../components/TicketCard.jsx";
import PrintTickets from "../components/PrintTickets.jsx";
import Splash from "../components/Splash.jsx";
import Toast from "../components/Toast.jsx";
import Confetti from "../components/Confetti.jsx";
import { downloadReceipt } from "../utils/receiptPdf.js";

// The receipt screen needs a seat list. If the server sent none, rebuild it from the seat labels.
function withItems(b) {
  if (!b) return b;
  if (Array.isArray(b.items) && b.items.length) return b;
  const seats = Array.isArray(b.seats) ? b.seats : [];
  const each = seats.length ? Math.round((b.subtotal ?? b.amount) / seats.length) : 0;
  return {
    ...b,
    items: seats.map((label) => {
      const [section, row, number] = label.split("-");
      return { label, section, row: Number(row), number: Number(number), price: each, attendee: "" };
    }),
  };
}

// n free seats next to each other in the clicked seat's row (the clicked seat is included)
function findBlock(seats, label, n) {
  const clicked = seats.find((s) => s.label === label);
  if (!clicked) return null;
  const row = seats.filter((s) => s.row === clicked.row).sort((a, b) => a.number - b.number);
  const idx = row.findIndex((s) => s.label === label);
  for (let start = idx; start > idx - n && start >= 0; start--) {
    const win = row.slice(start, start + n);
    if (win.length === n && win.every((s) => s.status === "available")) return win;
  }
  return null;
}

export default function ShowPage({ showId, user, onRequireLogin }) {
  const userId = user?.id;

  const [show, setShow] = useState(null);
  const [showError, setShowError] = useState("");
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState({ paymentProvider: "mock" });
  const [summary, setSummary] = useState({});
  const [section, setSection] = useState(null);
  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState({}); // { label: price }
  const [attendees, setAttendees] = useState({}); // { label: name }
  const [groupSize, setGroupSize] = useState(1);
  const [together, setTogether] = useState(false); // false = pick any seats, true = pick side by side
  const [booking, setBooking] = useState(null);
  const [notice, setNotice] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [simulateFail, setSimulateFail] = useState(false);
  const [offer, refreshOffer] = useOffer(user); // first-booking discount
  const [otpOpen, setOtpOpen] = useState(false); // the "enter your emailed code" dialog

  // Tick every second near the opening time or the deadline, otherwise every 10 seconds.
  // This makes "Booking closed" and the Hold button switch at the exact moment.
  const nearEdge =
    show &&
    (Math.abs(new Date(show.bookingDeadline) - Date.now()) < 120000 ||
      Math.abs(new Date(show.bookingOpensAt) - Date.now()) < 120000);
  const now = useNow(nearEdge ? 1000 : 10000);

  const sectionRef = useRef(null);
  const selectedRef = useRef({});
  const seatsRef = useRef([]);
  const groupRef = useRef(1);
  const togetherRef = useRef(false);
  const maxSeatsRef = useRef(6);
  const userRef = useRef(user);
  const loginRef = useRef(onRequireLogin);
  const holdingRef = useRef(false);
  const summaryTimer = useRef(null);
  const verifiedRef = useRef(null); // the booking whose payment code was already confirmed

  const maxSeats = show?.maxSeatsPerBooking ?? 6;
  const effectiveGroup = Math.min(groupSize, maxSeats);

  useEffect(() => {
    sectionRef.current = section;
    selectedRef.current = selected;
    seatsRef.current = seats;
    groupRef.current = effectiveGroup;
    togetherRef.current = together;
    maxSeatsRef.current = maxSeats;
    userRef.current = user;
    loginRef.current = onRequireLogin;
  });

  const closeNotice = useCallback(() => setNotice(null), []);

  // ----- the concert and the payment settings (public, no login needed) -----
  useEffect(() => {
    api
      .get(`/shows/${showId}`)
      .then(({ data }) => setShow(data.show))
      .catch((err) => {
        setShowError(errorMessage(err));
        setReady(true);
      });
    api.get("/config").then(({ data }) => setConfig(data)).catch(() => {});
  }, [showId]);

  // ----- a hold that is still active (a page refresh or a login must not lose it) -----
  useEffect(() => {
    if (!userId) {
      setBooking(null);
      setSelected((s) => (Object.keys(s).length ? {} : s));
      return;
    }
    api
      .get("/bookings/mine")
      .then(({ data }) => {
        const active = data.bookings.find((b) => b.showId === showId && b.status === "pending");
        if (active) setBooking(active);
      })
      .catch(() => {});
  }, [showId, userId]);

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await api.get("/seats/summary", { params: { showId } });
      setSummary(data.sections);
      setSection((cur) => cur ?? Object.keys(data.sections).sort(naturalCompare)[0] ?? null);
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err) });
    } finally {
      setReady(true);
    }
  }, [showId]);

  const loadSeats = useCallback(
    async (sec) => {
      if (!sec) return;
      setLoading(true);
      try {
        const { data } = await api.get("/seats", { params: { showId, section: sec } });
        if (sectionRef.current === sec) setSeats(data.seats);
      } catch (err) {
        setNotice({ type: "error", text: errorMessage(err) });
      } finally {
        setLoading(false);
      }
    },
    [showId]
  );

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!section) return;
    setSeats([]);
    loadSeats(section);
  }, [section, loadSeats]);

  const handleSeatsUpdate = useCallback(
    ({ showId: sid, labels, status }) => {
      if (sid !== showId) return;
      const changed = new Set(labels);

      setSeats((prev) =>
        prev.some((s) => changed.has(s.label))
          ? prev.map((s) => (changed.has(s.label) && s.status !== status ? { ...s, status } : s))
          : prev
      );

      // A seat I had selected (in any section) was just taken by someone else
      if (status !== "available" && !holdingRef.current) {
        const lost = labels.filter((l) => l in selectedRef.current);
        if (lost.length) {
          setSelected((prev) => {
            const next = { ...prev };
            lost.forEach((l) => delete next[l]);
            return next;
          });
          setNotice({ type: "error", text: `Seat ${lost.join(", ")} was just taken by someone else.` });
        }
      }

      clearTimeout(summaryTimer.current);
      summaryTimer.current = setTimeout(loadSummary, 1000);
    },
    [showId, loadSummary]
  );

  const refreshAll = useCallback(() => {
    loadSummary();
    refreshOffer(); // the offer is used up after a payment and comes back after a cancel or expiry
    if (sectionRef.current) loadSeats(sectionRef.current);
  }, [loadSummary, loadSeats, refreshOffer]);

  const connected = useSocket(showId, handleSeatsUpdate, refreshAll);

  // ----- choosing seats: any seats anywhere, or (optionally) a block side by side -----
  const toggleSeat = useCallback((label, price) => {
    // Guests can look around, but picking a seat needs an account
    if (!userRef.current) {
      loginRef.current?.("Log in or create an account to pick your seats");
      return;
    }

    const current = selectedRef.current;
    const blockMode = togetherRef.current && groupRef.current > 1;

    // Clicking a selected seat removes it (in "together" mode, the whole block)
    if (label in current) {
      if (blockMode) {
        setSelected({});
      } else {
        setSelected((prev) => {
          const next = { ...prev };
          delete next[label];
          return next;
        });
      }
      return;
    }

    // "Seats together": one click picks a block of neighbouring seats
    if (blockMode) {
      const n = groupRef.current;
      const block = findBlock(seatsRef.current, label, n);
      if (!block) {
        setNotice({ type: "info", text: `Could not find ${n} free seats together there. Try another spot.` });
        return;
      }
      setNotice(null);
      setSelected(Object.fromEntries(block.map((s) => [s.label, s.price])));
      return;
    }

    // Default: any seat, anywhere (including other sections)
    if (Object.keys(current).length >= maxSeatsRef.current) {
      setNotice({ type: "info", text: `You can select at most ${maxSeatsRef.current} seats.` });
      return;
    }
    setNotice(null);
    setSelected((prev) => ({ ...prev, [label]: price }));
  }, []);

  function changeGroupSize(n) {
    setGroupSize(n);
    setSelected({}); // start again so the selection matches the new group size
  }

  function changeTogether(on) {
    setTogether(on);
    if (on && groupSize < 2) setGroupSize(Math.min(2, maxSeats));
    setSelected({});
  }

  const state = show ? bookingStateOf(show, now) : "open";
  const closedReason =
    state === "closed"
      ? "Booking for this concert has closed."
      : state === "upcoming"
      ? `Booking opens on ${formatDateTime(show.bookingOpensAt)}.`
      : state === "cancelled"
      ? "This concert was cancelled."
      : "";

  async function handleHold() {
    const labels = Object.keys(selected);
    if (!labels.length || busy || closedReason) return;
    setBusy(true);
    holdingRef.current = true;
    setNotice(null);

    const names = {};
    labels.forEach((l, i) => {
      names[l] = (attendees[l] || "").trim() || (i === 0 ? user?.name || "Guest 1" : `Guest ${i + 1}`);
    });

    try {
      const { data } = await api.post(
        "/bookings/hold",
        { showId, seats: labels, attendees: names },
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

  // ----- payment: demo gateway -----
  async function payWithMock() {
    setBusy(true);
    setNotice(null);
    try {
      const { data } = await api.post(`/bookings/${booking._id}/pay`, { forceFail: simulateFail });
      setReceipt(withItems(data.booking));
      setBooking(null);
      setSimulateFail(false);
    } catch (err) {
      if (err.response?.data?.details?.otpRequired) {
        verifiedRef.current = null;
        setOtpOpen(true); // the server wants the emailed code first
      } else {
        setBooking(null);
        setNotice({ type: "error", text: errorMessage(err) });
      }
    } finally {
      setBusy(false);
      refreshAll();
    }
  }

  // ----- payment: Razorpay -----
  async function confirmPayment(bookingId, resp) {
    setBusy(true);
    try {
      const { data } = await api.post(`/bookings/${bookingId}/verify`, {
        razorpay_payment_id: resp.razorpay_payment_id,
        razorpay_order_id: resp.razorpay_order_id,
        razorpay_signature: resp.razorpay_signature,
      });
      setReceipt(withItems(data.booking));
      setBooking(null);
    } catch (err) {
      setBooking(null);
      setNotice({
        type: "error",
        text: err.response
          ? errorMessage(err)
          : "We could not confirm your payment yet. If money was deducted, it will be confirmed or refunded automatically.",
      });
    } finally {
      setBusy(false);
      refreshAll();
    }
  }

  async function payWithRazorpay() {
    setBusy(true);
    setNotice(null);
    let modalOpen = false;
    try {
      if (!(await loadRazorpay())) {
        throw new Error("Could not load the payment window. Check your internet connection.");
      }
      const { data: order } = await api.post(`/bookings/${booking._id}/order`);
      setBooking(order.booking);

      const secondsLeft = Math.floor((new Date(order.booking.expiresAt) - Date.now()) / 1000) - 3;
      let finished = false;

      const rz = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "SeatLock",
        description: `${order.booking.seats.length} seat(s) · ${show?.title || "Concert"}`,
        prefill: { name: user?.name, email: user?.email },
        theme: { color: show?.accent || "#3b82f6" },
        timeout: Math.max(secondsLeft, 30),
        handler: (resp) => {
          finished = true;
          confirmPayment(order.booking._id, resp);
        },
        modal: {
          ondismiss: () => {
            if (finished) return;
            setBusy(false);
            setNotice({ type: "info", text: "Payment window closed. Your seats stay held until the timer ends." });
          },
        },
      });
      rz.on("payment.failed", (resp) =>
        setNotice({ type: "error", text: resp.error?.description || "Payment failed. You can try again." })
      );
      modalOpen = true;
      rz.open();
    } catch (err) {
      if (err.response?.data?.details?.otpRequired) {
        verifiedRef.current = null;
        setOtpOpen(true); // the server wants the emailed code first
      } else {
        setNotice({ type: "error", text: errorMessage(err) });
        if ([403, 409, 410].includes(err.response?.status)) {
          setBooking(null);
          refreshAll();
        }
      }
    } finally {
      if (!modalOpen) setBusy(false);
    }
  }

  function startPayment() {
    return config.paymentProvider === "razorpay" ? payWithRazorpay() : payWithMock();
  }

  // The Pay button: the emailed code comes first, then the payment starts by itself
  function handlePay() {
    if (!booking || busy) return;
    if (verifiedRef.current === booking._id) return startPayment(); // already confirmed for this booking
    setOtpOpen(true);
  }

  function handleOtpVerified() {
    verifiedRef.current = booking?._id ?? null;
    setOtpOpen(false);
    startPayment();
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
      setOtpOpen(false);
      setBooking(null);
      setBusy(false);
      refreshAll();
    }
  }

  const handleExpire = useCallback(() => {
    setOtpOpen(false);
    setBooking(null);
    setNotice({ type: "error", text: "Hold expired. Your seats were released." });
    refreshAll();
  }, [refreshAll]);

  const mine = useMemo(() => new Set(booking?.seats || []), [booking]);
  const current = summary[section];

  if (showError) {
    return (
      <div className="empty-page">
        <div className="empty-icon">🔎</div>
        <p>{showError}</p>
        <a className="btn primary link-btn-block" href="#/">
          Back to concerts
        </a>
      </div>
    );
  }
  if (!ready || !show) return <Splash inline text="Loading venue..." />;

  return (
    <>
      <Toast notice={notice} onClose={closeNotice} />

      <ShowBanner show={show} />
      <p className="muted live-line">
        <span className={`live ${connected ? "on" : ""}`}>● {connected ? "Live seat updates" : "Reconnecting..."}</span>
      </p>

      {!booking && <OfferBanner offer={offer} />}

      <main className="layout">
        <section className="left">
          <p className="muted picker-help">
            Pick a section. Tier A is closest to the stage. Green = many seats free, red = almost full, grey = sold
            out. You can pick seats from different sections. Your choices are kept when you switch.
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
            <SeatMapSkeleton />
          ) : (
            <SeatMap seats={seats} selected={selected} mine={mine} onToggle={toggleSeat} />
          )}
        </section>

        <CheckoutPanel
          user={user}
          offer={offer}
          selected={selected}
          attendees={attendees}
          onAttendeeChange={(label, name) => setAttendees((prev) => ({ ...prev, [label]: name }))}
          booking={booking}
          busy={busy}
          provider={config.paymentProvider}
          simulateFail={simulateFail}
          onSimulateFailChange={setSimulateFail}
          maxSeats={maxSeats}
          together={together}
          onTogetherChange={changeTogether}
          groupSize={Math.max(2, effectiveGroup)}
          onGroupSizeChange={changeGroupSize}
          closedReason={closedReason}
          onRequireLogin={(mode) => onRequireLogin?.("Log in or create an account to book seats", mode)}
          onHold={handleHold}
          onPay={handlePay}
          onCancel={handleCancel}
          onClear={() => setSelected({})}
          onExpire={handleExpire}
        />
      </main>

      {otpOpen && booking && (
        <OtpDialog
          bookingId={booking._id}
          amountText={formatINR(booking.amount)}
          onVerified={handleOtpVerified}
          onClose={() => setOtpOpen(false)}
        />
      )}

      {receipt && (
        <div className="overlay">
          <Confetti />
          <div className="receipt wide">
            <svg className="check-svg" viewBox="0 0 52 52" aria-hidden="true">
              <circle className="check-circle" cx="26" cy="26" r="24" fill="none" />
              <path className="check-tick" fill="none" d="M14 27l8 8 16-17" />
            </svg>
            <h2>Booking confirmed!</h2>
            <p className="muted">
              {receipt.items.length} ticket{receipt.items.length > 1 ? "s" : ""} · {formatINR(receipt.amount)} paid
            </p>
            {receipt.discount > 0 && (
              <p className="saved-line">🎉 You saved {formatINR(receipt.discount)} with your first-booking offer</p>
            )}

            <div className="tickets-scroll">
              {receipt.items.map((item, i) => (
                <TicketCard key={item.label} show={show} item={item} booking={receipt} buyer={user?.name || ""} index={i} />
              ))}
            </div>

            <div className="receipt-actions">
              <button className="btn primary" onClick={() => downloadReceipt({ booking: receipt, show, user })}>
                ⬇ Download receipt (PDF)
              </button>
              <button className="btn ghost" onClick={() => setPrinting(true)}>
                🖨 Print / save tickets
              </button>
              <button className="btn ghost" onClick={() => setReceipt(null)}>
                Done
              </button>
              <a className="link-small" href="#/bookings">View all my bookings</a>
            </div>
          </div>
        </div>
      )}

      {printing && receipt && (
        <PrintTickets booking={receipt} show={show} buyer={user?.name || ""} onDone={() => setPrinting(false)} />
      )}
    </>
  );
}