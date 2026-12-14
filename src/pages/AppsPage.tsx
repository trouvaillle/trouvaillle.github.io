import { publicApps } from "../content";
import { AppCard } from "../components/AppCard";
import { PageHead } from "../lib/seo";

export function AppsPage() {
  return (
    <>
      <PageHead
        title="Apps"
        description="브라우저에서 실행하는 게임과 도구."
        pathname="/app/"
      />
      <header className="page-head">
        <h1 className="page-head__title">Apps</h1>
        <p className="page-head__desc">
          {publicApps.length}개의 게임과 도구를 모았습니다. 각 앱은 따로 열립니다.
        </p>
      </header>

      <ul className="card-grid">
        {publicApps.map((app) => (
          <AppCard key={app.permalink} app={app} />
        ))}
      </ul>
    </>
  );
}
