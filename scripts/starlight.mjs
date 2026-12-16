import { deflateSync, crc32 } from "node:zlib";
const uint = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const chunk = (tag, bytes) => {
  const data = Buffer.concat([Buffer.from(tag), bytes]);
  return Buffer.concat([uint(bytes.length), data, uint(crc32(data))]);
};
const clamp = (t) => Math.min(1, Math.max(0, t));
const bell = (t) => Math.exp(-t * t);
let seed = 7766;
const sample = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const grain = () => sample() + sample() - 1;
// Paint a single continuous surface, with the rims and narrow specular
// reflections following the concavity of the four arms.
export function material(size, shade) {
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

// Star irradiance falls off continuously. Spread the light along the two
// diffraction axes before applying a soft exposure response, rather than
// clipping all three channels at a fixed radius.
export function optics() {
  const star = material(336, (x, y) => {
    const u = Math.abs(x),
      v = Math.abs(y),
      r = Math.hypot(x, y);
    const scatter = 1 + 0.21 * grain();
    const nucleus =
      2.4 * bell(r / 0.047) +
      0.68 * bell(r / 0.112) +
      0.31 * bell(r / 0.235) +
      0.084 * bell(r / 0.53);
    const rgb = [1, 0.98, 0.96].map((t, i) => {
      const shift = i - 1;
      const across =
        bell((y + 0.004 * shift) / 0.018) * bell((x + 0.083 * shift) / 0.52);
      const up = bell((x - 0.009 * shift) / 0.017) * bell(y / 0.44);
      const spectral = [
        bell((u - 0.6) / 0.19),
        bell((u - 0.39) / 0.2),
        bell((u - 0.32) / 0.26),
      ][i];
      const rays =
        across * (0.54 + 0.56 * spectral) +
        0.82 * up +
        0.27 * bell(v / 0.043) * bell(u / 0.27) +
        0.24 * bell(u / 0.036) * bell(v / 0.26);
      const energy = scatter * (nucleus * t + rays);
      return 1 - Math.exp(-energy * 1.44);
    });
    return emission(rgb, r);
  });
  const streak = material(448, (x, y) => {
    const r = Math.abs(x);
    const rgb = [-1, 0, 1].map((shift, i) => {
      const spectral = [
        bell((r - 0.67) / 0.19),
        bell((r - 0.38) / 0.22),
        bell((r - 0.24) / 0.3),
      ][i];
      return (
        (1 - bell(r / 0.078)) *
        (0.89 + 0.2 * grain()) *
        (bell((y + 0.002 * shift) / 0.007) * (0.38 + 0.4 * spectral) +
          0.22 * bell(y / 0.021) * (0.35 + spectral)) *
        bell(r / 0.74)
      );
    });
    return emission(rgb, r);
  });
  return { star, streak };
}
function emission(rgb, r) {
  const a = Math.max(...rgb);
  if (a < 0.002 || r >= 1) return [0, 0, 0, 0];
  return [
    ...rgb.map((c) => Math.min(1, c / Math.min(a, 1))),
    Math.min(1, a) * clamp((1 - r) * 4),
  ];
}
