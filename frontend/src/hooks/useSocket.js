import { useEffect, useRef, useCallback } from "react";
import { io } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";

export function useSocket(roomId, role, handlers = {}) {
  const socketRef = useRef(null);
  const handlersRef = useRef(handlers);

  // Keep handlers ref updated without re-connecting
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!roomId) return;

    const socket = io(BACKEND_URL, {
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join-room", { roomId, role });
      handlersRef.current.onConnect?.();
    });

    socket.on("disconnect", () => handlersRef.current.onDisconnect?.());
    socket.on("room-info", (data) => handlersRef.current.onRoomInfo?.(data));
    socket.on("load-strokes", (data) => handlersRef.current.onLoadStrokes?.(data));
    socket.on("stroke-start", (data) => handlersRef.current.onStrokeStart?.(data));
    socket.on("stroke-point", (data) => handlersRef.current.onStrokePoint?.(data));
    socket.on("stroke-end", (data) => handlersRef.current.onStrokeEnd?.(data));
    socket.on("clear-board", () => handlersRef.current.onClearBoard?.());
    socket.on("undo-stroke", (data) => handlersRef.current.onUndoStroke?.(data));
    socket.on("cursor-move", (data) => handlersRef.current.onCursorMove?.(data));
    socket.on("teacher-disconnected", () => handlersRef.current.onTeacherDisconnected?.());

    return () => socket.disconnect();
  }, [roomId, role]);

  const emit = useCallback((event, data) => {
    socketRef.current?.emit(event, data);
  }, []);

  return { emit };
}
