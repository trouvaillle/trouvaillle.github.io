export const site = {
  url: "https://trouvaillle.github.io",
  base: "/",
  title: "Trouvaillle log.",
  description: "All about code",
  locale: "ko-KR",
  author: {
    name: "Trouvaillle",
    bio: "Back-end developer",
    location: "Seoul, Korea",
    github: "https://github.com/trouvaillle",
  },
  analytics: { ga4: "G-3VSF418X77" },
  adsense: { client: "ca-pub-7824775648651112" },
  comments: {
    provider: "utterances",
    repo: "trouvaillle/trouvaillle.github.io",
    issueTerm: "pathname",
  },
  verification: {
    google: "Up4NMaytjs0u212Seq63B4_XdJdBWrvUOVROrWpg5cc",
    naver: "ca101c91aa6dd3f888eefb8a4894a628c9c75ff4",
  },
  pagination: { perPage: 10 },
  readingWordsPerMinute: 200,
  dateFormat: "yyyy-MM-dd",
} as const;

export const absoluteUrl = (pathname: string) =>
  `${site.url}${pathname.startsWith("/") ? "" : "/"}${pathname}`;
