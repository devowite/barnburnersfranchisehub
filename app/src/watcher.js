'use strict';
// Watches franchise saves and the lineup file. Read-only.
const fs = require('fs'), fsp = fs.promises, path = require('path');
const SLOT = /^franchise_slot_(\d+)\.save$/;
const looksLikeGameFolder = d => { try { return fs.readdirSync(d).some(n => SLOT.test(n)) } catch { return false } };
function findGameFolder(app) {
  const A = app.getPath('appData'), H = app.getPath('home'), list = [path.join(A, 'Barnburners'), path.join(A, 'Godot', 'app_userdata', 'Barnburners'), path.join(H, 'AppData', 'Local', 'Barnburners'), path.join(H, '.local', 'share', 'Barnburners'), path.join(H, '.local', 'share', 'godot', 'app_userdata', 'Barnburners'), path.join(H, 'Library', 'Application Support', 'Godot', 'app_userdata', 'Barnburners')];
  return list.find(looksLikeGameFolder) || '';
}
const whole = b => b.length > 60 && b.subarray(0, 4).toString('latin1') === 'BBFZ' && Number(b.readBigUInt64LE(16)) + 56 === b.length; // the header says how long a finished save is
class SaveWatcher {
  constructor(dir, cb) { this.dir = dir; this.cb = cb; this.seen = {}; this.sent = {}; this.lu = ''; this.busy = false; this.t = null }
  files() { try { return fs.readdirSync(this.dir).map(n => { const m = SLOT.exec(n); if (!m) return null; try { const s = fs.statSync(path.join(this.dir, n)); return { slot: +m[1], f: path.join(this.dir, n), key: s.mtimeMs + ':' + s.size, at: s.mtimeMs } } catch { return null } }).filter(Boolean).sort((a, b) => a.at - b.at) } catch { return null } }
  // Between some offseason steps the game writes only a recovery copy and leaves the main save alone, so a copy newer than its main save counts as a save too.
  side(main) {
    const R = new RegExp('^franchise_slot_' + main.slot + '_recovery_\\w+\\.recovery$'); let best = null;
    try { for (const n of fs.readdirSync(this.dir)) if (R.test(n)) { const f = path.join(this.dir, n), s = fs.statSync(f); if (s.mtimeMs > main.at && (!best || s.mtimeMs > best.at)) best = { slot: main.slot, id: main.slot + 'r', f, key: n + ':' + s.mtimeMs + ':' + s.size, at: s.mtimeMs, side: true } } } catch { }
    return best;
  }
  slots() { return (this.files() || []).map(x => ({ slot: x.slot, at: x.at })) }
  start(fresh) { if (fresh) { this.sent = {}; this.lu = ''; this.seen = {} } clearInterval(this.t); this.t = setInterval(() => this.tick(), 2000); this.tick(true) }
  stop() { clearInterval(this.t); this.t = null }
  async tick(first) {
    if (this.busy) return; this.busy = true;
    try {
      const L = this.files(); if (!L) { if (!this.lost) this.cb.onProblem('folder'); this.lost = true; return } this.lost = false;
      try { const f = path.join(this.dir, 'lineups.cfg'), s = await fsp.stat(f), k = s.mtimeMs + ':' + s.size; if (k !== this.lu) { const t = await fsp.readFile(f, 'utf8'); this.lu = k; this.cb.onLineups(t) } } catch { }
      for (const x of [...L.map(x => ({ ...x, id: x.slot })), ...L.map(x => this.side(x)).filter(Boolean)].sort((a, b) => a.at - b.at)) { // oldest first, so the newest ends up on screen
        if (this.sent[x.id] === x.key) continue; if (!first && this.seen[x.id] !== x.key) { this.seen[x.id] = x.key; continue } // wait until the game has finished writing
        const b = await fsp.readFile(x.f); if (!whole(b)) continue; this.sent[x.id] = x.key; this.cb.onSave({ slot: x.slot, at: x.at, bytes: b, side: !!x.side });
      }
    } catch (e) { this.cb.onProblem(String(e.code || e.message)) } finally { this.busy = false }
  }
  async bytes(slot) { const x = (this.files() || []).find(x => x.slot === slot); if (!x) return null; const b = await fsp.readFile(x.f); return whole(b) ? b : null }
  // The game's own checkpoints (playoffs, offseason, draft, free agency) and its spare copy of the save, so nothing is missed while the hub was closed.
  async checkpoints(slot, seen) {
    const R = new RegExp('^franchise_slot_' + Number(slot) + '(_recovery_\\w+\\.recovery|\\.save\\.bak)$'), out = []; let n = []; try { n = fs.readdirSync(this.dir).filter(x => R.test(x)) } catch { return out }
    for (const x of n) try { const f = path.join(this.dir, x), s = await fsp.stat(f), key = x.endsWith('.bak') ? x : x + ':' + s.mtimeMs; if (seen.includes(key)) continue; const b = await fsp.readFile(f); if (whole(b)) out.push({ key, bytes: b }) } catch { }
    return out;
  }
  async resend(slot) { const b = await this.bytes(slot); const x = (this.files() || []).find(x => x.slot === slot); if (!b || !x) return; this.cb.onSave({ slot, at: x.at, bytes: b, picked: true }); const q = this.side(x); if (q) { const c = await fsp.readFile(q.f); if (whole(c)) this.cb.onSave({ slot, at: q.at, bytes: c, picked: true, side: true }) } }
}
module.exports = { SaveWatcher, looksLikeGameFolder, findGameFolder };
