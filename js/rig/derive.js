/* =========================================================
   AGCM - KNUST rig derivation — deriveRig(preset)
   Turns a validated agcm-rig preset into the read-only rig the portal and the content use:
   • the live patch: a channel whose stagebox port is dead loses it (port → null, blockedPort = the
     dead port). An open slot simply stays open; any other channel is flagged `rerouted` (the portal's
     patch builder soft-patches it to a free healthy port) and a warning is recorded.
   • the stagebox input map (ACTIVE / SPARE / DEAD per port), healthy/spare/active port lists,
     open console channels, direct-run and soft-patch summaries, broken fader / faulty bus text;
   • bus labels ("MIX 1"), bus → output routing, output consoleOut labels, DCA channel numbers,
     patch presets as channel numbers, channel groups (channelGroups) and console.eqBands (default 4);
   • every {token} in the preset's own text (channels, buses, outputs, EQ presets) resolved; a token
     naming something the rig no longer has (a custom rig removed that channel) reads TOKEN_FALLBACK
     ("—") and is listed in warnings;
   • optional channel extras normalized (phantom false, tape / shortLabel null, sends [] + sendLabels)
     and dead stagebox outputs (faults.deadOutputs): the output is flagged dead and its bus is OPEN.
   The result is deep-frozen. Problems that do not make the rig invalid (a working input on a dead
   port, a faulty bus that still feeds an output) are returned in `warnings`, never thrown.
   ========================================================= */
import { assertValidRig, DEFAULT_EQ_BANDS } from './schema.js';
import { formatRanges, resolveTokens, resolveDeep, findUnresolved, TOKEN_FALLBACK } from './tokens.js';

export { formatRanges };

const clone = v => JSON.parse(JSON.stringify(v));
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
}

export function deriveRig(preset) {
  assertValidRig(preset);
  const p = clone(preset);
  const warnings = [];

  const total = p.stagebox.inputCount;
  const dead = [...new Set(p.faults.deadInputs)].sort((a, b) => a - b);
  const deadSet = new Set(dead);
  const healthy = Array.from({ length: total }, (_, i) => i + 1).filter(n => !deadSet.has(n));

  // ── Channels: live patch ──
  const channels = p.channels.map(c => {
    const out = {
      ...c, homePort: c.homePort ?? c.port, naturalPort: c.port, blockedPort: null, rerouted: false, openSlot: !!c.openSlot,
      shortLabel: c.shortLabel || null, phantom: !!c.phantom, tape: c.tape || null, sends: [...(c.sends || [])]
    };
    if (c.port != null && deadSet.has(c.port)) {
      out.port = null;
      out.blockedPort = c.port;
      if (!c.openSlot) {
        out.rerouted = true;
        warnings.push(`Ch ${c.ch} (${c.id}) prefers dead Port ${c.port} — it will be soft-patched to a free healthy port.`);
      }
    }
    // Patchable: anything but an open slot with no healthy port behind it.
    out.patchable = !(out.openSlot && out.port == null);
    return out;
  });

  // ── Buses and outputs ──
  const prefix = p.console.busPrefix;
  const faultyBusSet = new Set(p.faults.faultyBuses);
  const deadOutputs = p.stagebox.outputPorts.filter(port => (p.faults.deadOutputs || []).includes(port));
  const deadOutputSet = new Set(deadOutputs);
  const outputByBus = new Map(p.outputs.filter(o => o.bus).map(o => [o.bus, o]));
  const buses = p.buses.map(b => {
    const o = outputByBus.get(b.id) || null;
    const faulty = faultyBusSet.has(b.id);
    if (faulty && o) warnings.push(`${prefix} ${b.mix} is listed as faulty but still feeds Output ${o.port}.`);
    if (o && deadOutputSet.has(o.port)) warnings.push(`${prefix} ${b.mix} feeds Output ${o.port}, which is marked dead.`);
    return {
      ...b,
      label: `${prefix} ${b.mix}`,
      faulty,
      output: o ? o.id : null,
      outputPort: o ? o.port : null,
      status: !faulty && o && !deadOutputSet.has(o.port) ? 'ACTIVE' : 'OPEN'
    };
  });
  const busById = new Map(buses.map(b => [b.id, b]));
  const outputs = p.outputs.map(o => {
    const b = o.bus ? busById.get(o.bus) : null;
    return { ...o, dead: deadOutputSet.has(o.port), busLabel: b ? b.label : null, consoleOut: b ? `${b.label} - ${b.name}` : o.consoleOut };
  });
  channels.forEach(c => { c.sendLabels = c.sends.map(id => busById.get(id)).filter(Boolean).map(b => `${b.label} ${b.name}`); });
  buses.forEach(b => {
    const o = b.output ? outputs.find(x => x.id === b.output) : null;
    b.snakeOut = o ? `Output ${o.port} - ${o.name}` : 'Unassigned (Open)';
  });

  // ── DCAs ──
  const chById = new Map(channels.map(c => [c.id, c]));
  const dcas = p.dcas.map(d => ({ ...d, channelNumbers: d.channels.map(id => chById.get(id).ch) }));

  // ── Venues, console extras ──
  const venues = { ...p.venues, others: p.venues.list.filter(v => v !== p.venues.primary) };

  const rig = {
    schema: p.schema,
    schemaVersion: p.schemaVersion,
    id: p.id,
    name: p.name,
    builtIn: p.builtIn,
    console: { ...p.console, eqBands: p.console.eqBands ?? DEFAULT_EQ_BANDS },
    stagebox: p.stagebox,
    pa: p.pa,
    recording: {
      ...p.recording,
      sampleRateKhz: String(p.recording.sampleRateHz / 1000),
      ...(p.recording.altSampleRateHz ? { altSampleRateKhz: String(p.recording.altSampleRateHz / 1000) } : {}),
      format: `${p.recording.sampleRateHz / 1000} kHz / ${p.recording.bitDepth}-bit`
    },
    venues,
    crewRoles: p.crewRoles,
    channels,
    buses,
    outputs,
    dcas,
    faults: null,
    inputs: null,
    patchPresets: null,
    channelGroups: null,
    eqPresets: null,
    warnings
  };

  // ── Resolve the preset's own text now that numbers are known ──
  // (Token lookups only need channel ids/ports, buses, outputs, DCAs, pa and venues.)
  const issues = [];
  const F = TOKEN_FALLBACK;
  channels.forEach(c => ['name', 'mic', 'hpf', 'pol', 'gateKey', 'bus'].forEach(k => { c[k] = resolveTokens(c[k], rig, issues, `channels.${c.id}.${k}`, F); }));
  buses.forEach(b => { b.note = resolveTokens(b.note, rig, issues, `buses.${b.id}.note`, F); });
  outputs.forEach(o => {
    o.role = resolveTokens(o.role, rig, issues, `outputs.${o.id}.role`, F);
    o.consoleOut = resolveTokens(o.consoleOut, rig, issues, `outputs.${o.id}.consoleOut`, F);
  });
  rig.eqPresets = resolveDeep(p.eqPresets, rig, { issues, where: 'eqPresets', fallback: F });
  if (p.console.rescueChannel) rig.console = { ...rig.console, rescueCh: chById.get(p.console.rescueChannel).ch };

  // ── Stagebox input map ──
  const byPort = new Map(channels.filter(c => c.port != null).map(c => [c.port, c]));
  const inputs = Array.from({ length: total }, (_, i) => {
    const port = i + 1;
    if (deadSet.has(port)) return { port, status: 'DEAD', channel: null, ch: null, label: 'BROKEN', route: 'DO NOT USE' };
    const c = byPort.get(port);
    if (!c || c.openSlot) return { port, status: 'SPARE', channel: c ? c.id : null, ch: c ? c.ch : null, label: 'Open', route: 'Open' };
    return { port, status: 'ACTIVE', channel: c.id, ch: c.ch, label: c.name, route: c.ch === port ? `Ch ${c.ch}` : `Route → Ch ${c.ch}` };
  });
  rig.inputs = inputs;

  // ── Fault summary ──
  const portsWith = status => inputs.filter(x => x.status === status).map(x => x.port);
  const direct = channels.filter(c => c.port != null && c.port === c.ch && !c.openSlot).map(c => c.ch);
  const directRuns = formatRanges(direct).split(', ').filter(Boolean)
    .map(r => `Port${r.includes('–') ? 's' : ''} ${r} → Ch ${r}`);
  const soft = channels.filter(c => c.port != null && c.port !== c.ch);
  const openChannels = channels.filter(c => c.openSlot && c.port == null).map(c => c.ch);
  const faultyBuses = buses.filter(b => b.faulty);
  const brokenFaders = [...p.faults.brokenFaders].sort((a, b) => a - b);
  rig.faults = {
    deadPorts: dead,
    deadPortRanges: formatRanges(dead) || 'none',
    healthyPorts: healthy,
    healthyPortRanges: formatRanges(healthy) || 'none',
    activePorts: portsWith('ACTIVE'),
    sparePorts: portsWith('SPARE'),
    sparePortRanges: formatRanges(portsWith('SPARE')) || 'none',
    openChannels,
    openChannelRanges: formatRanges(openChannels) || 'none',
    reroutedChannels: channels.filter(c => c.rerouted).map(c => c.ch),
    directPatchText: directRuns.join(', '),
    softPatches: soft.map(c => ({ port: c.port, ch: c.ch, name: c.name })),
    softPatchText: soft.map(c => `Port ${c.port} ${c.name} → Ch ${c.ch}`).join('; ') || 'no soft patches',
    brokenFaders,
    brokenFaderText: formatRanges(brokenFaders) || 'none',
    faultyBuses: faultyBuses.map(b => b.id),
    faultyBusText: faultyBuses.map(b => b.label).join(', ') || 'none',
    healthyCountText: String(healthy.length),
    deadCountText: String(dead.length),
    deadOutputs,
    deadOutputText: deadOutputs.join(', ') || 'none'
  };

  // ── Channel groups (the portal's channel filter), in rig order; ungrouped channels go under 'Other' ──
  const groupMap = new Map();
  channels.forEach(c => {
    const label = c.group || 'Other';
    if (!groupMap.has(label)) groupMap.set(label, []);
    groupMap.get(label).push(c.ch);
  });
  rig.channelGroups = [...groupMap].map(([label, chans], i) => ({
    id: `g${i + 1}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other'}`,
    label,
    channels: chans,
    rangeText: formatRanges(chans)
  }));

  // ── Patch presets → channel numbers (unpatchable channels dropped) ──
  rig.patchPresets = Object.fromEntries(Object.entries(p.patchPresets).map(([key, pp]) => {
    let chans;
    if (pp.channels === 'defaults' || pp.channels === 'defaults+spare') {
      chans = channels.filter(c => c.defaultOn || (pp.channels === 'defaults+spare' && c.openSlot && c.port != null));
    } else {
      chans = pp.channels.map(id => chById.get(id));
    }
    return [key, { label: pp.label, source: pp.channels, channels: chans.filter(c => c.patchable).map(c => c.ch).sort((a, b) => a - b) }];
  }));

  issues.forEach(i => warnings.push(`unresolved ${i.token} in ${i.where} (${i.reason})`));
  findUnresolved({ channels, buses, outputs }).forEach(u => {
    if (!issues.some(i => u.text.includes(i.token))) warnings.push(`unresolved token in ${u.path}: ${u.text}`);
  });

  return deepFreeze(rig);
}

/* Small lookups for callers that hold a derived rig. */
export const channelById = (rig, id) => rig.channels.find(c => c.id === id) || null;
export const channelByNumber = (rig, ch) => rig.channels.find(c => c.ch === ch) || null;
export const channelByKey = (rig, key) => rig.channels.find(c => c.key === key) || null;
export const isPatchable = (rig, ch) => !!channelByNumber(rig, ch)?.patchable;
