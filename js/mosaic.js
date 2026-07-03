/**
 * Konwersja zdjęcia na efekt mozaiki inspirowany sztuką publiczną
 * byłego bloku wschodniego.
 */
const MosaicEngine = (() => {
  const PALETTES = {
    natural: [
      [196, 92, 62], [42, 90, 122], [212, 168, 67], [90, 138, 90],
      [180, 120, 80], [60, 100, 130], [220, 190, 140], [140, 80, 60],
      [100, 140, 100], [240, 220, 180], [80, 60, 50], [160, 180, 200],
    ],
    socrealist: [
      [184, 50, 50], [26, 74, 122], [232, 192, 64], [240, 240, 240],
      [140, 30, 30], [10, 50, 90], [200, 160, 40], [180, 180, 180],
      [220, 80, 60], [50, 100, 150], [255, 220, 100], [100, 100, 100],
    ],
    terracotta: [
      [160, 82, 45], [205, 133, 63], [139, 69, 19], [222, 184, 135],
      [120, 60, 30], [180, 100, 50], [100, 50, 25], [240, 200, 160],
      [140, 70, 40], [190, 120, 70], [80, 40, 20], [250, 220, 190],
    ],
    monochrome: [
      [26, 26, 26], [60, 60, 60], [100, 100, 100], [140, 140, 140],
      [180, 180, 180], [220, 220, 220], [40, 40, 40], [80, 80, 80],
    ],
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mapRange(value, inMin, inMax, outMin, outMax) {
    const t = (value - inMin) / (inMax - inMin);
    return lerp(outMin, outMax, clamp(t, 0, 1));
  }

  function colorDistance(c1, c2) {
    const dr = c1[0] - c2[0];
    const dg = c1[1] - c2[1];
    const db = c1[2] - c2[2];
    return dr * dr + dg * dg + db * db;
  }

  function nearestPaletteColor(r, g, b, palette) {
    let best = palette[0];
    let bestDist = Infinity;
    for (const color of palette) {
      const dist = colorDistance([r, g, b], color);
      if (dist < bestDist) {
        bestDist = dist;
        best = color;
      }
    }
    return best;
  }

  function buildExtendedPalette(basePalette, colorCount) {
    if (colorCount >= basePalette.length) {
      return expandPalette(basePalette, colorCount);
    }
    return basePalette.slice(0, colorCount);
  }

  function expandPalette(base, targetCount) {
    const result = [...base];
    while (result.length < targetCount) {
      const a = base[Math.floor(Math.random() * base.length)];
      const b = base[Math.floor(Math.random() * base.length)];
      result.push([
        Math.round((a[0] + b[0]) / 2),
        Math.round((a[1] + b[1]) / 2),
        Math.round((a[2] + b[2]) / 2),
      ]);
    }
    return result;
  }

  function adjustPixel(r, g, b, contrast, saturation) {
    let nr = ((r / 255 - 0.5) * contrast + 0.5) * 255;
    let ng = ((g / 255 - 0.5) * contrast + 0.5) * 255;
    let nb = ((b / 255 - 0.5) * contrast + 0.5) * 255;

    const gray = 0.299 * nr + 0.587 * ng + 0.114 * nb;
    nr = gray + (nr - gray) * saturation;
    ng = gray + (ng - gray) * saturation;
    nb = gray + (nb - gray) * saturation;

    return [
      clamp(Math.round(nr), 0, 255),
      clamp(Math.round(ng), 0, 255),
      clamp(Math.round(nb), 0, 255),
    ];
  }

  function getTileAverage(imageData, x, y, tileW, tileH, width, height) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    const endX = Math.min(x + tileW, width);
    const endY = Math.min(y + tileH, height);

    for (let py = y; py < endY; py++) {
      for (let px = x; px < endX; px++) {
        const idx = (py * width + px) * 4;
        rSum += imageData.data[idx];
        gSum += imageData.data[idx + 1];
        bSum += imageData.data[idx + 2];
        count++;
      }
    }

    return [
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count),
    ];
  }

  /**
   * @param {HTMLCanvasElement} sourceCanvas
   * @param {object} options
   * @param {number} options.artisticLevel 0–100
   * @param {string} options.paletteName
   * @returns {HTMLCanvasElement}
   */
  function render(sourceCanvas, options = {}) {
    const { artisticLevel = 50, paletteName = 'natural' } = options;
    const level = clamp(artisticLevel, 0, 100) / 100;

    const tileSize = Math.round(mapRange(level, 0, 1, 6, 36));
    const colorCount = Math.round(mapRange(level, 0, 1, 48, 6));
    const contrast = mapRange(level, 0, 1, 1.0, 1.75);
    const saturation = mapRange(level, 0, 1, 1.0, 1.5);
    const groutWidth = level > 0.15 ? Math.max(1, Math.round(mapRange(level, 0.15, 1, 1, 3))) : 0;
    const groutColor = [35, 32, 28];
    const shapeSimplify = level > 0.6;

    const srcCtx = sourceCanvas.getContext('2d');
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;
    const srcData = srcCtx.getImageData(0, 0, width, height);

    const basePalette = PALETTES[paletteName] || PALETTES.natural;
    const palette = buildExtendedPalette(basePalette, colorCount);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    const outData = outCtx.createImageData(width, height);

    const effectiveTile = tileSize + groutWidth;

    for (let ty = 0; ty < height; ty += effectiveTile) {
      for (let tx = 0; tx < width; tx += effectiveTile) {
        const drawW = Math.min(tileSize, width - tx);
        const drawH = Math.min(tileSize, height - ty);

        let [r, g, b] = getTileAverage(srcData, tx, ty, drawW, drawH, width, height);
        [r, g, b] = adjustPixel(r, g, b, contrast, saturation);
        [r, g, b] = nearestPaletteColor(r, g, b, palette);

        if (shapeSimplify && drawW > 4 && drawH > 4) {
          const centerR = srcData.data[((ty + Math.floor(drawH / 2)) * width + tx + Math.floor(drawW / 2)) * 4];
          const centerG = srcData.data[((ty + Math.floor(drawH / 2)) * width + tx + Math.floor(drawW / 2)) * 4 + 1];
          const centerB = srcData.data[((ty + Math.floor(drawH / 2)) * width + tx + Math.floor(drawW / 2)) * 4 + 2];
          const [cr, cg, cb] = adjustPixel(centerR, centerG, centerB, contrast, saturation);
          const centerColor = nearestPaletteColor(cr, cg, cb, palette);
          r = Math.round((r + centerColor[0]) / 2);
          g = Math.round((g + centerColor[1]) / 2);
          b = Math.round((b + centerColor[2]) / 2);
        }

        for (let py = ty; py < ty + drawH; py++) {
          for (let px = tx; px < tx + drawW; px++) {
            const idx = (py * width + px) * 4;
            outData.data[idx] = r;
            outData.data[idx + 1] = g;
            outData.data[idx + 2] = b;
            outData.data[idx + 3] = 255;
          }
        }

        if (groutWidth > 0) {
          for (let gy = ty + drawH; gy < Math.min(ty + effectiveTile, height); gy++) {
            for (let gx = tx; gx < Math.min(tx + effectiveTile, width); gx++) {
              const idx = (gy * width + gx) * 4;
              outData.data[idx] = groutColor[0];
              outData.data[idx + 1] = groutColor[1];
              outData.data[idx + 2] = groutColor[2];
              outData.data[idx + 3] = 255;
            }
          }
          for (let gx = tx + drawW; gx < Math.min(tx + effectiveTile, width); gx++) {
            for (let gy = ty; gy < Math.min(ty + effectiveTile, height); gy++) {
              const idx = (gy * width + gx) * 4;
              outData.data[idx] = groutColor[0];
              outData.data[idx + 1] = groutColor[1];
              outData.data[idx + 2] = groutColor[2];
              outData.data[idx + 3] = 255;
            }
          }
        }
      }
    }

    outCtx.putImageData(outData, 0, 0);
    return outCanvas;
  }

  function getArtisticLabel(level) {
    if (level < 20) return 'Wierna reprodukcja';
    if (level < 40) return 'Delikatna stylizacja';
    if (level < 60) return 'Umiarkowany';
    if (level < 80) return 'Wyrazista abstrakcja';
    return 'Monumentalna mozaika';
  }

  return { render, getArtisticLabel, PALETTES };
})();
