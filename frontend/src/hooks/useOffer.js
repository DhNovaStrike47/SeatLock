import { useCallback, useEffect, useState } from "react";
import api from "../api/client";

const NONE = { eligible: false, percent: 0, maxDiscount: 0 };

// Same rule as the server (the server decides the real amount)
export function discountFor(subtotal, offer) {
  if (!offer?.eligible || !offer.percent || subtotal <= 1) return 0;
  let discount = Math.round((subtotal * offer.percent) / 100);
  if (offer.maxDiscount > 0) discount = Math.min(discount, offer.maxDiscount);
  return Math.min(discount, subtotal - 1);
}

// Is the logged-in user still entitled to the first-booking discount?
export default function useOffer(user) {
  const [offer, setOffer] = useState(NONE);
  const userId = user?.id;

  const refresh = useCallback(() => {
    if (!userId) {
      setOffer(NONE);
      return Promise.resolve();
    }
    return api
      .get("/bookings/offer")
      .then(({ data }) => setOffer(data))
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return [offer, refresh];
}