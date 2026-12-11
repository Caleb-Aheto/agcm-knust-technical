/* =========================================================
   AGCM - KNUST rig preset schema — "agcm-rig" v1
   validateRig(preset) checks a rig preset (data/rigs/*.js, or later an imported/edited one) and
   returns every problem as a readable "path: message" string. deriveRig() refuses an invalid rig.

   Shape (see data/rigs/agcm-default.js for a full example):
     schema 'agcm-rig' · schemaVersion 1 · id (slug) · name · builtIn
     console   { short, name, model, full, channelCount, busPrefix, sceneSlot, eqBands? (1–8, default 4), rescueChannel?, subBus? }
     stagebox  { brand, spec, inputCount, outputPorts[] }
     faults    { deadInputs[] (port numbers), brokenFaders[] (fader numbers), faultyBuses[] (bus ids),
                 deadOutputs?[] (stagebox output port labels) }
     channels  [{ ch, id, key, name, mic, port|null, homePort?, hpf, pol, gateKey, bus, defaultOn, openSlot?, group?,
                  shortLabel?, phantom?, tape?, sends?[] }] — exactly 1..channelCount
               (group: free-text label the portal's channel filter groups by, e.g. 'Drums';
                port null = no stagebox port: a console local input or an open slot;
                shortLabel: scribble-strip name, at most 12 characters; phantom: +48V on;
                tape: stage colour-tape colour, one of TAPE_COLORS; sends: bus ids the channel feeds)
     buses     [{ id, mix, name, note }]
     outputs   [{ id, port, name, bus|null, consoleOut? (required when bus is null), role }]
     dcas      [{ id, name, channels[] (channel ids) }]
     patchPresets { key: { label, channels: 'defaults' | 'defaults+spare' | channel ids[] } }
     eqPresets { channelKey: { hpf, problemFreq, problemGain, eq: [{ freq, q, gain, desc }] (at most console.eqBands bands) } }
     pa        { dsp { short, full, subHpfHz, crossoverHz, slope }, amp { model, channels, wattsPerChannel, inputTrimDb }, tops { model, aesWatts } }
     recording { app, interface, sampleRateHz, altSampleRateHz?, bitDepth, tapPoint, targetRmsDbfs, maxPeakDbfs, minFreeDiskGb }
     venues    { primary, midweek, list[], quickDistances[{ label, m }] }
     crewRoles [{ id (slug: the roleId crew assignments are keyed by), role, person }]
   ========================================================= */
export const RIG_SCHEMA = 'agcm-rig';
export const RIG_SCHEMA_VERSION = 1;
// Parametric EQ bands per channel strip when console.eqBands is left out (the portal draws this many).
export const DEFAULT_EQ_BANDS = 4;
export const MAX_EQ_BANDS = 8;
export const SHORT_LABEL_MAX = 12;
// Stage colour-tape colours a channel can carry (the Gear module draws a card per taped channel).
export const TAPE_COLORS = Object.freeze(['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'white', 'black']);

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const KEY_RE = /^[A-Za-z_$][\w$]*$/;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const isInt = (v, min = -Infinity, max = Infinity) => Number.isInteger(v) && v >= min && v <= max;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

export function validateRig(rig) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  const str = (obj, path, key) => { if (!isStr(obj?.[key])) err(`${path}.${key}`, 'must be non-empty text'); };
  const num = (obj, path, key) => { if (!isNum(obj?.[key])) err(`${path}.${key}`, 'must be a number'); };
  const obj = (v, path) => { if (!isObj(v)) { err(path, 'must be an object'); return false; } return true; };
  const list = (v, path) => { if (!Array.isArray(v)) { err(path, 'must be a list'); return false; } return true; };
  const unique = (items, path, what) => {
    const seen = new Set();
    items.forEach(x => { if (seen.has(x)) err(path, `duplicate ${what} ${JSON.stringify(x)}`); seen.add(x); });
  };

  if (!isObj(rig)) return ['rig: must be an object'];
  if (rig.schema !== RIG_SCHEMA) err('schema', `must be "${RIG_SCHEMA}"`);
  if (rig.schemaVersion !== RIG_SCHEMA_VERSION) err('schemaVersion', `must be ${RIG_SCHEMA_VERSION}`);
  if (typeof rig.id !== 'string' || !SLUG_RE.test(rig.id)) err('id', 'must be a lowercase slug (a-z, 0-9, -)');
  str(rig, 'rig', 'name');
  if (typeof rig.builtIn !== 'boolean') err('builtIn', 'must be true or false');

  // console
  let channelCount = 0;
  if (obj(rig.console, 'console')) {
    ['short', 'name', 'model', 'full', 'busPrefix', 'sceneSlot'].forEach(k => str(rig.console, 'console', k));
    if (!isInt(rig.console.channelCount, 1, 256)) err('console.channelCount', 'must be a whole number 1–256');
    else channelCount = rig.console.channelCount;
    if ('eqBands' in rig.console && !isInt(rig.console.eqBands, 1, MAX_EQ_BANDS)) err('console.eqBands', `must be a whole number 1–${MAX_EQ_BANDS} or left out`);
  }
  const eqBands = isInt(rig.console?.eqBands, 1, MAX_EQ_BANDS) ? rig.console.eqBands : DEFAULT_EQ_BANDS;

  // stagebox
  let inputCount = 0;
  let outputPorts = [];
  if (obj(rig.stagebox, 'stagebox')) {
    str(rig.stagebox, 'stagebox', 'brand');
    str(rig.stagebox, 'stagebox', 'spec');
    if (!isInt(rig.stagebox.inputCount, 1, 256)) err('stagebox.inputCount', 'must be a whole number 1–256');
    else inputCount = rig.stagebox.inputCount;
    if (list(rig.stagebox.outputPorts, 'stagebox.outputPorts')) {
      outputPorts = rig.stagebox.outputPorts;
      if (!outputPorts.every(isStr)) err('stagebox.outputPorts', 'every port must be non-empty text');
      unique(outputPorts, 'stagebox.outputPorts', 'port');
    }
  }

  // buses
  const busIds = new Set();
  if (list(rig.buses, 'buses')) {
    rig.buses.forEach((b, i) => {
      const p = `buses[${i}]`;
      if (!obj(b, p)) return;
      if (typeof b.id !== 'string' || !SLUG_RE.test(b.id)) err(`${p}.id`, 'must be a lowercase slug');
      else busIds.add(b.id);
      if (!isInt(b.mix, 1, 256)) err(`${p}.mix`, 'must be a whole number');
      str(b, p, 'name');
      if (typeof b.note !== 'string') err(`${p}.note`, 'must be text');
    });
    unique(rig.buses.map(b => b?.id), 'buses', 'id');
    unique(rig.buses.map(b => b?.mix), 'buses', 'mix number');
  }

  // channels
  const channelIds = new Set();
  const channelKeys = new Set();
  if (list(rig.channels, 'channels')) {
    if (channelCount && rig.channels.length !== channelCount) err('channels', `must list exactly ${channelCount} channels (console.channelCount), found ${rig.channels.length}`);
    const ports = [];
    rig.channels.forEach((c, i) => {
      const p = `channels[${i}]`;
      if (!obj(c, p)) return;
      if (c.ch !== i + 1) err(`${p}.ch`, `must be ${i + 1} (channels are listed 1..${channelCount || 'N'} in order)`);
      if (typeof c.id !== 'string' || !SLUG_RE.test(c.id)) err(`${p}.id`, 'must be a lowercase slug');
      else channelIds.add(c.id);
      if (typeof c.key !== 'string' || !KEY_RE.test(c.key)) err(`${p}.key`, 'must be an identifier');
      else channelKeys.add(c.key);
      ['name', 'mic', 'hpf', 'pol', 'gateKey', 'bus'].forEach(k => str(c, p, k));
      if (c.port !== null && !isInt(c.port, 1, inputCount || 256)) err(`${p}.port`, `must be null or a stagebox input 1–${inputCount}`);
      else if (c.port !== null) ports.push(c.port);
      if ('homePort' in c && !isInt(c.homePort, 1, inputCount || 256)) err(`${p}.homePort`, `must be a stagebox input 1–${inputCount} or left out`);
      if ('homePort' in c && c.homePort === c.port) err(`${p}.homePort`, 'only needed when it differs from port');
      if (typeof c.defaultOn !== 'boolean') err(`${p}.defaultOn`, 'must be true or false');
      if ('openSlot' in c && c.openSlot !== true) err(`${p}.openSlot`, 'must be true or left out');
      if (c.openSlot && c.defaultOn) err(`${p}.defaultOn`, 'an open slot cannot be on by default');
      if ('group' in c && !(isStr(c.group) && c.group.length <= 40)) err(`${p}.group`, 'must be non-empty text (at most 40 characters) or left out');
      if ('shortLabel' in c && !(isStr(c.shortLabel) && c.shortLabel.length <= SHORT_LABEL_MAX)) err(`${p}.shortLabel`, `must be non-empty text (at most ${SHORT_LABEL_MAX} characters) or left out`);
      if ('phantom' in c && typeof c.phantom !== 'boolean') err(`${p}.phantom`, 'must be true or false or left out');
      if ('tape' in c && !TAPE_COLORS.includes(c.tape)) err(`${p}.tape`, `must be one of ${TAPE_COLORS.join(', ')} or left out`);
      if ('sends' in c) {
        if (!Array.isArray(c.sends)) err(`${p}.sends`, 'must be a list of bus ids or left out');
        else {
          c.sends.forEach((id, j) => { if (!busIds.has(id)) err(`${p}.sends[${j}]`, `unknown bus "${id}"`); });
          unique(c.sends, `${p}.sends`, 'bus');
        }
      }
    });
    unique(rig.channels.map(c => c?.id), 'channels', 'id');
    unique(rig.channels.map(c => c?.key), 'channels', 'key');
    unique(ports, 'channels', 'stagebox port');
    if (rig.console && typeof rig.console.rescueChannel === 'string' && !channelIds.has(rig.console.rescueChannel)) err('console.rescueChannel', `unknown channel "${rig.console.rescueChannel}"`);
  }
  if (rig.console && rig.console.subBus != null && !busIds.has(rig.console.subBus)) err('console.subBus', `unknown bus "${rig.console.subBus}"`);

  // faults
  if (obj(rig.faults, 'faults')) {
    const f = rig.faults;
    if (list(f.deadInputs, 'faults.deadInputs')) {
      f.deadInputs.forEach((p, i) => { if (!isInt(p, 1, inputCount || 256)) err(`faults.deadInputs[${i}]`, `must be a stagebox input 1–${inputCount}`); });
      unique(f.deadInputs, 'faults.deadInputs', 'port');
    }
    if (list(f.brokenFaders, 'faults.brokenFaders')) {
      f.brokenFaders.forEach((n, i) => { if (!isInt(n, 1, channelCount || 256)) err(`faults.brokenFaders[${i}]`, `must be a fader 1–${channelCount}`); });
      unique(f.brokenFaders, 'faults.brokenFaders', 'fader');
    }
    if (list(f.faultyBuses, 'faults.faultyBuses')) {
      f.faultyBuses.forEach((id, i) => { if (!busIds.has(id)) err(`faults.faultyBuses[${i}]`, `unknown bus "${id}"`); });
      unique(f.faultyBuses, 'faults.faultyBuses', 'bus');
    }
    if ('deadOutputs' in f && list(f.deadOutputs, 'faults.deadOutputs')) {
      f.deadOutputs.forEach((port, i) => { if (!outputPorts.includes(port)) err(`faults.deadOutputs[${i}]`, `must be one of stagebox.outputPorts (${outputPorts.join(', ')})`); });
      unique(f.deadOutputs, 'faults.deadOutputs', 'port');
    }
  }

  // outputs
  if (list(rig.outputs, 'outputs')) {
    rig.outputs.forEach((o, i) => {
      const p = `outputs[${i}]`;
      if (!obj(o, p)) return;
      if (typeof o.id !== 'string' || !SLUG_RE.test(o.id)) err(`${p}.id`, 'must be a lowercase slug');
      if (!outputPorts.includes(o.port)) err(`${p}.port`, `must be one of stagebox.outputPorts (${outputPorts.join(', ')})`);
      str(o, p, 'name');
      str(o, p, 'role');
      if (o.bus === null) str(o, p, 'consoleOut');
      else if (!busIds.has(o.bus)) err(`${p}.bus`, `unknown bus "${o.bus}"`);
    });
    unique(rig.outputs.map(o => o?.id), 'outputs', 'id');
    unique(rig.outputs.map(o => o?.port), 'outputs', 'port');
    unique(rig.outputs.map(o => o?.bus).filter(b => b != null), 'outputs', 'bus (one output per bus)');
  }

  // dcas
  if (list(rig.dcas, 'dcas')) {
    rig.dcas.forEach((d, i) => {
      const p = `dcas[${i}]`;
      if (!obj(d, p)) return;
      if (typeof d.id !== 'string' || !SLUG_RE.test(d.id)) err(`${p}.id`, 'must be a lowercase slug');
      str(d, p, 'name');
      if (list(d.channels, `${p}.channels`)) d.channels.forEach((id, j) => { if (!channelIds.has(id)) err(`${p}.channels[${j}]`, `unknown channel "${id}"`); });
    });
    unique(rig.dcas.map(d => d?.id), 'dcas', 'id');
  }

  // patch presets
  if (obj(rig.patchPresets, 'patchPresets')) {
    Object.entries(rig.patchPresets).forEach(([k, pp]) => {
      const p = `patchPresets.${k}`;
      if (!obj(pp, p)) return;
      str(pp, p, 'label');
      if (pp.channels === 'defaults' || pp.channels === 'defaults+spare') return;
      if (list(pp.channels, `${p}.channels`)) {
        pp.channels.forEach((id, j) => { if (!channelIds.has(id)) err(`${p}.channels[${j}]`, `unknown channel "${id}"`); });
        unique(pp.channels, `${p}.channels`, 'channel');
      }
    });
  }

  // EQ presets
  if (obj(rig.eqPresets, 'eqPresets')) {
    Object.entries(rig.eqPresets).forEach(([k, e]) => {
      const p = `eqPresets.${k}`;
      if (!channelKeys.has(k)) err(p, 'is not a channels[].key');
      if (!obj(e, p)) return;
      ['hpf', 'problemFreq', 'problemGain'].forEach(f => num(e, p, f));
      if (Array.isArray(e.eq) && e.eq.length > eqBands) err(`${p}.eq`, `has ${e.eq.length} bands; the console has ${eqBands} (console.eqBands)`);
      if (list(e.eq, `${p}.eq`)) e.eq.forEach((b, j) => {
        const bp = `${p}.eq[${j}]`;
        if (!obj(b, bp)) return;
        ['freq', 'q', 'gain'].forEach(f => num(b, bp, f));
        if (typeof b.desc !== 'string') err(`${bp}.desc`, 'must be text');
      });
    });
  }

  // PA
  if (obj(rig.pa, 'pa')) {
    if (obj(rig.pa.dsp, 'pa.dsp')) { ['short', 'full', 'slope'].forEach(k => str(rig.pa.dsp, 'pa.dsp', k)); ['subHpfHz', 'crossoverHz'].forEach(k => num(rig.pa.dsp, 'pa.dsp', k)); }
    if (obj(rig.pa.amp, 'pa.amp')) { str(rig.pa.amp, 'pa.amp', 'model'); ['channels', 'wattsPerChannel', 'inputTrimDb'].forEach(k => num(rig.pa.amp, 'pa.amp', k)); }
    if (obj(rig.pa.tops, 'pa.tops')) { str(rig.pa.tops, 'pa.tops', 'model'); num(rig.pa.tops, 'pa.tops', 'aesWatts'); }
  }

  // recording
  if (obj(rig.recording, 'recording')) {
    const r = rig.recording;
    ['app', 'interface', 'tapPoint'].forEach(k => str(r, 'recording', k));
    if (![44100, 48000, 88200, 96000].includes(r.sampleRateHz)) err('recording.sampleRateHz', 'must be 44100, 48000, 88200 or 96000');
    if (r.altSampleRateHz != null && ![44100, 48000, 88200, 96000].includes(r.altSampleRateHz)) err('recording.altSampleRateHz', 'must be 44100, 48000, 88200 or 96000');
    if (![16, 24, 32].includes(r.bitDepth)) err('recording.bitDepth', 'must be 16, 24 or 32');
    ['targetRmsDbfs', 'maxPeakDbfs', 'minFreeDiskGb'].forEach(k => num(r, 'recording', k));
  }

  // venues
  if (obj(rig.venues, 'venues')) {
    const v = rig.venues;
    if (list(v.list, 'venues.list')) {
      if (!v.list.length) err('venues.list', 'must name at least one venue');
      if (!v.list.every(isStr)) err('venues.list', 'every venue must be non-empty text');
      unique(v.list, 'venues.list', 'venue');
      ['primary', 'midweek'].forEach(k => { if (!v.list.includes(v[k])) err(`venues.${k}`, 'must be one of venues.list'); });
      if (v.list[0] !== v.primary) err('venues.list', 'must start with venues.primary');
    }
    if (list(v.quickDistances, 'venues.quickDistances')) v.quickDistances.forEach((d, i) => {
      if (!isObj(d) || !isStr(d.label) || !isNum(d.m) || d.m <= 0) err(`venues.quickDistances[${i}]`, 'must be { label, m > 0 }');
    });
  }

  // crew roles
  if (list(rig.crewRoles, 'crewRoles')) {
    rig.crewRoles.forEach((r, i) => {
      if (!isObj(r) || !isStr(r.role) || typeof r.person !== 'string') { err(`crewRoles[${i}]`, 'must be { id, role, person }'); return; }
      if (typeof r.id !== 'string' || !SLUG_RE.test(r.id)) err(`crewRoles[${i}].id`, 'must be a lowercase slug');
    });
    unique(rig.crewRoles.map(r => r?.id), 'crewRoles', 'id');
  }

  return errors;
}

export class RigValidationError extends Error {
  constructor(errors, id = '?') {
    super(`Rig "${id}" is not a valid ${RIG_SCHEMA} v${RIG_SCHEMA_VERSION} preset:\n  ${errors.join('\n  ')}`);
    this.name = 'RigValidationError';
    this.errors = errors;
  }
}

export function assertValidRig(rig) {
  const errors = validateRig(rig);
  if (errors.length) throw new RigValidationError(errors, rig && rig.id);
  return rig;
}
