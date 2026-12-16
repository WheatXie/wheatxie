import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const read = (f) => readFileSync(f, "utf8");
const repos = [];
let cursor, calendar;
do {
  const result = JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        "graphql",
        "-F",
        "query=@scripts/profile.graphql",
        ...(cursor ? ["-f", "cursor=" + cursor] : []),
      ],
      { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  const { repositories, contributionsCollection } = result.data.user;
  calendar ??= contributionsCollection.contributionCalendar;
  repos.push(
    ...repositories.nodes.filter((r) => r.name.toLowerCase() !== "wheatxie"),
  );
  cursor = repositories.pageInfo.hasNextPage
    ? repositories.pageInfo.endCursor
    : null;
} while (cursor);
repos.sort(
  (a, b) =>
    b.stargazerCount - a.stargazerCount ||
    b.pushedAt.localeCompare(a.pushedAt) ||
    a.name.localeCompare(b.name),
);
const pick = repos.filter((r) => r.stargazerCount > 0).slice(0, 8);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const shorten = (s, n) => (s.length <= n ? s : s.slice(0, n - 1) + "…");
const white = "#edf1f7",
  muted = "#98a5b8",
  line = "#202630",
  blue = "#61afff",
  gold = "#ffcc68";
const colors = {
  Go: "#33d7e6",
  Python: "#ffd261",
  TypeScript: "#368bff",
  JavaScript: "#ff9462",
  CSS: "#b28dff",
  Vue: "#3edba7",
  Other: "#8493ae",
};
const icon = {
  projects: "M3 5Q3 3 5 3H18V18H5Q3 18 3 16ZM3 16Q3 13 5 13H18M7 6v4",
  stats: "M3 17v-5M10 17V3M17 17V8",
  languages: "M6 5l-5 5 5 5M14 5l5 5-5 5M12 2l-4 16",
  activity: "M1 11h4l3-8 4 14 3-6h4",
  star: "M10 1l2.8 5.9L19 8l-4.5 4.5 1 6.3L10 16l-5.5 2.8 1-6.3L1 8l6.2-1.1Z",
  fork: "M5 7v1q0 2 5 2t5-2V7M10 10v4M5 2a2 2 0 1 0 .01 0M15 2a2 2 0 1 0 .01 0M10 14a2 2 0 1 0 .01 0",
};
const glyph = (id, x, y, c = muted, k = 0.85) =>
  `<path transform="translate(${x} ${y}) scale(${k})" d="${icon[id]}" stroke="${c}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" fill="none"/>`;
const text = (x, y, s, size = 14, c = white, w = 400, anchor = "start") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${c}" font-weight="${w}" text-anchor="${anchor}">${esc(s)}</text>`;
const rect = (x, y, width, height, r, fill) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${fill}"/>`;
const rule = (x, y, w) => rect(x, y, w, 1, 0, line);
const header = (id, name) =>
  glyph(id, 23, 17, "#afc3de") + text(49, 31, name, 15, white, 550);
const card = (w, h, content) =>
  `<g><path d="M29 .5H${w - 29}Q${w - 0.5} .5 ${w - 0.5} 29V${h - 29}Q${w - 0.5} ${h - 0.5} ${w - 29} ${h - 0.5}H29Q.5 ${h - 0.5} .5 ${h - 29}V29Q.5 .5 29 .5Z" stroke="#2a303a" fill="#0b0e14"/>${rule(1, 49, w - 2)}${content}</g>`;
const save = (name, h, title, body) =>
  writeFileSync(
    "assets/" + name + ".svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="816" height="${h}" viewBox="0 0 816 ${h}" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" style="font-variant-numeric:tabular-nums"><title>${esc(title)}</title>${body}</svg>`,
  );
const desc = {
  "uiarc-pro-reverse": "React components, previews and MCP tools",
  BlogSystem: "A blog with a Go backend and a Vue editor",
  CloudHiveGallery: "A shared image library with live editing",
  MirrorBI: "AI-assisted data analysis and visualization",
  "go-redis-tokenbucket": "Rate limiting with Redis and Lua",
  GoBookBackend: "Go backend with Elasticsearch and Redis",
  Luma: "A pixel-art focus timer for the terminal",
  QuillAgent: "Read and annotate papers with AI agents",
};
const table = pick
  .map((r, i) => {
    const lang = r.primaryLanguage?.name || "Other";
    const summary = desc[r.name] ?? shorten(r.description || "", 39);
    return `<g transform="translate(0 ${50 + i * 45})">${i ? rule(23, 0, 770) : ""}
 ${text(24, 28, String(i + 1).padStart(2, "0"), 12, "#8591a4")}
 ${text(59, 28, shorten(r.name, 21), 14, white, 550)}
 ${text(250, 28, summary, 13.5, "#b1bbc9")}
 ${rect(602, 19, 8, 8, 4, colors[lang] || muted)}${text(619, 28, lang, 13, "#bdc7d5")}
 ${glyph("star", 741, 15, gold, 0.75)}${text(789, 28, r.stargazerCount, 14, white, 550, "end")}</g>`;
  })
  .join("");
const height = 59 + 45 * pick.length;
save(
  "projects",
  height,
  "Most starred projects",
  card(
    816,
    height,
    header("projects", "Projects") +
      text(249, 31, "Description", 13, muted) +
      text(601, 31, "Language", 13, muted) +
      text(790, 31, "Stars ↓", 13, muted, 400, "end") +
      table,
  ),
);
const links = repos
  .map((r) => "[" + r.name + "](https://github.com/WheatXie/" + r.name + ")")
  .join(" · ");
// Cap each project's influence proportionally, then emphasize backend work.
const projectCap = 2_000_000;
const backendWeight = 3.5;
const rawBytes = new Map();
const scores = new Map();
for (const {
  languages: { edges },
} of repos) {
  const bytes = edges.reduce((sum, edge) => sum + edge.size, 0);
  if (!bytes) continue;
  const scale = Math.min(1, projectCap / bytes);
  for (const {
    size,
    node: { name },
  } of edges) {
    const weight = name === "Go" || name === "Python" ? backendWeight : 1;
    rawBytes.set(name, (rawBytes.get(name) ?? 0) + size);
    scores.set(name, (scores.get(name) ?? 0) + size * scale * weight);
  }
}
const sorted = [...scores].sort((a, b) => b[1] - a[1]);
const total = sorted.reduce((n, r) => n + r[1], 0);
if (!total) throw Error("No public language data available");
const bytesTotal = [...rawBytes.values()].reduce((a, b) => a + b, 0);
const breakdown = [
  `This chart highlights my backend work. Each public, non-fork project contributes up to ${projectCap.toLocaleString("en-US")} bytes, split proportionally across its languages. Go and Python then receive a ${backendWeight}× weight. Other languages receive 1×. This profile repository is excluded.`,
  "",
  "| Language | Raw bytes | Raw share | Weighted share |",
  "| --- | ---: | ---: | ---: |",
  ...sorted.map(([name, score]) => {
    const bytes = rawBytes.get(name);
    return `| ${name} | ${bytes.toLocaleString("en-US")} | ${((bytes * 100) / bytesTotal).toFixed(2)}% | ${((score * 100) / total).toFixed(2)}% |`;
  }),
].join("\n");
const original = read("README.md");
if (!original.includes("<!-- weights -->"))
  throw Error("Missing language breakdown marker");
writeFileSync(
  "README.md",
  original
    .replace(
      /<!-- repos -->[^]*?<!-- end -->/,
      "<!-- repos -->\n" + links + "\n<!-- end -->",
    )
    .replace(
      /<!-- weights -->[^]*?<!-- end weights -->/,
      "<!-- weights -->\n\n" + breakdown + "\n\n<!-- end weights -->",
    ),
);
const langs =
  sorted.length > 6
    ? [
        ...sorted.slice(0, 5),
        ["Other", sorted.slice(5).reduce((n, r) => n + r[1], 0)],
      ]
    : sorted;
// Keep the same color identity in the plot and legend. Light is concentrated
// in the marks. The backing stays close to the card's black.
const inks = {
  TypeScript: "#167aff",
  CSS: "#9054ff",
  Go: "#08cbff",
  Python: "#ffb421",
  Vue: "#00e3a4",
  Other: "#8998b4",
};
const languagePlot = (variant) => {
  const dial = variant === "dial";
  const items = langs.map(([name, score]) => ({
    name,
    share: score / total,
    ink: inks[name] ?? colors[name] ?? muted,
  }));
  let left = 0;
  const segments = items
    .map(({ name, share, ink }, i) => {
      const start = left;
      left += share;
      const x = dial ? 191 : 24 + (i % 2) * 205;
      const y = dial ? 76 + i * 21 : 121 + Math.floor(i / 2) * 30;
      const legend =
        `<g fill="${ink}"><circle cx="${x + 4}" cy="${y - 4.5}" r="6" opacity=".12"/><circle cx="${x + 4}" cy="${y - 4.5}" r="3.25"/></g>` +
        text(x + 17, y, name, 13, "#c4cfdf") +
        text(
          dial ? 416 : x + 186,
          y,
          (share * 100).toFixed(1) + "%",
          13,
          "#e5ecf7",
          500,
          "end",
        );
      let marks = "";
      if (dial) {
        const point = (a, r) =>
          [
            91 + r * Math.sin(a * 2 * Math.PI),
            128 - r * Math.cos(a * 2 * Math.PI),
          ]
            .map((v) => v.toFixed(2))
            .join(" ");
        const arc = (r, w, opacity) => {
          const gap = Math.min(share * 0.18, 0.0028);
          return `<path d="M${point(start + gap, r)}A${r} ${r} 0 ${share - 2 * gap > 0.5 ? 1 : 0} 1 ${point(left - gap, r)}" fill="none" stroke="${ink}" stroke-width="${w}" opacity="${opacity}"/>`;
        };
        marks = arc(52, 12, 0.13) + arc(54, 4, 1) + arc(49, 1, 0.45);
      } else if (variant === "rail") {
        const gap = Math.min(2.8, share * 392 * 0.25);
        const w = share * 392 - gap;
        const x = 24 + 392 * start + gap / 2;
        const radius = Math.min(w / 2, 3.6);
        const band = (height, opacity) =>
          `<rect x="${x.toFixed(2)}" y="${81 - height / 2}" width="${w.toFixed(2)}" height="${height}" rx="${Math.min(radius, height / 2)}" opacity="${opacity}"/>`;
        marks = band(19, 0.12) + band(11, 0.16) + band(5, 0.98);
        for (let step = 1; step < 20; step++) {
          const at = 24 + (392 * step) / 20;
          if (at > x + 2 && at < x + w - 2)
            marks += `<path d="M${at} 72v3M${at} 87v3" stroke="${ink}" opacity=".62"/>`;
        }
      } else {
        const lo = Math.round(start * 100),
          hi = Math.round(left * 100);
        for (let j = lo; j < hi; j++) {
          const mid = (25.96 + j * 3.92).toFixed(2);
          if (variant === "dots") {
            for (let row = 0; row < 6; row++) {
              const light =
                0.47 + (0.53 * ((j * 43 + row * 31 + j * row * 17) % 47)) / 46;
              marks += `<circle cx="${mid}" cy="${71 + row * 4}" r="1.36" opacity="${light.toFixed(2)}"/>`;
            }
          } else {
            const h = j % 10 === 0 ? 21 : 17;
            // A travelling pulse with a small, deterministic phase offset.
            const delay = (
              j * 0.047 +
              0.095 * Math.sin(j * 2.3) +
              0.19 * Math.sin(j * 0.31) -
              5.4
            ).toFixed(3);
            marks += `<path class="level" style="animation-delay:${delay}s" d="M${mid} ${81 - h / 2}v${h}" stroke="${ink}" stroke-width="2.35" stroke-linecap="round"/>`;
          }
        }
      }
      return `<g fill="${ink}">${marks}</g>${legend}`;
    })
    .join("");
  let ticks = "";
  if (dial) {
    for (let i = 0; i < 100; i++)
      ticks += `<path d="M91 65v${i % 10 ? 2 : 4}" stroke="#3c4a61" transform="rotate(${i * 3.6} 91 128)"/>`;
    ticks +=
      text(91, 132, sorted.length, 24, white, 550, "middle") +
      text(91, 148, "Languages", 10, muted, 400, "middle");
  }
  return ticks + segments;
};
const strip =
  `<style>
@media (prefers-reduced-motion:no-preference){
  @keyframes levels{
    0%,100%{transform:scaleY(1)}
    8%,67%{transform:scaleY(1.15)}
    17%,53%,79%{transform:scaleY(.92)}
    24%,46%,90%{transform:scaleY(1.08)}
    34%{transform:scaleY(.86)}
    60%{transform:scaleY(.99)}
  }
  .level{transform-origin:0 81px;animation:levels 4.8s ease-in-out infinite}
}
</style>` + languagePlot("ticks");
const metrics = [
  ["projects", "Public projects", repos.length, blue],
  [
    "star",
    "Stars earned",
    repos.reduce((s, r) => s + r.stargazerCount, 0),
    gold,
  ],
  ["fork", "Forks", repos.reduce((s, r) => s + r.forkCount, 0), "#51d9bb"],
];
const rows = metrics
  .map(
    ([id, name, value, c], i) =>
      `<g transform="translate(0 ${51 + 48 * i})">${i ? rule(23, 0, 316) : ""}${glyph(id, 24, 16, c)}${text(53, 29, name, 14, "#bdc6d4")}${text(338, 30, value, 17, white, 560, "end")}</g>`,
  )
  .join("");
save(
  "stats",
  207,
  "Public non-fork projects and weighted language focus",
  card(362, 207, header("stats", "GitHub stats") + rows) +
    `<g transform="translate(376 0)">${card(440, 207, header("languages", "Languages") + text(416, 31, "Weighted", 12, muted, 400, "end") + strip)}</g>`,
);

// Use the same calendar for both the Ripple grid and the monthly totals.
const { fromGraphQL } = await import("../.local/fx/src/core/calendar.js");
const { render } = await import("../.local/fx/src/render.js");
const cal = fromGraphQL("WheatXie", calendar);
const raw = render(cal, { theme: "ripple", mode: "dark", palette: "ocean" });
const ripple = raw.slice(raw.indexOf("<style>"), raw.lastIndexOf("</svg>"));
const daily = cal.days;
let run = 0,
  longest = 0;
const monthly = new Map();
for (const { date, count } of daily) {
  run = count ? run + 1 : 0;
  longest = Math.max(run, longest);
  const key = date.slice(0, 7);
  monthly.set(key, (monthly.get(key) || 0) + count);
}
const months = [...monthly].slice(-12);
const peak = Math.max(1, ...months.map((m) => m[1]));
const bars = months
  .map(([key, n], i) => {
    const x = 28 + i * 39,
      h = Math.max(2, Math.round((66 * n) / peak));
    const mon = new Date(key + "-01T00:00Z").toLocaleString("en", {
      month: "short",
      timeZone: "UTC",
    });
    return (
      rect(x, 218, 21, 66, 5, "#151c26") +
      rect(
        x,
        284 - h,
        21,
        h,
        Math.min(5, h / 2),
        n === peak ? "#60c9ff" : n ? "#287fff" : "#28313f",
      ) +
      text(x + 10.5, 302, mon, 11.5, muted, 400, "middle") +
      text(x + 10.5, 276 - h, n, 11.5, n ? white : muted, 500, "middle")
    );
  })
  .join("");
const labels = [
  ["Active days", daily.filter((d) => d.count).length],
  ["Longest streak", longest + " days"],
  ["Best day", Math.max(...daily.map((d) => d.count)) + " contributions"],
];
const records = labels
  .map(
    ([label, num], i) =>
      text(531, 219 + 38 * i, label, 13.5, muted) +
      text(790, 219 + 38 * i, num, 14, white, 520, "end") +
      (i ? rule(531, 194 + 38 * i, 259) : ""),
  )
  .join("");
const plot = `<clipPath id="plot"><rect x="1" y="50" width="814" height="122"/></clipPath><g clip-path="url(#plot)"><g transform="translate(23 50) scale(${770 / (cal.cols * 14 - 3)}) translate(-16 0)">${ripple}</g></g>`;
save(
  "ripple",
  324,
  "Activity over the last year",
  card(
    816,
    324,
    header("activity", cal.total.toLocaleString("en-US") + " contributions") +
      text(790, 31, "Past year", 13, muted, 400, "end") +
      plot +
      rule(23, 173, 767) +
      rect(505, 196, 1, 106, 0, line) +
      bars +
      records,
  ),
);

// At phone widths the descriptions sit below the names and the panels stack.
function compact(id, h, body) {
  writeFileSync(
    "assets/" + id + "-small.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="${h}" viewBox="0 0 440 ${h}" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" style="font-variant-numeric:tabular-nums">${body}</svg>`,
  );
}
const list = pick
  .map((r, i) => {
    const lang = r.primaryLanguage?.name || "Other";
    return `<g transform="translate(0 ${50 + i * 64})">${i ? rule(23, 0, 394) : ""}
 ${text(23, 26, shorten(r.name, 24), 16, white, 550)}
 ${text(23, 49, desc[r.name] ?? shorten(r.description || "", 40), 14, "#a9b6c9")}
 ${rect(261, 17, 8, 8, 4, colors[lang] || muted)}${text(277, 26, lang, 13, muted)}
 ${glyph("star", 372, 12, gold, 0.82)}${text(416, 26, r.stargazerCount, 15, white, 550, "end")}</g>`;
  })
  .join("");
compact(
  "projects",
  59 + 64 * pick.length,
  card(
    440,
    59 + 64 * pick.length,
    header("projects", "Projects") +
      text(416, 31, "Stars ↓", 14, muted, 400, "end") +
      list,
  ),
);
compact(
  "stats",
  425,
  card(
    440,
    207,
    header("stats", "GitHub stats") +
      rows
        .replaceAll('x="338"', 'x="416"')
        .replaceAll('width="316"', 'width="394"'),
  ) +
    `<g transform="translate(0 218)">${card(440, 207, header("languages", "Languages") + text(416, 31, "Weighted", 13, muted, 400, "end") + strip)}</g>`,
);
compact(
  "ripple",
  346,
  card(
    440,
    346,
    header("activity", cal.total.toLocaleString("en-US") + " contributions") +
      text(416, 31, "Past year", 13, muted, 400, "end") +
      `<g transform="translate(12 31) scale(.51)">${plot}</g>` +
      rule(23, 126, 394) +
      `<g transform="translate(2 -23) scale(.86)">${bars}</g>` +
      rule(23, 249, 394) +
      labels
        .map(
          ([label, num], i) =>
            text(23, 275 + 26 * i, label, 14, muted) +
            text(416, 275 + 26 * i, num, 15, white, 520, "end"),
        )
        .join(""),
  ),
);
