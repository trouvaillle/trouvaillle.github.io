import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import bodiesJson from "../generated/post-bodies.json";
import { getPost } from "../content";
import { Breadcrumbs, type Crumb } from "../components/Breadcrumbs";
import { Comments } from "../components/Comments";
import { PageHead } from "../lib/seo";
import { Toc } from "../components/Toc";
import { NotFoundPage } from "./NotFoundPage";

const bodies = bodiesJson as Record<string, string>;

export const Component = PostPage;

export function PostPage() {
  const { pathname } = useLocation();
  const post = getPost(pathname);

  if (!post) return <NotFoundPage />;

  const html = bodies[post.permalink] ?? "";
  const crumbs: Crumb[] = [{ label: "Home", to: "/" }, { label: "Categories", to: "/category" }];
  post.categories.forEach((category, index) => {
    crumbs.push({
      label: category,
      to: `/category/${post.categories.slice(0, index + 1).join("/")}/`,
    });
  });
  crumbs.push({ label: post.title });

  return (
    <>
      <PageHead
        title={post.title}
        description={post.excerpt}
        pathname={post.permalink}
        type="article"
        published={post.date}
        noindex={!post.visible}
      />
      <article className="post">
        <Breadcrumbs items={crumbs} />
        <header className="post__head">
          <h1 className="post__title">{post.title}</h1>
          <div className="post__meta">
            <time dateTime={post.date}>{post.dateLabel}</time>
            <span>
              <Clock className="icon" size={13} strokeWidth={1.75} aria-hidden="true" />{" "}
              {post.readingTime} min read
            </span>
            {post.categories.map((category, index) => (
              <Link
                key={category}
                className="tag"
                to={`/category/${post.categories.slice(0, index + 1).join("/")}/`}
              >
                {category}
              </Link>
            ))}
          </div>
        </header>

        <div className="post__layout">
          <div>
            <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
          {post.toc.length > 1 ? <Toc items={post.toc} /> : null}
        </div>

        {post.prev || post.next ? (
          <nav className="post__pager" aria-label="다른 글">
            {post.prev ? (
              <Link className="pager-link" to={post.prev.permalink} rel="prev">
                <span className="pager-link__label">
                  <ArrowLeft className="icon" size={12} strokeWidth={1.75} aria-hidden="true" />{" "}
                  Newer post
                </span>
                <span className="pager-link__title">{post.prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {post.next ? (
              <Link className="pager-link pager-link--next" to={post.next.permalink} rel="next">
                <span className="pager-link__label">
                  Older post{" "}
                  <ArrowRight className="icon" size={12} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="pager-link__title">{post.next.title}</span>
              </Link>
            ) : null}
          </nav>
        ) : null}

        {post.related.length > 0 ? (
          <section className="related" aria-labelledby="related-title">
            <h2 className="related__title" id="related-title">
              Related posts
            </h2>
            <ul className="post-list">
              {post.related.map((related) => (
                <li className="post-item" key={related.permalink}>
                  <div className="post-item__head">
                    <h3 className="post-item__title">
                      <Link to={related.permalink}>{related.title}</Link>
                    </h3>
                    <time className="post-item__date">{related.dateLabel}</time>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {post.comments ? <Comments pathname={post.permalink} /> : null}
      </article>
    </>
  );
}
