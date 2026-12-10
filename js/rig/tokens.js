/* =========================================================
   AGCM - KNUST rig tokens — {type:ref|format} placeholders in rig-dependent text
   Content (checklists, SOPs, strategies, EQ guides, defaults) is written once as templates and
   resolved against a derived rig (js/rig/derive.js), so a renumbered or repaired rig never leaves
   stale channel, port, bus or output numbers in the portal.

   Types (ref → output; "a..b" is a run in rig order, "a,b" a list; ranges print as "22–27"):
     {ch:lead-vocal}        → 17          channel number by channel id     |pad → 01
     {ch:bv1..bv6}          → 22–27
     {port:lead-vocal}      → 17          stagebox input feeding the channel (an open slot whose
     {port:open-18..open-21}→ 18–21       port is dead gives that dead port)
     {port:playback|home}   → 32          the channel's own port even when soft-patched elsewhere
     {bus:subs}             → MIX 1       |name → SUBS   |num → 1    {bus:all} → MIX 1–8
     {out:subs}             → C           |name → Subs               {out:all} → A–H
     {dca:bv}               → BV DCA      |ch → 22–27
     {fault:deadPorts}      → 18–21, 30–32  (see FAULT_TOKENS)
     {rig:pa.dsp.short}     → DX2496      dotted path into the derived rig; arrays join with ", "
                                          (|bullets joins with "\n- " to continue a markdown list)
   A token that cannot be resolved is left in place and reported, never silently dropped.
   ========================================================= */

/* Sorted numbers → "1–17, 22–27". */
export function formatRanges(nums) {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : String(s[i]));
    i = j;
  }
  return out.join(', ');
}

export const TOKEN_TYPES = Object.freeze(['ch', 'port', 'bus', 'out', 'dca', 'fault', 'rig']);
// One token: {type:ref} or {type:ref|format}. Only the types above are tokens, so ordinary braces in text are safe.
const TOKEN_RE = /\{(ch|port|bus|out|dca|fault|rig):([^{}|\s]+)(?:\|([^{}\s]+))?\}/g;
// Anything still shaped like a token after resolution (used by tests and the warning below).
export const UNRESOLVED_TOKEN_RE = /\{[a-z]+:[^{}\s]+\}/i;

// {fault:name} → derived rig field (all strings, prepared by deriveRig).
export const FAULT_TOKENS = Object.freeze({
  deadPorts: 'deadPortRanges',
  healthyPorts: 'healthyPortRanges',
  sparePorts: 'sparePortRanges',
  openChannels: 'openChannelRanges',
  directPatch: 'directPatchText',
  softPatch: 'softPatchText',
  brokenFader: 'brokenFaderText',
  faultyBus: 'faultyBusText',
  healthyCount: 'healthyCountText',
  deadCount: 'deadCountText'
});

class TokenError extends Error {}

/* Lookup tables for one rig; cached per rig object. */
const indexCache = new WeakMap();
function indexOf(rig) {
  let ix = indexCache.get(rig);
  if (!ix) {
    ix = {
      channels: new Map(rig.channels.map((c, i) => [c.id, { c, i }])),
      buses: new Map(rig.buses.map(b => [b.id, b])),
      outputs: new Map(rig.outputs.map(o => [o.id, o])),
      dcas: new Map(rig.dcas.map(d => [d.id, d]))
    };
    indexCache.set(rig, ix);
  }
  return ix;
}

function pick(map, id, what) {
  const v = map.get(id);
  if (!v) throw new TokenError(`unknown ${what} "${id}"`);
  return v;
}

/* "a..b" (run in rig order), "a,b" (list) or "a" → channel objects. */
function channelsFor(rig, ref) {
  const ix = indexOf(rig);
  if (ref.includes('..')) {
    const [a, b] = ref.split('..');
    const from = pick(ix.channels, a, 'channel').i;
    const to = pick(ix.channels, b, 'channel').i;
    if (to < from) throw new TokenError(`channel run "${ref}" is backwards`);
    return rig.channels.slice(from, to + 1);
  }
  return ref.split(',').map(id => pick(ix.channels, id, 'channel').c);
}

// The port a channel is on, or for an open slot the dead port that normally feeds it.
const portOf = c => c.port ?? c.blockedPort ?? null;

function resolveOne(rig, type, ref, fmt) {
  const ix = indexOf(rig);
  switch (type) {
    case 'ch': {
      const nums = channelsFor(rig, ref).map(c => c.ch);
      if (fmt === 'pad') { if (nums.length !== 1) throw new TokenError('|pad needs one channel'); return String(nums[0]).padStart(2, '0'); }
      if (fmt) throw new TokenError(`unknown format "${fmt}"`);
      return formatRanges(nums);
    }
    case 'port': {
      if (fmt && fmt !== 'home') throw new TokenError(`unknown format "${fmt}"`);
      const chans = channelsFor(rig, ref);
      const ports = chans.map(c => (fmt === 'home' ? c.homePort ?? portOf(c) : portOf(c)));
      const missing = chans.filter((c, i) => ports[i] == null).map(c => c.id);
      if (missing.length) throw new TokenError(`no stagebox port for ${missing.join(', ')}`);
      return formatRanges(ports);
    }
    case 'bus': {
      if (ref === 'all') return `${rig.console.busPrefix} ${formatRanges(rig.buses.map(b => b.mix))}`;
      const b = pick(ix.buses, ref, 'bus');
      if (!fmt) return b.label;
      if (fmt === 'name') return b.name;
      if (fmt === 'num') return String(b.mix);
      throw new TokenError(`unknown format "${fmt}"`);
    }
    case 'out': {
      if (ref === 'all') {
        const ports = rig.outputs.map(o => o.port);
        const all = rig.stagebox.outputPorts;
        const contiguous = ports.length > 1 && ports.every((p, i) => p === all[i]);
        return contiguous ? `${ports[0]}–${ports[ports.length - 1]}` : ports.join(', ');
      }
      const o = pick(ix.outputs, ref, 'output');
      if (!fmt) return o.port;
      if (fmt === 'name') return o.name;
      throw new TokenError(`unknown format "${fmt}"`);
    }
    case 'dca': {
      const d = pick(ix.dcas, ref, 'DCA');
      if (!fmt) return d.name;
      if (fmt === 'ch') return formatRanges(d.channelNumbers);
      throw new TokenError(`unknown format "${fmt}"`);
    }
    case 'fault': {
      const field = FAULT_TOKENS[ref];
      if (!field || !rig.faults || rig.faults[field] == null) throw new TokenError(`unknown fault "${ref}"`);
      if (fmt) throw new TokenError(`unknown format "${fmt}"`);
      return String(rig.faults[field]);
    }
    case 'rig': {
      let v = rig;
      for (const part of ref.split('.')) {
        if (v == null || !Object.prototype.hasOwnProperty.call(v, part)) throw new TokenError(`no rig value "${ref}"`);
        v = v[part];
      }
      if (Array.isArray(v)) {
        if (!v.every(x => typeof x === 'string' || typeof x === 'number')) throw new TokenError(`rig value "${ref}" is not a list of text`);
        if (fmt === 'bullets') return v.join('\n- ');
        if (fmt) throw new TokenError(`unknown format "${fmt}"`);
        return v.join(', ');
      }
      if (typeof v !== 'string' && typeof v !== 'number') throw new TokenError(`rig value "${ref}" is not text`);
      if (fmt) throw new TokenError(`unknown format "${fmt}"`);
      return String(v);
    }
    default:
      throw new TokenError(`unknown token type "${type}"`);
  }
}

/* Resolve every token in one string. Unresolvable tokens stay as written; each one is pushed to
   `issues` (when given) as { token, reason, where }. */
export function resolveTokens(text, rig, issues = null, where = '') {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(TOKEN_RE, (token, type, ref, fmt) => {
    try {
      return resolveOne(rig, type, ref, fmt);
    } catch (e) {
      if (!(e instanceof TokenError)) throw e;
      if (issues) issues.push({ token, reason: e.message, where });
      return token;
    }
  });
}

/* Deep copy of `value` with every string resolved. Keys listed in opts.numericKeys hold numbers in
   the output: a string there that is exactly one token becomes a Number (e.g. chNum: '{ch:bass}' → 9). */
export function resolveDeep(value, rig, { issues = null, numericKeys = [], where = '' } = {}) {
  const numeric = new Set(numericKeys);
  const walk = (v, path, key) => {
    if (typeof v === 'string') {
      const out = resolveTokens(v, rig, issues, path);
      if (numeric.has(key) && out !== v && /^\d+$/.test(out)) return Number(out);
      return out;
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`, key));
    if (v && typeof v === 'object') {
      const o = {};
      for (const [k, x] of Object.entries(v)) o[k] = walk(x, path ? `${path}.${k}` : k, k);
      return o;
    }
    return v;
  };
  return walk(value, where, null);
}

/* Every string inside `value` that still looks like a token, as { path, text }. */
export function findUnresolved(value, path = '') {
  const found = [];
  const walk = (v, p) => {
    if (typeof v === 'string') { if (UNRESOLVED_TOKEN_RE.test(v)) found.push({ path: p, text: v }); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, p ? `${p}.${k}` : k));
  };
  walk(value, path);
  return found;
}

/* Console report for content modules: one warning per unresolved token. */
export function reportTokenIssues(source, issues) {
  issues.forEach(i => console.warn(`[AGCM tokens] ${source}: ${i.where ? i.where + ': ' : ''}${i.token} — ${i.reason}`));
}

/* Resolve a content template against a rig and warn (once, with its source) about anything left. */
export function resolveContent(source, template, rig, opts = {}) {
  const issues = [];
  const out = resolveDeep(template, rig, { ...opts, issues });
  reportTokenIssues(source, issues);
  return out;
}
