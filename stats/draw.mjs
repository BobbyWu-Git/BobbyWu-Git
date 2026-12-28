// Redraws the four pictures in this folder and the numbers block in README.md
// from GitHub's public contribution page. No login, no service, no dependencies.
//   node stats/draw.mjs            fetch and draw
//   node stats/draw.mjs page.html  draw from a saved copy
import { readFileSync, writeFileSync } from 'node:fs';
const USER = 'BobbyWu-Git';
const here = new URL('./', import.meta.url);

let html;
if (process.argv[2]) html = readFileSync(process.argv[2], 'utf8');
else {
  const r = await fetch(`https://github.com/users/${USER}/contributions`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}; nothing changed`);
  html = await r.text();
}

const tips = new Map([...html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions?/g)]
  .map(m => [m[1], m[2] === 'No' ? 0 : Number(m[2].replaceAll(',', ''))]));
const days = [...html.matchAll(/<td[^>]*\bdata-date="([\d-]+)"[^>]*>/g)].map(([tag, date]) => {
  const n = tips.get(tag.match(/\bid="([^"]+)"/)?.[1]);
  if (n === undefined) throw new Error(`no count for ${date}; nothing changed`);
  return { date, n };
}).sort((a, b) => (a.date < b.date ? -1 : 1));
const stated = Number(html.match(/([\d,]+)\s+contributions?\s+in the last year/)?.[1].replaceAll(',', ''));
const total = days.reduce((s, d) => s + d.n, 0);
// Refuse to draw anything that does not add up to the figure GitHub itself prints.
if (days.length < 360 || total !== stated) throw new Error(`days ${days.length}, sum ${total}, GitHub says ${stated}; nothing changed`);

const active = days.filter(d => d.n).length;
const byMonth = new Map();
for (const d of days) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + d.n);
const months = [...byMonth].slice(-12);
const name = (ym, s = 'short') => new Date(`${ym}-15T12:00Z`).toLocaleString('en-US', { month: s, timeZone: 'UTC' });
const last = days.at(-1).date;
const asOf = new Date(`${last}T12:00Z`).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const f = n => n.toLocaleString('en-US');

const W = 380, H = 190;
const modes = {
  light: { bg: '#ffffff', edge: '#d1d9e0', ink: '#1f2328', soft: '#59636e', bar: '#257de0' },
  dark: { bg: '#0d1117', edge: '#3d444d', ink: '#f0f6fc', soft: '#9198a1', bar: '#338ced' },
};
const frame = (c, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif">
<title>${title}</title>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${c.bg}" stroke="${c.edge}"/>
${body}
</svg>
`;
const text = (x, y, size, fill, s, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${s}</text>`;

const alt1 = `${f(total)} contributions on ${active} active days in 12 months, as of ${asOf}`;
const alt2 = `Contributions by month: ${months.map(([m, n]) => `${name(m)} ${f(n)}`).join(', ')}`;
for (const [mode, c] of Object.entries(modes)) {
  writeFileSync(new URL(`numbers-${mode}.svg`, here), frame(c, alt1, [
    text(20, 32, 14, c.soft, 'Last 12 months on GitHub'),
    text(20, 92, 44, c.ink, f(total), 'font-weight="600"'),
    text(20, 114, 14, c.soft, 'contributions'),
    text(230, 92, 44, c.ink, active, 'font-weight="600"'),
    text(230, 114, 14, c.soft, 'active days'),
    text(20, 170, 13, c.soft, `As of ${asOf}`),
  ].join('\n')));

  const max = Math.max(...months.map(m => m[1])), base = 154, tall = 88, slot = (W - 40) / months.length, bw = 18;
  const bars = months.map(([m, n], i) => {
    const h = Math.max(1, n / max * tall), x = 20 + i * slot + (slot - bw) / 2, r = Math.min(4, h), y = base - h, mid = x + bw / 2;
    return `<path d="M${x.toFixed(1)} ${base}V${(y + r).toFixed(1)}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${base}z" fill="${c.bar}"/>`
      + text(mid.toFixed(1), base + 17, 12, c.soft, name(m), 'text-anchor="middle"')
      + (n === max ? text(mid.toFixed(1), (y - 7).toFixed(1), 13, c.ink, f(n), 'text-anchor="middle" font-weight="600"') : '');
  });
  writeFileSync(new URL(`months-${mode}.svg`, here), frame(c, alt2, [
    text(20, 32, 14, c.soft, 'Contributions by month'),
    ...bars,
    `<path d="M20 ${base + .5}H${W - 20}" stroke="${c.edge}"/>`,
  ].join('\n')));
}

const pic = (file, alt) => `  <a href="https://github.com/${USER}">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="stats/${file}-dark.svg">
      <img src="stats/${file}-light.svg" width="${W}" alt="${alt}">
    </picture>
  </a>`;
const readme = new URL('../README.md', here);
const old = readFileSync(readme, 'utf8');
const block = `<!-- stats:start -->\n<p>\n${pic('numbers', alt1)}\n${pic('months', alt2)}\n</p>\n<!-- stats:end -->`;
const next = old.replace(/<!-- stats:start -->[\s\S]*<!-- stats:end -->/, () => block);
if (!next.includes(block)) throw new Error('README.md has lost its stats markers');
writeFileSync(readme, next);
console.log(alt1 + '\n' + alt2);
