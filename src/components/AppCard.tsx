import { ArrowRight } from "lucide-react";
import type { AppEntry } from "../content";

export function AppCard({ app }: { app: AppEntry }) {
  return (
    <li>
      <a className="card" href={app.permalink}>
        <span className="card__row">
          <span className="card__title">{app.title}</span>
          <ArrowRight className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="card__meta">{app.dateLabel}</span>
      </a>
    </li>
  );
}
