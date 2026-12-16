// Keep the upstream Ripple animation and add a matching frame and header.
import { readFileSync, writeFileSync } from "node:fs";
const file = "assets/ripple.svg";
const svg = readFileSync(file, "utf8");
const count = svg.match(/([\d,]+) contributions? in the last year/)?.[1];
if (!count || !svg.includes('viewBox="0 0 771 147"'))
  throw Error("Unexpected contribution-fx output");
const body = svg
  .slice(svg.indexOf("<style>"), svg.indexOf("<text "))
  .replace(/<rect width="100%"[^>]+\/>/, "");
writeFileSync(
  file,
  `<svg xmlns="http://www.w3.org/2000/svg" width="805" height="202" viewBox="0 0 805 202">
<title>${count} contributions in the last year</title>
<rect x=".5" y=".5" width="804" height="201" rx="23" stroke="#262c36" fill="#090c12"/>
<path d="M1 54H804" stroke="#202632"/>
<path d="M26 28h5l4-10 6 19 4-9h5" fill="none" stroke="#6cbaff" stroke-linejoin="round" stroke-width="2"/>
<g font-family="Helvetica,Arial,sans-serif" fill="#eef4ff"><text x="62" y="34" font-size="18" font-weight="600">${Number(count.replaceAll(",", "")).toLocaleString("en-US")} contributions</text>
<text x="776" y="33" text-anchor="end" fill="#a9b5c6" font-size="14">Past 12 months</text></g>
<clipPath id="plot"><rect x="-16" y="-6" width="803" height="146" rx="20"/></clipPath><g transform="translate(17 61)" clip-path="url(#plot)">${body}</g></svg>`,
);
