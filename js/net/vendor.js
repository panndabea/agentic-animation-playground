// Loads the classic-script vendor libraries (globals) on demand.
const loaded = new Map();
function script(src) {
  if (!loaded.has(src)) loaded.set(src, new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL(`../../vendor/${src}`, import.meta.url).href;
    s.onload = res; s.onerror = () => rej(new Error(`Could not load ${src}`));
    document.head.append(s);
  }));
  return loaded.get(src);
}
export async function loadAruco() {
  await script('js-aruco2/cv.js'); await script('js-aruco2/aruco.js'); await script('js-aruco2/svd.js'); await script('js-aruco2/posit1.js');
  return { AR: window.AR, POS: window.POS };
}
export async function loadQrEncoder() { await script('qrcode-generator/qrcode.js'); return window.qrcode; }
export async function loadQrDecoder() { await script('jsqr/jsQR.js'); return window.jsQR; }
