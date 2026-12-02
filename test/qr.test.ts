import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encodeQr, renderQrSvg, renderQrTerminal } from '../src/qr.js';

describe('slabdesk QR encoder (ISO/IEC 18004)', () => {
  it('encodes short payloads into Version 1 (21x21) with valid finder patterns', () => {
    const qr = encodeQr('http://10.0.0.1');
    assert.equal(qr.version, 1);
    assert.equal(qr.size, 21);
    assert.equal(qr.modules.length, 21);

    // Verify all three 7x7 finder pattern centers (3x3 solid dark block)
    const centers: Array<[number, number]> = [
      [3, 3],
      [3, qr.size - 4],
      [qr.size - 4, 3],
    ];
    for (const [cr, cc] of centers) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          assert.equal(qr.modules[cr + dr][cc + dc], true, `finder center (${cr + dr},${cc + dc})`);
        }
      }
    }
    // Dark module at (4*version + 9, 8)
    assert.equal(qr.modules[4 * qr.version + 9][8], true);
  });

  it('scales cleanly up to Version 6 (2-block RS interleaving) for long pairing URLs', () => {
    const url = 'http://192.168.100.200:4747/?t=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const qr = encodeQr(url);
    assert.equal(qr.version, 6);
    assert.equal(qr.size, 41);
    // Alignment pattern center at (34, 34)
    assert.equal(qr.modules[34][34], true);
    assert.equal(qr.modules[34][33], false);
    assert.equal(qr.modules[34][32], true);
  });

  it('renders terminal half-block art and valid XML SVG output', () => {
    const term = renderQrTerminal('http://192.168.1.42:4747/?t=abcdef123456');
    const lines = term.split('\n');
    assert.ok(lines.length >= 14);
    assert.ok(term.includes('█'));

    const svg = renderQrSvg('http://192.168.1.42:4747/?t=abcdef123456');
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('<rect '));
    assert.ok(svg.endsWith('</svg>'));
  });

  it('throws on payloads exceeding maximum supported byte length', () => {
    assert.throws(() => encodeQr('x'.repeat(200)), /too long/i);
  });
});
