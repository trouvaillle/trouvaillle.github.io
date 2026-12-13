import contentJson from "../generated/content.json";
import type { CategoryNode, ContentData, PostMeta } from "./types";

export type {
  AppEntry,
  CategoryNode,
  ContentData,
  MusicTrack,
  PostMeta,
  RelatedPost,
  TocItem,
} from "./types";

const data = contentJson as ContentData;

export const posts: PostMeta[] = data.posts;
export const publicPosts: PostMeta[] = data.posts.filter((post) => post.visible);
export const categories: CategoryNode[] = data.categories;
export const apps = data.apps;
export const publicApps = data.apps.filter((app) => app.visible);
export const music = data.music;
export const pagination = data.pagination;

export const postByPermalink = new Map(posts.map((post) => [post.permalink, post]));

function collectCategories(nodes: CategoryNode[], acc: Map<string, CategoryNode>): Map<string, CategoryNode> {
  for (const node of nodes) {
    acc.set(node.path, node);
    collectCategories(node.children, acc);
  }
  return acc;
}

export const categoryByPath = collectCategories(categories, new Map<string, CategoryNode>());

export function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

export function getPost(pathname: string): PostMeta | undefined {
  const normalized = normalizePathname(pathname);
  return postByPermalink.get(`${normalized}/`);
}

export function getCategory(path: string): CategoryNode | undefined {
  return categoryByPath.get(path.replace(/^\/+|\/+$/g, ""));
}

export function postsForCategory(node: CategoryNode): PostMeta[] {
  return node.posts
    .map((permalink) => postByPermalink.get(permalink))
    .filter((post): post is PostMeta => Boolean(post));
}

export function pageSlice(page: number): { items: PostMeta[]; current: number; total: number } {
  const perPage = pagination.perPage;
  const current = Math.min(Math.max(1, page), pagination.totalPages);
  const start = (current - 1) * perPage;
  return {
    items: publicPosts.slice(start, start + perPage),
    current,
    total: pagination.totalPages,
  };
}
