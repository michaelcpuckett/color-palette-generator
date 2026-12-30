import { useCallback, useEffect, useRef, useState } from "react";
import { configurationHash, defaults, parseConfiguration, type Configuration } from "@/configuration";

function bookmarkUrl(config: Configuration) {
  const url = new URL(window.location.href);
  url.hash = configurationHash(config);
  return url.href;
}

function withTheme(config: Configuration): Configuration {
  const mode = document.documentElement.dataset.theme;
  if (config.theme || (mode !== "light" && mode !== "dark")) return config;
  return { ...config, theme: mode };
}

export function useConfiguration() {
  // The static export and the first client render must agree. Read the fragment
  // after hydration and only write to history in response to user edits.
  const [config, setConfig] = useState(defaults);
  const current = useRef(defaults);
  const timer = useRef<number>();
  const lastWrite = useRef(0);

  const write = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const url = bookmarkUrl(current.current);
    if (url !== window.location.href) {
      window.history.replaceState(window.history.state, "", url);
      lastWrite.current = Date.now();
    }
  }, []);

  useEffect(() => {
    function flush() {
      if (timer.current !== undefined) write();
    }
    function restore() {
      clearTimeout(timer.current);
      timer.current = undefined;
      current.current = parseConfiguration(window.location.hash);
      setConfig(current.current);
    }
    restore();
    window.addEventListener("hashchange", restore);
    window.addEventListener("blur", flush);
    window.addEventListener("pagehide", flush);
    window.addEventListener("pointerup", flush);
    window.addEventListener("keyup", flush);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("hashchange", restore);
      window.removeEventListener("blur", flush);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("pointerup", flush);
      window.removeEventListener("keyup", flush);
    };
  }, [write]);

  const update = useCallback((edit: (previous: Configuration) => Configuration) => {
    const next = edit(current.current);
    current.current = next === defaults ? defaults : withTheme(next);
    setConfig(current.current);
    // Coalesce rapid slider and shade drags to avoid browser history rate limits.
    const delay = 350 - (Date.now() - lastWrite.current);
    if (delay <= 0 || next === defaults) {
      write();
    } else if (timer.current === undefined) {
      timer.current = window.setTimeout(write, delay);
    }
  }, [write]);

  return { config, update, link: () => bookmarkUrl(withTheme(current.current)) };
}
