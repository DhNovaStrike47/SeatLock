import { useCallback, useEffect, useRef, useState } from "react";
import api, { errorMessage } from "../api/client";

const LOGIN_MESSAGE = "Log in or create an account to save your favourite concerts";

// Saved concerts of the logged-in user.
// - toggle(showId): the heart button (save or unsave)
// - save(showId): double-tap (only ever saves, like Instagram)
// Both resolve true when the concert is now in the wanted state, false when the request was
// ignored (guest, request already running) or refused by the server.
// A guest gets the login pop-up. onError(message) is called when the server refuses.
export default function useFavorites(user, onRequireLogin, onError) {
  const [ids, setIds] = useState([]);
  const idsRef = useRef(ids); // always the latest list, so a click never uses stale state
  const errorRef = useRef(onError);
  const pending = useRef(new Set()); // showIds with a request in flight (blocks double requests)
  const userId = user?.id;

  useEffect(() => {
    idsRef.current = ids;
    errorRef.current = onError;
  });

  useEffect(() => {
    if (!userId) {
      setIds([]);
      return;
    }
    api
      .get("/favorites")
      .then(({ data }) => setIds(Array.isArray(data?.ids) ? data.ids : []))
      .catch((err) => errorRef.current?.(errorMessage(err)));
  }, [userId]);

  const apply = useCallback(
    async (showId, wantSaved) => {
      if (!userId) {
        onRequireLogin?.(LOGIN_MESSAGE);
        return false;
      }
      if (pending.current.has(showId)) return false;
      if (idsRef.current.includes(showId) === wantSaved) return true; // already in that state

      pending.current.add(showId);
      const add = (list) => (list.includes(showId) ? list : [...list, showId]);
      const remove = (list) => list.filter((i) => i !== showId);

      setIds((prev) => (wantSaved ? add(prev) : remove(prev))); // instant: the heart turns on at once
      try {
        if (wantSaved) await api.put(`/favorites/${showId}`);
        else await api.delete(`/favorites/${showId}`);
        // success: keep what the person sees (the list is re-read from the server on the next page load)
        return true;
      } catch (err) {
        console.error("[favourites] request failed:", err?.response?.status, err?.response?.data || err.message);
        setIds((prev) => (wantSaved ? remove(prev) : add(prev))); // undo
        errorRef.current?.(errorMessage(err));
        return false;
      } finally {
        pending.current.delete(showId);
      }
    },
    [userId, onRequireLogin]
  );

  const toggle = useCallback((showId) => apply(showId, !idsRef.current.includes(showId)), [apply]);
  const save = useCallback((showId) => apply(showId, true), [apply]);

  return { ids, has: (showId) => ids.includes(showId), toggle, save };
}