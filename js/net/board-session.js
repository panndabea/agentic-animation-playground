// Host-authoritative blocking collaboration over one existing WebRTC link per device.
import { ViewfinderLink } from './peer.js';
import { boardContext, boardEditResource, boardSignature, createBoardLocks, prepareBoardEdit } from '../core/board.js';
import { serialize } from '../core/scene.js';
import { validateScene } from '../core/validate.js';
import { sceneTimeAt, newSessionId } from '../core/link.js';

const requestId = () => `req_${newSessionId()}${newSessionId()}`;
const findings = (res) => res.health.map((f) => `${f.title}|${f.text}`);

export function initBoardHost(app) {
  const peers = new Map();
  const locks = createBoardLocks();
  const replies = new Map();
  let context = boardContext(app);
  let sceneJson = JSON.stringify(serialize(app.scene));
  let nextPeer = 1;
  const changed = () => app.emit('board-session');
  const sendTime = () => { for (const p of peers.values()) if (p.link.state === 'connected') p.link.send('time', { t: app.time, playing: app.playing, at: Date.now() }); };
  function broadcast() {
    const list = locks.list();
    for (const p of peers.values()) if (p.link.state === 'connected') p.link.send('boardState', { context, sceneJson, locks: list, you: p.id });
    changed();
  }
  function handle(owner, name, m) {
    const key = `${owner}/${m.requestId}`;
    if (replies.has(key)) return replies.get(key);
    let result;
    if (m.context !== context) result = { ok: false, error: 'The host changed project or Take. Start a new draft in the current Take.' };
    else if (m.resource !== 'locations' && m.resource !== 'set' && !app.actor(m.resource.slice(6))) result = { ok: false, error: 'This actor is no longer available.' };
    else if (m.action === 'release') { locks.release(m.resource, owner); result = { ok: true }; }
    else if (m.action === 'reserve') {
      result = locks.acquire(m.resource, owner, name) ? { ok: true } : { ok: false, error: 'Another person is editing this actor or the locations.' };
    } else if (m.action === 'edit') {
      if (!locks.owns(m.resource, owner)) result = { ok: false, error: 'Your reservation ended. Reserve again; your draft is kept.' };
      else if (m.signature !== boardSignature(app.scene, m.resource)) result = { ok: false, error: 'This actor or its cues changed. Review the draft again before applying.' };
      else if (boardEditResource(m.command) !== m.resource) result = { ok: false, error: 'The edit does not match the reserved actor or locations.' };
      else {
        const prepared = prepareBoardEdit(m.command, app);
        const extra = prepared.ok && findings(prepared).some((f) => !m.reviewedHealth?.includes(f));
        if (!prepared.ok) result = { ok: false, error: prepared.errors.join(' ') };
        else if (extra) result = { ok: false, error: 'The current scene has new Blocking findings. Preview the draft again before applying.' };
        else {
          const label = m.command.kind === 'route' ? `blocking of ${app.actorName(m.command.route.actorId)}`
            : m.command.kind === 'actorPosition' ? `starting position of ${app.actorName(m.command.actorId)}`
              : m.command.kind === 'objectPosition' ? `position of ${m.command.id}` : 'named location';
          app.commit(prepared.nextScene, { scope: 'take', label: `${name}: ${label}` });
          // A start-position edit must be visible even when the shared clock was
          // inside a later walk. This authoring gesture returns everyone to setup.
          if (['actorPosition', 'objectPosition'].includes(m.command.kind)) { app.pause(); app.seek(0); }
          locks.release(m.resource, owner);
          result = { ok: true };
        }
      }
    } else result = { ok: false, error: 'Unsupported board request.' };
    const reply = { requestId: m.requestId, ...result };
    replies.set(key, reply);
    if (replies.size > 200) replies.delete(replies.keys().next().value);
    broadcast();
    return reply;
  }
  app.on('scene', () => {
    const next = boardContext(app);
    if (next !== context) { locks.clear(); replies.clear(); context = next; }
    sceneJson = JSON.stringify(serialize(app.scene)); broadcast(); sendTime();
  });
  app.on('play', sendTime); app.on('seek', sendTime);
  const timer = setInterval(() => { locks.list(); broadcast(); sendTime(); }, 5000);
  window.addEventListener('pagehide', () => { clearInterval(timer); for (const p of peers.values()) p.link.close(); });
  return {
    get context() { return context; }, get owner() { return 'desktop'; }, get connected() { return true; },
    get locks() { return locks.list(); }, get peers() { return [...peers.values()]; },
    request(action, resource, extra = {}) { return Promise.resolve(handle('desktop', 'Desktop', { requestId: requestId(), context, action, resource, ...extra })); },
    async addPeer(useStun = true) {
      if (peers.size >= 4) throw new Error('Up to four board devices can join. Disconnect a device before adding another.');
      const id = `device_${nextPeer++}`;
      const link = new ViewfinderLink({ role: 'desktop', useStun });
      const peer = { id, name: `Device ${id.slice(7)}`, link, code: '', error: '' };
      peers.set(id, peer);
      link.addEventListener('state', () => {
        if (link.state !== 'connected') locks.releaseOwner(id);
        if (link.state === 'connected') { broadcast(); sendTime(); } else changed();
      });
      link.addEventListener('message', ({ detail: m }) => { if (m.type === 'boardRequest') link.send('boardReply', handle(id, peer.name, m)); });
      try { peer.code = await link.createOffer(); changed(); return peer; }
      catch (e) { peers.delete(id); link.close(); throw e; }
    },
    async answer(id, code) { const p = peers.get(id); if (!p) throw new Error('This pairing is no longer available.'); await p.link.acceptAnswer(code); },
    disconnect(id) { const p = peers.get(id); if (p) { locks.releaseOwner(id); p.link.close(); peers.delete(id); broadcast(); } },
    dispose() { clearInterval(timer); for (const p of peers.values()) p.link.close(); },
  };
}

export function initBoardCompanion(app) {
  const link = new ViewfinderLink({ role: 'phone' });
  const pending = new Map();
  let context = ''; let you = ''; let locks = []; let answer = ''; let error = ''; let lastJson = ''; let remote = null;
  const changed = () => app.emit('board-session');
  const failPending = () => { for (const p of pending.values()) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'Connection lost. Your draft is kept; reconnect and review before applying.' }); } pending.clear(); };
  link.addEventListener('state', () => { if (link.state !== 'connected') failPending(); changed(); });
  link.addEventListener('message', ({ detail: m }) => {
    if (m.type === 'boardState') {
      if (m.sceneJson !== lastJson) {
        let data;
        try { data = JSON.parse(m.sceneJson); } catch { error = 'Invalid scene received.'; changed(); return; }
        const r = validateScene(data, app.clipDuration);
        if (!r.ok) { error = `Scene rejected: ${r.errors[0]}`; changed(); return; }
        // Normal scene import strips derived Take metadata. This memory-only mirror
        // restores its validated display fields; context remains the edit authority.
        const take = data.meta?.take;
        if (take && typeof take.id === 'string' && take.id === m.context.split('/').at(-1)
          && typeof take.label === 'string' && take.label.length <= 16 && typeof take.name === 'string' && take.name.length <= 80) {
          r.scene.meta.take = { id: take.id, label: take.label, name: take.name };
        }
        context = m.context; lastJson = m.sceneJson;
        app.mirrorScene(r.scene);
      }
      context = m.context; you = m.you; locks = m.locks; changed();
    }
    if (m.type === 'time') { remote = m; follow(); }
    if (m.type === 'boardReply') {
      const p = pending.get(m.requestId);
      if (p) { clearTimeout(p.timer); pending.delete(m.requestId); p.resolve(m); }
    }
  });
  function follow() {
    if (!remote || link.state !== 'connected') return;
    const t = sceneTimeAt(remote, Date.now(), link.offset);
    if (remote.playing !== app.playing) { if (remote.playing) app.play(); else app.pause(); }
    if (Math.abs(app.time - t) > 0.05) app.seek(t);
  }
  const timer = setInterval(follow, 250);
  window.addEventListener('pagehide', () => { clearInterval(timer); failPending(); link.close(); });
  const api = {
    link, get context() { return context; }, get owner() { return you; }, get connected() { return link.state === 'connected' && !!context; },
    get locks() { return locks; }, get answer() { return answer; }, get error() { return error; },
    request(action, resource, extra = {}) {
      if (!api.connected) return Promise.resolve({ ok: false, error: 'Connect to the desktop before editing. Your draft is kept.' });
      const id = requestId();
      return new Promise((resolve) => {
        const p = { resolve, timer: setTimeout(() => { pending.delete(id); resolve({ ok: false, error: 'No confirmation from the desktop. The change may have arrived; review the current route before retrying.' }); }, 8000) };
        pending.set(id, p);
        if (!link.send('boardRequest', { requestId: id, context, action, resource, ...extra })) { clearTimeout(p.timer); pending.delete(id); resolve({ ok: false, error: 'Connection lost. Your draft is kept.' }); }
      });
    },
    disconnect() { link.close(); locks = []; changed(); },
    async reconnect(input) {
      let code = String(input).trim();
      if (!code.startsWith('O1.')) { try { code = new URL(code).hash.slice(1); } catch { throw new Error('Paste a board pairing link or an O1 offer code.'); } }
      if (!code.startsWith('O1.')) throw new Error('This is not a board pairing offer.');
      failPending(); context = ''; you = ''; locks = []; remote = null; lastJson = ''; error = ''; answer = '';
      answer = await link.acceptOffer(code); changed();
    },
  };
  const code = location.hash.slice(1);
  if (code.startsWith('O1.')) link.acceptOffer(code).then((s) => { answer = s; history.replaceState(null, '', location.pathname + location.search); changed(); }).catch((e) => { error = e.message; changed(); });
  else { error = 'Open the Blocking Board link created on the desktop.'; queueMicrotask(changed); }
  return api;
}

export const boardReviewedHealth = findings;
