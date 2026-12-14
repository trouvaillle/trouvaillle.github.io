import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

const LABEL: Record<Theme, string> = {
  light: "라이트",
  dark: "다크",
};

// The first visit follows the OS setting (see the inline script in index.html).
function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {
    /* storage unavailable */
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const toggle = () => {
    const nextTheme: Theme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    applyTheme(nextTheme);
  };

  const Icon = theme === "dark" ? Moon : Sun;

  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggle}
      aria-label={`테마: ${LABEL[theme]} (클릭하여 ${theme === "light" ? "다크" : "라이트"}로 변경)`}
      title={`테마: ${LABEL[theme]}`}
    >
      <Icon className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
