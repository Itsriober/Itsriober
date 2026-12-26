// Draws the profile animation: a matatu driving past a Nairobi skyline built
// from the last year of contributions. No dependencies.
//
//   GITHUB_TOKEN=... node scripts/matatu.mjs --user Itsriober --out dist
//   node scripts/matatu.mjs --data days.json --out dist
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const WIDTH = 850;
const HEIGHT = 250;
const GROUND = 196;
const LEFT = 28;
const LOOP = 18; // seconds for one drive across
const START = -150; // matatu x when the loop begins
const END = WIDTH + 20;
const NOSE = 124; // matatu length, front bumper
const PARKED = 560; // where it stands when motion is off
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const THEMES = {
  light: {
    sky: '#f4efe5', orb: '#f39314', far: '#e3dac7', near: '#1f4d3d', alt: '#2c6650',
    tower: '#d96800', window: '#f4efe5', unlit: '#3d6b5a', road: '#2a2723', dash: '#f4efe5',
    text: '#171717', muted: '#5f5a50', kerb: '#d8d2c4',
  },
  dark: {
    sky: '#12100d', orb: '#f4efe5', far: '#1c1915', near: '#2b2721', alt: '#353027',
    tower: '#8a4708', window: '#ffb35c', unlit: '#474034', road: '#050403', dash: '#aea697',
    text: '#f4efe5', muted: '#aea697', kerb: '#332e26',
  },
};

/** Groups days (oldest first) into weeks that start on Sunday, as GitHub does. */
export function toWeeks(days) {
  const weeks = [];
  for (const day of days) {
    const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weeks.length === 0) weeks.push({ start: day.date, total: 0, active: 0 });
    const week = weeks[weeks.length - 1];
    week.total += day.count;
    if (day.count > 0) week.active += 1;
  }
  return weeks.slice(-53);
}

export function longestStreak(days) {
  let best = 0;
  let run = 0;
  for (const { count } of days) {
    run = count > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`;

function skyline(weeks, c) {
  const max = Math.max(1, ...weeks.map((w) => w.total));
  const busiest = weeks.findIndex((w) => w.total === max);
  const pitch = (WIDTH - LEFT * 2) / Math.max(weeks.length, 1);
  return weeks
    .map((week, i) => {
      const x = +(LEFT + i * pitch).toFixed(1);
      const w = +(pitch - 2).toFixed(1);
      if (week.total === 0) return rect(x, GROUND - 6, w, 6, c.far);
      const h = Math.round(18 + 100 * Math.sqrt(week.total / max));
      // The busiest week is drawn as KICC, Nairobi's round conference tower.
      if (i === busiest) return kicc(x + w / 2, h + 8, c);
      let out = rect(x, GROUND - h, w, h, i % 2 ? c.near : c.alt);
      if (i % 9 === 4) out += rect(x + w / 2 - 0.5, GROUND - h - 9, 1, 9, c.alt);
      // One window per possible active day; lit ones are days with commits.
      for (let d = 0; d < 7; d++) {
        const y = GROUND - h + 5 + d * 8;
        if (y > GROUND - 8) break;
        out += rect(+(x + w / 2 - 2).toFixed(1), y, 4, 3, d < week.active ? c.window : c.unlit);
      }
      return out;
    })
    .join('');
}

function kicc(cx, h, c) {
  const top = GROUND - h;
  let out = rect(cx - 9, top, 18, h, c.tower);
  for (let y = top + 6; y < GROUND - 6; y += 7) out += rect(cx - 9, y, 18, 2, c.window, ' opacity="0.7"');
  out += `<path d="M${cx - 17} ${top - 7}h34l-7 7h-20z" fill="${c.tower}"/>`;
  out += `<path d="M${cx - 7} ${top - 7}l7-8 7 8z" fill="${c.tower}"/>`;
  return out;
}

/** A distant ridge and two acacias, drawn behind the buildings. */
function backdrop(c) {
  const acacia = (x, s) =>
    `<g transform="translate(${x} ${GROUND}) scale(${s})" fill="${c.far}"><path d="M-2 0V-34l-12-12h4l9 8 1-10h3v12l10-10h4l-14 15V0z"/><ellipse cx="0" cy="-52" rx="34" ry="9"/></g>`;
  return (
    `<path d="M0 ${GROUND}V150q70-34 150-8t170-4q90-38 190-6t180-10q90-30 160 12V${GROUND}z" fill="${c.far}" opacity="0.6"/>` +
    acacia(46, 1.1) +
    acacia(800, 0.9)
  );
}

/** One waiting passenger per month, sized like a contribution square. */
function passengers(weeks, c) {
  const months = new Map();
  weeks.forEach((w, i) => {
    const key = w.start.slice(0, 7);
    const month = months.get(key) ?? { total: 0, first: i, month: Number(key.slice(5)) - 1 };
    month.total += w.total;
    months.set(key, month);
  });
  const list = [...months.values()].slice(-12);
  const max = Math.max(1, ...list.map((m) => m.total));
  const pitch = (WIDTH - LEFT * 2) / Math.max(weeks.length, 1);
  const greens = ['#9be9a8', '#40c463', '#30a14e', '#216e39'];
  let css = '';
  let art = '';
  list.forEach((m, n) => {
    const x = Math.round(LEFT + m.first * pitch + 8);
    art += `<text x="${x - 4}" y="${HEIGHT - 8}" class="m">${MONTHS[m.month]}</text>`;
    if (m.total === 0) return;
    const fill = greens[Math.min(3, Math.floor((m.total / max) * 4))];
    // The moment the front bumper reaches this passenger.
    const at = +(((x - NOSE - START) / (END - START)) * 100).toFixed(2);
    css += `@keyframes p${n}{0%,${at}%{opacity:1;transform:translateY(0)}${+(at + 2).toFixed(2)}%,97%{opacity:0;transform:translateY(-14px)}100%{opacity:1;transform:translateY(0)}}.p${n}{animation:p${n} ${LOOP}s linear infinite}`;
    art += `<g class="p p${n}"><g transform="translate(${x} ${GROUND + 2})">${rect(0, 0, 9, 9, fill, ' rx="2"')}<circle cx="3" cy="3.5" r="1" fill="#0d1117"/><circle cx="6.5" cy="3.5" r="1" fill="#0d1117"/><path d="M2.5 9v4M6.5 9v4" stroke="${fill}" stroke-width="1.5"/></g></g>`;
  });
  return { css, art };
}

function matatu() {
  const wheel = (x) =>
    `<g transform="translate(${x} 46)"><circle r="10" fill="#0b0a08"/><g class="wheel"><circle r="4.5" fill="#d8d2c4"/><path d="M-4.5 0h9M0-4.5v9" stroke="#5f5a50" stroke-width="1.4"/></g></g>`;
  const windows = [10, 30, 50, 70].map((x) => rect(x, 10, 16, 13, '#9fd3e6', ' rx="2"')).join('');
  return [
    // roof rack with luggage
    rect(14, -5, 26, 8, '#1f4d3d', ' rx="2"'),
    rect(44, -3, 18, 6, '#d96800', ' rx="2"'),
    `<path d="M8 3h80" stroke="#171717" stroke-width="1.5"/>`,
    // body and nose
    `<path d="M2 10q0-7 7-7h90q9 0 15 12l8 8q2 2 2 6v12q0 4-4 4H6q-4 0-4-4z" fill="#f39314" stroke="#171717" stroke-width="1.5"/>`,
    windows,
    `<path d="M92 10h8q6 1 11 13H92z" fill="#9fd3e6"/>`,
    // livery
    `<path d="M2 27h120v9H2z" fill="#1f4d3d"/>`,
    `<path d="M2 36l18-9h9l-18 9zm22 0l18-9h5l-18 9z" fill="#d96800"/>`,
    `<text x="78" y="34.2" class="plate">ILLUSTRIOBER</text>`,
    rect(119, 33, 6, 5, '#fff1d0', ' rx="1"'),
    rect(1, 31, 3, 6, '#c0392b'),
    wheel(26),
    wheel(98),
  ].join('');
}

export function render(days, theme) {
  const c = THEMES[theme];
  const weeks = toWeeks(days);
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const streak = longestStreak(days);
  const number = total.toLocaleString('en-US');
  const label = `${number} contributions in the last year, longest streak ${streak} days`;
  const riders = passengers(weeks, c);
  const orb =
    theme === 'light'
      ? `<circle cx="722" cy="44" r="18" fill="${c.orb}"/>`
      : `<circle cx="722" cy="44" r="15" fill="${c.orb}"/><circle cx="730" cy="39" r="13" fill="${c.sky}"/>` +
        [[420, 22], [505, 48], [590, 18], [668, 58], [776, 24], [822, 82], [360, 52]]
          .map(([x, y], i) => `<circle class="star" style="animation-delay:-${i * 0.7}s" cx="${x}" cy="${y}" r="1.2" fill="${c.orb}"/>`)
          .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="A matatu driving past a Nairobi skyline. ${label}.">
<style>
text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.h{font-size:20px;font-weight:700;fill:${c.text}}
.s{font-size:12px;fill:${c.muted}}
.m{font-size:10px;fill:${c.muted}}
.plate{font-size:6.5px;font-weight:700;fill:#f4efe5;text-anchor:middle;letter-spacing:.3px}
.bus{transform:translate(${PARKED}px,0);animation:drive ${LOOP}s linear infinite}
.bob{animation:bob .45s ease-in-out infinite alternate}
.wheel{animation:spin .7s linear infinite}
.star{animation:blink 4s ease-in-out infinite}
.smoke{opacity:0;animation:smoke 1.2s ease-out infinite}
@keyframes drive{from{transform:translate(${START}px,0)}to{transform:translate(${END}px,0)}}
@keyframes bob{to{transform:translateY(-1.5px)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes blink{50%{opacity:.25}}
@keyframes smoke{0%{opacity:.7;transform:translate(0,0)}100%{opacity:0;transform:translate(-22px,-10px)}}
${riders.css}
@media (prefers-reduced-motion:reduce){.bus,.bob,.wheel,.star,.smoke,.p{animation:none}}
</style>
<clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="10"/></clipPath>
<g clip-path="url(#frame)">
${rect(0, 0, WIDTH, HEIGHT, c.sky)}
${orb}
${backdrop(c)}
<text x="${LEFT}" y="34" class="h">${number} contributions</text>
<text x="${LEFT}" y="52" class="s">last 12 months · longest streak ${streak} days</text>
${skyline(weeks, c)}
${rect(0, GROUND, WIDTH, 16, c.kerb)}
${rect(0, GROUND + 16, WIDTH, 24, c.road)}
<path d="M0 ${GROUND + 28}H${WIDTH}" stroke="${c.dash}" stroke-width="2" stroke-dasharray="18 16" opacity="0.6"/>
${riders.art}
<g class="bus"><g transform="translate(0 ${GROUND - 25})">
<circle class="smoke" cx="-2" cy="42" r="4" fill="${c.muted}"/>
<circle class="smoke" style="animation-delay:-.6s" cx="-2" cy="42" r="3" fill="${c.muted}"/>
<g class="bob">${matatu()}</g>
</g></g>
</g>
</svg>
`;
}

async function fetchDays(login, token) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'User-Agent': 'matatu-profile' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) {
    throw new Error(`GitHub API ${response.status}: ${JSON.stringify(body.errors ?? body.message)}`);
  }
  return body.data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }));
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i === -1 ? fallback : args[i + 1];
  };
  const file = option('data');
  const days = file
    ? JSON.parse(readFileSync(file, 'utf8'))
    : await fetchDays(option('user', 'Itsriober'), process.env.GITHUB_TOKEN);
  const out = option('out', 'dist');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'matatu.svg'), render(days, 'light'));
  writeFileSync(join(out, 'matatu-dark.svg'), render(days, 'dark'));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  console.log(`${days.length} days, ${total} contributions, longest streak ${longestStreak(days)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
