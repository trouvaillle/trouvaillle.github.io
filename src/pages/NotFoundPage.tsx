import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { PageHead } from "../lib/seo";

export function NotFoundPage() {
  return (
    <>
      <PageHead title="404" description="페이지를 찾을 수 없습니다." pathname="/404" noindex />
      <div className="empty">
        <p className="eyebrow">404</p>
        <h1 className="empty__title">페이지를 찾을 수 없습니다</h1>
        <p className="empty__text">주소가 바뀌었거나 삭제된 페이지일 수 있습니다.</p>
        <div className="empty__links">
          <Link className="btn btn--primary" to="/">
            <Home className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
            홈으로
          </Link>
          <a className="btn" href="/category/">
            글 모아 보기
          </a>
          <a className="btn" href="/app/">
            앱 보기
          </a>
        </div>
      </div>
    </>
  );
}
