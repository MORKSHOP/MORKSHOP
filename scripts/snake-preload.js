// Inyecta las contribuciones REALES (contributions.json) en el action de Platane/snk.
//
// Motivo: la API de GitHub solo devuelve las contribuciones PUBLICAS con un token
// con scope `repo`; las privadas necesitan `read:user`. En vez de eso usamos el
// grafo real guardado en contributions.json, que SI incluye las contribuciones
// privadas. Asi el gusanito se come todos los dias activos de verdad.
//
// Uso (ver .github/workflows/snake.yml):
//   node -r ./scripts/snake-preload.js <bundle de Platane>
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const data = JSON.parse(
  fs.readFileSync(path.join(ROOT, "contributions.json"), "utf8")
);

// agrupar por semanas (domingo..sabado), igual que hace la API de GitHub
const weeks = new Map();
for (const c of data.cells) {
  const d = new Date(c.date + "T00:00:00Z");
  const sun = new Date(d.getTime() - d.getUTCDay() * 86400000);
  const key = sun.toISOString().slice(0, 10);
  if (!weeks.has(key)) weeks.set(key, []);
  weeks.get(key).push(c);
}

const LEVEL = [
  "NONE",
  "FIRST_QUARTILE",
  "SECOND_QUARTILE",
  "THIRD_QUARTILE",
  "FOURTH_QUARTILE",
];

const weekArr = [...weeks.keys()].sort().map((k) => ({
  contributionDays: weeks.get(k).map((c) => {
    const d = new Date(c.date + "T00:00:00Z");
    return {
      contributionCount: c.level,
      contributionLevel: LEVEL[c.level] || "NONE",
      weekday: d.getUTCDay(),
      date: c.date,
    };
  }),
}));

const payload = {
  data: {
    user: {
      contributionsCollection: {
        contributionCalendar: { weeks: weekArr },
      },
    },
  },
};

// inputs que lee el action (solo si no vienen ya del workflow)
process.env.GITHUB_TOKEN = process.env.GITHUB_TOKEN || "local-fake-token";
process.env.INPUT_GITHUB_USER_NAME =
  process.env.INPUT_GITHUB_USER_NAME || "edgaralejandro0105-stack";
if (!process.env.INPUT_OUTPUTS) {
  process.env.INPUT_OUTPUTS = [
    "dist/github-contribution-grid-snake.svg",
    "dist/github-contribution-grid-snake-dark.svg?palette=github-dark",
  ].join("\n");
}

// interceptar fetch -> devolver nuestros datos en vez de llamar a la API
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).includes("api.github.com")) {
    return {
      ok: true,
      status: 200,
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    };
  }
  return realFetch(url, opts);
};

const active = data.cells.filter((c) => c.level > 0).length;
console.log(
  `[snake-preload] celdas=${data.cells.length} activas=${active} semanas=${weekArr.length}`
);
