import { useState, useEffect } from "react";
import Home from "./pages/Home.jsx";
import Teacher from "./pages/Teacher.jsx";
import Student from "./pages/Student.jsx";

export default function App() {
  const [route, setRoute] = useState(() => parseRoute());

  function parseRoute() {
    const p = new URLSearchParams(window.location.search);
    return { mode: p.get("mode") || "home", room: p.get("room") || "" };
  }

  function navigate(mode, room = "") {
    const params = new URLSearchParams({ mode, ...(room ? { room } : {}) });
    window.history.pushState({}, "", `?${params}`);
    setRoute({ mode, room });
  }

  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  if (route.mode === "teacher") return <Teacher room={route.room} navigate={navigate} />;
  if (route.mode === "student") return <Student room={route.room} navigate={navigate} />;
  return <Home navigate={navigate} />;
}
