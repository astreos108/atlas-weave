import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/schibsted-grotesk/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./index.css";
import { Page } from "@/pages";

const root = document.getElementById("root");
const page = <Page page={root.dataset.page} />;
if (root.firstElementChild) hydrateRoot(root, page);
else createRoot(root).render(page);
