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

The site is not published yet. Pull requests and merges do not publish it.

Set up GitHub Pages once:

1. In the repository, open Settings, then Pages. Set the source to GitHub Actions.
2. On the same page, set the custom domain to `atlasweave.yinsightful.com`. Do this before you add the DNS record, so that nobody else can claim the name.
3. At the DNS provider for `yinsightful.com`, add a `CNAME` record. The host is `atlasweave` and the value is `astreos108.github.io`.
4. When GitHub has made the certificate, select Enforce HTTPS.

To publish, open Actions, choose Publish website, and run it on `main`.

## Look

The site uses the shadcn/ui neutral theme and Geist. The colors are in `src/index.css`. The section order follows whimsical.com. The words and pictures are our own.

The icon comes from the AtlasWeave file in Figma. `public/icon.svg` is the original drawing. `public/favicon.svg` has thicker lines, so it stays clear at small sizes.

## Pictures and recording

The screenshots and the recording show AtlasWeave 0.14.1 in Obsidian 1.16.2, with a white board, no dots and example notes in a test vault. The coffee text on the home page comes from the two saved files in `src/content/`. When the interface changes, take new pictures and update the version in the recording's caption.
