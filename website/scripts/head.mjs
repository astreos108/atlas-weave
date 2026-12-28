import { pages, siteUrl } from "../site.config.js";

const install = "https://community.obsidian.md/plugins/atlasweave";
const repo = "https://github.com/astreos108/atlas-weave";
const escape = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const structuredData = {
  home: {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "AtlasWeave",
    description: pages.home.description,
    url: siteUrl,
    image: `${siteUrl}social.png`,
    applicationCategory: "DesignApplication",
    operatingSystem: "Desktop Obsidian 1.13.0 or later",
    installUrl: install,
    sameAs: [repo],
    license: `${repo}/blob/main/LICENSE`,
    author: { "@type": "Person", name: "Prasanjit Sahoo", url: "https://github.com/astreos108" },
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  },
  templates: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "AtlasWeave", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Starter boards", item: `${siteUrl}templates/` },
    ],
  },
};

export function headFor(page) {
  const { path, title, description } = pages[page];
  const url = siteUrl + path;
  const image = `${siteUrl}social.png`;
  const meta = [
    ["name", "description", description],
    ["name", "theme-color", "#e4defb"],
    ["property", "og:type", "website"],
    ["property", "og:site_name", "AtlasWeave"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "og:image", image],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", "A coffee flowchart in AtlasWeave next to the words: Think on a canvas. Keep it as plain text."],
    ["name", "twitter:card", "summary_large_image"],
  ];
  return [
    `<title>${escape(title)}</title>`,
    ...meta.map(([key, name, content]) => `<meta ${key}="${name}" content="${escape(content)}" />`),
    `<link rel="canonical" href="${url}" />`,
    `<script type="application/ld+json">${JSON.stringify(structuredData[page]).replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");
}
