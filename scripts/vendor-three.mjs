// Copies the Three.js files the app imports into vendor/ so the deployed site
// has no runtime CDN dependency. Lower unsupported syntax for Safari 15 while
// vendoring; serving the app still needs no build. Run after bumping Three.js.
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { transformSync } from 'esbuild';

const src = 'node_modules/three';
const dst = 'vendor/three';
const files = [
  'build/three.module.js',
  'build/three.core.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/controls/OrbitControls.js',
  'examples/jsm/controls/TransformControls.js',
  'examples/jsm/utils/SkeletonUtils.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/libs/meshopt_decoder.module.js',
  'LICENSE',
];
rmSync(dst, { recursive: true, force: true });
for (const f of files) {
  mkdirSync(dirname(join(dst, f)), { recursive: true });
  cpSync(join(src, f), join(dst, f));
  if (f.endsWith('.js')) {
    const source = readFileSync(join(src, f), 'utf8');
    const options = { format: 'esm', legalComments: 'inline' };
    const modern = transformSync(source, { ...options, target: 'esnext' }).code;
    const compatible = transformSync(source, { ...options, target: 'safari15' }).code;
    // Keep unmodified vendor files byte-for-byte; only rewrite when lowering
    // changes the code (r187's class static blocks otherwise stop Safari 15).
    if (compatible !== modern) {
      writeFileSync(join(dst, f), transformSync(source, { ...options, target: 'safari15', keepNames: true }).code);
    }
  }
}
const { version } = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8'));
console.log(`vendored three@${version} (${files.length} files, Safari 15 syntax)`);
