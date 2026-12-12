import { Server } from "socket.io";

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: "*" } });

  io.on("connection", (socket) => {
    socket.on("join:show", (showId) => socket.join(`show:${showId}`));
    socket.on("leave:show", (showId) => socket.leave(`show:${showId}`));
  });

  return io;
}

// status: "held" | "available" | "sold"
export function broadcastSeats(showId, labels, status) {
  if (!io || !labels.length) return;
  io.to(`show:${showId}`).emit("seats:update", { showId, labels, status });
}