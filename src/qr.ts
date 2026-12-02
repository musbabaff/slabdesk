/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L, Versions 1-6).
 * Generates scan-ready matrices, terminal Unicode half-block output, and crisp SVGs.
 */

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
];

// GF(256) tables using primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function computeFormatBits(mask: number): number {
  // ECC Level L = 01 (2 bits), mask = 3 bits => 5-bit data
  const data = (0b01 << 3) | (mask & 0x7);
  let rem = data << 10;
  const poly = 0x537;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function selectSpec(byteLen: number): VersionSpec {
  // Byte mode overhead: 4 bits mode + 8 bits length (for V1-V9) = 12 bits -> 2 bytes worst-case
  for (const spec of VERSION_SPECS) {
    if (byteLen + 2 <= spec.dataCodewords) {
      return spec;
    }
  }
  throw new Error(`QR payload too long (${byteLen} bytes); maximum supported is 134 bytes.`);
}

function encodeCodewords(payload: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator: Byte = 0100
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for versions 1-9)
  pushBits(payload.length, 8);
  for (const b of payload) {
    pushBits(b, 8);
  }

  const maxDataBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = new Uint8Array(spec.dataCodewords);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) {
      byte = (byte << 1) | bits[i + j];
    }
    data[idx++] = byte;
  }

  const pads = [0xec, 0x11];
  let p = 0;
  while (idx < spec.dataCodewords) {
    data[idx++] = pads[p++ & 1];
  }

  // Split into RS blocks (all V1-V6 Level L blocks are equal-sized)
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.subarray(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const result = new Uint8Array(spec.dataCodewords + spec.ecPerBlock * spec.blocks);
  let out = 0;
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[out++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[out++] = ecBlocks[b][i];
    }
  }
  return result;
}

function drawFinder(grid: Int8Array, reserved: Uint8Array, size: number, r0: number, c0: number): void {
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r * size + c] = inOuter && (isBorder || isCenter) ? 1 : 0;
      reserved[r * size + c] = 1;
    }
  }
}

function drawAlignment(grid: Int8Array, reserved: Uint8Array, size: number, cr: number, cc: number): void {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = cr + dr;
      const c = cc + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      grid[r * size + c] = dist === 2 || dist === 0 ? 1 : 0;
      reserved[r * size + c] = 1;
    }
  }
}

function writeFormat(grid: Int8Array, reserved: Uint8Array, size: number, mask: number): void {
  const bits = computeFormatBits(mask);
  const bitAt = (i: number) => ((bits >> i) & 1) as 0 | 1;

  // Top-left around finder
  for (let i = 0; i <= 5; i++) {
    grid[8 * size + i] = bitAt(14 - i);
    reserved[8 * size + i] = 1;
  }
  grid[8 * size + 7] = bitAt(8);
  reserved[8 * size + 7] = 1;
  grid[8 * size + 8] = bitAt(7);
  reserved[8 * size + 8] = 1;
  grid[7 * size + 8] = bitAt(6);
  reserved[7 * size + 8] = 1;
  for (let i = 0; i <= 5; i++) {
    grid[(5 - i) * size + 8] = bitAt(5 - i);
    reserved[(5 - i) * size + 8] = 1;
  }

  // Top-right and bottom-left copies
  for (let i = 0; i < 8; i++) {
    grid[8 * size + (size - 1 - i)] = bitAt(i);
    reserved[8 * size + (size - 1 - i)] = 1;
  }
  for (let i = 0; i < 7; i++) {
    grid[(size - 1 - i) * size + 8] = bitAt(14 - i);
    reserved[(size - 1 - i) * size + 8] = 1;
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: Int8Array, size: number): number {
  let score = 0;
  // Rule 1: 5+ consecutive same-color modules
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r * size + c] === grid[r * size + c - 1]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r * size + c] === grid[(r - 1) * size + c]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r * size + c];
      if (v === grid[r * size + c + 1] && v === grid[(r + 1) * size + c] && v === grid[(r + 1) * size + c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark/light balance
  let dark = 0;
  for (let i = 0; i < grid.length; i++) dark += grid[i];
  const pct = (dark * 100) / grid.length;
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function encodeQr(text: string): QrMatrix {
  const payload = new TextEncoder().encode(text);
  const spec = selectSpec(payload.length);
  const size = spec.size;
  const codewords = encodeCodewords(payload, spec);

  const base = new Int8Array(size * size);
  const reserved = new Uint8Array(size * size);

  drawFinder(base, reserved, size, 0, 0);
  drawFinder(base, reserved, size, 0, size - 7);
  drawFinder(base, reserved, size, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    base[6 * size + i] = bit;
    reserved[6 * size + i] = 1;
    base[i * size + 6] = bit;
    reserved[i * size + 6] = 1;
  }

  // Alignment patterns
  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r * size + c]) continue;
      drawAlignment(base, reserved, size, r, c);
    }
  }

  // Dark module
  base[(4 * spec.version + 9) * size + 8] = 1;
  reserved[(4 * spec.version + 9) * size + 8] = 1;

  // Reserve format areas before data placement
  writeFormat(base, reserved, size, 0);

  // Place data bits in standard upward/downward zigzag
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        const pos = row * size + c;
        if (reserved[pos]) continue;
        let bit = 0;
        if (bitIndex < totalBits) {
          bit = (codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1;
          bitIndex++;
        }
        base[pos] = bit;
      }
    }
    upward = !upward;
  }

  // Choose optimal mask (0..7)
  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestGrid = base;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Int8Array(base);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const pos = r * size + c;
        if (!reserved[pos] && maskCondition(mask, r, c)) {
          candidate[pos] ^= 1;
        }
      }
    }
    writeFormat(candidate, reserved, size, mask);
    const score = penaltyScore(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestGrid = candidate;
    }
  }

  void bestMask;
  const modules: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(bestGrid[r * size + c] === 1);
    }
    modules.push(row);
  }
  return { version: spec.version, size, modules };
}

/**
 * Renders a compact, scannable Unicode half-block QR code for terminals.
 * Uses inverted contrast (white border, black modules) for dark terminal themes.
 */
export function renderQrTerminal(text: string, quietZone = 2): string {
  const qr = encodeQr(text);
  const full = qr.size + quietZone * 2;
  const isDark = (r: number, c: number): boolean => {
    const mr = r - quietZone;
    const mc = c - quietZone;
    if (mr < 0 || mc < 0 || mr >= qr.size || mc >= qr.size) return false;
    return qr.modules[mr][mc];
  };

  const lines: string[] = [];
  for (let r = 0; r < full; r += 2) {
    let line = '';
    for (let c = 0; c < full; c++) {
      // Invert for dark terminal backgrounds: light modules use bright full/half blocks
      const topLight = !isDark(r, c);
      const botLight = r + 1 < full ? !isDark(r + 1, c) : true;
      if (topLight && botLight) line += '█';
      else if (topLight && !botLight) line += '▀';
      else if (!topLight && botLight) line += '▄';
      else line += ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

/**
 * Renders a crisp vector SVG QR code suitable for web UIs, Kindle, and Retina screens.
 */
export function renderQrSvg(text: string, quietZone = 3): string {
  const qr = encodeQr(text);
  const total = qr.size + quietZone * 2;
  const rects: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        rects.push(`<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="Pairing QR Code"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#111111">${rects.join('')}</g></svg>`;
}
