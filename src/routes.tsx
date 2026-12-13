import type { RouteRecord } from "vite-react-ssg";
import { Layout } from "./components/Layout";
import { AppsPage } from "./pages/AppsPage";
import { CategoryIndexPage } from "./pages/CategoryIndexPage";
import { CategoryPage } from "./pages/CategoryPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlayerPage } from "./pages/PlayerPage";

export const routes: RouteRecord[] = [
  {
    path: "/",
    Component: Layout,
    children: [
      { index: true, Component: HomePage },
      { path: "page/:n", Component: HomePage },
      { path: "category", Component: CategoryIndexPage },
      { path: "category/*", Component: CategoryPage },
      { path: "app", Component: AppsPage },
      { path: "player", Component: PlayerPage },
      { path: "404", Component: NotFoundPage },
      { path: "*", lazy: () => import("./pages/PostPage") },
    ],
  },
];
