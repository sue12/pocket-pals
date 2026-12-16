const fs = require("fs");
const zlib = require("zlib");

// New reference-led sprite set. The Kenney Animal Pack Remastered archive is
// kept at reference/kenney_animal-pack-remastered as the visual guide for the
// rounded silhouettes, compact facial features, and clean pixel clusters.
// The assets below are original full-body redraws authored on a 64px logical
// grid, so they keep the app's six-frame animation format and animal anatomy.
const KENNEY_REFERENCE_DIR = "reference/kenney_animal-pack-remastered/PNG/Round";
const palette = {
  transparent: [0, 0, 0, 0],
  outline: [62, 51, 67, 255],
  black: [53, 45, 59, 255],
  white: [255, 250, 232, 255],
  cream: [248, 232, 177, 255],
  creamShadow: [207, 184, 127, 255],
  gray: [157, 159, 160, 255],
  grayShadow: [108, 112, 116, 255],
  brown: [145, 94, 68, 255],
  brownShadow: [99, 63, 49, 255],
  orange: [214, 130, 79, 255],
  orangeShadow: [163, 88, 68, 255],
  yellow: [226, 180, 85, 255],
  yellowShadow: [181, 139, 65, 255],
  green: [127, 169, 93, 255],
  greenShadow: [82, 126, 77, 255],
  olive: [119, 139, 59, 255],
  oliveShadow: [76, 94, 49, 255],
  teal: [75, 171, 161, 255],
  tealShadow: [48, 121, 119, 255],
  blue: [92, 157, 195, 255],
  blueShadow: [57, 103, 148, 255],
  navy: [49, 71, 99, 255],
  red: [202, 112, 97, 255],
  redShadow: [139, 74, 70, 255],
  pink: [227, 143, 175, 255],
  pinkShadow: [177, 92, 126, 255],
  purple: [151, 126, 192, 255],
  purpleShadow: [103, 82, 141, 255],
  shell: [187, 117, 81, 255],
  shellShadow: [123, 73, 62, 255],
  aqua: [87, 194, 193, 255],
  flesh: [246, 177, 143, 255],
};

// Readable color aliases used by a few species-specific drawing calls.
const black = "black";
const white = "white";
const cream = "cream";
const creamShadow = "creamShadow";
const brownShadow = "brownShadow";
const outline = "outline";
const olive = "olive";
const teal = "teal";
const orangeShadow = "orangeShadow";
const edge = "outline";
const purple = "purple";
const aqua = "aqua";
const yellow = "yellow";

const PET_FRAME = 1000;
const GRID = 64;
const PET_ROWS = 6;
const SHEET_HEIGHT = PET_FRAME * PET_ROWS;
const petTypes = [
  "bear", "buffalo", "chick", "chicken", "cow", "crocodile", "dog", "duck", "elephant", "frog",
  "giraffe", "goat", "gorilla", "hippo", "horse", "monkey", "moose", "narwhal", "owl", "panda",
  "parrot", "penguin", "pig", "rabbit", "rhino", "sloth", "snake", "walrus", "whale", "zebra",
];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    // Reflected CRC-32 polynomial used by PNG chunk checksums.
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePng(width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[(width * 4 + 1) * y] = 0;
    for (let x = 0; x < width; x += 1) {
      const source = (y * width + x) * 4;
      const target = (width * 4 + 1) * y + 1 + x * 4;
      raw[target] = pixels[source];
      raw[target + 1] = pixels[source + 1];
      raw[target + 2] = pixels[source + 2];
      raw[target + 3] = pixels[source + 3];
    }
  }
  const chunk = (type, data) => {
    const name = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function canvas(width, height) {
  const pixels = new Uint8Array(width * height * 4);
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = (y * width + x) * 4;
    pixels.set(color, index);
  };
  const rect = (x, y, w, h, color) => {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) set(xx, yy, color);
    }
  };
  return { pixels, rect };
}

function readIndexedPng(filePath) {
  const source = fs.readFileSync(filePath);
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let paletteData = null;
  let transparency = null;
  const imageData = [];
  let cursor = 8;
  while (cursor < source.length) {
    const length = source.readUInt32BE(cursor);
    const type = source.toString("ascii", cursor + 4, cursor + 8);
    const data = source.subarray(cursor + 8, cursor + 8 + length);
    cursor += length + 12;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "PLTE") {
      paletteData = data;
    } else if (type === "tRNS") {
      transparency = data;
    } else if (type === "IDAT") {
      imageData.push(data);
    }
  }
  if (!width || !height || bitDepth !== 8 || colorType !== 3 || !paletteData) {
    throw new Error(`Unsupported PNG format in ${filePath}`);
  }
  const inflated = zlib.inflateSync(Buffer.concat(imageData));
  const stride = width;
  const rows = Buffer.alloc(width * height);
  let sourceOffset = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[sourceOffset++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = inflated[sourceOffset++];
      const left = x > 0 ? rows[rowStart + x - 1] : 0;
      const above = y > 0 ? rows[rowStart - stride + x] : 0;
      const upperLeft = y > 0 && x > 0 ? rows[rowStart - stride + x - 1] : 0;
      let value = raw;
      if (filter === 1) value = (raw + left) & 255;
      else if (filter === 2) value = (raw + above) & 255;
      else if (filter === 3) value = (raw + Math.floor((left + above) / 2)) & 255;
      else if (filter === 4) {
        const estimate = left + above - upperLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - above);
        const pc = Math.abs(estimate - upperLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? above : upperLeft;
        value = (raw + predictor) & 255;
      } else if (filter !== 0) {
        throw new Error(`Unsupported PNG filter ${filter} in ${filePath}`);
      }
      rows[rowStart + x] = value;
    }
  }
  const pixels = new Array(width * height);
  for (let i = 0; i < pixels.length; i += 1) {
    const index = rows[i];
    const paletteOffset = index * 3;
    pixels[i] = [
      paletteData[paletteOffset] ?? 0,
      paletteData[paletteOffset + 1] ?? 0,
      paletteData[paletteOffset + 2] ?? 0,
      transparency && index < transparency.length ? transparency[index] : 255,
    ];
  }
  return { width, height, pixels };
}

const kenneyExactTypes = {
  bear: "bear", buffalo: "buffalo", chick: "chick", chicken: "chicken", cow: "cow",
  crocodile: "crocodile", dog: "dog", duck: "duck", elephant: "elephant", frog: "frog",
  giraffe: "giraffe", goat: "goat", gorilla: "gorilla", hippo: "hippo", horse: "horse",
  monkey: "monkey", moose: "moose", narwhal: "narwhal", owl: "owl", panda: "panda",
  parrot: "parrot", penguin: "penguin", pig: "pig", rabbit: "rabbit", rhino: "rhino",
  sloth: "sloth", snake: "snake", walrus: "walrus", whale: "whale", zebra: "zebra",
};
const kenneyCache = new Map();

function getKenneySprite(type) {
  const name = kenneyExactTypes[type];
  if (!name) return null;
  if (!kenneyCache.has(name)) {
    const filePath = `${KENNEY_REFERENCE_DIR}/${name}.png`;
    if (fs.existsSync(filePath)) kenneyCache.set(name, readIndexedPng(filePath));
  }
  return kenneyCache.get(name) || null;
}

function drawExactKenney(api, cell, age, type) {
  const sprite = getKenneySprite(type);
  if (!sprite) return false;
  const ox = cell * PET_FRAME;
  const row = age * 2;
  const oy = row * PET_FRAME;
  const pixelScale = 4;
  const frameScale = [0.72, 0.86, 1][age];
  const drawScale = Math.max(1, Math.round(pixelScale * frameScale));
  const drawWidth = sprite.width * drawScale;
  const drawHeight = sprite.height * drawScale;
  const left = ox + Math.floor((PET_FRAME - drawWidth) / 2);
  const top = oy + 850 - drawHeight;
  for (let y = 0; y < sprite.height; y += 1) {
    for (let x = 0; x < sprite.width; x += 1) {
      const color = sprite.pixels[y * sprite.width + x];
      if (color[3] === 0) continue;
      api.rect(left + x * drawScale, top + y * drawScale, drawScale, drawScale, color);
    }
  }
  // Reuse the exact portrait for the powered row as well; the source pack has
  // no animation frames, so it is safer to preserve the source pixels exactly.
  const poweredOy = (row + 1) * PET_FRAME;
  const poweredTop = poweredOy + 850 - drawHeight;
  for (let y = 0; y < sprite.height; y += 1) {
    for (let x = 0; x < sprite.width; x += 1) {
      const color = sprite.pixels[y * sprite.width + x];
      if (color[3] === 0) continue;
      api.rect(left + x * drawScale, poweredTop + y * drawScale, drawScale, drawScale, color);
    }
  }
  return true;
}

const colorSets = {
  bunny: ["white", "creamShadow", "pink", "blue", "cream"],
  cat: ["gray", "grayShadow", "pink", "cream", "white"],
  frog: ["green", "greenShadow", "yellow", "teal", "cream"],
  fox: ["orange", "orangeShadow", "cream", "brownShadow", "white"],
  bear: ["brown", "brownShadow", "cream", "black", "brown"],
  chick: ["yellow", "yellowShadow", "orange", "cream", "white"],
  turtle: ["olive", "oliveShadow", "green", "teal", "cream"],
  panda: ["white", "black", "cream", "grayShadow", "white"],
  otter: ["brown", "brownShadow", "cream", "blue", "flesh"],
  penguin: ["navy", "blueShadow", "orange", "white", "cream"],
  hedgehog: ["brown", "brownShadow", "cream", "gray", "white"],
  axolotl: ["pink", "pinkShadow", "flesh", "teal", "white"],
  snail: ["shell", "shellShadow", "cream", "purple", "gray"],
  octopus: ["red", "redShadow", "pink", "teal", "cream"],
  dragon: ["green", "greenShadow", "yellow", "purple", "cream"],
  koala: ["gray", "grayShadow", "cream", "pink", "black"],
  bee: ["yellow", "black", "orange", "white", "cream"],
  crab: ["red", "redShadow", "flesh", "orange", "cream"],
  whale: ["blue", "blueShadow", "cream", "teal", "white"],
  unicorn: ["cream", "creamShadow", "pink", "purple", "white"],
};

function drawPet(api, cell, age, powered, type) {
  const ox = cell * PET_FRAME;
  const row = age * 2 + (powered ? 1 : 0);
  const oy = row * PET_FRAME;
  // The three life stages have their own proportions: babies are small and
  // round with oversized eyes, teens fill out, and adults use the full frame.
  const scaleX = [0.54, 0.78, 0.96][age];
  const scaleY = [0.84, 0.94, 1][age];
  const offsetX = (GRID - GRID * scaleX) / 2;
  const offsetY = (GRID - GRID * scaleY) / 2;
  const unit = PET_FRAME / GRID;
  const [base, shadow, accent, secondary, light] = colorSets[type];
  const p = (x, y, w, h, color) => {
    if (!palette[color]) return;
    const left = Math.round(ox + (offsetX + x * scaleX) * unit);
    const top = Math.round(oy + (offsetY + y * scaleY) * unit);
    const right = Math.round(ox + (offsetX + (x + w) * scaleX) * unit);
    const bottom = Math.round(oy + (offsetY + (y + h) * scaleY) * unit);
    const width = Math.max(1, right - left);
    const height = Math.max(1, bottom - top);
    api.rect(left, top, width, height, palette[color]);
  };
  const r = (y, from, to) => [y, 2, from, to];
  const band = (y, height, from, to) => [y, height, from, to];
  const silhouette = new Set();
  const cellsFor = (bands) => {
    const cells = new Set();
    bands.forEach((item) => {
      const y = item[0];
      const height = item.length === 3 ? 1 : item[1];
      const from = item.length === 3 ? item[1] : item[2];
      const to = item.length === 3 ? item[2] : item[3];
      for (let yy = y; yy < y + height; yy += 1) {
        for (let x = from; x <= to; x += 1) cells.add(`${x},${yy}`);
      }
    });
    return cells;
  };
  const shape = (bands, fill) => {
    const cells = cellsFor(bands);
    cells.forEach((key) => silhouette.add(key));
    cells.forEach((key) => {
      const [x, y] = key.split(",").map(Number);
      p(x, y, 1, 1, fill);
    });
  };
  const join = (bands, fill = base) => {
    const cells = cellsFor(bands);
    cells.forEach((key) => silhouette.add(key));
    cells.forEach((key) => {
      const [x, y] = key.split(",").map(Number);
      p(x, y, 1, 1, fill);
    });
  };
  const eye = (x, y, size = 1) => {
    const babyBoost = age === 0 ? 1 : 0;
    p(x, y, size + babyBoost, size + 1 + babyBoost, "black");
    p(x, y, 1, 1, "white");
  };
  const eyes = (left, right, y, size = 2) => { eye(left, y, size); eye(right, y, size); };
  const nose = (x, y, w = 2, h = 2) => p(x, y, w, h, "black");
  const leg = (x, y, w, bottom, fill = base) => shape([band(y, 3, x, x + w), band(y + 3, bottom - y - 3, x + 1, x + w - 1)], fill);
  const hoof = (x, y, w = 5) => p(x, y, w, 2, "outline");

  switch (type) {
    case "axolotl": {
      shape([r(20, 12, 39), r(22, 9, 44), r(24, 8, 48), r(26, 8, 51), r(28, 9, 53), r(30, 11, 55), r(32, 14, 55), r(34, 18, 52), r(36, 23, 48)], base);
      shape([r(31, 45, 58), r(33, 43, 61), r(35, 43, 63), r(37, 45, 63), r(39, 49, 59)], base);
      for (let i = 0; i < 6; i += 1) { const x = 13 + i * 3; p(x, 16 + (i % 2), 2, 6 + (i % 3), accent); p(x + 1, 15 + (i % 2), 1, 2, light); }
      p(13, 23, 7, 6, light); eye(20, 25, 1); p(19, 31, 5, 1, "black"); p(23, 31, 3, 1, accent);
      leg(17, 34, 5, 45, secondary); leg(38, 35, 5, 46, secondary); p(16, 44, 8, 2, shadow); p(37, 45, 8, 2, shadow);
      p(29, 28, 10, 3, light); break;
    }
    case "bear": {
      shape([r(15, 14, 22), r(17, 12, 24), r(19, 11, 26), r(21, 11, 28), r(23, 12, 30)], base);
      shape([r(22, 26, 47), r(24, 22, 51), r(26, 20, 54), r(28, 19, 56), r(30, 19, 58), r(32, 20, 59), r(34, 22, 59), r(36, 25, 57), r(38, 29, 54), r(40, 34, 50)], base);
      shape([r(20, 37, 57), r(22, 35, 59), r(24, 34, 60), r(26, 34, 61), r(28, 35, 61), r(30, 37, 60), r(32, 40, 57), r(34, 43, 53)], base);
      p(23, 23, 16, 11, shadow); p(42, 28, 13, 10, light); p(47, 29, 8, 7, cream); eye(48, 26); nose(55, 33, 3, 2); p(50, 36, 7, 2, creamShadow);
      for (let x = 18; x < 48; x += 8) p(x, 29 + (x % 3), 3, 2, shadow);
      leg(21, 37, 8, 51); leg(39, 37, 8, 51); p(20, 50, 10, 2, brownShadow); p(38, 50, 10, 2, brownShadow); p(12, 38, 7, 5, shadow); break;
    }
    case "bee": {
      shape([r(16, 17, 29), r(18, 15, 32), r(20, 14, 35), r(22, 14, 39), r(24, 15, 43), r(26, 17, 45), r(28, 20, 46)], white);
      shape([r(20, 35, 50), r(22, 33, 53), r(24, 32, 55), r(26, 32, 57), r(28, 33, 58), r(30, 35, 58), r(32, 38, 56), r(34, 42, 52)], base);
      shape([r(11, 20, 36), r(13, 18, 39), r(15, 18, 41), r(17, 20, 40), r(19, 23, 36)], light);
      shape([r(9, 38, 53), r(11, 36, 56), r(13, 36, 58), r(15, 38, 56), r(17, 41, 52)], light);
      p(16, 13, 2, 6, outline); p(24, 11, 2, 8, outline); p(17, 10, 7, 2, outline); p(25, 9, 6, 2, outline);
      p(39, 21, 4, 3, black); p(39, 28, 16, 3, black); p(39, 36, 17, 3, black); p(48, 23, 8, 7, base); eye(50, 23, 1); p(54, 26, 5, 2, accent);
      [[24, 40], [30, 42], [38, 42], [45, 40], [50, 38], [54, 35]].forEach(([x, y]) => { p(x, y, 2, 7, black); p(x - 2, y + 6, 5, 1, black); }); break;
    }
    case "bunny": {
      shape([r(5, 13, 21), r(7, 12, 23), r(9, 12, 24), r(11, 13, 25), r(13, 14, 25), r(15, 15, 24), r(17, 16, 23), r(19, 18, 23), r(21, 20, 22)], base);
      shape([r(4, 28, 35), r(6, 27, 37), r(8, 28, 39), r(10, 29, 40), r(12, 31, 41), r(14, 33, 42), r(16, 35, 43), r(18, 38, 44), r(20, 41, 44), r(22, 44, 42)], base);
      shape([r(25, 17, 43), r(27, 15, 47), r(29, 14, 50), r(31, 14, 52), r(33, 15, 54), r(35, 17, 55), r(37, 20, 55), r(39, 24, 53), r(41, 29, 49)], base);
      shape([r(34, 39, 57), r(36, 37, 59), r(38, 37, 61), r(40, 39, 62), r(42, 43, 60), r(44, 47, 55)], base);
      p(18, 8, 3, 14, accent); p(31, 7, 3, 15, accent); p(25, 26, 11, 7, light); eye(42, 28, 1); nose(52, 34, 2, 2); p(46, 36, 4, 1, accent);
      leg(22, 36, 4, 47); leg(35, 37, 5, 48); p(20, 46, 7, 2, shadow); p(34, 47, 8, 2, shadow); p(12, 32, 7, 7, secondary); break;
    }
    case "cat": {
      shape([r(14, 38, 49), r(16, 36, 52), r(18, 35, 54), r(20, 35, 56), r(22, 36, 58), r(24, 39, 59), r(26, 43, 59), r(28, 47, 57), r(30, 50, 54)], base);
      shape([r(25, 16, 43), r(27, 14, 47), r(29, 13, 50), r(31, 13, 52), r(33, 14, 54), r(35, 16, 55), r(37, 19, 55), r(39, 22, 53)], base);
      shape([r(10, 41, 48), r(12, 39, 49), r(14, 39, 50), r(16, 40, 51), r(18, 42, 51), r(20, 44, 50)], secondary);
      p(42, 10, 7, 14, base); p(44, 13, 3, 7, accent); p(51, 12, 7, 13, base); p(53, 15, 3, 7, accent);
      p(48, 24, 9, 8, light); eye(51, 24, 1); nose(57, 31, 2, 2); p(49, 33, 4, 1, accent); p(52, 34, 12, 1, shadow); p(52, 36, 10, 1, shadow);
      leg(22, 35, 4, 48); leg(32, 36, 4, 48); leg(43, 36, 4, 48); p(21, 47, 7, 2, shadow); p(42, 47, 7, 2, shadow); p(17, 28, 8, 1, secondary); break;
    }
    case "chick": {
      shape([r(18, 22, 43), r(20, 20, 46), r(22, 19, 49), r(24, 19, 51), r(26, 20, 52), r(28, 22, 53), r(30, 25, 53), r(32, 29, 51), r(34, 33, 48), r(36, 37, 44)], base);
      shape([r(11, 26, 39), r(13, 24, 42), r(15, 23, 44), r(17, 23, 46), r(19, 24, 47), r(21, 26, 47), r(23, 29, 45), r(25, 32, 42)], base);
      p(29, 15, 5, 8, accent); p(34, 12, 4, 7, accent); p(25, 20, 10, 10, light); eye(36, 20, 1); p(42, 23, 9, 4, accent); p(49, 24, 5, 2, orangeShadow);
      p(19, 30, 11, 8, secondary); p(22, 35, 7, 3, shadow); p(28, 43, 6, 2, accent); p(39, 43, 6, 2, accent); p(28, 45, 6, 2, outline); p(39, 45, 6, 2, outline); break;
    }
    case "crab": {
      shape([r(21, 18, 47), r(23, 15, 51), r(25, 13, 54), r(27, 12, 56), r(29, 12, 57), r(31, 13, 57), r(33, 15, 56), r(35, 18, 53), r(37, 22, 50), r(39, 27, 46)], base);
      shape([r(20, 4, 14), r(22, 2, 16), r(24, 2, 18), r(26, 4, 19), r(28, 7, 17)], accent);
      shape([r(20, 50, 60), r(22, 48, 63), r(24, 47, 65), r(26, 48, 65), r(28, 52, 62)], accent);
      p(10, 13, 2, 12, outline); p(48, 12, 2, 13, outline); eye(10, 11, 1); eye(48, 10, 1); p(9, 19, 7, 6, accent); p(49, 18, 9, 7, accent);
      for (let i = 0; i < 3; i += 1) { const x = 18 + i * 7; p(x, 37, 2, 9, shadow); p(x - 3, 45, 5, 1, shadow); const rx = 39 + i * 6; p(rx, 37, 2, 9, shadow); p(rx, 45, 5, 1, shadow); }
      p(24, 23, 16, 3, light); break;
    }
    case "dragon": {
      shape([r(27, 18, 46), r(29, 16, 49), r(31, 15, 52), r(33, 15, 54), r(35, 16, 55), r(37, 18, 54), r(39, 21, 51), r(41, 25, 48)], base);
      shape([r(31, 42, 52), r(33, 40, 55), r(35, 40, 57), r(37, 42, 58), r(39, 45, 56)], base);
      shape([r(17, 15, 37), r(19, 13, 40), r(21, 13, 43), r(23, 15, 45), r(25, 18, 45), r(27, 22, 42)], secondary);
      p(25, 11, 2, 8, accent); p(31, 13, 2, 8, accent); p(37, 16, 2, 7, accent);
      shape([r(14, 42, 50), r(16, 40, 53), r(18, 39, 56), r(20, 39, 59), r(22, 41, 61), r(24, 44, 62), r(26, 48, 60)], base);
      p(48, 18, 9, 9, light); eye(51, 20, 1); nose(58, 25, 4, 2); p(53, 28, 6, 2, accent);
      leg(22, 36, 4, 49); leg(31, 36, 4, 48); leg(42, 36, 4, 49); leg(49, 34, 4, 47); p(21, 48, 6, 2, black); p(41, 48, 6, 2, black); p(48, 46, 6, 2, black); p(29, 29, 3, 3, accent); break;
    }
    case "fox": {
      shape([r(24, 16, 49), r(26, 14, 53), r(28, 13, 56), r(30, 13, 58), r(32, 14, 60), r(34, 16, 61), r(36, 19, 60), r(38, 22, 57)], base);
      shape([r(11, 42, 51), r(13, 40, 54), r(15, 40, 57), r(17, 42, 59), r(19, 45, 58), r(21, 48, 54)], shadow);
      shape([r(22, 18, 42), r(24, 16, 45), r(26, 15, 48), r(28, 15, 51), r(30, 16, 53), r(32, 18, 55), r(34, 21, 55), r(36, 24, 53)], base);
      p(43, 8, 6, 16, base); p(45, 11, 2, 9, accent); p(53, 10, 6, 16, base); p(55, 13, 2, 8, accent);
      p(47, 25, 9, 8, light); eye(50, 25, 1); nose(57, 32, 3, 2); p(48, 34, 6, 6, light); p(49, 38, 5, 1, white);
      leg(25, 35, 4, 49, shadow); leg(36, 35, 4, 49, shadow); leg(47, 35, 4, 49, shadow); p(24, 48, 7, 2, black); p(35, 48, 7, 2, black); p(46, 48, 7, 2, black); break;
    }
    case "frog": {
      shape([r(19, 17, 45), r(21, 14, 48), r(23, 12, 50), r(25, 12, 52), r(27, 13, 53), r(29, 15, 54), r(31, 18, 53), r(33, 22, 51), r(35, 26, 48)], base);
      shape([r(14, 11, 22), r(16, 9, 24), r(18, 8, 26), r(20, 8, 27), r(22, 10, 28)], base);
      shape([r(14, 40, 57), r(16, 38, 59), r(18, 38, 60), r(20, 40, 60), r(22, 43, 58), r(24, 46, 55)], secondary);
      shape([r(14, 44, 23), r(16, 43, 25), r(18, 44, 27), r(20, 46, 29)], secondary);
      eyes(15, 24, 12, 2); p(31, 24, 15, 3, light); p(29, 30, 18, 2, black); p(33, 32, 9, 2, accent); p(10, 37, 6, 2, teal); p(50, 37, 6, 2, teal);
      p(17, 45, 5, 2, teal); p(25, 47, 5, 2, teal); p(45, 45, 5, 2, teal); break;
    }
    case "hedgehog": {
      shape([r(13, 8, 13), r(15, 6, 16), r(17, 4, 19), r(19, 6, 21), r(21, 3, 24), r(23, 6, 27), r(25, 4, 30), r(27, 7, 34), r(29, 6, 38), r(31, 9, 42), r(33, 12, 45), r(35, 16, 47), r(37, 21, 48)], shadow);
      shape([r(25, 16, 39), r(27, 14, 42), r(29, 13, 45), r(31, 13, 48), r(33, 15, 51), r(35, 18, 53), r(37, 22, 54), r(39, 27, 52)], base);
      p(43, 25, 9, 8, light); eye(47, 25, 1); nose(53, 31, 3, 2); p(45, 33, 6, 2, cream); p(38, 17, 5, 4, base);
      leg(23, 36, 5, 47, shadow); leg(38, 37, 5, 47, shadow); p(22, 46, 8, 2, black); p(37, 46, 8, 2, black); break;
    }
    case "koala": {
      shape([r(10, 13, 24), r(12, 10, 27), r(14, 9, 29), r(16, 10, 31), r(18, 13, 32), r(20, 16, 32)], base);
      shape([r(11, 40, 54), r(13, 38, 57), r(15, 38, 59), r(17, 40, 60), r(19, 43, 58), r(21, 46, 55)], base);
      shape([r(19, 22, 46), r(21, 19, 49), r(23, 18, 52), r(25, 18, 54), r(27, 19, 56), r(29, 21, 57), r(31, 24, 56), r(33, 28, 53)], base);
      p(17, 12, 13, 11, light); p(45, 11, 13, 12, light); p(29, 25, 17, 14, light); eye(31, 25, 1); eye(45, 25, 1); p(37, 29, 7, 7, black); nose(39, 30, 4, 5); p(37, 37, 8, 2, shadow);
      leg(26, 34, 6, 49, shadow); leg(44, 34, 6, 49, shadow); p(25, 48, 9, 2, black); p(43, 48, 9, 2, black); p(22, 35, 6, 9, base); break;
    }
    case "octopus": {
      shape([r(13, 20, 42), r(15, 17, 46), r(17, 15, 49), r(19, 15, 52), r(21, 16, 54), r(23, 18, 56), r(25, 21, 57), r(27, 25, 57), r(29, 29, 55), r(31, 33, 52)], base);
      const arms = [[7, 34, 13], [13, 36, 19], [19, 37, 25], [25, 37, 31], [31, 37, 37], [37, 36, 43], [43, 34, 49], [49, 32, 56]];
      arms.forEach(([from, y, to]) => shape([r(y, from, to), r(y + 2, from + 1, to - 1), r(y + 4, from + 2, to - 2), r(y + 6, from + 3, to - 3)], base));
      eyes(29, 40, 22, 1); p(25, 19, 10, 3, light); p(38, 19, 8, 3, secondary); p(31, 29, 7, 2, black);
      arms.forEach(([from, y]) => { p(from + 3, y + 5, 1, 1, cream); p(from + 5, y + 7, 1, 1, cream); }); break;
    }
    case "otter": {
      shape([r(24, 12, 48), r(26, 10, 51), r(28, 9, 54), r(30, 9, 56), r(32, 10, 58), r(34, 12, 59), r(36, 15, 58), r(38, 18, 55), r(40, 22, 51)], base);
      shape([r(30, 3, 16), r(32, 2, 18), r(34, 2, 20), r(36, 4, 22), r(38, 7, 21)], shadow);
      shape([r(32, 43, 56), r(34, 41, 59), r(36, 41, 61), r(38, 43, 62), r(40, 46, 60)], base);
      p(44, 24, 11, 9, light); eye(48, 23, 1); nose(55, 30, 3, 2); p(46, 32, 9, 5, cream); p(49, 37, 6, 1, black);
      p(16, 31, 8, 2, light); p(20, 35, 9, 2, light); leg(21, 36, 6, 47, shadow); leg(38, 37, 6, 47, shadow); p(20, 46, 8, 2, black); p(37, 46, 8, 2, black); break;
    }
    case "panda": {
      shape([r(15, 15, 25), r(17, 13, 27), r(19, 12, 29), r(21, 12, 31), r(23, 13, 33)], black);
      shape([r(21, 20, 48), r(23, 18, 51), r(25, 17, 54), r(27, 17, 56), r(29, 18, 58), r(31, 20, 59), r(33, 23, 59), r(35, 27, 57), r(37, 31, 53)], base);
      shape([r(25, 36, 51), r(27, 34, 54), r(29, 34, 57), r(31, 36, 59), r(33, 39, 58), r(35, 42, 54)], base);
      p(18, 12, 8, 8, black); p(45, 11, 8, 8, black); p(31, 22, 7, 7, black); p(42, 21, 7, 7, black); p(35, 29, 12, 12, cream); p(50, 28, 7, 8, cream); eye(34, 24, 1); eye(44, 23, 1); nose(51, 31, 3, 2, black);
      leg(24, 36, 7, 50, black); leg(42, 36, 7, 50, black); p(23, 49, 9, 2, black); p(41, 49, 9, 2, black); p(19, 41, 5, 5, black); break;
    }
    case "penguin": {
      shape([r(15, 24, 40), r(17, 21, 43), r(19, 19, 46), r(21, 18, 49), r(23, 18, 51), r(25, 19, 53), r(27, 21, 54), r(29, 24, 55), r(31, 28, 55), r(33, 33, 53), r(35, 38, 50), r(37, 42, 46)], base);
      shape([r(20, 28, 43), r(22, 26, 45), r(24, 25, 47), r(26, 25, 49), r(28, 27, 50), r(30, 30, 49), r(32, 34, 47), r(34, 38, 44)], white);
      shape([r(26, 12, 37), r(28, 11, 39), r(30, 11, 41), r(32, 13, 43), r(34, 16, 44)], base);
      p(14, 25, 9, 15, secondary); p(48, 26, 9, 15, secondary); eyes(31, 39, 19, 1); p(35, 24, 7, 3, accent); p(27, 43, 9, 4, accent); p(41, 43, 9, 4, accent); break;
    }
    case "snail": {
      shape([r(10, 11, 34), r(12, 8, 38), r(14, 6, 41), r(16, 5, 44), r(18, 5, 46), r(20, 6, 48), r(22, 8, 49), r(24, 11, 49), r(26, 15, 47), r(28, 19, 44), r(30, 23, 40), r(32, 27, 36)], base);
      p(16, 19, 18, 2, accent); p(23, 15, 2, 15, accent); p(24, 28, 13, 2, accent); p(30, 23, 8, 2, accent); p(29, 19, 6, 2, secondary);
      shape([r(33, 29, 52), r(35, 27, 56), r(37, 26, 59), r(39, 27, 62), r(41, 30, 63), r(43, 34, 61), r(45, 38, 58)], secondary);
      p(50, 20, 2, 15, base); p(58, 19, 2, 15, base); eye(50, 18, 1); eye(58, 17, 1); p(48, 28, 3, 4, base); p(58, 28, 3, 3, base); p(45, 38, 10, 2, light); break;
    }
    case "turtle": {
      shape([r(13, 11, 37), r(15, 8, 41), r(17, 6, 44), r(19, 5, 47), r(21, 5, 50), r(23, 6, 52), r(25, 8, 54), r(27, 11, 55), r(29, 15, 55), r(31, 20, 53), r(33, 25, 50), r(35, 30, 45), r(37, 34, 40)], shadow);
      p(19, 13, 8, 7, accent); p(30, 12, 8, 8, accent); p(40, 17, 8, 8, accent); p(25, 23, 9, 8, accent); p(20, 31, 9, 5, accent); p(32, 30, 9, 5, accent); p(27, 17, 2, 18, olive); p(14, 27, 35, 2, olive);
      shape([r(29, 43, 53), r(31, 42, 56), r(33, 42, 59), r(35, 44, 61), r(37, 47, 59)], base);
      p(7, 35, 7, 4, teal); p(14, 39, 8, 7, teal); p(34, 40, 8, 7, teal); p(8, 31, 5, 3, shadow); p(50, 32, 9, 7, light); eye(53, 32, 1); nose(58, 36, 2, 2); p(16, 45, 7, 2, teal); p(36, 45, 7, 2, teal); break;
    }
    case "unicorn": {
      shape([r(21, 15, 42), r(23, 13, 46), r(25, 12, 49), r(27, 12, 52), r(29, 13, 54), r(31, 15, 56), r(33, 18, 57), r(35, 22, 56)], base);
      shape([r(27, 37, 53), r(29, 35, 55), r(31, 35, 57), r(33, 37, 59), r(35, 40, 58), r(37, 43, 54)], base);
      shape([r(11, 22, 44), r(13, 20, 47), r(15, 19, 50), r(17, 19, 53), r(19, 20, 55), r(21, 22, 56), r(23, 25, 54)], secondary);
      shape([r(16, 41, 50), r(18, 39, 53), r(20, 38, 56), r(22, 39, 58), r(24, 42, 59), r(26, 46, 56)], base);
      leg(22, 34, 4, 51); leg(30, 34, 4, 51); leg(43, 34, 4, 51); leg(50, 32, 4, 49); hoof(21, 50); hoof(29, 50); hoof(42, 50); hoof(49, 48);
      p(48, 15, 8, 7, light); eye(51, 16, 1); nose(57, 22, 4, 2); p(49, 24, 5, 3, accent); p(52, 6, 2, 11, accent); p(53, 6, 1, 2, white); break;
    }
    case "whale": {
      shape([r(22, 13, 51), r(24, 10, 55), r(26, 8, 58), r(28, 7, 60), r(30, 7, 62), r(32, 8, 63), r(34, 10, 63), r(36, 13, 62), r(38, 17, 60), r(40, 22, 57), r(42, 28, 53)], base);
      shape([r(29, 2, 12), r(31, 1, 14), r(33, 1, 16), r(35, 3, 18), r(37, 7, 18)], base);
      p(26, 34, 22, 7, light); p(35, 40, 14, 3, secondary); p(47, 29, 10, 7, light); eye(53, 25, 1); p(58, 28, 4, 2, black); p(22, 16, 3, 6, secondary); p(27, 13, 4, 8, secondary); p(21, 14, 10, 2, aqua); p(36, 35, 5, 7, teal); break;
    }
    default: {
      shape([r(20, 15, 46), r(22, 13, 49), r(24, 12, 51), r(26, 12, 53), r(28, 14, 53), r(30, 18, 50)], base);
      eye(47, 24, 1); nose(54, 30); break;
    }
  }

  // Close the few intentional negative spaces that become detached at the
  // 64px logical scale. These are structural joins, not extra decorations.
  if (type === "bunny") join([r(21, 18, 36), r(23, 17, 38)]);
  if (type === "fox") join([r(22, 42, 53), r(24, 40, 51)]);
  if (type === "crab") join([r(22, 12, 20), r(24, 11, 20), r(26, 12, 20)], shadow);
  if (type === "octopus") join([r(31, 20, 55), r(33, 14, 58), r(35, 8, 59)]);
  if (type === "penguin") join([r(28, 20, 27), r(30, 20, 29), r(32, 21, 30)], base);
  if (type === "snail") join([r(31, 47, 59), r(33, 47, 61)], base);
  if (type === "turtle") join([r(34, 15, 45), r(36, 13, 47), r(38, 14, 49)], shadow);

  silhouette.forEach((key) => {
    const [x, y] = key.split(",").map(Number);
    [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach(([nx, ny]) => {
      if (!silhouette.has(`${nx},${ny}`)) p(nx, ny, 1, 1, "outline");
    });
  });

  if (powered) {
    const spark = {
      bunny: [43, 24], cat: [46, 23], frog: [27, 23], fox: [49, 24], bear: [42, 24],
      chick: [31, 28], turtle: [29, 26], panda: [43, 30], otter: [40, 28], penguin: [34, 31],
      hedgehog: [39, 30], axolotl: [35, 28], snail: [28, 31], octopus: [34, 24], dragon: [38, 29],
      koala: [40, 28], bee: [32, 29], crab: [32, 29], whale: [44, 27], unicorn: [42, 28],
    }[type];
    p(spark[0], spark[1], 2, 2, "yellow"); p(spark[0] + 1, spark[1] - 1, 1, 1, "white");
  }
}

function drawEggs() {
  const eggs = canvas(384, 96);
  for (let frame = 0; frame < 4; frame += 1) {
    const px = (x, y, w, h, color) => eggs.rect(frame * 96 + x * 3, y * 3, w * 3, h * 3, palette[color]);
    px(9, 4, 14, 1, "outline"); px(7, 5, 18, 20, "outline"); px(9, 6, 14, 18, "cream"); px(11, 8, 8, 3, "white");
    px(10, 23, 14, 3, "creamShadow");
    if (frame > 0) px(10, 13, 3, 2, "pink");
    if (frame > 1) { px(14, 10, 2, 5, "outline"); px(16, 14, 3, 2, "outline"); px(18, 17, 2, 5, "outline"); }
    if (frame > 2) { px(8, 19, 3, 2, "outline"); px(21, 9, 3, 2, "outline"); px(19, 21, 3, 2, "outline"); }
  }
  return eggs;
}

function drawGoals() {
  const goals = canvas(192, 48);
  const icon = (cell, kind) => {
    const px = (x, y, w, h, color) => goals.rect(cell * 48 + x * 3, y * 3, w * 3, h * 3, palette[color]);
    if (kind === "skateboard") {
      px(3, 8, 10, 2, "outline"); px(4, 10, 8, 3, "blue"); px(5, 9, 6, 1, "white"); px(5, 13, 2, 2, "outline"); px(10, 13, 2, 2, "outline");
    } else if (kind === "headphones") {
      px(5, 3, 6, 1, "outline"); px(4, 4, 1, 8, "purple"); px(11, 4, 1, 8, "purple"); px(3, 8, 3, 5, "blue"); px(10, 8, 3, 5, "blue");
    } else if (kind === "gift") {
      px(4, 8, 8, 7, "yellow"); px(3, 7, 10, 2, "outline"); px(7, 7, 2, 8, "pink"); px(5, 4, 3, 3, "purple"); px(9, 4, 3, 3, "purple");
    } else {
      px(7, 2, 2, 2, "outline"); px(5, 5, 6, 7, "yellow"); px(3, 7, 10, 3, "outline"); px(7, 5, 2, 4, "white");
    }
  };
  ["skateboard", "headphones", "gift", "custom"].forEach(icon);
  return goals;
}

fs.mkdirSync("assets/pets/polished", { recursive: true });
const allowedPetFiles = new Set(petTypes.map((type) => `${type}.png`));
for (const file of fs.readdirSync("assets/pets/polished")) {
  if (file.endsWith(".png") && !allowedPetFiles.has(file)) fs.unlinkSync(`assets/pets/polished/${file}`);
}
const combined = canvas(petTypes.length * PET_FRAME, SHEET_HEIGHT);
petTypes.forEach((type, cell) => {
  const sheet = canvas(PET_FRAME, SHEET_HEIGHT);
  for (let age = 0; age < 3; age += 1) {
    for (let powered = 0; powered < 2; powered += 1) {
      const exact = getKenneySprite(type);
      if (exact) {
        if (powered === 0) {
          drawExactKenney(combined, cell, age, type);
          drawExactKenney(sheet, 0, age, type);
        }
      } else {
        drawPet(combined, cell, age, powered === 1, type);
        drawPet(sheet, 0, age, powered === 1, type);
      }
    }
  }
  fs.writeFileSync(`assets/pets/polished/${type}.png`, makePng(PET_FRAME, SHEET_HEIGHT, sheet.pixels));
});

fs.writeFileSync("assets/pocket-pals-pets.png", makePng(petTypes.length * PET_FRAME, SHEET_HEIGHT, combined.pixels));
fs.writeFileSync("assets/pocket-pals-eggs.png", makePng(384, 96, drawEggs().pixels));
fs.writeFileSync("assets/pocket-pals-goals.png", makePng(192, 48, drawGoals().pixels));
