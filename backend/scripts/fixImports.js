import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const write = process.argv.includes("--write");
const norm = (s) => s.toLowerCase().replace(/[.\-_]/g, "");

// relative imports: import x from "./a.js" | import "./a.js" | import("./a.js")
const importRe = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\2/g;
let fixes = 0;
let missing = 0;

function nearestName(file, spec) {
  const target = path.resolve(path.dirname(file), spec);
  if (fs.existsSync(target)) return null; // already fine
  const dir = path.dirname(target);
  if (!fs.existsSync(dir)) return "MISSING";
  const want = norm(path.basename(target));
  const match = fs.readdirSync(dir).find((f) => norm(f) === want);
  return match ? spec.slice(0, spec.lastIndexOf("/") + 1) + match : "MISSING";
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) fixFile(full);
  }
}

function fixFile(file) {
  const code = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  const out = code.replace(importRe, (whole, pre, quote, spec) => {
    const result = nearestName(file, spec);
    if (result === null) return whole;
    if (result === "MISSING") {
      missing++;
      console.log(`NO FILE FOUND  ${rel}  ->  ${spec}`);
      return whole;
    }
    fixes++;
    console.log(`${write ? "FIXED" : "WOULD FIX"}  ${rel}:  ${spec}  ->  ${result}`);
    return `${pre}${quote}${result}${quote}`;
  });
  if (write && out !== code) fs.writeFileSync(file, out);
}

walk(root);
console.log(
  `\n${fixes} import(s) ${write ? "fixed" : "can be fixed"}, ${missing} file(s) really missing.` +
    (!write && fixes ? "\nRun again with --write to apply: node scripts/fixImports.js --write" : "")
);