// Turns knowledge/business.md into a JS module, so the function bundle carries it.
import { readFileSync, writeFileSync } from "node:fs";

const md = readFileSync(new URL("../knowledge/business.md", import.meta.url), "utf8");
writeFileSync(
  new URL("../src/knowledge.generated.mjs", import.meta.url),
  `// Generated from knowledge/business.md by scripts/build-knowledge.mjs. Do not edit.\nexport default ${JSON.stringify(md)};\n`,
);
console.log(`knowledge base: ${md.length} characters`);
