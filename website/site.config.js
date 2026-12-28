// The public address. Canonical links, social images and the sitemap use it.
// Everything else on the site uses relative links, so it works at any path.
export const siteUrl = new URL(process.env.SITE_URL || "https://atlasweave.yinsightful.com/").href;

export const pages = {
  home: {
    path: "",
    title: "AtlasWeave: visual Mermaid diagrams in Obsidian",
    description:
      "A free diagram editor for desktop Obsidian. Move ideas by hand, link them to paragraphs in your notes, and keep every board as editable Mermaid text.",
  },
  templates: {
    path: "templates/",
    title: "Free Obsidian diagram templates | AtlasWeave",
    description:
      "Three free starter boards for AtlasWeave in Obsidian: a mechanism map, a project map and a decision flowchart. Preview them, then download or copy.",
  },
};
