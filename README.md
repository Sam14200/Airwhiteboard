# 🖊️ AirWhiteboard — Phase 1

**Write in the air. Your students see every stroke in real-time.**

No physical whiteboard. No drawing tablet. Just a webcam, a colored marker, and a browser.

---

## How It Works

The teacher holds a **brightly colored object** (a marker cap, a sticky note, a colored pen tip) in front of their webcam. The system detects that color in every frame, tracks its XY position, and broadcasts smooth strokes to every connected student in real-time via WebSocket.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Color tracking | Browser Canvas API (HSV color space) |
| Real-time sync | Socket.io (WebSocket) |
| Backend | Node.js + Express |
| Frontend | React + Vite |
| Stroke rendering | HTML5 Canvas (Bézier curves) |

---

## Project Structure

```
airwhiteboard/
├── backend/
│   ├── package.json
│   └── server.js          ← Socket.io server
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── App.jsx                        ← URL-based router
        ├── index.css                      ← Global dark theme
        ├── pages/
        │   ├── Home.jsx / Home.module.css       ← Landing page
        │   ├── Teacher.jsx / Teacher.module.css ← Camera + tracking
        │   └── Student.jsx / Student.module.css ← Live canvas view
        └── hooks/
            ├── useColorTracker.js   ← HSV blob detection
            ├── useWhiteboard.js     ← Canvas stroke management
            └── useSocket.js         ← Socket.io connection
```

---

## Setup & Run

### 1. Backend

```bash
cd backend
npm install
npm run dev       # runs on http://localhost:3001
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev       # runs on http://localhost:5173
```

### 3. Use It

1. Open `http://localhost:5173`
2. Click **I'm a Teacher** → **Create Room & Start Camera**
3. Allow camera permission
4. **Copy the room code** from the top bar and share it with students
5. Students open the same URL → **I'm a Student** → enter room code

---

## How to Draw (Teacher Flow)

| Step | Action |
|---|---|
| 1 | Camera opens, you see your mirrored video feed |
| 2 | Hold a **brightly colored object** toward the camera (red/green/yellow work best) |
| 3 | Click **🎯** in the toolbar to enter color-pick mode |
| 4 | Click directly on your colored object in the video |
| 5 | The system locks onto that color — your **cursor dot** appears |
| 6 | Move the object → strokes appear in real-time for students |
| 7 | Remove the object from view → pen lifts |

**Tips for best tracking:**
- Use a **solid, saturated color** (bright red cap, yellow sticky note)
- Good lighting improves accuracy dramatically
- Adjust the **Sens** slider if tracking is missing or too noisy
- White/grey/black objects are hard to track — use vivid colors

---

## Toolbar (Teacher)

| Button | Action |
|---|---|
| Color circles | Change ink color |
| Size dots | Change brush thickness |
| 🎯 | Pick tracking color from video |
| ▶ / ⏸ | Resume / pause tracking |
| Sens slider | Increase if color isn't detected; decrease if noisy |
| ↩ | Undo last stroke |
| 🗑 | Clear entire board (syncs to all students) |
| 💾 | Save board as PNG |

---

## Socket Events Reference

| Event | Direction | Payload |
|---|---|---|
| `join-room` | Client → Server | `{ roomId, role }` |
| `stroke-start` | Teacher → Server → Students | `{ x, y, color, width }` |
| `stroke-point` | Teacher → Server → Students | `{ x, y }` |
| `stroke-end` | Teacher → Server → Students | `{}` |
| `clear-board` | Teacher → Server → All | `{}` |
| `undo-stroke` | Teacher → Server → All | `{}` |
| `cursor-move` | Teacher → Server → Students | `{ x, y }` |
| `load-strokes` | Server → Late-joining student | `Stroke[]` |
| `room-info` | Server → All | `{ studentCount, hasTeacher }` |

All coordinates are **normalized (0–1)** so the whiteboard looks the same on every screen size.

---

## Deploying

### Backend → Railway

```bash
# Set environment variable on Railway:
PORT=3001

# Deploy backend/ folder
```

### Frontend → Vercel

Create `frontend/.env.production`:
```
VITE_BACKEND_URL=https://your-railway-app.railway.app
```

Then deploy `frontend/` to Vercel.

---

## Phase 2 Roadmap

- [ ] IR LED pen (no battery, remove webcam IR filter) → precise tracking in all lighting
- [ ] WebRTC: students also see teacher's video
- [ ] Session recording + playback
- [ ] OBS Virtual Camera integration (works inside Zoom/Meet/Teams)
- [ ] Multi-teacher support
- [ ] Student annotation mode

---

## Known Phase 1 Limitations

- Tracking quality depends on lighting — bright, even light works best
- Two similar colors in the frame can confuse the tracker
- No video of teacher (strokes only) — Phase 2 adds WebRTC
