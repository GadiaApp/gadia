import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Copies the types of the API from the revision written in package.json. With --check, only
 * says whether the copy is the same.
 */

const target = new URL("../src/app/core/api.types.ts", import.meta.url);
const { apiRevision } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
const source = `https://raw.githubusercontent.com/GadiaApp/gadia-api/${apiRevision}/api.types.ts`;

const answer = await fetch(source, { signal: AbortSignal.timeout(20_000) });
if (!answer.ok) throw new Error(`${source} answered ${answer.status}`);
const types = await answer.text();

if (!process.argv.includes("--check")) writeFileSync(target, types);
else if (!existsSync(target) || readFileSync(target, "utf8") !== types) {
  console.error(
    'src/app/core/api.types.ts is out of date: run "bun run api:types"',
  );
  process.exitCode = 1;
}
