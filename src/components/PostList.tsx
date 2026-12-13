import { Link } from "react-router-dom";
import type { PostMeta } from "../content";

function categoryHref(categories: string[], index: number): string {
  return `/category/${categories.slice(0, index + 1).join("/")}/`;
}

export function PostList({ items }: { items: PostMeta[] }) {
  if (items.length === 0) {
    return <p className="page-head__desc">아직 공개된 글이 없습니다.</p>;
  }

  return (
    <ul className="post-list">
      {items.map((post) => (
        <li className="post-item" key={post.permalink}>
          <div className="post-item__head">
            <h3 className="post-item__title">
              <Link to={post.permalink}>{post.title}</Link>
            </h3>
            <time className="post-item__date" dateTime={post.date}>
              {post.dateLabel}
            </time>
          </div>
          {post.excerpt ? <p className="post-item__excerpt">{post.excerpt}</p> : null}
          <ul className="tag-row">
            {post.categories.map((category, index) => (
              <li key={category}>
                <Link className="tag" to={categoryHref(post.categories, index)}>
                  {category}
                </Link>
              </li>
            ))}
            <li>
              <span className="tag">{post.readingTime} min</span>
            </li>
          </ul>
        </li>
      ))}
    </ul>
  );
}
