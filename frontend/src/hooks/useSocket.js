import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../api/client";

export default function useSocket(showId, onSeatsUpdate, onResync) {
  const [connected, setConnected] = useState(false);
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
      setConnected(true);
      socket.emit("join:show", showId);
      if (connectedBefore) resyncRef.current?.(); // we may have missed updates
      connectedBefore = true;
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("seats:update", (payload) => updateRef.current?.(payload));

    return () => {
      socket.emit("leave:show", showId);
      socket.disconnect();
    };
  }, [showId]);

  return connected;
}