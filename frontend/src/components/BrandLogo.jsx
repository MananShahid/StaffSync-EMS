import { useId, useRef } from "react";

/* ─────────────────────────────────────────────────────────────
   The StaffSync mark: a person, with their team stepping in behind them.
   It reacts to the pointer (tilts toward the cursor, highlight
   follows it), breathes gently at rest, the two teammates slide in
   on hover, and a sheen crosses the bead. All CSS-driven — see
   `.brand-mark` in index.css.
   ───────────────────────────────────────────────────────────── */
export default function BrandLogo({ size = 34, title = "StaffSync", className = "" }) {
  // Gradients are referenced by id, so each instance keeps its own namespace.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const discId = `${uid}-disc`;
  const sheenId = `${uid}-sheen`;
  const ref = useRef(null);

  const handleMove = (event) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--tilt-x", `${(-y * 18).toFixed(1)}deg`);
    el.style.setProperty("--tilt-y", `${(x * 18).toFixed(1)}deg`);
    el.style.setProperty("--glow-x", `${((x + 0.5) * 100).toFixed(0)}%`);
    el.style.setProperty("--glow-y", `${((y + 0.5) * 100).toFixed(0)}%`);
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    el.style.setProperty("--glow-x", "32%");
    el.style.setProperty("--glow-y", "24%");
  };

  return (
    <span
      ref={ref}
      className={`brand-mark ${className}`.trim()}
      style={{ "--mark-size": `${size}px` }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      role="img"
      aria-label={title}
      title={title}
    >
      <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={discId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#6f9bff" />
            <stop offset="0.48" stopColor="#2f6bff" />
            <stop offset="1" stopColor="#7c3aed" />
          </linearGradient>
          <radialGradient id={sheenId} cx="0.32" cy="0.2" r="0.8">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="20" cy="20" r="19.2" fill={`url(#${discId})`} />
        <circle cx="20" cy="20" r="19.2" fill={`url(#${sheenId})`} />

        {/* The two teammates sit behind the lead person and step out on hover. */}
        <g className="brand-mark-team" fill="#ffffff" fillOpacity="0.78">
          <g>
            <circle cx="10.4" cy="19.4" r="2.7" />
            <path d="M5.8 29.6c0-2.6 2.1-4.7 4.6-4.7s4.6 2.1 4.6 4.7z" />
          </g>
          <g transform="translate(19.4 0)">
            <circle cx="10.4" cy="19.4" r="2.7" />
            <path d="M5.8 29.6c0-2.6 2.1-4.7 4.6-4.7s4.6 2.1 4.6 4.7z" />
          </g>
        </g>

        {/* Lead person — the employee record the product is built around. */}
        <g className="brand-mark-person" fill="#ffffff">
          <circle cx="20" cy="14.2" r="4.6" />
          <path d="M20 21.6c-4.8 0-8.7 3.5-8.7 7.8 0 .6.5 1.1 1.1 1.1h15.2c.6 0 1.1-.5 1.1-1.1 0-4.3-3.9-7.8-8.7-7.8Z" />
        </g>
      </svg>
    </span>
  );
}
