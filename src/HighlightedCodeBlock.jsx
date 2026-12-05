import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import "highlight.js/styles/github-dark.css";

[
  ["bash", bash],
  ["css", css],
  ["javascript", javascript],
  ["json", json],
  ["python", python],
  ["sql", sql],
  ["typescript", typescript],
  ["xml", xml],
].forEach(([name, language]) => hljs.registerLanguage(name, language));

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character]);
}

export default function HighlightedCodeBlock({ text, language }) {
  const highlighted = language && hljs.getLanguage(language)
    ? hljs.highlight(text, { language, ignoreIllegals: true }).value
    : escapeHtml(text);
  return <pre><code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>;
}
