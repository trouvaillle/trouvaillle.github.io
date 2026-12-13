import { useParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { getCategory, postsForCategory } from "../content";
import { Breadcrumbs, type Crumb } from "../components/Breadcrumbs";
import { PageHead } from "../lib/seo";
import { PostList } from "../components/PostList";
import { NotFoundPage } from "./NotFoundPage";

export function CategoryPage() {
  const params = useParams();
  const splat = (params["*"] ?? "").replace(/^\/+|\/+$/g, "");
  const node = getCategory(splat);

  if (!node) return <NotFoundPage />;

  const items = postsForCategory(node);
  const segments = node.path.split("/");
  const crumbs: Crumb[] = [{ label: "Home", to: "/" }, { label: "Categories", to: "/category" }];
  segments.forEach((segment, index) => {
    crumbs.push({
      label: segment,
      to: `/category/${segments.slice(0, index + 1).join("/")}/`,
    });
  });

  return (
    <>
      <PageHead
        title={node.name}
        description={`${node.name} 카테고리의 글 ${node.count}개`}
        pathname={`/category/${node.path}/`}
      />
      <Breadcrumbs items={crumbs} />
      <header className="page-head">
        <h1 className="page-head__title">{node.name}</h1>
        <p className="page-head__desc">
          {node.count}개의 글
          {node.children.length > 0
            ? ` · 하위 카테고리 ${node.children.map((child) => child.name).join(", ")}`
            : ""}
        </p>
      </header>

      {node.children.length > 0 ? (
        <ul className="chip-list" style={{ marginBottom: "var(--space-6)" }}>
          {node.children.map((child) => (
            <li key={child.path}>
              <a className="chip" href={`/category/${child.path}/`}>
                {child.name}
                <span className="chip__count">{child.count}</span>
                <ArrowUpRight className="icon" size={13} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <PostList items={items} />
    </>
  );
}
