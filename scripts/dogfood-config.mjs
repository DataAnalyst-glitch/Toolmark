// Writes the owner's Verifier_Config for dogfooding Toolmark on this repo (outside the repo, at defaultConfigPath).
// Run by the owner: node scripts/dogfood-config.mjs. It refuses to overwrite an existing config.
import fs from "node:fs";
import path from "node:path";
import { defaultConfigPath, loadConfig } from "../src/config.mjs";

const root = process.cwd();
const file = defaultConfigPath(root);
if (fs.existsSync(file)) {
  console.log(`config already exists, not changed: ${file}`);
  process.exit(0);
}
const argv = ["node", "--test"];
const config = {
  version: 1,
  timeoutSeconds: 300,
  allowlist: [argv],
  defaultTest: { argv, passExitCode: 0, coveredTasks: ["18", "19"] },
};
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
const check = loadConfig(file, { root });
console.log(check.ok ? `config written: ${file}` : `config invalid: ${check.errors.join("; ")}`);
