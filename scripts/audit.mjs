/**
 * `npm audit` for production dependencies, failing on high/critical
 * advisories except the ones listed here. Every exception names why it does
 * not apply; remove it as soon as the fixed version is adopted.
 */
import { execFileSync } from "node:child_process";

const NOT_APPLICABLE = {};

let report;
try {
  report = execFileSync("npm", ["audit", "--omit=dev", "--json"], { encoding: "utf8" });
} catch (e) {
  report = e.stdout; // npm exits non-zero when anything is found
}

const failing = new Set();
for (const vuln of Object.values(JSON.parse(report).vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    if (typeof via !== "object" || !["high", "critical"].includes(via.severity)) continue;
    const id = via.url?.split("/").pop();
    if (id && id in NOT_APPLICABLE) continue;
    failing.add(`${via.severity}  ${vuln.name}  ${via.title}  ${via.url}`);
  }
}

if (failing.size > 0) {
  console.error(`Unaccepted advisories:\n${[...failing].join("\n")}`);
  process.exit(1);
}
console.log("npm audit: no unaccepted high or critical advisories.");
