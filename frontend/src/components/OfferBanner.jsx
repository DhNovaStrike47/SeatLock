import { formatINR } from "../api/client";

export default function OfferBanner({ offer }) {
  if (!offer?.eligible || !offer.percent) return null;
  return (
    <div className="offer" role="note">
      <span className="offer-gift" aria-hidden="true">🎁</span>
      <div>
        <strong>{offer.percent}% off your first booking</strong>
        <small>
          Applied automatically at checkout{offer.maxDiscount > 0 ? `, up to ${formatINR(offer.maxDiscount)}` : ""}.
        </small>
      </div>
      <span className="offer-tag">NEW</span>
    </div>
  );
}