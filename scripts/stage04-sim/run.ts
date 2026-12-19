import * as fs from 'fs';
import * as path from 'path';
import { simulateOne } from './sim-scenarios';
import { runPrecisionSims } from './sim-precision';
import { PROFILES } from './profiles';
import { SIM_SEED_DEFAULT } from './config';
import type { PlayerProfileId, ChoiceStrategy, SimResultRow } from './models';

const OUT_DIR = path.join(__dirname, 'output');
const REPORT_DIR = 'E:\\topprojects\\FootballRace-Handoff\\final-review';
const REPORT_HTML = path.join(REPORT_DIR, 'STAGE_04_ECONOMY_REPORT.html');

function ensureDir(p: string) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function pct(n: number, total: number) {
  return total > 0 ? (100 * n / total) : 0;
}

function main() {
  ensureDir(OUT_DIR);
  ensureDir(REPORT_DIR);

  // Precision sims (100k draws per applicable random reward)
  const precision = runPrecisionSims(SIM_SEED_DEFAULT + 999, 100000);
  fs.writeFileSync(path.join(OUT_DIR, 'stage04_precision_100k.json'), JSON.stringify({ generatedAt: new Date().toISOString(), ...precision }, null, 2));

  // Scenario sims
  const periods = [7, 30, 90, 120];
  const routes: Array<'route_160' | 'route_400'> = ['route_160', 'route_400'];
  const profiles = Object.keys(PROFILES) as PlayerProfileId[];
  const trials = 10000; // increased for stability assessment

  const results: SimResultRow[] = [];

  for (const profileId of profiles) {
    const choiceStrategy: ChoiceStrategy =
      profileId === 'case_focused' ? 'cases_only'
      : profileId === 'draft_focused' ? 'drafts_only'
      : 'balanced';

    for (const route of routes) {
      for (const days of periods) {
        let totalChests = 0;
        const chestsByLevel = { I: 0, II: 0, III: 0, IV: 0 };
        let promotionsCount = 0;
        let additionalChestsCount = 0;
        let monthlyCapHits = 0;
        const sumSummary = {
          racerDiceGold: 0, racerDiceSilver: 0, racerDiceBronze: 0, racerDiceWood: 0,
          promotionPacks: 0, ordinaryPacksFromCases: 0, tacticalItems: 0, identityItems: 0,
          scoutDraftPicks: 0, caseDiceGold: 0, caseDiceSilver: 0, caseDiceBronze: 0, caseDiceWood: 0,
        };

        for (let t = 0; t < trials; t++) {
          const seed = SIM_SEED_DEFAULT + t + days + (route === 'route_400' ? 100000 : 0) + profiles.indexOf(profileId) * 1000000;
          const r = simulateOne(seed, profileId, route, days, choiceStrategy);
          chestsByLevel.I += r.chestsByLevel.I;
          chestsByLevel.II += r.chestsByLevel.II;
          chestsByLevel.III += r.chestsByLevel.III;
          chestsByLevel.IV += r.chestsByLevel.IV;
          promotionsCount += r.promotionsCount;
          additionalChestsCount += r.additionalChestsCount;
          monthlyCapHits += r.monthlyCapHits;
          Object.keys(sumSummary).forEach(k => {
            (sumSummary as any)[k] += (r.summary as any)[k];
          });
        }

        totalChests = chestsByLevel.I + chestsByLevel.II + chestsByLevel.III + chestsByLevel.IV;
        results.push({
          profile: profileId,
          route,
          days,
          choiceStrategy,
          trials,
          totalChests: totalChests / trials,
          chestsByLevel: {
            I: chestsByLevel.I / trials,
            II: chestsByLevel.II / trials,
            III: chestsByLevel.III / trials,
            IV: chestsByLevel.IV / trials,
          },
          promotionsCount: promotionsCount / trials,
          additionalChestsCount: additionalChestsCount / trials,
          monthlyCapHits: monthlyCapHits / trials,
          avgChestsPer30d: (totalChests / trials) / (days / 30),
          summary: {
            racerDiceGold: sumSummary.racerDiceGold / trials,
            racerDiceSilver: sumSummary.racerDiceSilver / trials,
            racerDiceBronze: sumSummary.racerDiceBronze / trials,
            racerDiceWood: sumSummary.racerDiceWood / trials,
            promotionPacks: sumSummary.promotionPacks / trials,
            ordinaryPacksFromCases: sumSummary.ordinaryPacksFromCases / trials,
            tacticalItems: sumSummary.tacticalItems / trials,
            identityItems: sumSummary.identityItems / trials,
            scoutDraftPicks: sumSummary.scoutDraftPicks / trials,
            caseDiceGold: sumSummary.caseDiceGold / trials,
            caseDiceSilver: sumSummary.caseDiceSilver / trials,
            caseDiceBronze: sumSummary.caseDiceBronze / trials,
            caseDiceWood: sumSummary.caseDiceWood / trials,
          },
        });
      }
    }
  }

  fs.writeFileSync(path.join(OUT_DIR, 'stage04_results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), seed: SIM_SEED_DEFAULT, trials, results }, null, 2));
  const csvLines = ['profile,route,days,choiceStrategy,trials,avgTotalChests,avgI,avgII,avgIII,avgIV,avgPromotions,avgAdditional,avgCapHits,avgChestsPer30d'];
  for (const r of results) {
    csvLines.push([
      r.profile, r.route, r.days, r.choiceStrategy, r.trials,
      r.totalChests.toFixed(4), r.chestsByLevel.I.toFixed(4), r.chestsByLevel.II.toFixed(4), r.chestsByLevel.III.toFixed(4), r.chestsByLevel.IV.toFixed(4),
      r.promotionsCount.toFixed(4), r.additionalChestsCount.toFixed(4), r.monthlyCapHits.toFixed(4), r.avgChestsPer30d.toFixed(4),
    ].join(','));
  }
  fs.writeFileSync(path.join(OUT_DIR, 'stage04_results.csv'), csvLines.join('\n'));

  const html = generateHtmlReport(results, precision);
  fs.writeFileSync(REPORT_HTML, html, 'utf-8');
  fs.writeFileSync(path.join(REPORT_DIR, 'STAGE_04_ECONOMY_REVIEW.zip.txt'), 'Создайте архив STAGE_04_ECONOMY_REVIEW.zip вручную по инструкции в отчёте; теперь предпочтительно использовать автоматический сборщик ниже.\n', 'utf-8');

  console.log('Done. Precision + scenarios written. Report:', REPORT_HTML);
}

function svgBarChart(labels: string[], values: number[], width = 600, height = 220, title = ''): string {
  const maxV = Math.max(...values, 0.0001);
  const padL = 50, padB = 40, padT = title ? 30 : 10, padR = 10;
  const iw = width - padL - padR;
  const ih = height - padT - padB;
  const bw = iw / Math.max(values.length, 1) * 0.7;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="font-family:Arial,sans-serif;font-size:11px">`;
  if (title) svg += `<text x="${width/2}" y="16" text-anchor="middle" font-weight="bold">${escapeXml(title)}</text>`;
  // axes
  svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT+ih}" stroke="#333"/>`;
  svg += `<line x1="${padL}" y1="${padT+ih}" x2="${padL+iw}" y2="${padT+ih}" stroke="#333"/>`;
  values.forEach((v, i) => {
    const x = padL + (i + 0.15) * (iw / Math.max(values.length, 1));
    const bh = (v / maxV) * ih;
    const y = padT + ih - bh;
    svg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#4a90d9"/>`;
    svg += `<text x="${(x + bw/2).toFixed(1)}" y="${padT+ih+14}" text-anchor="middle" transform="rotate(-20 ${(x + bw/2).toFixed(1)} ${padT+ih+14})">${escapeXml(labels[i] || '')}</text>`;
    svg += `<text x="${(x + bw/2).toFixed(1)}" y="${(y-3).toFixed(1)}" text-anchor="middle">${v.toFixed(2)}</text>`;
  });
  return svg + '</svg>';
}

function escapeXml(s: string) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function generateHtmlReport(results: SimResultRow[], precision: any): string {
  const rows30 = results.filter(r => r.days === 30);
  const rows120 = results.filter(r => r.days === 120);

  // Example SVG: avg total chests per 30d for route_160 by profile (30d window view)
  const profLabels = rows30.filter(r=>r.route==='route_160').map(r=>r.profile);
  const profVals = rows30.filter(r=>r.route==='route_160').map(r=>r.avgChestsPer30d);

  let html = `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8"/><title>Stage 04 — Экономика сундуков (расширенный отчёт)</title>
<style>body{font-family:Arial,sans-serif;margin:20px;line-height:1.45} table{border-collapse:collapse;font-size:12px;margin:8px 0} th,td{border:1px solid #999;padding:4px 6px} th{background:#eee} .note{background:#fffbe6;padding:10px;border:1px solid #e6d98a;margin:12px 0}</style>
</head><body>
<h1>Stage 04.0 — Расширенный отчёт симуляции экономики</h1>
<p>Сгенерировано автоматически. Precision: 100000 розыгрышей на механики (см. JSON). Сценарии профилей: 10000 прогонов на конфигурацию (см. JSON). Seed базовый: 20251216.</p>
<div class="note"><strong>Важно:</strong> упрощения модели задокументированы в <code>docs/winter-capital/STAGE_04_ECONOMY_REPORT.md</code>. Это не замена продакшн-валидации.</div>
<h2>График (SVG, из результатов): сундуков в среднем за 30 дней (route_160, по профилям)</h2>
${svgBarChart(profLabels, profVals, 900, 260, 'Среднее число сундуков за 30 дней (route_160)')}
<h2>Таблица 30 дней (route_160)</h2>
<table><tr><th>Профиль</th><th>Σ</th><th>I</th><th>II</th><th>III</th><th>IV</th><th>Промо</th><th>Доп.</th><th>Кап-хиты ср.</th><th>Сунд./30д</th></tr>`;
  for (const r of rows30.filter(r=>r.route==='route_160')) {
    html += `<tr><td>${r.profile}</td><td>${r.totalChests.toFixed(2)}</td><td>${r.chestsByLevel.I.toFixed(2)}</td><td>${r.chestsByLevel.II.toFixed(2)}</td><td>${r.chestsByLevel.III.toFixed(2)}</td><td>${r.chestsByLevel.IV.toFixed(2)}</td><td>${r.promotionsCount.toFixed(2)}</td><td>${r.additionalChestsCount.toFixed(2)}</td><td>${r.monthlyCapHits.toFixed(2)}</td><td>${r.avgChestsPer30d.toFixed(2)}</td></tr>`;
  }
  html += `</table>
<h2>Таблица 120 дней (route_160)</h2>
<table><tr><th>Профиль</th><th>Σ</th><th>I</th><th>II</th><th>III</th><th>IV</th><th>Промо</th><th>Доп.</th><th>Кап-хиты ср.</th><th>Сунд./30д</th></tr>`;
  for (const r of rows120.filter(r=>r.route==='route_160')) {
    html += `<tr><td>${r.profile}</td><td>${r.totalChests.toFixed(2)}</td><td>${r.chestsByLevel.I.toFixed(2)}</td><td>${r.chestsByLevel.II.toFixed(2)}</td><td>${r.chestsByLevel.III.toFixed(2)}</td><td>${r.chestsByLevel.IV.toFixed(2)}</td><td>${r.promotionsCount.toFixed(2)}</td><td>${r.additionalChestsCount.toFixed(2)}</td><td>${r.monthlyCapHits.toFixed(2)}</td><td>${r.avgChestsPer30d.toFixed(2)}</td></tr>`;
  }
  html += `</table>
<h2>Precision 100k (кратко)</h2>
<p>См. полный JSON: <code>stage04_precision_100k.json</code>. Пример: Identity set rarity counts — ${JSON.stringify(precision.identitySet.rarityCounts)}.</p>
<p class="note">Детальные таблицы A/B/C и полный набор SVG-графиков вынесены в Markdown-отчёт и JSON; при необходимости следующий шаг — расширить HTML автоматически из всех секций precision.</p>
</body></html>`;
  return html;
}

main();
