const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const ALLOWED_ORIGIN = process.env.FRONTEND_URL || "*";

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGIN,
    methods: ["GET", "POST"],
  },
});

// In-memory room state: { strokes: [], teacherId, studentCount }
const rooms = {};

function getOrCreateRoom(roomId) {
  if (!rooms[roomId]) {
    rooms[roomId] = {
      strokes: [],
      teacherId: null,
      currentStroke: null,
      studentCount: 0,
    };
  }
  return rooms[roomId];
}

io.on("connection", (socket) => {
  console.log(`[+] Connected: ${socket.id}`);

  // ─── Join Room ───────────────────────────────────────────────────────────
  socket.on("join-room", ({ roomId, role }) => {
    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.role = role;

    const room = getOrCreateRoom(roomId);

    if (role === "teacher") {
      room.teacherId = socket.id;
      console.log(`[T] Teacher joined room: ${roomId}`);
    } else {
      room.studentCount++;
      console.log(`[S] Student joined room: ${roomId}`);

      // Send all existing strokes so late-joining students catch up
      if (room.strokes.length > 0) {
        socket.emit("load-strokes", room.strokes);
      }
    }

    // Broadcast updated student count to everyone in the room
    io.to(roomId).emit("room-info", {
      studentCount: room.studentCount,
      hasTeacher: !!room.teacherId,
    });
  });

  // ─── Stroke Events ────────────────────────────────────────────────────────
  socket.on("stroke-start", ({ x, y, color, width, strokeId }) => {
    const { roomId } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (!room) return;

    // Use the strokeId sent by the teacher so IDs stay in sync everywhere
    const id = strokeId || uuidv4();
    const stroke = {
      id,
      color,
      width,
      points: [{ x, y }],
    };

    room.currentStroke = stroke;
    room.strokes.push(stroke);

    socket.to(roomId).emit("stroke-start", { strokeId: id, x, y, color, width });
  });

  socket.on("stroke-point", ({ x, y }) => {
    const { roomId } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (!room || !room.currentStroke) return;

    room.currentStroke.points.push({ x, y });

    socket.to(roomId).emit("stroke-point", { strokeId: room.currentStroke.id, x, y });
  });

  socket.on("stroke-end", () => {
    const { roomId } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (!room || !room.currentStroke) return;

    const strokeId = room.currentStroke.id;
    room.currentStroke = null;

    socket.to(roomId).emit("stroke-end", { strokeId });
  });

  // ─── Board Controls ───────────────────────────────────────────────────────
  socket.on("clear-board", () => {
    const { roomId } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (room) {
      room.strokes = [];
      room.currentStroke = null;
    }

    io.to(roomId).emit("clear-board");
    console.log(`[!] Board cleared in room: ${roomId}`);
  });

  socket.on("undo-stroke", () => {
    const { roomId } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (!room || room.strokes.length === 0) return;

    const removed = room.strokes.pop();
    room.currentStroke = null;

    io.to(roomId).emit("undo-stroke", { strokeId: removed.id });
  });

  // ─── Pointer Indicator (live cursor position) ────────────────────────────
  socket.on("cursor-move", ({ x, y }) => {
    const { roomId } = socket.data;
    if (!roomId) return;
    socket.to(roomId).emit("cursor-move", { x, y });
  });

  // ─── Disconnect ───────────────────────────────────────────────────────────
  socket.on("disconnect", () => {
    const { roomId, role } = socket.data;
    if (!roomId) return;

    const room = rooms[roomId];
    if (!room) return;

    if (role === "teacher") {
      room.teacherId = null;
      io.to(roomId).emit("teacher-disconnected");
      console.log(`[-] Teacher left room: ${roomId}`);
    } else {
      room.studentCount = Math.max(0, room.studentCount - 1);
      io.to(roomId).emit("room-info", {
        studentCount: room.studentCount,
        hasTeacher: !!room.teacherId,
      });
      console.log(`[-] Student left room: ${roomId}`);
    }
  });
});

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    rooms: Object.keys(rooms).length,
    uptime: process.uptime(),
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`\n🖊️  AirWhiteboard backend running on port ${PORT}\n`);
});
