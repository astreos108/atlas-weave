const TOKENS =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[ \t]*(?:include|define|ifdef|ifndef|endif|pragma)\b[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:do|while|for|if|else|switch|case|break|continue|return|class|struct|public|private|const|constexpr|auto|void|int|float|double|bool|char|using|namespace|new|delete|try|catch|throw|function|let|var|def|import|from|async|await)\b|\b\d+(?:\.\d+)?\b)/g;

export function highlightedCode(doc, source) {
  const pre = doc.createElement("pre");
  pre.className = "atlasweave-highlighted-code";
  let start = 0;
  for (const match of source.matchAll(TOKENS)) {
    const index = match.index;
    pre.append(doc.createTextNode(source.slice(start, index)));
    const token = match[0];
    const span = doc.createElement("span");
    span.className =
      token.startsWith("//") || token.startsWith("/*")
        ? "atlasweave-code-comment"
        : token.startsWith("#")
          ? "atlasweave-code-preprocessor"
          : token.startsWith('"') || token.startsWith("'")
            ? "atlasweave-code-string"
            : /^\d/.test(token)
              ? "atlasweave-code-number"
              : "atlasweave-code-keyword";
    span.textContent = token;
    pre.append(span);
    start = index + token.length;
  }
  pre.append(doc.createTextNode(source.slice(start)));
  return pre;
}
