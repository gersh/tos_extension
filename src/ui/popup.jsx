import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { Brand } from "./shared.jsx";
import { discoverAgreement } from "../discovery.js";
import { grant, rpc } from "./client.js";

function Popup() {
  const [name, setName] = useState(""),
    [url, setUrl] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [known, setKnown] = useState([]);
  useEffect(() => {
    (async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const s = await rpc("read");
      setKnown(s.agreements.map((a) => a.url));
      if (!tab?.url || !/^https?:/.test(tab.url)) return;
      const [found] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: discoverAgreement,
      });
      if (found?.result) {
        setName(found.result.name);
        setUrl(found.result.url);
      }
    })().catch(() => {});
  }, []);
  const tracked = done || known.includes(url);
  return (
    <div className="popup">
      <Brand />
      <h1>Track an agreement</h1>
      <p>Save a copy of the terms and check for future changes.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          try {
            await grant(url);
            await rpc("track", { name, url });
            setDone(true);
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Service name
          <input
            required
            maxLength="100"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setDone(false);
            }}
            placeholder="Service name"
          />
        </label>
        <label>
          Terms URL
          <input
            required
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setDone(false);
            }}
            placeholder="https://service.com/terms"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || tracked}>
          {tracked ? <Check size={16} /> : <Plus size={16} />}{" "}
          {tracked
            ? "Agreement tracked"
            : busy
              ? "Saving snapshot…"
              : "Track agreement"}
        </button>
      </form>
      <button
        className="popup-open"
        onClick={() =>
          chrome.tabs.create({ url: chrome.runtime.getURL("index.html") })
        }
      >
        Open workspace <ArrowUpRight size={16} />
      </button>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Popup />);
