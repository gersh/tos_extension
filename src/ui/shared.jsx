import { useEffect, useRef } from "react";
import {
  Orbit,
  Shapes,
  AudioLines,
  Feather,
  Triangle,
  Hexagon,
  Layers,
  X,
  FileText,
} from "lucide-react";
export function Brand() {
  return (
    <div className="brand">
      <img src="/assets/mark.svg" alt="" />
      <span>
        Fineprint<span className="brand-period">.</span>
      </span>
    </div>
  );
}
export function Mark({ a }) {
  const icons = [Orbit, Shapes, AudioLines, Feather, Triangle, Hexagon, Layers],
    Icon = icons[a.mark] || FileText;
  return (
    <span className={"mark mark-" + (a.mark ?? 6)}>
      <Icon size={21} strokeWidth={2.2} />
    </span>
  );
}
export function Tag({ color = "slate", children }) {
  return <span className={"tag " + color}>{children}</span>;
}
export function dateText(d, full = false) {
  return new Date(d).toLocaleDateString(undefined, {
    month: full ? "long" : "short",
    day: "numeric",
    ...(full ? { year: "numeric" } : {}),
  });
}
export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (
          e.target === ref.current &&
          (e.clientX < ref.current.getBoundingClientRect().left ||
            e.clientX > ref.current.getBoundingClientRect().right ||
            e.clientY < ref.current.getBoundingClientRect().top ||
            e.clientY > ref.current.getBoundingClientRect().bottom)
        )
          close.current();
      }}
    >
      <div className="modal-head">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-btn"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Progress({ p }) {
  return (
    <div className="progress-wrap">
      <div className="progress-text">
        <span>
          <strong>{p.count.toLocaleString()}</strong>{" "}
          {p.count === 1 ? "signature" : "signatures"}
        </span>
        <span>Goal {p.goal.toLocaleString()}</span>
      </div>
      <progress
        value={Math.min(p.count, p.goal)}
        max={p.goal}
        aria-label="Signature goal"
      />
    </div>
  );
}
