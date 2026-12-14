import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowUpRight, GitBranch, MapPin, Menu, Rss, X } from "lucide-react";
import { site } from "../../site.config";
import { categories } from "../content";
import { ThemeToggle } from "./ThemeToggle";
import { ViewCounter } from "./ViewCounter";

const NAV = [
  { label: "Posts", to: "/" },
  { label: "Categories", to: "/category" },
  { label: "Apps", to: "/app" },
  { label: "Player", to: "/player" },
];

function ProfileCard() {
  return (
    <div className="profile">
      <div className="profile__identity">
        <div className="profile__name">{site.author.name}</div>
        <div className="profile__role">{site.author.bio}</div>
      </div>
      <div className="profile__meta">
        <MapPin className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
        {site.author.location}
      </div>
      <div className="profile__links">
        <a className="icon-btn" href={site.author.github} aria-label="GitHub" title="GitHub">
          <GitBranch className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a className="icon-btn" href="/feed.xml" aria-label="RSS" title="RSS">
          <Rss className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a
          className="icon-btn"
          href={`${site.author.github}?tab=repositories`}
          aria-label="Repositories"
          title="Repositories"
        >
          <ArrowUpRight className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

function SidebarNav() {
  return (
    <nav className="side-nav" aria-label="카테고리">
      <div className="side-nav__title">Categories</div>
      {categories.map((node) => (
        <div key={node.path}>
          <NavLink className="side-nav__link" to={`/category/${node.path}/`}>
            <span>{node.name}</span>
            <span className="side-nav__count">{node.count}</span>
          </NavLink>
          {node.children.length > 0 ? (
            <div className="side-nav__children">
              {node.children.map((child) => (
                <NavLink
                  key={child.path}
                  className="side-nav__link"
                  to={`/category/${child.path}/`}
                >
                  <span>{child.name}</span>
                  <span className="side-nav__count">{child.count}</span>
                </NavLink>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </nav>
  );
}

function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={drawerRef} className="drawer" role="dialog" aria-modal="true" aria-label="메뉴">
        <div className="drawer__head">
          <span className="brand">
            Trouvaillle<span className="brand__dot">.</span>
          </span>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="메뉴 닫기"
          >
            <X className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <ProfileCard />
        <nav className="drawer__nav" aria-label="주요">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className="drawer__link" end={item.to === "/"}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <SidebarNav />
        <div className="footer__links">
          <a href={site.author.github}>
            <GitBranch className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
            GitHub
          </a>
          <a href="/feed.xml">
            <Rss className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
            RSS
          </a>
        </div>
      </div>
    </>
  );
}

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, hash } = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    if (!hash) window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return (
    <>
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <div className="shell">
        <header className="header">
          <div className="container header__inner">
            <NavLink to="/" className="brand" aria-label="Trouvaillle log. 홈">
              Trouvaillle<span className="brand__dot">.</span>
            </NavLink>
            <nav className="header__nav" aria-label="주요">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} className="header__link" end={item.to === "/"}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="header__actions">
              <ThemeToggle />
              <button
                type="button"
                className="icon-btn header__menu"
                aria-label="메뉴 열기"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Menu className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <div className="shell__body" aria-hidden={menuOpen}>
          <aside className="sidebar">
            <ProfileCard />
            <SidebarNav />
          </aside>
          <main id="main" className="main">
            <Outlet />
          </main>
        </div>

        <footer
          className={`footer${pathname.replace(/\/+$/, "") === "/player" ? " footer--player" : ""}`}
        >
          <div className="container footer__inner">
            <span>© {site.author.name}</span>
            <div className="footer__links">
              <ViewCounter />
              <a href={site.author.github}>
                <GitBranch className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
                GitHub
              </a>
              <a href="/feed.xml">
                <Rss className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
                RSS
              </a>
            </div>
          </div>
        </footer>
      </div>
      <MobileNav open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
