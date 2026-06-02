import { useState } from "react";
import styles from "./Home.module.css";

const COLORS = ["#FF5266", "#3ddc97", "#FFD060", "#5599FF", "#C77DFF", "#FF8C42"];

function generateRoomCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export default function Home({ navigate }) {
  const [mode, setMode] = useState(null); // 'teacher' | 'student'
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");

  function handleTeacherStart() {
    const code = generateRoomCode();
    navigate("teacher", code);
  }

  function handleStudentJoin() {
    const code = roomCode.trim().toUpperCase();
    if (code.length < 4) {
      setError("Enter a valid room code.");
      return;
    }
    navigate("student", code);
  }

  return (
    <div className={styles.page}>
      {/* Background grid */}
      <div className={styles.grid} aria-hidden />

      {/* Floating color dots */}
      {COLORS.map((c, i) => (
        <div key={i} className={styles.dot} style={{ "--c": c, "--i": i }} aria-hidden />
      ))}

      <div className={styles.card}>
        {/* Logo */}
        <div className={`${styles.logo} fade-up fade-up-1`}>
          <span className={styles.logoIcon}>✦</span>
          <span>AirWhiteboard</span>
        </div>

        <p className={`${styles.tagline} fade-up fade-up-2`}>
          Write in the air. <br />
          Your students see every stroke.
        </p>

        {/* Mode selection or forms */}
        {!mode ? (
          <div className={`${styles.modeRow} fade-up fade-up-3`}>
            <button className={styles.modeBtn} onClick={() => setMode("teacher")}>
              <span className={styles.modeBtnIcon}>🖊️</span>
              <span className={styles.modeBtnLabel}>I'm a Teacher</span>
              <span className={styles.modeBtnSub}>Start a new board session</span>
            </button>
            <button className={styles.modeBtn} onClick={() => setMode("student")}>
              <span className={styles.modeBtnIcon}>👁️</span>
              <span className={styles.modeBtnLabel}>I'm a Student</span>
              <span className={styles.modeBtnSub}>Join with a room code</span>
            </button>
          </div>
        ) : mode === "teacher" ? (
          <div className={`${styles.formArea} fade-up`}>
            <p className={styles.formNote}>
              A room code will be generated for you. Share it with your students.
            </p>
            <button className="btn-primary" style={{ width: "100%" }} onClick={handleTeacherStart}>
              Create Room &amp; Start Camera →
            </button>
            <button className={styles.backBtn} onClick={() => setMode(null)}>← Back</button>
          </div>
        ) : (
          <div className={`${styles.formArea} fade-up`}>
            <p className={styles.formNote}>Enter the room code your teacher shared.</p>
            <input
              className={styles.input}
              placeholder="e.g. AB3X9K"
              value={roomCode}
              maxLength={8}
              onChange={(e) => { setRoomCode(e.target.value.toUpperCase()); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && handleStudentJoin()}
              autoFocus
            />
            {error && <p className={styles.error}>{error}</p>}
            <button className="btn-primary" style={{ width: "100%" }} onClick={handleStudentJoin}>
              Join Session →
            </button>
            <button className={styles.backBtn} onClick={() => { setMode(null); setError(""); }}>
              ← Back
            </button>
          </div>
        )}

        <footer className={styles.footer}>
          Phase 1 · Color Tracking · Socket.io · Canvas API
        </footer>
      </div>
    </div>
  );
}
