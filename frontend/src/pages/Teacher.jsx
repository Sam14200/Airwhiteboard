import { useState, useRef, useEffect, useCallback } from "react";
import { useColorTracker, sampleColorFromVideo } from "../hooks/useColorTracker.js";
import { useWhiteboard } from "../hooks/useWhiteboard.js";
import { useSocket } from "../hooks/useSocket.js";
import styles from "./Teacher.module.css";

// ─── Ink color palette ────────────────────────────────────────────────────────
const INK_COLORS = [
  { id: "white",  label: "White",  hex: "#f0f4ff" },
  { id: "red",    label: "Red",    hex: "#ff5266" },
  { id: "blue",   label: "Blue",   hex: "#5599ff" },
  { id: "green",  label: "Green",  hex: "#3ddc97" },
  { id: "yellow", label: "Yellow", hex: "#ffd060" },
  { id: "purple", label: "Purple", hex: "#c77dff" },
];

const BRUSH_SIZES = [3, 5, 8, 12];

// ─── Toast helper ─────────────────────────────────────────────────────────────
function useToast() {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const timerRef = useRef(null);

  const toast = useCallback((text) => {
    setMsg(text);
    setShow(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setShow(false), 2200);
  }, []);

  return { msg, show, toast };
}

// ─── uuid shim for browser ────────────────────────────────────────────────────
function uid() {
  return "xxxx-xxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

export default function Teacher({ room, navigate }) {
  const videoRef     = useRef(null);
  const canvasRef    = useRef(null);
  const wrapRef      = useRef(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [picking, setPicking]         = useState(false);
  const [trackColor, setTrackColor]   = useState(null);
  const [tracking, setTracking]       = useState(false);
  const [cursorPos, setCursorPos]     = useState(null);
  const [inkColor, setInkColor]       = useState(INK_COLORS[0].hex);
  const [brushSize, setBrushSize]     = useState(BRUSH_SIZES[1]);
  const [studentCount, setStudentCount] = useState(0);
  const [sensitivity, setSensitivity] = useState(42);

  const { msg: toastMsg, show: toastShow, toast } = useToast();

  // ─── Socket ───────────────────────────────────────────────────────────────
  const { emit } = useSocket(room, "teacher", {
    onConnect: () => toast("Connected to room"),
    onRoomInfo: ({ studentCount: sc }) => setStudentCount(sc),
  });

  // ─── Whiteboard (defined BEFORE resize effect that uses it) ──────────────
  const wb = useWhiteboard(canvasRef);

  // ─── Resize canvas to match wrapper ──────────────────────────────────────
  useEffect(() => {
    if (!cameraReady) return;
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
  }, [cameraReady, wb]);

  // ─── Color tracker callbacks ──────────────────────────────────────────────
  const strokeIdRef = useRef(null);

  const handlePenDown = useCallback(({ x, y }) => {
    strokeIdRef.current = uid();
    wb.startStroke({ x, y, color: inkColor, width: brushSize, id: strokeIdRef.current });
    emit("stroke-start", { x, y, color: inkColor, width: brushSize, strokeId: strokeIdRef.current });
  }, [wb, emit, inkColor, brushSize]);

  const handlePenMove = useCallback(({ x, y }) => {
    wb.addPoint({ x, y });
    emit("stroke-point", { x, y });
    emit("cursor-move", { x, y });
  }, [wb, emit]);

  const handlePenUp = useCallback(() => {
    wb.endStroke();
    emit("stroke-end", {});
  }, [wb, emit]);

  const handleCursorPos = useCallback((pos) => {
    setCursorPos(pos);
  }, []);

  // ─── Color tracking hook ──────────────────────────────────────────────────
  useColorTracker({
    videoRef,
    isActive: tracking && cameraReady,
    targetColor: trackColor,
    sensitivity,
    onPenDown: handlePenDown,
    onPenMove: handlePenMove,
    onPenUp: handlePenUp,
    onCursorPos: handleCursorPos,
  });

  // ─── Start Camera ─────────────────────────────────────────────────────────
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      });
      videoRef.current.srcObject = stream;
      videoRef.current.play();
      setCameraReady(true);
    } catch (err) {
      toast("Camera access denied. Please allow camera permissions.");
      console.error(err);
    }
  }

  // ─── Pick tracking color from video ──────────────────────────────────────
  function handleVideoClick(e) {
    if (!picking || !videoRef.current) return;

    const rect = wrapRef.current.getBoundingClientRect();
    const scaleX = videoRef.current.videoWidth / rect.width;
    const scaleY = videoRef.current.videoHeight / rect.height;

    const clickX = rect.right - e.clientX;
    const clickY = e.clientY - rect.top;

    const px = clickX * scaleX;
    const py = clickY * scaleY;

    const sampled = sampleColorFromVideo(videoRef.current, px, py, 8);
    if (sampled) {
      setTrackColor(sampled);
      setPicking(false);
      setTracking(true);
      toast(`Tracking color sampled! Start writing.`);
    }
  }

  // ─── Toolbar actions ──────────────────────────────────────────────────────
  function handleClear() {
    wb.clear();
    emit("clear-board");
    toast("Board cleared");
  }

  function handleUndo() {
    wb.undo();
    emit("undo-stroke");
    toast("Undo");
  }

  function handleCopyCode() {
    const url = `${window.location.origin}?mode=student&room=${room}`;
    navigator.clipboard.writeText(url);
    toast("Student link copied!");
  }

  const cursorPxPos = cursorPos && canvasRef.current
    ? { x: cursorPos.x * canvasRef.current.width, y: cursorPos.y * canvasRef.current.height }
    : null;

  return (
    <div className={styles.layout}>
      {/* ── Top bar ───────────────────────────────────────────────────────── */}
      <header className={styles.topbar}>
        <button className={styles.backBtn} onClick={() => navigate("home")}>← Exit</button>

        <div className={styles.topCenter}>
          <span className={`status-dot ${cameraReady ? "live" : "idle"}`} />
          <span className={styles.modeName}>Teacher · {cameraReady ? "Live" : "Offline"}</span>
        </div>

        <div className={styles.topRight}>
          <span className={styles.studentCount}>
            👁 {studentCount} student{studentCount !== 1 ? "s" : ""}
          </span>
          <button className="room-badge mono" onClick={handleCopyCode}>
            {room}<span className="copy-hint">COPY</span>
          </button>
        </div>
      </header>

      {/* ── Main canvas area ──────────────────────────────────────────────── */}
      <main className={styles.main} ref={wrapRef}>
        {!cameraReady && (
          <div className={styles.startOverlay}>
            <div className={styles.startCard}>
              <div className={styles.startIcon}>📷</div>
              <h2>Start Your Camera</h2>
              <p>Your webcam will be used to track your marker or colored fingertip.</p>
              <button className="btn-primary" onClick={startCamera}>Enable Camera</button>
            </div>
          </div>
        )}

        <video
          ref={videoRef}
          className={`${styles.video} ${cameraReady ? styles.videoVisible : ""}`}
          muted
          playsInline
          autoPlay
        />

        <canvas
          ref={canvasRef}
          className={`${styles.canvas} ${picking ? styles.canvasPicking : ""}`}
          onClick={handleVideoClick}
        />

        {cursorPxPos && (
          <div
            className={styles.cursorDot}
            style={{
              left: cursorPxPos.x,
              top: cursorPxPos.y,
              background: trackColor
                ? `rgb(${trackColor.r},${trackColor.g},${trackColor.b})`
                : "#fff",
            }}
          />
        )}

        {picking && (
          <div className={styles.pickHint}>
            <span>🎯 Click on your marker tip to set tracking color</span>
          </div>
        )}
      </main>

      {/* ── Bottom toolbar ────────────────────────────────────────────────── */}
      <footer className={styles.toolbar}>
        {/* Ink colors */}
        <div className={styles.toolGroup}>
          {INK_COLORS.map((c) => (
            <button
              key={c.id}
              className={`${styles.colorBtn} ${inkColor === c.hex ? styles.colorBtnActive : ""}`}
              style={{ "--c": c.hex }}
              title={c.label}
              onClick={() => setInkColor(c.hex)}
            />
          ))}
        </div>

        <div className={styles.divider} />

        {/* Brush sizes */}
        <div className={styles.toolGroup}>
          {BRUSH_SIZES.map((s) => (
            <button
              key={s}
              className={`${styles.sizeBtn} ${brushSize === s ? styles.sizeBtnActive : ""}`}
              title={`Size ${s}`}
              onClick={() => setBrushSize(s)}
            >
              <span style={{ width: s * 1.8, height: s * 1.8, background: "currentColor", borderRadius: "50%", display: "block" }} />
            </button>
          ))}
        </div>

        <div className={styles.divider} />

        {/* Tracking controls */}
        <div className={styles.toolGroup}>
          <button
            className={`btn-icon ${picking ? "active" : ""}`}
            title="Pick tracking color"
            onClick={() => {
              setPicking(!picking);
              if (tracking) setTracking(false);
            }}
          >🎯</button>

          <button
            className={`btn-icon ${tracking ? "active" : ""}`}
            title={tracking ? "Pause tracking" : "Resume tracking"}
            disabled={!trackColor}
            onClick={() => setTracking(!tracking)}
          >{tracking ? "⏸" : "▶"}</button>

          <div className={styles.sliderWrap} title="Tracking sensitivity">
            <span className={styles.sliderLabel}>Sens</span>
            <input
              type="range" min="15" max="80"
              value={sensitivity}
              className={styles.slider}
              onChange={(e) => setSensitivity(Number(e.target.value))}
            />
          </div>
        </div>

        <div className={styles.divider} />

        {/* Board controls */}
        <div className={styles.toolGroup}>
          <button className="btn-icon" title="Undo" onClick={handleUndo}>↩</button>
          <button className="btn-icon" title="Clear board" onClick={handleClear}>🗑</button>
          <button className="btn-icon" title="Save as PNG" onClick={() => wb.saveImage(`board-${room}.png`)}>💾</button>
        </div>

        {trackColor && (
          <div
            className={styles.swatchPreview}
            style={{ background: `rgb(${trackColor.r},${trackColor.g},${trackColor.b})` }}
            title="Currently tracking this color"
          />
        )}
      </footer>

      {/* Toast */}
      <div className={`toast ${toastShow ? "show" : ""}`}>{toastMsg}</div>
    </div>
  );
}
