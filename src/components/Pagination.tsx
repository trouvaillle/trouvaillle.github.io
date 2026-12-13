import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

function hrefFor(page: number): string {
  return page === 1 ? "/" : `/page${page}/`;
}

export function Pagination({ current, total }: { current: number; total: number }) {
  if (total <= 1) return null;

  return (
    <nav className="pagination" aria-label="페이지">
      {current > 1 ? (
        <Link className="pagination__link" to={hrefFor(current - 1)} rel="prev" aria-label="이전 페이지">
          <ChevronLeft className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
      {Array.from({ length: total }, (_, i) => i + 1).map((page) =>
        page === current ? (
          <span className="pagination__current" key={page} aria-current="page">
            {page}
          </span>
        ) : (
          <Link className="pagination__link" key={page} to={hrefFor(page)}>
            {page}
          </Link>
        ),
      )}
      {current < total ? (
        <Link className="pagination__link" to={hrefFor(current + 1)} rel="next" aria-label="다음 페이지">
          <ChevronRight className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
    </nav>
  );
}
