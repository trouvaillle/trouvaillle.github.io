import { useEffect, useRef } from "react";
import { site } from "../../site.config";

function preferredTheme(): string {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "dark") return "github-dark";
  if (explicit === "light") return "github-light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "github-dark" : "github-light";
}

export function Comments({ pathname }: { pathname: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const render = () => {
      container.replaceChildren();
      const script = document.createElement("script");
      script.src = "https://utteranc.es/client.js";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.setAttribute("repo", site.comments.repo);
      script.setAttribute("issue-term", site.comments.issueTerm);
      script.setAttribute("label", "comment");
      script.setAttribute("theme", preferredTheme());
      container.appendChild(script);
    };

    render();

    const root = document.documentElement;
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.attributeName === "data-theme")) {
        render();
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    return () => observer.disconnect();
  }, [pathname]);

  return (
    <section className="comments" aria-label="댓글">
      <div ref={containerRef} />
    </section>
  );
}