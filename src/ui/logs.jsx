import { useEffect, useState } from "react";
import { rpc } from "./client.js";
export function ActivityLog() {
  const [entries, setEntries] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () =>
      rpc("logs")
        .then((rows) => {
          if (active) setEntries(rows);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    refresh();
    const listen = (changes, area) => {
      if (area === "local" && changes["diagnostics.v1"]) refresh();
    };
    chrome.storage.onChanged.addListener(listen);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listen);
    };
  }, []);
  return (
    <details>
      <summary>Diagnostic log ({entries.length})</summary>
      {error && <p>{error}</p>}
      {!entries.length && <p>No recorded events yet.</p>}
      {entries.map((r, i) => (
        <p key={r.date + i} className="pre">
          <strong>{r.event}</strong> · {new Date(r.date).toLocaleString()}
          <br />
          {r.address}
          {r.detail && (
            <>
              <br />
              {r.detail}
            </>
          )}
        </p>
      ))}
    </details>
  );
}
