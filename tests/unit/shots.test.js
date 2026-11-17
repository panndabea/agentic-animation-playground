import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const has = (bin) => { try { execFileSync('which', [bin]); return true; } catch { return false; } };
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { makeShot, duplicateShot, nextShotNumber, resolveShot, frameTime, frameSignature, shotIssues, shotsCsv, csvCell, anchorEvents } from '../../js/core/shots.js';
import { PdfDoc, jpegSize } from '../../js/core/pdf.js';
import { zip, crc32 } from '../../js/core/zip.js';

const cd = (n) => (n ? 1.5 : undefined);
const IMPACT = 'lackner.table_slam.impact';
const setup = (s = scene90()) => ({ scene: s, schedule: compileSchedule(s, cd, {}) });
const ctxOf = (evs, cams) => ({ cameras: cams, takes: Object.keys(evs).map((id) => ({ id, label: id.slice(-1).toUpperCase(), name: id })), evaluate: (id) => evs[id] || null, revision: 0, sceneTitle: 'Scene 90' });

test('A/C: a shot references a camera + take; event anchors resolve around the table impact', () => {
  const a = setup(); const list = [];
  const s = makeShot(list, { sceneNo: '90', cameraSetupId: a.scene.cameras[0].id, takeId: 'take_a', name: 'Lackner Close-up', shotType: 'CU',
    start: { type: 'event', event: IMPACT, offset: -2 }, end: { type: 'event', event: IMPACT, offset: 1.5 }, subjectIds: ['lackner'] });
  assert.equal(s.number, '90A'); assert.notEqual(s.id, s.number);
  const r = resolveShot(s, a.schedule); const t = a.schedule.events.find((e) => e.name === IMPACT).time;
  assert.ok(r.ok); assert.equal(r.start, Math.round((t - 2) * 1000) / 1000); assert.equal(r.duration, 3.5);
  assert.ok(anchorEvents(a.schedule).some((e) => e.name === IMPACT));
  list.push(s); assert.equal(nextShotNumber(list, '90'), '90B');
  const d = duplicateShot(list, s); assert.equal(d.cameraSetupId, s.cameraSetupId); assert.equal(d.number, '90B'); assert.deepEqual(d.frames, []);
});

test('D: retiming the impact moves event-anchored boundaries, absolute ones stay; frames become outdated', () => {
  const a = setup(); const b0 = scene90();
  b0.actions.find((x) => x.id === 'lackner_table_slam').phases = [{ id: 'raise', duration: 2.6 }];
  const b = setup(b0); const cam = a.scene.cameras[0];
  const ev = makeShot([], { cameraSetupId: cam.id, takeId: 'take_b', start: { type: 'event', event: IMPACT, offset: -1 }, end: { type: 'event', event: IMPACT, offset: 1 } });
  const abs = makeShot([], { cameraSetupId: cam.id, takeId: 'take_b', start: { type: 'time', t: 10 }, end: { type: 'time', t: 12 } });
  const ta = a.schedule.events.find((e) => e.name === IMPACT).time; const tb = b.schedule.events.find((e) => e.name === IMPACT).time;
  assert.ok(Math.abs(tb - ta - 2) < 0.01);
  assert.ok(Math.abs(resolveShot(ev, b.schedule).start - resolveShot(ev, a.schedule).start - 2) < 0.01);
  assert.deepEqual([resolveShot(abs, a.schedule).start, resolveShot(abs, b.schedule).start], [10, 10]);
  const f = { id: 'f1', kind: 'event', event: IMPACT, offset: 0 };
  f.signature = frameSignature(a.scene, a.schedule, cam, frameTime(f, ev, a.schedule));
  ev.frames = [f];
  assert.ok(!shotIssues(ev, ctxOf({ take_b: a }, a.scene.cameras)).some((x) => x.title === 'Storyboard frame outdated'));
  b0.actors.find((x) => x.id === 'lackner').position[0] += 0.5; const b2 = setup(b0);
  assert.ok(shotIssues(ev, ctxOf({ take_b: b2 }, a.scene.cameras)).some((x) => x.title === 'Storyboard frame outdated'));
});

test('missing anchors, cameras and takes are reported without inventing replacements', () => {
  const a = setup();
  const s = makeShot([], { cameraSetupId: 'cam_gone', takeId: 'take_a', start: { type: 'event', event: 'nope.event' }, end: { type: 'time', t: 3 } });
  const is = shotIssues(s, ctxOf({ take_a: a }, a.scene.cameras));
  assert.ok(is.some((x) => x.title === 'Camera missing')); assert.ok(is.some((x) => x.title === 'Event anchor missing'));
  assert.equal(s.start.event, 'nope.event');
  const s2 = makeShot([], { cameraSetupId: a.scene.cameras[0].id, takeId: 'take_x' });
  assert.ok(shotIssues(s2, ctxOf({ take_a: a }, a.scene.cameras)).some((x) => x.title === 'Take missing'));
  const s3 = makeShot([], { cameraSetupId: a.scene.cameras[0].id, takeId: 'take_a', start: { type: 'time', t: 5 }, end: { type: 'time', t: 4 } });
  assert.ok(shotIssues(s3, ctxOf({ take_a: a }, a.scene.cameras)).some((x) => x.title === 'Invalid shot range'));
});

test('I: CSV has the required columns, quoting, BOM and formula-injection protection', () => {
  const a = setup(); const cam = a.scene.cameras[0];
  const s = makeShot([], { sceneNo: '90', cameraSetupId: cam.id, takeId: 'take_a', name: '=HYPERLINK("x")', shotType: 'WS', description: 'Wide, "all" of it\nsecond line' });
  const csv = shotsCsv([s], ctxOf({ take_a: a }, a.scene.cameras));
  assert.ok(csv.startsWith('\ufeffScene,Shot Number,Shot Name,Shot Type,Camera ID,Focal Length,Sensor,Aspect Ratio,Take,Start Time,End Time,Duration,Subject,Director Notes,Planning Status\r\n'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`)); assert.ok(csv.includes('"Wide, ""all"" of it\nsecond line"'));
  assert.equal(csvCell(-3), '-3'); assert.equal(csvCell('-3'), "'-3"); assert.equal(csvCell('\uff1dSUM(1)'), "'\uff1dSUM(1)"); assert.ok(csvCell('\n=1').startsWith(`"'`));
});

test('J: the PDF writer produces a valid multi-page PDF with images and text', { skip: !has('pdfinfo') && 'poppler-utils not installed' }, () => {
  const jpg = new Uint8Array(readFileSync(new URL('../fixtures/tiny.jpg', import.meta.url)));
  assert.deepEqual(jpegSize(jpg), { width: 64, height: 36 });
  const doc = new PdfDoc();
  for (let i = 1; i <= 3; i++) { doc.addPage(); doc.text(40, 50, `Shot 90${'ABC'[i - 1]} — Take B “Delayed”`, { size: 14, bold: true }); doc.image(jpg, 40, 70, 320, 180); doc.para(40, 270, 'Lens 85 mm (Super 35) – a long description that wraps across several lines to check wrapping works', 300); }
  const dir = mkdtempSync(join(tmpdir(), 'pdf-')); const p = join(dir, 'sb.pdf'); writeFileSync(p, doc.save({ title: 'Scene 90 storyboard' }));
  const info = execFileSync('pdfinfo', [p]).toString();
  assert.match(info, /Pages:\s+3/); assert.match(info, /Title:\s+Scene 90 storyboard/);
  const txt = execFileSync('pdftotext', ['-layout', p, '-']).toString();
  assert.match(txt, /Shot 90B — Take B “Delayed”/); assert.match(txt, /Super 35/);
  assert.ok(execFileSync('pdfimages', ['-list', p]).toString().includes('jpeg'));
});

test('K: ZIP archive is valid with UTF-8 names', { skip: !has('unzip') && 'unzip not installed' }, () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const dir = mkdtempSync(join(tmpdir(), 'zip-')); const p = join(dir, 'pkg.zip');
  writeFileSync(p, zip([{ name: 'manifest.json', data: '{"ok":true}' }, { name: 'storyboard/90A_ä.txt', data: 'x' }]));
  const out = execFileSync('unzip', ['-t', p]).toString();
  assert.match(out, /No errors detected/); assert.match(out, /manifest\.json/);
});

test('L: project export/import keeps shots and reports unresolved references', async () => {
  const { createProject, exportProject, importProject } = await import('../../js/core/project.js');
  const s = scene90(); const p = createProject({ title: 'T', kind: 'example', scene: s });
  p.takes = { activeId: 'take_a', list: [{ id: 'take_a', label: 'A', name: 'Original', baseTakeId: null, operations: [], log: [], rev: 0 }] };
  p.shots = { list: [makeShot([], { sceneNo: '90', cameraSetupId: s.cameras[0].id, takeId: 'take_a' }), makeShot([{ number: '90A' }], { sceneNo: '90', cameraSetupId: 'cam_x', takeId: 'take_z' })], storyboardOrder: null };
  const r = importProject(JSON.parse(JSON.stringify(exportProject(p, s))), cd);
  assert.ok(r.ok); assert.equal(r.project.shots.list.length, 2);
  assert.ok(r.warnings.some((w) => /take "take_z"/.test(w))); assert.ok(r.project.shots.list.every((x) => Array.isArray(x.subjectIds)));
});
