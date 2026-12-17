import { existsSync } from "node:fs";
const macChrome =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const browserOptions = {
  headless: true,
  ...(process.env.ATLASWEAVE_CHROME
    ? { executablePath: process.env.ATLASWEAVE_CHROME }
    : existsSync(macChrome)
      ? { executablePath: macChrome }
      : {}),
};
