import { useParams } from "react-router-dom";
import { ArrowRight, GitBranch, MapPin, Rss } from "lucide-react";
import { site } from "../../site.config";
import { categories, pagination, pageSlice, publicApps } from "../content";
import { AppCard } from "../components/AppCard";
import { PageHead } from "../lib/seo";
import { Pagination } from "../components/Pagination";
import { PostList } from "../components/PostList";
import { NotFoundPage } from "./NotFoundPage";

function Hero() {
  return (
    <section className="hero">
      <p className="eyebrow">{site.author.bio}</p>
      <h1 className="hero__title">{site.author.name}</h1>
      <p className="hero__lead">
        {site.description} — 백엔드 시스템, 데이터 파이프라인, 그리고 배운 것을 기록합니다.
      </p>
      <ul className="hero__meta">
        <li>
          <MapPin className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
          {site.author.location}
        </li>
        <li>
          <a href={site.author.github}>
            <GitBranch className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
            GitHub
          </a>
        </li>
        <li>
          <a href="/feed.xml">
            <Rss className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
            RSS
          </a>
        </li>
      </ul>
    </section>
  );
}

export function HomePage() {
  const { n } = useParams();
  const requested = n ? Number(n) : 1;

  if (n && (!Number.isInteger(requested) || requested < 1 || requested > pagination.totalPages)) {
    return <NotFoundPage />;
  }

  const { items, current, total } = pageSlice(requested);
  const isFirst = current === 1;

  return (
    <>
      <PageHead
        pathname={isFirst ? "/" : `/page${current}/`}
        title={isFirst ? undefined : `Posts — page ${current}`}
        description={site.description}
      />
      {isFirst ? <Hero /> : null}

      <section className="section" aria-labelledby="posts-title">
        <div className="section__head">
          <h2 className="section__title" id="posts-title">
            {isFirst ? "Recent posts" : `All posts — page ${current}`}
            <span className="side-nav__count">{pagination.totalPosts}</span>
          </h2>
          {isFirst && total > 1 ? (
            <a className="section__more" href="/page2/">
              Older posts
              <ArrowRight className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
            </a>
          ) : null}
        </div>
        <PostList items={items} />
        <Pagination current={current} total={total} />
      </section>

      {isFirst ? (
        <>
          <section className="section" aria-labelledby="apps-title">
            <div className="section__head">
              <h2 className="section__title" id="apps-title">
                Apps
              </h2>
              <a className="section__more" href="/app/">
                All apps
                <ArrowRight className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
            <ul className="card-grid">
              {publicApps.slice(0, 6).map((app) => (
                <AppCard key={app.permalink} app={app} />
              ))}
            </ul>
          </section>

          <section className="section" aria-labelledby="categories-title">
            <div className="section__head">
              <h2 className="section__title" id="categories-title">
                Categories
              </h2>
              <a className="section__more" href="/category/">
                All categories
                <ArrowRight className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
            <ul className="chip-list">
              {categories.map((node) => (
                <li key={node.path}>
                  <a className="chip" href={`/category/${node.path}/`}>
                    {node.name}
                    <span className="chip__count">{node.count}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </>
  );
}
