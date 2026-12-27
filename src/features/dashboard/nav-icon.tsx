import type { ReactNode } from "react";

const icons = {
  activities: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18m-13 5 2 2 5-5" />
    </>
  ),
  classes: (
    <>
      <path d="m2 8 10-5 10 5-10 5L2 8Zm4 2v6c3 3 9 3 12 0v-6m4-2v8" />
    </>
  ),
  home: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  assessment: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <rect x="9" y="2" width="6" height="4" rx="1" />
      <path d="M9 11h6m-6 4h6" />
    </>
  ),
  learning: (
    <>
      <path d="M12 5v16M3 4h4a5 5 0 0 1 5 2 5 5 0 0 1 5-2h4v15h-4a5 5 0 0 0-5 2 5 5 0 0 0-5-2H3V4Z" />
    </>
  ),
  posttest: (
    <>
      <path d="M13 3H5v18h14V9l-6-6Zm0 0v6h6m-11 6 3 3 5-6" />
    </>
  ),
  history: (
    <>
      <path d="M3 11a9 9 0 1 1 2.5 7M3 4v7h7m2-4v5l3 2" />
    </>
  ),
  configuration: (
    <>
      <path d="M4 3v6m0 4v8M12 3v10m0 4v4M20 3v2m0 4v12M1 9h6m2 8h6m2-12h6" />
    </>
  ),
  participants: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3" />
    </>
  ),
  sessions: (
    <>
      <path d="M21 14a2 2 0 0 1-2 2H9l-6 5V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9ZM7 8h10M7 12h6" />
    </>
  ),
  status: (
    <>
      <path d="M13 3H5v18h14V9l-6-6Zm0 0v6h6" />
      <circle cx="12" cy="15" r="3" />
      <path d="m10.5 15 1 1 2-2" />
    </>
  ),
  materials: (
    <>
      <path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18m-9 3v5m-2.5-2.5h5" />
    </>
  ),
  execution: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8 6 4-6 4V8Z" />
    </>
  ),
  results: (
    <>
      <path d="M4 3v18h17M8 17v-5m5 5V7m5 10v-8" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export function NavIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      className="nav-icon"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {icons[name]}
    </svg>
  );
}
