import { writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const names =
  "go,python,fastapi,redis,postgres,mysql,sqlite,elasticsearch,prometheus,docker,linux,bash,git,githubactions,ts,react,vue,pinia,vite,tailwind,js,html,css,pnpm".split(
    ",",
  );
const source = execFileSync(
  "curl",
  [
    "-fsSL",
    "https://skillicons.dev/icons?i=" + names.join(",") + "&perline=24",
  ],
  { encoding: "utf8" },
);
const icons = source
  .split(/<g transform="translate\(\d+, 0\)">/)
  .slice(1)
  .map((s) => s.slice(0, s.lastIndexOf("</svg>", s.lastIndexOf("</g>")) + 6));
if (icons.length !== 24) throw Error("Icon set changed");

const marks = JSON.parse(readFileSync("scripts/art/marks.json", "utf8"));
const shapes = marks
  .map(({ path }, i) => `<path id="mark-${i}" d="${path}"/>`)
  .join("");
const symbols = icons
  .map((icon, i) => `<g id="logo-${i}">${icon}</g>`)
  .join("");
function row(start, color) {
  return names
    .slice(start, start + 12)
    .map(
      (name, i) =>
        `<g transform="translate(${i * 68 + 14} 0) scale(.15625)"><g class="icon"><title>${marks[start + i].title}</title><rect width="256" height="256" fill="transparent"/>${color ? "" : `<use class="mono" transform="translate(35 35) scale(7.75)" xlink:href="#mark-${start + i}" fill="#ebedf1"/>`}<use class="original" xlink:href="#logo-${start + i}"/></g></g>`,
    )
    .join("");
}
for (const color of [false, true]) {
  writeFileSync(
    color ? "assets/stack-color.svg" : "assets/stack.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="816" height="108" viewBox="0 0 816 108" fill="none">
<title>${names.join(" · ")}</title>
<style>${color ? "" : ".mono,.original{transition:opacity .25s ease}.original,.icon:hover .mono{opacity:0}.icon:hover .original{opacity:1}"} .row:hover{animation-play-state:paused}@keyframes move{to{transform:translateX(-816px)}}.row{animation:move 46s linear infinite}.reverse{animation-direction:reverse;animation-duration:54s}@media(prefers-reduced-motion:reduce){.row{animation:none}}</style>
<defs><mask id="edge"><rect x="40" width="736" height="108" fill="white"/>${Array.from({ length: 40 }, (_, x) => `<path fill="white" opacity="${(1 - Math.cos((Math.PI * x) / 40)) / 2}" d="M${x} 0h1v108h-1ZM${815 - x} 0h1v108h-1Z"/>`).join("")}</mask>${symbols}${color ? "" : shapes}</defs><g mask="url(#edge)">
${["top", "bottom"].map((id, i) => `<g transform="translate(0 ${8 + i * 52})"><g class="row ${i ? "reverse" : ""}">${row(i * 12, color)}<g transform="translate(816 0)">${row(i * 12, color)}</g></g></g>`).join("")}</g></svg>`,
  );
}
