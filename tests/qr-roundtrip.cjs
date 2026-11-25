// Same self-hosted encoder/decoder as the browser. No image/network dependencies.
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const qrcode = require('../public/assets/js/vendor/qrcode-1.4.4.js');
const jsQR = require('../public/assets/js/vendor/jsQR-1.4.0.js');
let checks = 0;
for (const cell of [3,5,7]) {
  for (let sample = 0; sample < 4; sample++) {
    const payload = `SANNHA-CHECKIN:ABC123EF:${randomBytes(32).toString('hex')}`;
    const qr = qrcode(0, 'M'); qr.addData(payload); qr.make();
    const modules = qr.getModuleCount(), width = (modules + 8) * cell;
    const pixels = new Uint8ClampedArray(width * width * 4);
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
      const row = Math.floor(y/cell) - 4, col = Math.floor(x/cell) - 4;
      const dark = row >= 0 && col >= 0 && row < modules && col < modules && qr.isDark(row, col);
      const index = (y * width + x) * 4;
      pixels[index] = pixels[index+1] = pixels[index+2] = dark ? 0 : 255; pixels[index+3] = 255;
    }
    assert.equal(jsQR(pixels, width, width).data, payload); checks++;
    const rotated = new Uint8ClampedArray(pixels.length);
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
      rotated.set(pixels.subarray((y * width + x)*4, (y * width + x)*4+4), (x * width + width-y-1)*4);
    }
    assert.equal(jsQR(rotated, width, width).data, payload); checks++;
  }
}
assert.equal(jsQR(new Uint8ClampedArray(100*100*4).fill(255),100,100), null); checks++;
console.log(`${checks} QR roundtrip checks passed (including rotation and blank image).`);
