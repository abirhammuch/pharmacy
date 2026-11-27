import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const backendDirectory = path.resolve(scriptDirectory, "..", "..", "backend");
const backendPackage = JSON.parse(
  readFileSync(path.join(backendDirectory, "package.json"), "utf8"),
);
const requireFromBackend = createRequire(
  path.join(backendDirectory, "server.js"),
);
const missingDependencies = Object.keys(backendPackage.dependencies || {}).filter(
  (dependency) => {
    try {
      requireFromBackend.resolve(dependency);
      return false;
    } catch {
      return true;
    }
  },
);

if (missingDependencies.length > 0) {
  throw new Error(
    `Backend production dependencies are missing or unresolved: ${missingDependencies.join(", ")}. Run "npm install --prefix ..\\backend" from the pharmacy directory.`,
  );
}

console.log(
  `Verified ${Object.keys(backendPackage.dependencies || {}).length} backend production dependencies.`,
);
