import { ViteReactSSG } from "vite-react-ssg";
import { routes } from "./routes";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/markdown.css";

export const createRoot = ViteReactSSG({ routes });
