import { material } from "./starlight.mjs";
// A forced-perspective stellar stream. Only the final sight lines follow the
// crest. Stars on each ray can lie on either side of the opening camera.
function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const bell = (t) => Math.exp(-t * t);
// Only unresolved light is smoothed. The pinpoints remain vector strokes.
function halo(id, color) {
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255);
  const falloff = material(160, (x, y) => [
    ...rgb,
    Math.max(0, Math.exp(-5.8 * (x * x + y * y)) - 0.003),
  ]);
  return `<image id="${id}" x="-.5" y="-.5" width="1" height="1" xlink:href="data:image/png;base64,${falloff}"/>`;
}
const zValues = [
  3.4, 2.4, 1.7, 1.28, 1.06, 0.93, 0.85, 0.77, 0.704, 0.64, 0.583, 0.531, 0.484,
  0.442, 0.403, 0.367, 0.335, 0.306, 0.279, 0.254, 0.232, 0.211, 0.192, 0.175,
  0.16, 0.146, 0.133, 0.12, 0.109, 0.098, 0.089, 0.081,
];
const focus = [756, 72.54];
const compact = (n) => Number(n.toFixed(4));

// Perspective projection with a translating camera. For a final pixel S,
// the world point is (z*(S-centre)/f, z). At camera position (C,travel)
// its screen position is centre + (z*(S-centre)-f*C)/(z-travel).
// Grouping points of equal z is exact: they share one affine projection.
export function project(z, p) {
  const rest = 1 - p,
    travel = 0.83 * rest;
  const distance = z - travel;
  const k = z / Math.max(z / 4.5, distance);
  const cameraX = 256 - 256 * p * (1 - travel);
  const cameraY = -92.46 + 92.46 * p * (1 - travel);
  const x = (256 - cameraX / z) * k - 256;
  const y = (-92.46 - cameraY / z) * k + 92.46;
  const opacity = clamp((distance / z - 0.223) * 4.6);
  return { x, y, k, opacity, roll: -9 * rest };
}
// Keep the opening flight in sync with the star. Compress only the
// approach to the crest, easing back to normal speed at the last pose.
const settleAt = 4.45;
const steps = 64;
function flight(progress) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const time = (i / steps) * settleAt;
    const u = clamp((time - 2.1) / (settleAt - 2.1));
    const cameraTime = time + (5.4 - settleAt) * u * u * (3 - 2 * u);
    return progress(cameraTime / 5.4);
  });
}
function trajectory(z, id, samples, delay) {
  const poses = samples.map((p) => project(z, p));
  const frames = [],
    light = [];
  for (let i = 0; i <= steps; i++) {
    const { x, y, k, opacity, roll } = poses[i];
    if (!opacity && i < steps && poses[i + 1].opacity === 0 && i !== 0) continue;
    const at = (i * 100) / steps;
    light.push(`${at}%{opacity:${compact(clamp(1 / k) ** 3.25)}}`);
    frames.push(
      `${at}%{transform:translate(${compact(x)}px,${compact(y)}px) rotate(${compact(roll)}deg) scale(${compact(k)});opacity:${compact(opacity)}}`,
    );
  }
  return `@keyframes flux${id}{${light.join("")}} .z${id} .unresolved{animation:flux${id} ${settleAt}s ${delay} linear both} @keyframes orbit${id}{${frames.join("")}}.z${id}{transform-origin:${focus[0]}px ${focus[1]}px;animation:orbit${id} ${settleAt}s ${delay} linear both}`;
}
export function galaxy(progress, delay) {
  const samples = flight(progress);
  const camera = samples
    .map(
      (p, i) =>
        `${(i * 100) / steps}%{transform:translate(${compact(256 * p - 252)}px,${compact(91 - 92.46 * p)}px) scale(${compact(2.36 - 1.344 * p)})}`,
    )
    .join("");
  const random = sequence(127461);
  const defs = [
    halo("veil", "#193979"),
    halo("mist", "#1460e1"),
    halo("ice", "#83c6ff"),
    halo("snow", "#f6fcff"),
    halo("amber", "#ffba7d"),
  ].join("");
  const buckets = zValues.map(() => []),
    crest = zValues.map(() => []);
  const yAt = (x) => 148 - 0.00089 * (x - 919) ** 2;
  // Independent positions across the line of sight. Shuffle the nearby and
  // distant groups at each scale so that no depth plane outlines the stream.
  function scatter(kind, count, width, height, amplitude, spread, start, end) {
    // Let the outer blue light spill below the arc toward the centre,
    // with the brighter inner band on the main star's side.
    const [centre, radius, offset] = {
      veil: [651, 240, 57],
      mist: [748, 207, -26],
      ice: [754, 188, -4],
      snow: [737, 157, 0],
      amber: [868, 68, 7],
    }[kind];
    const order = Array.from({ length: count }, (_, i) => i);
    for (let j = count - 1; j > 0; j--) {
      const k = Math.floor(random() * (j + 1));
      [order[j], order[k]] = [order[k], order[j]];
    }
    for (let j = 0; j < count; j++) {
      const x = start + ((end - start) * (j + random())) / count;
      const y = yAt(x) + spread * (random() + random() - 1) + offset;
      const angle = (Math.atan(0.00178 * (919 - x)) * 180) / Math.PI;
      const id = 5 + Math.floor((27 * (order[j] + 0.5)) / count);
      const strength = amplitude * bell((x - centre) / radius);
      const w = width * (0.84 + 0.3 * random()),
        h = height * (0.81 + 0.4 * random());
      (kind === "snow" || kind === "amber" ? crest : buckets)[id].push(
        `<use xlink:href="#${kind}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${j % 2 ? w.toFixed(1) : -w.toFixed(1)} ${h.toFixed(1)})" opacity="${strength.toFixed(3)}"/>`,
      );
    }
  }
  scatter("veil", 36, 529, 511, 0.215, 84, 330, 1110);
  scatter("mist", 40, 328, 274, 0.22, 43, 390, 1100);
  scatter("ice", 54, 198, 105, 0.25, 15, 436, 1090);
  scatter("snow", 72, 122, 37, 0.3, 6, 485, 1060);
  scatter("amber", 15, 107, 28, 0.23, 4, 753, 1001);
  const near = [];
  const sky = buckets.map((pieces, i) => {
    const paths = ["", "", ""];
    for (let n = 0; n < (i < 5 ? 130 : 166); n++) {
      const x = n % 3 ? 430 + random() * 640 : random() * 1000;
      const y =
        n % 3
          ? yAt(x) + (random() + random() - 1) * (n % 2 ? 30 : 158)
          : random() * 330;
      paths[n % 3] += "M" + x.toFixed(1) + " " + y.toFixed(1) + "h.01";
    }
    let grains = "";
    for (let j = 0; j < 360; j++) {
      const x = 714 + 150 * (random() + random() + random() - 1.5) * 1.65;
      const y = yAt(x) + (random() + random() - 1) * (j % 4 ? 43 : 128);
      grains += "M" + x.toFixed(1) + " " + y.toFixed(1) + "h.01";
    }
    near.push(
      `<g class="z${i}"><g class="unresolved">${crest[i].join("")}<path d="${grains}" stroke="#e4f5ff" stroke-linecap="round" stroke-width=".63" stroke-opacity=".59"/></g></g>`,
    );
    const points = paths
      .map(
        (str, j) =>
          `<path d="${str}" stroke="${["#bcdfff", "#fffaf0", "#72adff"][j]}" stroke-width="${[0.34, 0.57, 0.46][j]}" stroke-opacity="${[0.32, 0.68, 0.46][j]}"/>`,
      )
      .join("");
    return `<g class="z${i}" stroke-linecap="round"><g class="unresolved">${pieces.join("")}</g>${points}</g>`;
  }).join("");
  return {
    defs,
    sky: sky + near.join(""),
    css:
      `@keyframes camera{${camera}}.camera{animation:camera ${settleAt}s ${delay} linear both}` +
      zValues.map((z, i) => trajectory(z, i, samples, delay)).join("\n"),
  };
}
