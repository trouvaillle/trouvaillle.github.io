import { useLocation } from "react-router-dom";

const COUNTER_HOST = "trouvaillle.github.io";

function counterKey(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "");
  return clean ? `${COUNTER_HOST}${clean}` : COUNTER_HOST;
}

export function ViewCounter() {
  const { pathname } = useLocation();
  const key = counterKey(pathname);
  const src =
    `https://hits.sh/${key}.svg` +
    "?label=views&style=flat-square&color=71717a&labelColor=3f3f46";

  return (
    <span className="view-counter">
      <img
        src={src}
        alt="페이지 조회수"
        title="페이지 조회수"
        width={63}
        height={20}
        loading="lazy"
      />
    </span>
  );
}
