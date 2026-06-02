import { useRef, useCallback } from "react";

// ─── Smooth Bézier stroke rendering ──────────────────────────────────────────
function renderStroke(ctx, points, color, width) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
  ctx.stroke();
  ctx.restore();
}

// ─── Convert normalized coords (0-1) to canvas pixels ────────────────────────
function toPixel(nx, ny, W, H) {
  return { x: nx * W, y: ny * H };
}

/**
 * useWhiteboard
 *
 * Manages the drawing canvas state: strokes list, active stroke,
 * and provides draw/redraw/clear/undo methods.
 *
 * @param {ref} canvasRef – ref to the <canvas> element
 */
export function useWhiteboard(canvasRef) {
  const strokesRef       = useRef([]); // completed strokes
  const activeStrokeRef  = useRef(null); // currently drawing stroke
  const strokeMapRef     = useRef({}); // id → stroke (for remote updates)

  // ─── Redraw everything ──────────────────────────────────────────────────
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;

    ctx.clearRect(0, 0, W, H);

    for (const stroke of strokesRef.current) {
      const pixels = stroke.points.map(({ x, y }) => toPixel(x, y, W, H));
      renderStroke(ctx, pixels, stroke.color, stroke.width);
    }

    if (activeStrokeRef.current) {
      const a = activeStrokeRef.current;
      const pixels = a.points.map(({ x, y }) => toPixel(x, y, W, H));
      renderStroke(ctx, pixels, a.color, a.width);
    }
  }, [canvasRef]);

  // ─── Incrementally append a point to the active stroke ─────────────────
  const appendPoint = useCallback((x, y) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push({ x, y });

    // Incremental render (just re-draw the tail for perf)
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const pts = activeStrokeRef.current.points;

    if (pts.length >= 2) {
      const { color, width } = activeStrokeRef.current;
      const last2 = pts.slice(-3).map(({ x, y }) => toPixel(x, y, W, H));
      renderStroke(ctx, last2, color, width);
    }
  }, [canvasRef]);

  // ─── Local start (teacher drawing) ─────────────────────────────────────
  const startStroke = useCallback(({ x, y, color, width, id }) => {
    // Duplicate the first point so renderStroke has >= 2 points immediately
    activeStrokeRef.current = { id, color, width, points: [{ x, y }, { x, y }] };
    strokeMapRef.current[id] = activeStrokeRef.current;
    strokesRef.current.push(activeStrokeRef.current);
    // Immediately paint the first dot so a tap/still pen shows something
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const W = canvas.width, H = canvas.height;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x * W, y * H, width / 2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }
  }, [canvasRef]);

  const addPoint = useCallback(({ x, y }) => {
    appendPoint(x, y);
  }, [appendPoint]);

  const endStroke = useCallback(() => {
    activeStrokeRef.current = null;
  }, []);

  // ─── Remote stroke events (student receiving) ──────────────────────────
  const remoteStrokeStart = useCallback(({ strokeId, x, y, color, width }) => {
    const stroke = { id: strokeId, color, width, points: [{ x, y }] };
    strokeMapRef.current[strokeId] = stroke;
    strokesRef.current.push(stroke);
  }, []);

  const remoteStrokePoint = useCallback(({ strokeId, x, y }) => {
    const stroke = strokeMapRef.current[strokeId];
    if (!stroke) return;
    stroke.points.push({ x, y });

    // Render incremental tail
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const pts = stroke.points.slice(-3).map((p) => toPixel(p.x, p.y, W, H));
    renderStroke(ctx, pts, stroke.color, stroke.width);
  }, [canvasRef]);

  const remoteStrokeEnd = useCallback(() => {
    // nothing extra needed; stroke is already in strokesRef
  }, []);

  // ─── Load all strokes (late-joining student) ───────────────────────────
  const loadStrokes = useCallback((strokes) => {
    strokesRef.current = strokes.map((s) => {
      strokeMapRef.current[s.id] = s;
      return s;
    });
    redraw();
  }, [redraw]);

  // ─── Clear ─────────────────────────────────────────────────────────────
  const clear = useCallback(() => {
    strokesRef.current = [];
    strokeMapRef.current = {};
    activeStrokeRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
  }, [canvasRef]);

  // ─── Undo ──────────────────────────────────────────────────────────────
  const undo = useCallback(({ strokeId } = {}) => {
    if (strokeId) {
      strokesRef.current = strokesRef.current.filter((s) => s.id !== strokeId);
      delete strokeMapRef.current[strokeId];
    } else {
      const removed = strokesRef.current.pop();
      if (removed) delete strokeMapRef.current[removed.id];
    }
    redraw();
  }, [redraw]);

  // ─── Save canvas as PNG ────────────────────────────────────────────────
  const saveImage = useCallback((filename = "whiteboard.png") => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Create a version with dark background for download
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const tempCtx = tempCanvas.getContext("2d");
    tempCtx.fillStyle = "#07080d";
    tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
    tempCtx.drawImage(canvas, 0, 0);

    const link = document.createElement("a");
    link.download = filename;
    link.href = tempCanvas.toDataURL("image/png");
    link.click();
  }, [canvasRef]);

  return {
    startStroke, addPoint, endStroke,
    remoteStrokeStart, remoteStrokePoint, remoteStrokeEnd,
    loadStrokes, clear, undo, saveImage, redraw,
  };
}
