import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

// Register minimal service worker for PWA installability (production only)
if ("serviceWorker" in navigator) {
  const isInIframe = (() => {
    try { return window.self !== window.top; } catch { return true; }
  })();
  const isPreview = window.location.hostname.includes("id-preview--");

  if (!isInIframe && !isPreview) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}
