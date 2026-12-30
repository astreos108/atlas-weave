# AtlasWeave website

This is the public site for AtlasWeave. It uses React, Vite, Tailwind and locally owned shadcn/ui-style components. Its dependencies and build are separate from the Obsidian plugin.

```sh
cd website
npm ci
npm run dev
```

| Command | Result |
| --- | --- |
| `npm run build` | Builds the site in `dist/` and writes the page text into the HTML |
| `npm run check` | Checks the built links, headings, image text, social image and starter boards |
| `npm run preview` | Serves the build on your computer |
| `npm run pack` | Makes the starter board ZIP again. Run it after you change a file in `public/templates/files/` |

## Where things are

- `src/pages/`: the home page and the starter board page
- `src/content/`: links, board descriptions and the two saves of the coffee board
- `public/templates/`: the starter boards and their ZIP file
- `site.config.js`: the public address, page titles and descriptions

## Address

`site.config.js` holds the public address, `https://atlasweave.yinsightful.com/`. Canonical links, social images, the sitemap and the 404 page use it. To change it, edit that line or set `SITE_URL` for one build. All other links are relative.

## Publish

The site runs on Vercel, in the project `atlasweave-website`. Pull requests and merges do not publish it, because `vercel.json` turns off automatic Git deployments. To publish a change, run `npx vercel deploy --prod` from the `website` folder on `main`.

The first setup used these steps:

1. Run `npx vercel link` and make a new project named `atlasweave-website`. Do not select an existing project.
2. Run `npx vercel deploy --prod`. Open the `vercel.app` address and check both pages.
3. Run `npx vercel domains add atlasweave.yinsightful.com atlasweave-website`.
4. Run `npx vercel domains verify atlasweave.yinsightful.com --project atlasweave-website`. It shows the DNS record to add.
5. In Squarespace, open the DNS settings for `yinsightful.com`. Add that one `CNAME` record with the host `atlasweave`. Do not change or remove any other record.

## Look

The site uses the shadcn/ui neutral theme and Geist. The colors are in `src/index.css`. The section order follows whimsical.com. The words and pictures are our own.

The icon comes from the AtlasWeave file in Figma. `public/icon.svg` is the original drawing. `public/favicon.svg` has thicker lines, so it stays clear at small sizes.

## Pictures and recording

The screenshots and the clips show AtlasWeave 0.14.1 in Obsidian 1.16.2, with a white board, no dots and example notes in a test vault. The coffee text on the home page comes from the two saved files in `src/content/`. When the interface changes, take new pictures and clips, and update the version in the caption.

The clips are silent MP4 files that repeat. They are smaller and smoother than GIFs. `src/components/loop.jsx` plays a clip only while it is on screen and gives each one a pause button. If a person asks for less motion, the clip stays on its still picture.
