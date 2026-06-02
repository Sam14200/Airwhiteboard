import { useRef, useEffect, useCallback } from "react";

// ─── RGB → HSV conversion ─────────────────────────────────────────────────────
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (max !== min) {
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return [h * 360, s * 100, v * 100];
}

// ─── Sample color from a video frame at a given pixel region ─────────────────
export function sampleColorFromVideo(videoEl, px, py, radius = 5) {
  const canvas = document.createElement("canvas");
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  const ctx = canvas.getContext("2d");

  // Mirror the frame (matches display)
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(videoEl, 0, 0);

  const x0 = Math.max(0, px - radius);
  const y0 = Math.max(0, py - radius);
  const w = Math.min(radius * 2, canvas.width - x0);
  const h = Math.min(radius * 2, canvas.height - y0);

  const data = ctx.getImageData(x0, y0, w, h).data;
  let rSum = 0, gSum = 0, bSum = 0, count = 0;

  for (let i = 0; i < data.length; i += 4) {
    rSum += data[i]; gSum += data[i + 1]; bSum += data[i + 2];
    count++;
  }

  return count > 0
    ? { r: Math.round(rSum / count), g: Math.round(gSum / count), b: Math.round(bSum / count) }
    : null;
}

// ─── Main hook ────────────────────────────────────────────────────────────────
/**
 * useColorTracker
 *
 * Processes webcam frames to find a user-selected color blob.
 * Emits normalized (0–1) coordinates when the blob is detected.
 *
 * @param {object} options
 *   videoRef       – ref to the <video> element
 *   isActive       – start/stop processing
 *   targetColor    – { r, g, b } to track
 *   sensitivity    – 0–100, higher = more lenient matching (default 40)
 *   onPenDown      – callback({ x, y }) when blob first appears
 *   onPenMove      – callback({ x, y }) while drawing
 *   onPenUp        – callback() when blob disappears
 *   onCursorPos    – callback({ x, y }) always while blob visible (for cursor display)
 */
export function useColorTracker({
  videoRef,
  isActive,
  targetColor,
  sensitivity = 40,
  onPenDown,
  onPenMove,
  onPenUp,
  onCursorPos,
}) {
  const rafRef        = useRef(null);
  const isDrawing     = useRef(false);
  const smoothPos     = useRef(null);
  const trackCanvas   = useRef(null);
  const lastEmitPos   = useRef(null);

  // Lazy-create the off-screen tracking canvas (160×120 for performance)
  const getTrackCanvas = useCallback(() => {
    if (!trackCanvas.current) {
      const c = document.createElement("canvas");
      c.width = 320; c.height = 240; // increased from 160x120 for better detection on weak webcams
      trackCanvas.current = c;
    }
    return trackCanvas.current;
  }, []);

  const processFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !targetColor || video.videoWidth === 0) return;

    const canvas = getTrackCanvas();
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    // Draw mirrored & downscaled frame
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const W = canvas.width, H = canvas.height;

    const [tH, tS, tV] = rgbToHsv(targetColor.r, targetColor.g, targetColor.b);

    // Tolerance scales with sensitivity (10 = tight, 100 = very loose)
    const HUE_TOL = 8 + sensitivity * 0.22;
    const SAT_TOL = 15 + sensitivity * 0.4;
    const VAL_TOL = 15 + sensitivity * 0.45;
    const MIN_BLOB = Math.max(2, 12 - sensitivity * 0.08); // minimum matching pixels (lowered for weak webcams)

    let sumX = 0, sumY = 0, count = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);

        // Handle hue wrap-around (e.g., red is near 0° and 360°)
        const hueDiff = Math.min(Math.abs(h - tH), 360 - Math.abs(h - tH));

        if (hueDiff < HUE_TOL && Math.abs(s - tS) < SAT_TOL && Math.abs(v - tV) < VAL_TOL) {
          sumX += x; sumY += y; count++;
        }
      }
    }

    if (count >= MIN_BLOB) {
      // Raw centroid in 0–1 normalized space
      const rawX = sumX / count / W;
      const rawY = sumY / count / H;

      // Exponential moving average smoothing (0.35 = smooth but responsive)
      const ALPHA = 0.35;
      if (!smoothPos.current) {
        smoothPos.current = { x: rawX, y: rawY };
      } else {
        smoothPos.current = {
          x: smoothPos.current.x * (1 - ALPHA) + rawX * ALPHA,
          y: smoothPos.current.y * (1 - ALPHA) + rawY * ALPHA,
        };
      }

      const { x, y } = smoothPos.current;

      // Notify cursor position always
      onCursorPos?.({ x, y });

      // Only emit stroke points when position changed meaningfully
      const MIN_DIST = 0.004;
      const moved = !lastEmitPos.current ||
        Math.hypot(x - lastEmitPos.current.x, y - lastEmitPos.current.y) > MIN_DIST;

      if (!isDrawing.current) {
        isDrawing.current = true;
        onPenDown?.({ x, y });
        lastEmitPos.current = { x, y };
      } else if (moved) {
        onPenMove?.({ x, y });
        lastEmitPos.current = { x, y };
      }
    } else {
      smoothPos.current = null;
      if (isDrawing.current) {
        isDrawing.current = false;
        onPenUp?.();
        lastEmitPos.current = null;
      }
      onCursorPos?.(null);
    }
  }, [videoRef, targetColor, sensitivity, getTrackCanvas, onPenDown, onPenMove, onPenUp, onCursorPos]);

  useEffect(() => {
    if (!isActive) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      isDrawing.current = false;
      smoothPos.current = null;
      return;
    }

    let running = true;
    const loop = () => {
      if (!running) return;
      processFrame();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      running = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      isDrawing.current = false;
      smoothPos.current = null;
    };
  }, [isActive, processFrame]);
}
