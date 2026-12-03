"use client";
import { useId, useState } from "react";
export function Unavailable({
  label,
  reason,
  primary = false,
  variant = "default",
  icon,
  accessibleLabel,
}: {
  label: string;
  reason: string;
  primary?: boolean;
  variant?: "default" | "nav" | "compact" | "text";
  icon?: string;
  accessibleLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`feature-status feature-${variant}`}>
      <button
        type="button"
        className={`dash-button ${primary ? "primary" : ""} ${variant}`}
        aria-label={accessibleLabel}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {icon && <span className="nav-icon" aria-hidden="true">{icon}</span>}
        {label}
        {variant === "default" && !primary && <span className="availability">Belum tersedia</span>}
      </button>
      <p id={id} hidden={!open} className="status-detail">
        {reason}
      </p>
    </div>
  );
}
