export type TocItem = { id: string; text: string; level: number };

export type PostLink = { title: string; permalink: string };

export type RelatedPost = { title: string; permalink: string; dateLabel: string };

export type PostMeta = {
  slug: string;
  title: string;
  date: string;
  dateLabel: string;
  categories: string[];
  permalink: string;
  excerpt: string;
  readingTime: number;
  visible: boolean;
  comments: boolean;
  toc: TocItem[];
  prev?: PostLink;
  next?: PostLink;
  related: RelatedPost[];
};

export type CategoryNode = {
  path: string;
  name: string;
  count: number;
  posts: string[];
  children: CategoryNode[];
};

export type AppEntry = {
  slug: string;
  title: string;
  date: string;
  dateLabel: string;
  permalink: string;
  visible: boolean;
};

export type MusicTrack = { name: string; src: string };

export type ContentData = {
  generatedAt: string;
  posts: PostMeta[];
  categories: CategoryNode[];
  categoryPaths: string[];
  apps: AppEntry[];
  music: MusicTrack[];
  pagination: { perPage: number; totalPages: number; totalPosts: number };
  renderPaths: string[];
};
