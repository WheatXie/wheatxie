// Run with Node 22+ from the repo root. Nothing is fetched at render time.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
const sky = readFileSync("scripts/art/sky.jpg").toString("base64");
let seed = 3298;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sq = (x) => x * x;
const bell = (x) => Math.exp(-x * x);
const clamp = (x) => Math.min(1, Math.max(0, x));
function uint(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(id, data) {
  const payload = Buffer.concat([Buffer.from(id), data]);
  return Buffer.concat([uint(data.length), payload, uint(crc32(payload))]);
}
// Paint a single continuous surface, with the rims and narrow specular
// reflections following the concavity of the four arms.
function material(size, shade) {
  const lines = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const rgba = shade(
        ((x + 0.5) / size) * 2 - 1,
        ((y + 0.5) / size) * 2 - 1,
      );
      for (let c = 0; c < 4; c++)
        lines[y * (size * 4 + 1) + 1 + x * 4 + c] = Math.round(
          clamp(rgba[c]) * 255,
        );
    }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk(
      "IHDR",
      Buffer.concat([uint(size), uint(size), Buffer.from([8, 6, 0, 0, 0])]),
    ),
    chunk("IDAT", deflateSync(lines, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}
const silver = material(448, (x, y) => {
  const a = Math.hypot(x, 0.022),
    b = Math.hypot(y, 0.022);
  const rho = Math.pow(a, 0.53) + Math.pow(b, 0.53);
  const d = 1.118 - rho;
  if (d < 0) return [0, 0, 0, 0];
  const t = Math.atan2(y, x);
  const phase =
    0.93 * x -
    0.67 * y +
    0.39 * Math.sin(3.6 * d + 0.37 * Math.sin(2 * t) * rho) +
    0.09 * Math.cos(3 * t) * rho;
  const shine =
    0.64 * bell((phase - 0.11) / 0.28) +
    0.85 * bell((phase + 0.13) / 0.073) +
    0.92 * bell((phase - 0.72) / 0.13) +
    0.36 * bell((phase + 0.55) / 0.09);
  const edge = bell((d - 0.032) / 0.019) * (0.72 + 0.22 * Math.sin(4 * t));
  const blue = bell((phase - 0.54) / 0.28) + bell((phase + 0.32) / 0.28);
  return [
    0.025 + 0.96 * shine + edge + 0.16 * blue,
    0.067 + shine + edge + 0.34 * blue,
    0.18 + shine + edge + 0.59 * blue,
    clamp(d * 240),
  ];
});
const light = material(256, (x, y) => {
  const r = Math.hypot(x, y);
  return [
    0.39,
    0.62,
    1,
    0.38 * bell(r / 0.23) + 0.2 * bell(r / 0.57) + 0.25 * bell(r / 0.09),
  ];
});
const beam = material(256, (x, y) => {
  const u = x + 0.23 * y * y;
  return [
    0.89,
    0.95,
    1,
    0.54 * bell(u / 0.18) + 0.44 * bell((u - 0.11) / 0.04),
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
const sparkle =
  "M0 -30C2 -4 3 -2 34 0C3 2 2 4 0 30C-2 4 -3 2 -34 0C-3 -2 -2 -4 0 -30";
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
      `<g class="satellite" transform="translate(${x} ${y}) scale(${size})" style="animation-delay:${delay}s;animation-duration:${rise}s">
  <g class="twinkle" style="animation-delay:${(delay + rise).toFixed(2)}s;animation-duration:${period}s">
    <use xlink:href="#corona"/>
    <path fill="#f4f8ff" d="${sparkle}"/>
    <circle r="4.8" fill="#fff"/>
  </g></g>`,
  )
  .join("");
const corona = material(96, (x, y) => {
  const r = Math.hypot(x, y);
  return [0.69, 0.8, 1, 0.32 * bell(r / 0.45) + 0.66 * bell(r / 0.12)];
});
const ray = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path class="ray" fill="white" d="${sparkle}"/></g>`;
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
      const w = 0.27 + strength * 0.84;
      const pt = (d, h) =>
        (x * d - y * h).toFixed(1) + " " + (y * d + x * h).toFixed(1);
      buckets[n % 5].push(
        "M" + pt(r, 0) + "L" + pt(r + len, w) + " " + pt(r + len, -w) + "Z",
      );
    }
    const tint = ["#518eff", "#d4e6ff", "#7babff", "#ffffff", "#5581dc"];
    out += `<g class="trail" style="animation-duration:${duration.toFixed(2)}s;animation-delay:${delay.toFixed(2)}s">${buckets.map((ps, i) => `<path fill="${tint[i]}" opacity="${[0.72, 0.7, 0.4, 0.76, 0.56][i]}" d="${ps.join("")}"/>`).join("")}</g>`;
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
function axis(angle, length, thickness) {
  const taper =
    "M-1 0 Q-.12 -.13 0 -1 Q.12 -.13 1 0 Q.12 .13 0 1 Q-.12 .13 -1 0Z";
  const bands = [
    [1.12, 10, "#377fff", 0.048],
    [1.06, 5.4, "#509aff", 0.095],
    [1.03, 2.7, "#7aaaff", 0.21],
    [1, 1, "#bedbff", 0.85],
    [0.93, 0.53, "#fff", 1],
  ];
  return `<g transform="rotate(${angle})"><g class="reach">${bands.map(([sx, sy, fill, o]) => `<path transform="scale(${length * sx} ${thickness * sy})" fill="${fill}" opacity="${o}" d="${angle === 90 ? taper.replace("M-1 0", "M-.55 0").replace("-.12 -.13", "-.08 -.13").replace("-.12 .13", "-.08 .13") : taper}"/>`).join("")}</g></g>`;
}
const flare = `<g class="flash">${texture(halo, 169)}${axis(0, 178, 3.6)}${axis(90, 109, 3.2)}
<g class="heart">${texture(halo, 84)}<path d="${sparkle}" fill="white"/><circle r="5.2" fill="white"/></g></g>`;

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
      `<g class="letter" style="animation-delay:${4900 + taps[i]}ms">${outline(g)}</g>`,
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
.cursor{animation:next 1.54s 4.76s steps(1,end) both,blink 1.54s 4.76s linear both}
.role{animation:subtitle .65s 5.96s ease-out both}
}

/* The scale and translation interpolate together about the star.
   Both ends have zero velocity. No timers, stepped frames or JS. */
@keyframes rush{from{transform:scale(.19)}to{transform:scale(2.4)}}
@keyframes flicker{0%,8%,93%,100%{opacity:0}46%{opacity:.91}}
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
 54%{transform:scale(1.37);opacity:1}
}

@keyframes camera{from{transform:translate(-252px,91px) scale(2.36)}to{transform:translate(4px,-1.46px) scale(1.016)}}
@keyframes expose{from{opacity:.035}to{opacity:1}}
@keyframes shrink{from{transform:scale(1.08)}to{transform:scale(.58)}}
@keyframes melt{from{opacity:1}to{opacity:0}}
@keyframes shine{from{transform:rotate(24deg) translateX(-65px)}to{transform:rotate(24deg) translateX(55px)}}
@keyframes drift{from{transform:translate(-64px,23px) scale(1.35)}to{transform:translate(0,0) scale(1)}}
@keyframes kindle{from{opacity:0}to{opacity:1}}
@keyframes glimmer{0%,100%{opacity:1}38%{opacity:.48}68%{opacity:.86}82%{opacity:.72}}
@keyframes breath{50%{opacity:.64;transform:scale(.83)}}
@keyframes sway{to{transform:translate(-5px,2px) scale(1.012)}}
@keyframes float{to{transform:translate(8px,-4px)}}
.camera,.drift,.space{transform-origin:752px 74px}
.camera{transform:translate(4px,-1.46px) scale(1.016)}
.metal{opacity:0}
@media(prefers-reduced-motion:no-preference){
.trail{animation-name:rush,flicker;animation-timing-function:cubic-bezier(.62,0,.68,.4),ease-in-out;animation-fill-mode:both}
.flash{animation:light 3.55s 1.14s ease-in-out both;mix-blend-mode:screen}
.reach{animation:reach 3.55s 1.14s cubic-bezier(.42,0,.25,1) both}
.heart{animation:heart 1.2s 2.53s ease-in-out both}
.camera{animation:camera 5.4s cubic-bezier(.43,0,.25,1) both}
.sea{animation:expose 4.35s .38s cubic-bezier(.48,0,.32,1) both}
.metal{animation:melt 2.05s 1.44s ease-in-out both}
.bloom{animation:shrink 4.1s cubic-bezier(.39,0,.28,1) both}
.glint{animation:shine 3.5s cubic-bezier(.26,0,.55,1) both}
.drift{animation:drift 5.8s cubic-bezier(.42,0,.24,1) both}
.satellite{animation-name:kindle;animation-timing-function:ease-in-out;animation-fill-mode:both}
.twinkle{animation-name:glimmer;animation-timing-function:ease-in-out;animation-iteration-count:infinite}
.ray{animation:breath 6.2s ease-in-out infinite}
.space{animation:sway 16s 5.4s ease-in-out infinite alternate}
.float{animation:float 19s ease-in-out infinite alternate}
}`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1000" height="330" viewBox="0 0 1000 330">
<title>WheatXie · Backend &amp; AI Agents</title><style>${style}</style>
<defs><g id="corona">${texture(corona, 132)}</g><path id="frame" d="M40 1H960Q999 1 999 40V290Q999 329 960 329H40Q1 329 1 290V40Q1 1 40 1Z"/>
<clipPath id="window"><use xlink:href="#frame"/></clipPath>
<clipPath id="crystal"><path d="M0 -35Q3 -4 35 0Q4 3 0 35Q-3 4 -35 0Q-4 -3 0 -35"/></clipPath></defs>
<use xlink:href="#frame" fill="#050915"/>
<g clip-path="url(#window)">
<g class="space"><g class="camera">
<g class="sea">
<image width="1000" height="330" xlink:href="data:image/jpeg;base64,${sky}"/>
${ray(752, 74, 1.06)}
</g>
<!--intro--><g transform="translate(752 74)">${warp()}<g class="metal"><g class="bloom">
${texture(light, 242)}
${texture(silver, 64)}
<g clip-path="url(#crystal)"><g class="glint">${texture(beam, 120)}</g></g>
</g></g>${flare}</g><!--end-intro-->
</g></g>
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
  .replace(/<!--intro-->[\s\S]*?<!--end-intro-->/, "");
writeFileSync("assets/hero-still.svg", still);
