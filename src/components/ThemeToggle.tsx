import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "system" | "light" | "dark";

const ORDER: Theme[] = ["system", "light", "dark"];

const LABEL: Record<Theme, string> = {
  system: "시스템",
  light: "라이트",
  dark: "다크",
};

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem("theme");
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
    root.style.removeProperty("color-scheme");
    try {
      localStorage.removeItem("theme");
    } catch {
      /* storage unavailable */
    }
    return;
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {
    /* storage unavailable */
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    setTheme(readStoredTheme());
  }, []);

  const next = () => {
    const nextTheme = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };

  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <button
      type="button"
      className="icon-btn"
      onClick={next}
      aria-label={`테마: ${LABEL[theme]} (클릭하여 변경)`}
      title={`테마: ${LABEL[theme]}`}
    >
      <Icon className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
