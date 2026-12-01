/**
 * `npm audit` for production dependencies, failing on high/critical
 * advisories except the ones listed here. Every exception names why it does
 * not apply; remove it as soon as the fixed version is adopted.
 */
import { execFileSync } from "node:child_process";

const NOT_APPLICABLE = {
  // better-auth < 1.7.7. The fix requires 1.7, which drops the `mcp` plugin.
  "GHSA-965c-763c-88jm": "needs the magic-link plugin plus social/generic OAuth sign-in; neither is enabled",
  "GHSA-r4xp-prcw-77qf": "needs the oauth-proxy plugin; not enabled",
  "GHSA-q84f-53jg-9ppm": "needs the device-authorization plugin; not enabled",
};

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
