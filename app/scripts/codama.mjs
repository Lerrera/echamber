// Generates the typed Kit client for the foreverink program from the Anchor IDL.
// The IDL in idl/foreverink.json describes the program. Run: npm run codegen
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createFromRoot } from "codama";
import { rootNodeFromAnchor } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const idlPath = resolve(appDir, "../idl/foreverink.json");
const idl = JSON.parse(readFileSync(idlPath, "utf8"));

const codama = createFromRoot(rootNodeFromAnchor(idl));
await codama.accept(
  renderVisitor(appDir, {
    generatedFolder: "src/generated",
    // Import only from @solana/kit, so that the app needs no other Kit packages.
    kitImportStrategy: "rootOnly",
    // The app manages its own dependencies.
    syncPackageJson: false,
  }),
);
console.log("generated app/src/generated from", idlPath);
