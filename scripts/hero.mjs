// Run with Node 22+ from the repo root. Nothing is fetched at render time.
import { readFileSync, writeFileSync } from "node:fs";
import { optics, material } from "./starlight.mjs";
import { galaxy } from "./galaxy.mjs";
let seed = 3298;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const bell = (x) => Math.exp(-x * x);
const clamp = (x) => Math.min(1, Math.max(0, x));
// Project the galaxy and dust along the same dolly as the hero. A point
// crossing the near plane appears at the edge before settling into the sky.
// CSS interpolates between poses, never between prerendered frames.
function cameraProgress(time) {
  const bezier = (a, b, t) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(0.43, 0.25, mid) < time) lo = mid;
    else hi = mid;
  }
  return bezier(0, 1, (hi + lo) / 2);
}
// The reflection runs alone, then the entire flight follows its original clock.
const intro = 0.25;
const cue = (seconds = 0) => Math.round((intro + seconds) * 1000) + "ms";
const stream = galaxy(cameraProgress, cue());
const shrinkDelay = 0.37;
const shrinkTime = 2.27;
const metalSeconds = intro + shrinkDelay + shrinkTime;
const metalLifetime = cue(shrinkDelay + shrinkTime);
// A single curved reflection field crosses the entire silhouette.
// Only the thin polished lip depends on distance to the star boundary.
const surface = material(384, (x, y) => {
  const a = Math.hypot(x, 0.022);
  const b = Math.hypot(y, 0.022);
  const d = 1.118 - a ** 0.53 - b ** 0.53;
  if (d < 0) return [0, 0, 0, 0];
  const rim = bell(d / 0.05);
  const along = 0.82 * x + 0.57 * y;
  const across = 0.82 * y - 0.57 * x;
  const phase =
    4.2 * along +
    0.92 * Math.sin(5.1 * across + 0.7 * along + 0.38) +
    0.54 * Math.sin(4.4 * along - 1.6 * across) +
    0.16 * Math.sin(8 * along + 6 * across + 1.2);
  const depth = (1 - rim) * 0.93;
  return [
    0.5 + 0.5 * depth * Math.cos(phase),
    0.5 + 0.5 * depth * Math.sin(phase),
    rim,
    clamp(d * 100),
  ];
});
// Rotate the illumination direction continuously in the star's local
// coordinates. Only the small star goes through this filter.
const illumination = Array.from({ length: 97 }, (_, i) => {
  const t = (i / 96) * metalSeconds;
  // Let the moving reflection reach the centre as the silhouette contracts.
  const u = clamp((t - (intro + 0.86)) / 1.05);
  const heat = u * u * (3 - 2 * u);
  const theta = -0.34 + 2 * Math.PI * 1.34 * i / 96 + 0.94 * heat;
  const x = Math.cos(theta);
  const y = Math.sin(theta);
  const contrast = 1 - heat;
  const row = [
    contrast * x,
    contrast * y,
    0.47 * contrast,
    0,
    (contrast * (1 - x - y)) / 2 + heat,
  ].map((v) => v.toFixed(5)).join(" ");
  return `${row} ${row} ${row} 0 0 0 1 0`;
});
const metalFilter = `<filter id="liquid" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
<feColorMatrix type="matrix" values="${illumination[0]}">
<animate attributeName="values" dur="${metalLifetime}" values="${illumination.join(";")}" fill="freeze"/>
</feColorMatrix>
<feComponentTransfer>
<feFuncR type="table" tableValues=".34 .23 .17 .25 .54 .32 .20 .24 .32 .48 .71 .93 1"/>
<feFuncG type="table" tableValues=".55 .42 .33 .45 .74 .55 .38 .44 .54 .69 .86 .98 1"/>
<feFuncB type="table" tableValues=".92 .81 .69 .83 .99 .91 .76 .82 .92 .99 1 1 1"/>
</feComponentTransfer></filter>`;
const light = material(256, (x, y) => {
  const r = Math.hypot(x, y);
  return [
    0.39,
    0.62,
    1,
    0.38 * bell(r / 0.23) + 0.2 * bell(r / 0.57) + 0.25 * bell(r / 0.09),
  ];
});
function dots(count, size) {
  let data = "";
  for (let i = 0; i < count; i++) {
    const x = 1000 * random(),
      y = 330 * random();
    data += "M" + x.toFixed(1) + " " + y.toFixed(1) + "h.01";
  }
  return `<path d="${data}" stroke="#c8ddff" stroke-linecap="round" stroke-width="${size}"/>`;
}
const { star, streak } = optics();
// Fixed screen coordinates, including the final framing offset.
// Animate luminance only. The corona and core never ride the camera.
const satellites = [
  [932.78, 206.65, 0.244, 4.1, 1.62, 5.7],
  [371.95, 60.35, 0.183, 4.57, 1.82, 7.3],
  [158.59, 272.69, 0.224, 4.94, 1.66, 6.6],
  [574.14, 167.03, 0.163, 5.36, 1.92, 8.2],
]
  .map(
    ([x, y, size, delay, rise, period]) =>
      `<g class="satellite" transform="translate(${x} ${y}) scale(${size})" style="animation-delay:${cue(delay)};animation-duration:${rise}s">
  <g class="twinkle" style="animation-delay:${cue(delay + rise)};animation-duration:${period}s">
    <use xlink:href="#starlight"/>
  </g></g>`,
  )
  .join("");
const texture = (data, s) =>
  `<image x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" xlink:href="data:image/png;base64,${data}"/>`;
// Each depth plane accelerates past the lens. The stretches are tapered
// towards the same vanishing point as the star, in camera coordinates.
function warp() {
  let out = "";
  for (let layer = 0; layer < 5; layer++) {
    const z = layer / 4,
      duration = 3.65 - z * 1.6,
      delay = 0.15 + z * 0.88;
    const buckets = Array.from({ length: 5 }, () => []);
    for (let n = 0; n < 110; n++) {
      const a = random() * Math.PI * 2,
        r = 42 + random() ** 1.65 * 485;
      const x = Math.cos(a),
        y = Math.sin(a);
      const strength = random() ** 3;
      const len = (1.5 + strength * (r * 0.25 + 3)) * (0.5 + z);
      const w = 0.19 + strength * 0.54;
      const pt = (d, h) =>
        (x * d - y * h).toFixed(1) + " " + (y * d + x * h).toFixed(1);
      buckets[n % 5].push(
        "M" + pt(r, 0) + "L" + pt(r + len, w) + " " + pt(r + len, -w) + "Z",
      );
    }
    const tint = ["#518eff", "#d4e6ff", "#7babff", "#ffffff", "#5581dc"];
    out += `<g class="trail" style="animation-duration:${duration.toFixed(2)}s;animation-delay:${cue(Number(delay.toFixed(2)))}">${buckets.map((ps, i) => `<path fill="${tint[i]}" opacity="${[0.72, 0.7, 0.4, 0.76, 0.56][i]}" d="${ps.join("")}"/>`).join("")}</g>`;
  }
  return out;
}

// The diffraction flare shares the camera position, but its length and
// luminance crest at different times. Only the ambient star repeats.
const halo = material(256, (x, y) => {
  const r = Math.hypot(x, y);
  return [
    0.47,
    0.69,
    1,
    0.55 * bell(r / 0.26) + 0.35 * bell(r / 0.57) + 0.24 * bell(r / 0.13),
  ];
});
const flare = `<g class="flash">
<g class="reach"><use xlink:href="#spike"/></g>
<g transform="rotate(90) scale(.39 .76)"><g class="reach"><use xlink:href="#spike"/></g></g>
<g class="heart">${texture(halo, 134)}<use xlink:href="#starlight"/></g></g>`;

// Outlined Manrope lettering preserves the same kerning in GitHub image mode.
const lettering = JSON.parse(
  readFileSync("scripts/art/lettering.json", "utf8"),
);
const outline = ({ x, scale, d }) =>
  d
    ? `<path transform="translate(${x} 0) scale(${scale} ${-scale})" d="${d}"/>`
    : "";
const taps = [0, 138, 242, 350, 445, 604, 716, 815];
const letters = lettering.name
  .map(
    (g, i) =>
      `<g class="letter" style="animation-delay:${cue(4.9 + taps[i] / 1000)}">${outline(g)}</g>`,
  )
  .join("");
const cursorStops = lettering.name
  .map(
    (g, i) =>
      `${(((taps[i] + 140) / 1540) * 100).toFixed(2)}%{transform:translateX(${g.end + 6}px)}`,
  )
  .join("");
const signature = `<g transform="translate(57 171)" fill="#f5f8ff">
${letters}<rect class="cursor" y="-59" width="3.2" height="63" rx="1.6" fill="#a3ceff"/>
<g transform="translate(4 45)" fill="#b5c6de"><g class="role">${lettering.role.map(outline).join("")}</g></g></g>`;

const style = `
.cursor{opacity:0}
@keyframes type{
 0%{opacity:0;transform:translateY(5px)}
 20%{opacity:1}
 39%{transform:translateY(-5px)}
 72%{transform:translateY(1.3px)}
 100%{opacity:1;transform:translateY(0)}
}
@keyframes next{0%{transform:translateX(0)}${cursorStops}}
@keyframes blink{0%,100%{opacity:0}6%,68%,86%{opacity:1}78%{opacity:.14}}
@keyframes subtitle{from{transform:translateY(5px);opacity:0}to{transform:translateY(0);opacity:1}}
@media(prefers-reduced-motion:no-preference){
.letter{animation:type .36s ease-out both}
.cursor{animation:next 1.54s ${cue(4.76)} steps(1,end) both,blink 1.54s ${cue(4.76)} linear both}
.role{animation:subtitle .65s ${cue(5.96)} ease-out both}
}

/* The scale and translation interpolate together about the star.
   Both ends have zero velocity. No timers, stepped frames or JS. */
@keyframes rush{from{transform:scale(1.95)}to{transform:scale(.22)}}
@keyframes flicker{0%,8%,93%,100%{opacity:0}47%{opacity:.62}}
.trail{opacity:0}
.flash{opacity:0}
@keyframes reach{
 0%{transform:scaleX(.075);animation-timing-function:cubic-bezier(.48,0,.54,1)}
 58%{transform:scaleX(1);animation-timing-function:cubic-bezier(.36,0,.37,1)}
 100%{transform:scaleX(.095)}
}
@keyframes light{
 0%{opacity:0}
 42%{opacity:.57}
 57%{opacity:1}
 75%{opacity:.43}
 100%{opacity:0}
}
@keyframes heart{
 0%,100%{transform:scale(.4);opacity:0}
 54%{transform:scale(1.12);opacity:.82}
}

@keyframes ignite{
 0%{transform:scale(.018)}
 57%{transform:scale(1.32)}
 100%{transform:scale(1)}
}
@keyframes shrink{from{transform:scale(1.08)}to{transform:scale(0)}}
@keyframes drift{from{transform:translate(-64px,23px) scale(1.35)}to{transform:translate(0,0) scale(1)}}
@keyframes kindle{from{opacity:0}to{opacity:1}}
@keyframes glimmer{0%,100%{opacity:1}38%{opacity:.48}68%{opacity:.86}82%{opacity:.72}}
@keyframes breath{
  0%,100%{opacity:1;transform:scale(1)}
  43%{opacity:.77;transform:scale(.91)}
  78%{opacity:1;transform:scale(1.055)}
}
@keyframes shimmer{0%,100%{opacity:0}43%{opacity:.035}78%{opacity:.21}}
@keyframes float{to{transform:translate(8px,-4px)}}
.camera,.drift{transform-origin:752px 74px}
.camera{transform:translate(4px,-1.46px) scale(1.016)}
.metal{opacity:0}
@media(prefers-reduced-motion:no-preference){
${stream.css}
.trail{animation-name:rush,flicker;animation-timing-function:cubic-bezier(.48,0,.27,1),ease-in-out;animation-fill-mode:both}
.flash{animation:light 3.55s ${cue(1.14)} ease-in-out both;mix-blend-mode:screen}
.reach{animation:reach 3.55s ${cue(1.14)} cubic-bezier(.42,0,.25,1) both}
.heart{animation:heart 1.2s ${cue(2.53)} ease-in-out both}
.ignite{animation:ignite 2.68s ${cue(0.92)} cubic-bezier(.4,0,.23,1) both;mix-blend-mode:screen;transform-origin:0 0}
.metal{opacity:1}
.bloom{animation:shrink ${shrinkTime}s ${cue(shrinkDelay)} cubic-bezier(.48,0,.48,1) both}
.drift{animation:drift 5.8s ${cue()} cubic-bezier(.42,0,.24,1) both}
.satellite{animation-name:kindle;animation-timing-function:ease-in-out;animation-fill-mode:both}
.twinkle{animation-name:glimmer;animation-timing-function:ease-in-out;animation-iteration-count:infinite}
.ray{animation:breath 4.9s ${cue(4.7)} ease-in-out infinite}
.shimmer{animation:shimmer 4.9s ${cue(4.7)} ease-in-out infinite both}
.float{animation:float 19s ${cue()} ease-in-out infinite alternate}
}`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1000" height="330" viewBox="0 0 1000 330">
<title>WheatXie · Backend &amp; AI Agents</title><style>${style}</style>
<defs>${stream.defs}<g id="starlight">${texture(star, 108)}</g><!--intro--><g id="spike">${texture(streak, 384)}</g><!--end-intro--><path id="frame" d="M40 1H960Q999 1 999 40V290Q999 329 960 329H40Q1 329 1 290V40Q1 1 40 1Z"/>
<clipPath id="window"><use xlink:href="#frame"/></clipPath>
<!--intro-->${metalFilter}<!--end-intro--></defs>
<use xlink:href="#frame" fill="#050915"/>
<g clip-path="url(#window)">
${stream.sky}
<g class="camera">
<!--intro--><g transform="translate(752 74)">${warp()}<g class="bloom">${texture(light, 242)}</g></g><!--end-intro-->
<g transform="translate(752 74)"><g class="ignite"><g class="ray"><use xlink:href="#starlight"/></g><g class="shimmer" opacity="0">${texture(halo, 85)}<g transform="scale(1.22)"><use xlink:href="#starlight"/></g></g></g></g>
<!--intro--><g transform="translate(752 74)">${flare}</g><!--end-intro-->
<!--intro--><g transform="translate(752 74)"><g class="metal"><g class="bloom">
<g filter="url(#liquid)">${texture(surface, 64)}</g>
</g></g></g><!--end-intro-->
</g>
<g opacity=".36" class="drift">${dots(590, 0.84)}<g opacity=".64">${dots(810, 0.51)}</g></g>
<g class="float" opacity=".5">${dots(90, 1.22)}</g>
${satellites}
${signature}</g><use xlink:href="#frame" fill="none" stroke="#b1ceff" stroke-opacity=".16"/></svg>`;
writeFileSync("assets/hero.svg", svg);
// Some browsers do not propagate reduced-motion preferences into SVG images.
const still = svg
  .replace(
    /<style>[\s\S]*?<\/style>/,
    "<style>.camera{transform:translate(4px,-1.46px) scale(1.016)}.cursor{display:none}</style>",
  )
  .replace(/<!--intro-->[\s\S]*?<!--end-intro-->/g, "");
writeFileSync("assets/hero-still.svg", still);
