#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST hardware-fault consistency check (developer-only; not deployed — see .vercelignore).
   No dependencies.  Usage:  node scripts/check-data.mjs        (exit code 1 on any failure)

   The built-in rig preset data/rigs/agcm-default.js (faults.deadInputs, faults.brokenFaders,
   faults.faultyBuses) is the single source of truth for the rig's faults; it is read here through the
   data/hardware.js compatibility layer. This check fails when:
   1. data/hardware.js logs an "[AGCM config]" warning while deriving the rig (a working channel on a
      dead port, a faulty bus that still feeds an output, an unresolved {token} in the preset).
   2. docs/ARCHITECTURE.md's Fault-Bypass Rules disagree with it: dead AudioLink ports, the broken
      fader, the faulty mix, soft patches, spare ports and the console channels left open.
   3. docs/database-schema-blueprint.sql's hardware_faults seed disagrees with it: one 'Port N' DEAD row per dead
      port, one 'Fader N' BROKEN row and one MIX FAULTY row.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');

const errors = [];
const notes = [];
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const nums = s => [...String(s).matchAll(/\d+/g)].map(m => Number(m[0]));
// "18–21, 30–32" / "18–21 and 30–32" / "18-21" → [18, 19, 20, 21, 30, 31, 32]
const expandRanges = s => String(s).split(/,|\band\b/).map(x => x.trim()).filter(Boolean).flatMap(part => {
  const m = part.match(/^(\d+)\s*[–-]\s*(\d+)$/);
  if (m) { const out = []; for (let i = +m[1]; i <= +m[2]; i++) out.push(i); return out; }
  return nums(part);
});
const show = a => `[${a.join(', ')}]`;

// ── 1. Source of truth, with its own derivation warnings captured ──
const warnings = [];
const realWarn = console.warn;
console.warn = (...args) => { warnings.push(args.join(' ')); };
let RIG, FAULTS;
try {
  ({ RIG, FAULTS } = await import(pathToFileURL(path.join(ROOT_DIR, 'data/hardware.js')).href));
} finally {
  console.warn = realWarn;
}
warnings.filter(w => w.includes('[AGCM config]')).forEach(w => errors.push(`data/hardware.js: ${w}`));

const dead = [...FAULTS.deadPorts];
const fader = Number(FAULTS.brokenFaderCh);
const mix = String(FAULTS.brokenMix);
const spare = [...FAULTS.sparePorts].sort((a, b) => a - b);
const openCh = [...FAULTS.openConsoleChannels].sort((a, b) => a - b);
const soft = FAULTS.softPatches.map(s => `${s.port}->${s.ch}`).sort();
if (!dead.length) errors.push('data/hardware.js: deadSnakePorts is empty — the checks below would prove nothing');
if (!sameList(dead, [...RIG.deadSnakePorts])) errors.push('data/hardware.js: FAULTS.deadPorts differs from RIG.deadSnakePorts');
notes.push(`data/hardware.js: dead ports ${FAULTS.deadPortRanges}, broken fader ${fader}, faulty ${mix}, open Ch ${FAULTS.openConsoleChRanges}, spare ${FAULTS.sparePortRanges}, soft patch ${FAULTS.softPatchText}`);

// ── 2. docs/ARCHITECTURE.md ──
{
  const doc = read('docs/ARCHITECTURE.md');
  const FILE = 'docs/ARCHITECTURE.md';
  const want = (label, re) => { const m = doc.match(re); if (!m) errors.push(`${FILE}: cannot find ${label} (expected text matching ${re})`); return m; };

  const d = want('the dead-port line', /\*\*Dead AudioLink Ports:\*\*\s*`([^`]*)`\s*\(ports ([^)]*)\)/);
  if (d) {
    if (!sameList(nums(d[1]), dead)) errors.push(`${FILE}: dead ports ${show(nums(d[1]))}, data/hardware.js has ${show(dead)}`);
    if (!sameList(expandRanges(d[2]), dead)) errors.push(`${FILE}: dead port ranges "${d[2]}", data/hardware.js has "${FAULTS.deadPortRanges}"`);
  }
  const f = want('the broken-fader line', /\*\*Broken Console Fader:\*\*\s*`Fader (\d+)`/);
  if (f && Number(f[1]) !== fader) errors.push(`${FILE}: broken fader ${f[1]}, data/hardware.js has ${fader}`);
  const x = want('the faulty-output line', /\*\*Faulty Console Output:\*\*\s*`([^`]*)`/);
  if (x && x[1].trim() !== mix) errors.push(`${FILE}: faulty output "${x[1]}", data/hardware.js has "${mix}"`);

  const docSoft = [...doc.matchAll(/Port (\d+) \([^)]*\) is soft-patched to Ch (\d+)/g)].map(m => `${m[1]}->${m[2]}`).sort();
  if (!sameList(docSoft, soft)) errors.push(`${FILE}: soft patches ${show(docSoft)}, data/hardware.js has ${show(soft)}`);
  const s = want('the spare-port sentence', /Ports? ([\d–\-, and]+?) (?:is a spare|are spares)/);
  if (s && !sameList(expandRanges(s[1]), spare)) errors.push(`${FILE}: spare ports "${s[1]}", data/hardware.js has "${FAULTS.sparePortRanges}"`);
  const o = want('the open-channel sentence', /console Ch ([\d–\-, and]+?) stays? open/);
  if (o && !sameList(expandRanges(o[1]), openCh)) errors.push(`${FILE}: open console channels "${o[1]}", data/hardware.js has "${FAULTS.openConsoleChRanges}"`);
  if (!errors.some(e => e.startsWith(FILE))) notes.push(`${FILE}: fault-bypass rules match`);
}

// ── 3. docs/database-schema-blueprint.sql (PostgreSQL blueprint, not used by the site) ──
{
  const FILE = 'docs/database-schema-blueprint.sql';
  const sql = read(FILE);
  const block = sql.match(/INSERT INTO hardware_faults[^;]*;/);
  if (!block) errors.push(`${FILE}: no INSERT INTO hardware_faults seed found`);
  else {
    const rows = [...block[0].matchAll(/\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/g)].map(m => ({ device: m[1], item: m[2], status: m[3] }));
    const seededDead = rows.filter(r => r.status === 'DEAD').map(r => { const m = r.item.match(/^Port (\d+)$/); if (!m) errors.push(`${FILE}: DEAD row "${r.item}" is not "Port N"`); return m ? Number(m[1]) : NaN; }).sort((a, b) => a - b);
    if (!sameList(seededDead, dead)) errors.push(`${FILE}: DEAD ports ${show(seededDead)}, data/hardware.js has ${show(dead)}`);
    const broken = rows.filter(r => r.status === 'BROKEN').map(r => r.item);
    if (!sameList(broken, [`Fader ${fader}`])) errors.push(`${FILE}: BROKEN rows ${show(broken)}, data/hardware.js has [Fader ${fader}]`);
    const faulty = rows.filter(r => r.status === 'FAULTY').map(r => r.item);
    if (!sameList(faulty, [mix])) errors.push(`${FILE}: FAULTY rows ${show(faulty)}, data/hardware.js has [${mix}]`);
    const other = rows.filter(r => !['DEAD', 'BROKEN', 'FAULTY'].includes(r.status));
    other.forEach(r => errors.push(`${FILE}: unexpected fault status "${r.status}" for "${r.item}"`));
    if (!/KEEP IN SYNC with data\/rigs\/agcm-default\.js/.test(sql)) errors.push(`${FILE}: the seed comment must point at data/rigs/agcm-default.js`);
    if (!errors.some(e => e.startsWith(FILE))) notes.push(`${FILE}: hardware_faults seed matches (${rows.length} rows)`);
  }
}

notes.forEach(n => console.log('  ok   ' + n));
if (errors.length) {
  errors.forEach(e => console.error('  FAIL ' + e));
  console.error(`\ncheck-data: ${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`\ncheck-data: OK — ${dead.length} dead ports, fader ${fader}, ${mix} agree across data/rigs/agcm-default.js (via data/hardware.js), docs/ARCHITECTURE.md and docs/database-schema-blueprint.sql.`);
