import { categories, pagination } from "../content";
import { PageHead } from "../lib/seo";

export function CategoryIndexPage() {
  return (
    <>
      <PageHead
        title="Categories"
        description="모든 글을 주제별로 모아 봅니다."
        pathname="/category/"
      />
      <header className="page-head">
        <h1 className="page-head__title">Categories</h1>
        <p className="page-head__desc">
          {pagination.totalPosts}개의 공개 글을 {categories.length}개 주제로 정리했습니다.
        </p>
      </header>

      <ul className="card-grid">
        {categories.map((node) => (
          <li key={node.path}>
            <a className="card" href={`/category/${node.path}/`}>
              <span className="card__title">
                {node.name}
                <span className="chip__count">{node.count}</span>
              </span>
              {node.children.length > 0 ? (
                <span className="card__meta">
                  {node.children.map((child) => `${child.name} ${child.count}`).join(" · ")}
                </span>
              ) : (
                <span className="card__meta">모아 보기</span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
