import { renderToString } from "react-dom/server";
import { Page } from "@/pages";

export const render = (page) => renderToString(<Page page={page} />);
