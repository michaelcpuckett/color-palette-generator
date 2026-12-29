"use client";

import { useEffect, useState, type ReactNode } from "react";

const paths = {
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  moon: <path d="M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.4" /></>,
  code: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  reset: <path d="M3 5v5h5M3.5 10a8.5 8.5 0 1 1 2 8" />,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1" /></>,
  check: <path d="m5 12 4.5 4.5L19 7" />,
  grid: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />,
  strip: <path d="M3 4h18v16H3zM9 4v16m6-16v16" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />,
  prev: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<string>();

  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      setTheme(document.documentElement.dataset.theme || (media.matches ? "dark" : "light"));
    }
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <div className="segment theme" role="group" aria-label="Appearance">
      {(["light", "dark"] as const).map(mode => (
        <button key={mode} type="button" aria-label={mode + " mode"}
          title={mode === "light" ? "Light mode" : "Dark mode"}
          aria-pressed={mode === theme}
          onClick={() => {
            document.documentElement.dataset.theme = mode;
            setTheme(mode);
            try {
              localStorage.setItem("palette-theme", mode);
            } catch {
              // Still apply the theme when the browser disables storage.
            }
          }}>
          <Icon name={mode === "light" ? "sun" : "moon"} size={17} />
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ value, label, children, className }: {
  value: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timeout = setTimeout(() => setStatus(""), 1800);
    return () => clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
  }

  return (
    <button className={className} onClick={copy} title={label}
      aria-label={label} type="button">
      {children}
      <Icon size={16} name={status === "Copied" ? "check" : "copy"} />
      <span role="status" className="feedback">{status}</span>
    </button>
  );
}
