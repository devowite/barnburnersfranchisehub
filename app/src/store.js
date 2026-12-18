'use strict';
// History on disk: one small JSON file per record group, written safely (temp file, then rename), with a spare copy and dated backups.
const fs = require('fs'), fsp = fs.promises, path = require('path');
const SEG = /^[A-Za-z0-9_][A-Za-z0-9_.~@+-]{0,120}$/;
class HistoryStore {
  constructor(dir) { this.dir = dir; this.q = Promise.resolve(); this.day = {} }
  parts(p, even) { const s = String(p).split('/'); if (!s.every(x => SEG.test(x) && !x.endsWith('.')) || s[0] !== 'hub' || (s.length % 2 === 0) !== even || s.length > 6) throw Error('invalid_argument: ' + p); return s }
  file(p) { const s = this.parts(p, true); return path.join(this.dir, 'history', ...s.slice(1)) + '.json' }
  run(fn) { const r = this.q.then(fn); this.q = r.catch(() => { }); return r }
  async read(f) {
    const load = async x => { try { const v = JSON.parse(await fsp.readFile(x, 'utf8')); return v && typeof v === 'object' ? { v } : { bad: 1 } } catch (e) { if (e.code === 'ENOENT') return {}; if (e instanceof SyntaxError) return { bad: 1 }; throw e } }; // a disk error stops here, so nothing is overwritten
    const m = await load(f); if (m.v) return m.v; const s = await load(f + '.bak'); if (!m.bad && !s.v) return undefined;
    let good = s.v; if (!good) { const r = path.relative(path.join(this.dir, 'history'), f).split(path.sep), root = path.join(this.dir, 'backups', r[0]); let d = []; try { d = (await fsp.readdir(root)).filter(x => /^\d{4}-\d\d-\d\d$/.test(x)).sort().reverse() } catch { } for (const x of d) { const o = await load(path.join(root, x, ...r.slice(1))); if (o.v) { good = o.v; break } } }
    if (m.bad) await fsp.rename(f, f + '.damaged-' + Date.now()); // keep the damaged copy, never delete it
    if (good) { await fsp.writeFile(f + '.tmp', JSON.stringify(good)); await fsp.rename(f + '.tmp', f) } return good;
  }
  list(c) {
    return this.run(async () => {
      const d = path.join(this.dir, 'history', ...this.parts(c, false).slice(1)); let n; try { n = await fsp.readdir(d) } catch (e) { if (e.code === 'ENOENT') return []; throw e }
      const ids = [...new Set(n.filter(x => /\.json(\.bak)?$/.test(x)).map(x => x.replace(/\.json(\.bak)?$/, '')))], out = []; for (const id of ids.sort()) { const v = await this.read(path.join(d, id + '.json')); if (v !== undefined) out.push([id, v]) } return out;
    });
  }
  set(p, data) { return this.run(() => this.write(p, data)) }
  async write(p, data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('invalid_argument'); const f = this.file(p), t = f + '.tmp'; await this.backup(p); await fsp.mkdir(path.dirname(f), { recursive: true });
    const h = await fsp.open(t, 'w'); try { await h.writeFile(JSON.stringify(data)); await h.sync() } finally { await h.close() }
    try { await fsp.copyFile(f, f + '.bak') } catch (e) { if (e.code !== 'ENOENT') throw e } await fsp.rename(t, f); if (!fs.existsSync(f + '.bak')) await fsp.copyFile(f, f + '.bak');
  }
  del(p) { return this.run(async () => { const f = this.file(p); await fsp.rm(f, { force: true }); await fsp.rm(f + '.bak', { force: true }) }) }
  async backup(p) { // once a day per franchise, before the first change, ten kept
    const fid = this.parts(p, true)[1], d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (this.day[fid] === day) return; this.day[fid] = day;
    const src = path.join(this.dir, 'history', fid), root = path.join(this.dir, 'backups', fid), dst = path.join(root, day); if (!fs.existsSync(src) || fs.existsSync(dst)) return;
    await fsp.cp(src, dst + '.part', { recursive: true, filter: s => !/\.(bak|tmp)$/.test(s) }); await fsp.rename(dst + '.part', dst); const old = (await fsp.readdir(root)).filter(x => /^\d{4}-\d\d-\d\d$/.test(x)).sort().slice(0, -10); for (const o of old) await fsp.rm(path.join(root, o), { recursive: true, force: true });
  }
  async keepSave(fid, year, bytes) { if (!SEG.test(fid) || !Number.isInteger(year)) throw Error('invalid_argument'); const d = path.join(this.dir, 'saves', fid), f = path.join(d, `season-${year}.save`); await fsp.mkdir(d, { recursive: true }); await fsp.writeFile(f + '.tmp', bytes); await fsp.rename(f + '.tmp', f) }
  async allDocs() { const out = {}, root = path.join(this.dir, 'history'); const go = async (d, p) => { let n; try { n = await fsp.readdir(d, { withFileTypes: true }) } catch { return } for (const e of n) { if (e.isDirectory()) await go(path.join(d, e.name), p + '/' + e.name); else if (e.name.endsWith('.json')) out[p + '/' + e.name.slice(0, -5)] = await this.read(path.join(d, e.name)) } }; await go(root, 'hub'); return out }
  async mergeDocs(docs) { // bring in another history without losing anything already here
    let n = 0; for (const [p, v] of Object.entries(docs)) { const f = this.file(p), have = await this.run(() => this.read(f)); if (have === undefined) { await this.set(p, v); n++ } else if (have.d && v.d && !/\/form\//.test(p)) { const add = Object.keys(v.d).filter(k => !(k in have.d)); if (add.length) { await this.set(p, { ...have, d: { ...Object.fromEntries(add.map(k => [k, v.d[k]])), ...have.d } }); n++ } } } return n;
  }
}
module.exports = { HistoryStore };
