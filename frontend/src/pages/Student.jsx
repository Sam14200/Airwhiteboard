import { useRef, useEffect, useState, useCallback } from "react";
import { useWhiteboard } from "../hooks/useWhiteboard.js";
import { useSocket } from "../hooks/useSocket.js";
import styles from "./Student.module.css";

export default function Student({ room, navigate }) {
  const canvasRef  = useRef(null);
  const wrapRef    = useRef(null);

  const [connected, setConnected]         = useState(false);
  const [teacherOnline, setTeacherOnline] = useState(false);
  const [studentCount, setStudentCount]   = useState(0);
  const [remoteCursor, setRemoteCursor]   = useState(null);
  const [toastMsg, setToastMsg]           = useState("");
  const [toastShow, setToastShow]         = useState(false);
  const toastTimer = useRef(null);

  const toast = useCallback((text) => {
    setToastMsg(text);
    setToastShow(true);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastShow(false), 2200);
  }, []);

  // ─── Whiteboard (defined BEFORE resize effect that uses it) ──────────────
  const wb = useWhiteboard(canvasRef);

  // ─── Resize canvas to fill container ──────────────────────────────────────
  useEffect(() => {
    const resize = () => {
      const wrap = wrapRef.current;
      const canvas = canvasRef.current;
      if (!wrap || !canvas) return;
      canvas.width  = wrap.clientWidth;
      canvas.height = wrap.clientHeight;
      wb.redraw();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [connected, wb]);

  // ─── Socket handlers ──────────────────────────────────────────────────────
  const { emit } = useSocket(room, "student", {
    onConnect: () => {
      setConnected(true);
      toast("Connected to session");
    },
    onDisconnect: () => {
      setConnected(false);
    },
    onRoomInfo: ({ studentCount: sc, hasTeacher }) => {
      setStudentCount(sc);
      setTeacherOnline(hasTeacher);
    },
    onLoadStrokes: (strokes) => {
      wb.loadStrokes(strokes);
      toast(`Loaded ${strokes.length} stroke${strokes.length !== 1 ? "s" : ""} from session`);
    },
    onStrokeStart: (data) => wb.remoteStrokeStart(data),
    onStrokePoint: (data) => wb.remoteStrokePoint(data),
    onStrokeEnd:   (data) => wb.remoteStrokeEnd(data),
    onClearBoard: () => {
      wb.clear();
      toast("Board cleared by teacher");
    },
    onUndoStroke: (data) => wb.undo(data),
    onCursorMove: ({ x, y }) => setRemoteCursor({ x, y }),
    onTeacherDisconnected: () => {
      setTeacherOnline(false);
      toast("Teacher disconnected");
    },
  });

  const cursorPx = remoteCursor && canvasRef.current
    ? { x: remoteCursor.x * canvasRef.current.width, y: remoteCursor.y * canvasRef.current.height }
    : null;

  return (
    <div className={styles.layout}>
      {/* ── Top bar ───────────────────────────────────────────────────────── */}
      <header className={styles.topbar}>
        <button className={styles.backBtn} onClick={() => navigate("home")}>← Leave</button>

        <div className={styles.topCenter}>
          <span className={`status-dot ${connected ? (teacherOnline ? "live" : "idle") : "offline"}`} />
          <span className={styles.status}>
            {!connected ? "Connecting…" : teacherOnline ? "Teacher is live" : "Waiting for teacher"}
          </span>
        </div>

        <div className={styles.topRight}>
          <span className={styles.studentCount}>👁 {studentCount} watching</span>
          <span className="room-badge mono">{room}</span>
          <button
            className="btn-icon"
            title="Save as PNG"
            onClick={() => wb.saveImage(`notes-${room}.png`)}
          >💾</button>
        </div>
      </header>

      {/* ── Canvas ────────────────────────────────────────────────────────── */}
      <main className={styles.main} ref={wrapRef}>
        <canvas ref={canvasRef} className={styles.canvas} />

        {cursorPx && (
          <div className={styles.teacherCursor} style={{ left: cursorPx.x, top: cursorPx.y }}>
            <div className={styles.teacherCursorDot} />
            <span className={styles.teacherCursorLabel}>Teacher</span>
          </div>
        )}

        {!teacherOnline && connected && (
          <div className={styles.waitOverlay}>
            <div className={styles.waitCard}>
              <div className={styles.waitSpinner} />
              <h3>Waiting for teacher to start</h3>
              <p className="mono" style={{ color: "var(--accent2)", fontSize: 18, letterSpacing: "0.12em" }}>
                {room}
              </p>
              <p style={{ color: "var(--ink-muted)", fontSize: 13 }}>
                Share this room code with your teacher
              </p>
            </div>
          </div>
        )}

        {!connected && (
          <div className={styles.waitOverlay}>
            <div className={styles.waitCard}>
              <div className={styles.waitSpinner} />
              <p style={{ color: "var(--ink-muted)" }}>Connecting…</p>
            </div>
          </div>
        )}
      </main>

      {/* ── Footer / mobile nav ──────────────────────────────────────────── */}
      <footer className={styles.footer}>
        <button className={styles.mobileNavBtn} onClick={() => navigate("home")}>← Leave Room</button>
        <span>Room: <span className="mono" style={{ color: "var(--accent2)" }}>{room}</span></span>
        <button className={styles.mobileNavBtn} onClick={() => wb.saveImage(`notes-${room}.png`)}>💾 Save</button>
      </footer>

      <div className={`toast ${toastShow ? "show" : ""}`}>{toastMsg}</div>
    </div>
  );
}
