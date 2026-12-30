import { Home } from "@/pages/home";
import { Templates } from "@/pages/templates";

export function Page({ page }) {
  return page === "templates" ? <Templates root="../" /> : <Home root="" />;
}
