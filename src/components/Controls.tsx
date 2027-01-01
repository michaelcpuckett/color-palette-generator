"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Theme } from "@/configuration";

const paths = {
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>,
  moon: <path d="M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z" />,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" /></>,
  unlock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0M12 14v3" /></>,
  dropper: <path d="m10 7 7 7m-5-5 6-6a2.12 2.12 0 0 1 3 3l-6 6m-4-4-7 7v3l-2 2 2 2 2-2h3l7-7" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.4" /></>,
  code: <path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />,
  reset: <path d="M3 5v5h5M3.5 10a8.5 8.5 0 1 1 2 8" />,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8" /></>,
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

export function ThemeToggle({ theme, onChange }: {
  theme?: Theme;
  onChange: (mode: Theme) => void;
}) {
  const [active, setActive] = useState<Theme>();

  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let mode = theme;
      if (!mode) {
        try {
          const saved = localStorage.getItem("palette-theme");
          if (saved === "light" || saved === "dark") mode = saved;
        } catch {}
      }
      mode ??= media.matches ? "dark" : "light";
      document.documentElement.dataset.theme = mode;
      setActive(mode);
    }
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [theme]);

  const isDark = active === "dark";
  const next = isDark ? "light" : "dark";

  function toggleTheme() {
    onChange(next);
    try {
      localStorage.setItem("palette-theme", next);
    } catch {
      // Still apply the theme when the browser disables storage.
    }
  }

  return (
    <button className="theme" type="button" role="switch" aria-label="Dark mode"
      aria-checked={isDark} title={`Switch to ${next} mode`} onClick={toggleTheme}>
      <Icon name={isDark ? "moon" : "sun"} size={26} />
    </button>
  );
}

export function CopyButton({ value, label, children, className, icon = "copy" }: {
  value: string | (() => string);
  icon?: "copy" | "link";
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
      await navigator.clipboard.writeText(typeof value === "function" ? value() : value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
  }

  return (
    <button className={className} onClick={copy} title={label}
      aria-label={label} type="button">
      {children}
      <Icon size={16} name={status === "Copied" ? "check" : icon} />
      <span role="status" className="feedback">{status}</span>
    </button>
  );
}
