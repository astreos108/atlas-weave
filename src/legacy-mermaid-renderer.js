import mermaid from "mermaid";
mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  maxTextSize: 200000,
  maxEdges: 1000,
  secure: ["securityLevel", "startOnLoad", "maxTextSize", "maxEdges", "secure"],
  theme: "base",
  themeVariables: {
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    fontSize: "16px",
    primaryTextColor: "#353344",
    lineColor: "#9b96aa",
    edgeLabelBackground: "#faf9fc",
  },
  flowchart: {
    htmlLabels: false,
    curve: "basis",
    nodeSpacing: 65,
    rankSpacing: 90,
    padding: 24,
  },
  suppressErrorRendering: true,
});
export default mermaid;
