import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../api/client";

/**
 * Joins the show room and calls onSeatsUpdate({ showId, labels, status }).
 * onResync runs after a RE-connect, because updates may have been missed meanwhile.
 */
export default function useSocket(showId, onSeatsUpdate, onResync) {
  const updateRef = useRef(onSeatsUpdate);
  const resyncRef = useRef(onResync);

  useEffect(() => {
    updateRef.current = onSeatsUpdate;
    resyncRef.current = onResync;
  });

  useEffect(() => {
    const socket = io(SOCKET_URL);
    let connectedBefore = false;

    socket.on("connect", () => {
      socket.emit("join:show", showId);
      if (connectedBefore) resyncRef.current?.();
      connectedBefore = true;
    });
    socket.on("seats:update", (payload) => updateRef.current?.(payload));

    return () => {
      socket.emit("leave:show", showId);
      socket.disconnect();
    };
  }, [showId]);
}