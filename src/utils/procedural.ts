/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FlooringMaterial, TileParams } from '../types';

/**
 * Simple seeded pseudo-random generator to ensure consistent organic textures
 * for individual tiles based on their grid positions.
 */
function seededRandom(seed: number) {
  let s = Math.sin(seed) * 10000;
  return s - Math.floor(s);
}

/**
 * Manually adjusts saturation and contrast of an ImageData object to bypass the buggy canvas.filter in iOS Safari.
 * This guarantees the adjustments are baked into the exported image data URL, which is used for the GLTF/USDZ file.
 */
export function applyPixelFilters(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  saturation: number,
  contrast: number
) {
  if (saturation === 1 && contrast === 1) return;

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const len = data.length;

    // Pre-calculate contrast factor
    // formula: new_val = (val - 128) * factor + 128
    const factor = contrast;

    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // 1. Apply Contrast
      if (contrast !== 1) {
        r = (r - 128) * factor + 128;
        g = (g - 128) * factor + 128;
        b = (b - 128) * factor + 128;
      }

      // 2. Apply Saturation
      if (saturation !== 1) {
        // Use relative luminance weights for Rec. 709 (0.2126 R, 0.7152 G, 0.0722 B)
        const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = gray + (r - gray) * saturation;
        g = gray + (g - gray) * saturation;
        b = gray + (b - gray) * saturation;
      }

      // Clamp values to [0, 255]
      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Silently ignore pixel filter errors
  }
}

/**
 * Renders a highly realistic, procedurally-generated tiled floor texture onto a Canvas.
 * Supports custom materials, colors, tile sizes, grout dimensions, and tile patterns.
 * Seeded PRNG ensures each tile has a unique organic pattern (wood grain, marble veins).
 */
export function renderFlooring(
  canvas: HTMLCanvasElement,
  material: FlooringMaterial,
  params: TileParams,
  loadedCustomImage?: HTMLImageElement | null
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;

  // Clear canvas
  ctx.clearRect(0, 0, width, height);

  // Define color saturation and contrast filter values (will be manually applied to pixels at the end)
  const sat = params.saturation !== undefined ? params.saturation : 1.55;
  const con = params.contrast !== undefined ? params.contrast : 1.08;
  
  // Reset filter to none to avoid double-processing if the browser supports canvas.filter
  ctx.filter = 'none';

  // We map pixels to centimeters: 1 px = 0.5 cm
  // Therefore, 1024px = 512cm
  const PX_TO_CM = 0.5;
  const tileW_px = params.width / PX_TO_CM;
  const tileH_px = params.height / PX_TO_CM;
  const hasGrout = params.hasGrout !== false;
  const grout_px = hasGrout ? (params.groutWidth / 10 / PX_TO_CM) : 0; // mm to cm then to px

  // Draw Grout Base Color (or seamless base matching material when hasGrout is false)
  if (hasGrout && grout_px > 0) {
    ctx.fillStyle = params.groutColor || '#222222';
  } else {
    // When seamless, use material baseColor to prevent any dark anti-aliasing edges
    ctx.fillStyle = material.baseColor || '#dedede';
  }
  ctx.fillRect(0, 0, width, height);

  // We rotate the entire coordinate system around the center to support flooring rotation
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((params.rotation * Math.PI) / 180);
  ctx.translate(-width / 2, -height / 2);

  // Calculate rendering bounding box to ensure full coverage even when rotated (diagonal cover)
  // We expand the grid size generously by 6x tile size to fill all corners when rotated
  const diag = Math.sqrt(width * width + height * height);
  const startX = (width - diag) / 2 - tileW_px * 6;
  const startY = (height - diag) / 2 - tileH_px * 6;
  const endX = (width + diag) / 2 + tileW_px * 6;
  const endY = (height + diag) / 2 + tileH_px * 6;

  if (params.pattern === 'single') {
    // Draw exactly one single centered piece
    ctx.restore(); // Restore initial rotation translate state for standard painting alignment
    ctx.save();
    
    // Rotate standard if needed, or keep it centred
    ctx.translate(width / 2, height / 2);
    ctx.rotate((params.rotation * Math.PI) / 180);
    ctx.translate(-width / 2, -height / 2);

    if (loadedCustomImage) {
      // Draw image to fill canvas with crisp high-quality rendering
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(loadedCustomImage, 0, 0, width, height);
    } else {
      // Procedural fallback
      ctx.fillStyle = material.baseColor;
      ctx.fillRect(0, 0, width, height);
      
      let randVal = seededRandom(12345);
      const nextRand = () => {
        randVal = seededRandom(randVal * 1000);
        return randVal;
      };
      
      if (material.type === 'marble') {
        renderMarbleTexture(ctx, 0, 0, width, height, material.accentColor, nextRand);
      } else if (material.type === 'wood') {
        renderWoodTexture(ctx, 0, 0, width, height, material.baseColor, material.accentColor, nextRand);
      } else if (material.type === 'stone') {
        renderStoneTexture(ctx, 0, 0, width, height, material.accentColor, nextRand);
      } else {
        // Draw standard classical ornamental carpet pattern procedurally!
        drawProceduralCarpet(ctx, width, height, material.baseColor, material.accentColor);
      }
    }

    // Framing border has been removed as requested: files in non-repeatable floor/wall coverings are rendered clean without any frame.
  } else if (params.pattern === 'herringbone') {
    // Exact mathematical Herringbone tiling in 45-degree rotated lattice:
    // Planks form an exact continuous partition of the 2D plane with zero gaps.
    let L = Math.max(tileW_px, tileH_px);
    let W = Math.min(tileW_px, tileH_px);
    if (W >= L * 0.7) {
      W = Math.max(4, Math.round(L / 4));
    }
    if (W < 2) W = 2;
    if (L < 4) L = 4;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(Math.PI / 4);
    ctx.translate(-width / 2, -height / 2);

    const stepU = L + W;
    const stepV = W;

    const minU = -diag * 1.5;
    const maxU = width + diag * 1.5;
    const minV = -diag * 1.5;
    const maxV = height + diag * 1.5;

    const startJ = Math.floor(minV / stepV) - 3;
    const endJ = Math.ceil(maxV / stepV) + 3;

    const startI = Math.floor(minU / stepU) - 3;
    const endI = Math.ceil(maxU / stepU) + 3;

    for (let j = startJ; j <= endJ; j++) {
      const vH = j * W;
      const vV = j * W - L + W;

      for (let i = startI; i <= endI; i++) {
        const uBase = i * (L + W) + j * W;

        // 1. Horizontal Plank H(i, j)
        const uH = uBase;
        const seedH = Math.abs((i * 371 + j * 73) | 0) || 1;
        drawSingleTile(
          ctx,
          uH + grout_px / 2,
          vH + grout_px / 2,
          L - grout_px,
          W - grout_px,
          material,
          seedH,
          params.glossiness,
          loadedCustomImage,
          params.isRandomRotation,
          params.disableBevel
        );

        // 2. Vertical Plank V(i, j)
        const uV = uBase + L;
        const seedV = Math.abs((i * 371 + j * 73 + 199) | 0) || 2;
        drawSingleTile(
          ctx,
          uV + grout_px / 2,
          vV + grout_px / 2,
          W - grout_px,
          L - grout_px,
          material,
          seedV,
          params.glossiness,
          loadedCustomImage,
          params.isRandomRotation,
          params.disableBevel
        );
      }
    }

    ctx.restore();
  } else if (params.pattern === 'basketweave') {
    // Basketweave pattern (حصیری)
    const blockSize = Math.max(tileW_px, tileH_px) * 2;
    let rowIdx = 0;
    for (let y = startY - blockSize; y < endY + blockSize; y += blockSize) {
      let colIdx = 0;
      for (let x = startX - blockSize; x < endX + blockSize; x += blockSize) {
        const isRotatedBlock = (rowIdx + colIdx) % 2 === 1;
        const blockSeed = (rowIdx * 113 + colIdx * 37) || 1;

        if (isRotatedBlock) {
          // Block with 2 vertical tiles
          const subW = blockSize / 2;
          drawSingleTile(ctx, x + grout_px / 2, y + grout_px / 2, subW - grout_px, blockSize - grout_px, material, blockSeed, params.glossiness, loadedCustomImage, params.isRandomRotation, params.disableBevel);
          drawSingleTile(ctx, x + subW + grout_px / 2, y + grout_px / 2, subW - grout_px, blockSize - grout_px, material, blockSeed + 10, params.glossiness, loadedCustomImage, params.isRandomRotation, params.disableBevel);
        } else {
          // Block with 2 horizontal tiles
          const subH = blockSize / 2;
          drawSingleTile(ctx, x + grout_px / 2, y + grout_px / 2, blockSize - grout_px, subH - grout_px, material, blockSeed + 20, params.glossiness, loadedCustomImage, params.isRandomRotation, params.disableBevel);
          drawSingleTile(ctx, x + grout_px / 2, y + subH + grout_px / 2, blockSize - grout_px, subH - grout_px, material, blockSeed + 30, params.glossiness, loadedCustomImage, params.isRandomRotation, params.disableBevel);
        }
        colIdx++;
      }
      rowIdx++;
    }
  } else if (params.pattern === 'random') {
    // Random / Shuffled tile layout (چیدمان درهم‌ریخته)
    let rowIndex = 0;
    for (let y = startY - tileH_px * 2; y < endY + tileH_px * 2; y += tileH_px) {
      const shift = seededRandom(rowIndex * 47 + 13) * tileW_px;
      let colIndex = 0;
      for (let x = startX - tileW_px * 3; x < endX + tileW_px * 3; x += tileW_px) {
        const tileSeed = (rowIndex * 131 + colIndex * 67) || 1;
        drawSingleTile(
          ctx,
          x + shift + grout_px / 2,
          y + grout_px / 2,
          tileW_px - grout_px,
          tileH_px - grout_px,
          material,
          tileSeed,
          params.glossiness,
          loadedCustomImage,
          true, // Force random 90-degree tile rotation in random pattern mode
          params.disableBevel
        );
        colIndex++;
      }
      rowIndex++;
    }
  } else if (params.pattern === 'staggered') {
    // Staggered offset tile pattern (e.g. brick bond)
    let rowIndex = 0;
    for (let y = startY - tileH_px * 2; y < endY + tileH_px * 2; y += tileH_px) {
      // Offset alternate rows by 50% of tile width
      const xOffset = (rowIndex % 2 === 0) ? 0 : tileW_px / 2;

      let colIndex = 0;
      for (let x = startX - tileW_px * 3; x < endX + tileW_px * 3; x += tileW_px) {
        const tileSeed = (rowIndex * 97 + colIndex * 43) || 1;

        // Draw tile body
        drawSingleTile(
          ctx,
          x + xOffset + grout_px / 2,
          y + grout_px / 2,
          tileW_px - grout_px,
          tileH_px - grout_px,
          material,
          tileSeed,
          params.glossiness,
          loadedCustomImage,
          params.isRandomRotation,
          params.disableBevel
        );

        colIndex++;
      }
      rowIndex++;
    }
  } else {
    // Standard aligned Grid pattern
    let rowIndex = 0;
    for (let y = startY - tileH_px * 2; y < endY + tileH_px * 2; y += tileH_px) {
      let colIndex = 0;
      for (let x = startX - tileW_px * 2; x < endX + tileW_px * 2; x += tileW_px) {
        const tileSeed = (rowIndex * 109 + colIndex * 23) || 1;

        // Draw tile body
        drawSingleTile(
          ctx,
          x + grout_px / 2,
          y + grout_px / 2,
          tileW_px - grout_px,
          tileH_px - grout_px,
          material,
          tileSeed,
          params.glossiness,
          loadedCustomImage,
          params.isRandomRotation,
          params.disableBevel
        );

        colIndex++;
      }
      rowIndex++;
    }
  }

  ctx.restore();

  // Add global lighting reflection overlay if glossiness > 0 and not disableBevel
  if (params.glossiness > 0.1 && !params.disableBevel) {
    addGlossHighlight(ctx, width, height, params.glossiness);
  }

  // Apply manual pixel filtration for saturation and contrast to bake directly into raw pixels
  // This bypasses iOS Safari's buggy toDataURL canvas filter export issues
  applyPixelFilters(ctx, width, height, sat, con);
}

/**
 * Draws a single tile of any material category with unique seed and optional random 90-degree rotation
 */
function drawSingleTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  material: FlooringMaterial,
  seed: number,
  glossiness: number,
  loadedCustomImage?: HTMLImageElement | null,
  isRandomRotation?: boolean,
  disableBevel?: boolean
) {
  if (w <= 0 || h <= 0) return;
  ctx.save();

  // Establish clipping region for this tile to ensure textures and procedural strokes stay contained
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const cx = x + w / 2;
  const cy = y + h / 2;

  // Determine rotation
  let rotAngle = 0;
  if (isRandomRotation) {
    const rotCoeff = Math.floor(seededRandom(seed * 777 + 99) * 4); // 0, 1, 2, or 3
    rotAngle = (rotCoeff * 90 * Math.PI) / 180;
  }

  // If the tile is vertical (h > w) and the custom image is wider than tall, align texture grain with length
  let autoRotateVertical = false;
  if (h > w && !isRandomRotation && loadedCustomImage) {
    if (loadedCustomImage.naturalWidth >= loadedCustomImage.naturalHeight) {
      autoRotateVertical = true;
    }
  }

  const effectiveAngle = rotAngle + (autoRotateVertical ? Math.PI / 2 : 0);
  if (effectiveAngle !== 0) {
    ctx.translate(cx, cy);
    ctx.rotate(effectiveAngle);
    ctx.translate(-cx, -cy);
  }

  // Calculate drawing rect around center so 90/270 degree rotations cover 100% of the clipped area
  const angleSteps = Math.round(effectiveAngle / (Math.PI / 2)) % 4;
  const isSwapped = (Math.abs(angleSteps) % 2 === 1);
  const drawX = isSwapped ? cx - h / 2 : x;
  const drawY = isSwapped ? cy - w / 2 : y;
  const drawW = isSwapped ? h : w;
  const drawH = isSwapped ? w : h;

  // 1. Render Base Background
  if (loadedCustomImage) {
    ctx.drawImage(loadedCustomImage, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = material.baseColor;
    ctx.fillRect(drawX, drawY, drawW, drawH);

    // Create PRNG for this tile
    let randVal = seededRandom(seed);
    const nextRand = () => {
      randVal = seededRandom(randVal * 1000);
      return randVal;
    };

    // 2. Apply Material Specific Texturing
    if (material.type === 'marble') {
      renderMarbleTexture(ctx, drawX, drawY, drawW, drawH, material.accentColor, nextRand);
    } else if (material.type === 'wood') {
      renderWoodTexture(ctx, drawX, drawY, drawW, drawH, material.baseColor, material.accentColor, nextRand);
    } else if (material.type === 'stone') {
      renderStoneTexture(ctx, drawX, drawY, drawW, drawH, material.accentColor, nextRand);
    } else if (material.type === 'concrete') {
      renderConcreteTexture(ctx, drawX, drawY, drawW, drawH, nextRand);
    } else if (material.type === 'clay') {
      renderClayTexture(ctx, drawX, drawY, drawW, drawH, material.accentColor, nextRand);
    } else if (material.type === 'granite') {
      renderGraniteTexture(ctx, drawX, drawY, drawW, drawH, material.accentColor, nextRand);
    }
  }

  // 3. Add 3D Beveled edge effect unless disableBevel is true
  if (!disableBevel) {
    addBevelBorder(ctx, x, y, w, h, glossiness);
  }

  ctx.restore();
}

/**
 * Generates organic-looking flowing marble veins
 */
function renderMarbleTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  rand: () => number
) {
  // We draw 3-5 smooth veining lines
  const numVeins = Math.floor(rand() * 4) + 3;

  for (let i = 0; i < numVeins; i++) {
    const opacity = rand() * 0.4 + 0.1;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = rand() * 2.5 + 0.5;
    ctx.globalAlpha = opacity;

    // Start at a random edge
    let cx = x + rand() * w;
    let cy = y;
    ctx.beginPath();
    ctx.moveTo(cx, cy);

    // Dynamic wave progression
    const steps = 12;
    const stepH = h / steps;
    for (let s = 1; s <= steps; s++) {
      cy = y + s * stepH;
      // Drift horizontally with some sine-like organic perturbation
      cx += (rand() - 0.5) * (w * 0.25) + Math.sin(s * 0.8) * 10;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    // Draw some fine hairline offshoot veins
    if (rand() > 0.4) {
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = opacity * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy - h * 0.3);
      ctx.lineTo(cx + (rand() - 0.5) * 60, cy + 20);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1.0; // Reset
}

/**
 * Generates realistic wood plank linear grain and fine fiber details
 */
function renderWoodTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseColor: string,
  accentColor: string,
  rand: () => number
) {
  // Wood grain lines running along the longer axis
  const isHorizontal = w > h;
  const numGrains = isHorizontal ? Math.floor(h * 0.6) : Math.floor(w * 0.6);

  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.15;

  // Render a base noise texture for porous wood look
  for (let i = 0; i < 40; i++) {
    const nx = x + rand() * w;
    const ny = y + rand() * h;
    const nw = isHorizontal ? rand() * 80 + 20 : rand() * 2 + 1;
    const nh = isHorizontal ? rand() * 2 + 1 : rand() * 80 + 20;
    ctx.fillStyle = accentColor;
    ctx.fillRect(nx, ny, nw, nh);
  }

  // Draw smooth organic grain curves
  const curves = 6;
  for (let c = 0; c < curves; c++) {
    ctx.beginPath();
    ctx.lineWidth = rand() * 2.5 + 0.5;
    ctx.globalAlpha = rand() * 0.18 + 0.05;

    if (isHorizontal) {
      let cy = y + (c / curves) * h + (rand() - 0.5) * 15;
      ctx.moveTo(x, cy);
      // Bezier curve to simulate wood grain knots
      ctx.bezierCurveTo(
        x + w * 0.3, cy + (rand() - 0.5) * 15,
        x + w * 0.7, cy + (rand() - 0.5) * 35,
        x + w, cy + (rand() - 0.5) * 10
      );
    } else {
      let cx = x + (c / curves) * w + (rand() - 0.5) * 15;
      ctx.moveTo(cx, y);
      ctx.bezierCurveTo(
        cx + (rand() - 0.5) * 15, y + h * 0.3,
        cx + (rand() - 0.5) * 35, y + h * 0.7,
        cx + (rand() - 0.5) * 10, y + h
      );
    }
    ctx.stroke();
  }

  // Draw wood knot in some planks
  if (rand() > 0.7) {
    ctx.beginPath();
    ctx.globalAlpha = 0.25;
    const knotX = x + w * (0.3 + rand() * 0.4);
    const knotY = y + h * (0.3 + rand() * 0.4);
    const rx = isHorizontal ? rand() * 15 + 10 : rand() * 6 + 3;
    const ry = isHorizontal ? rand() * 6 + 3 : rand() * 15 + 10;
    ctx.ellipse(knotX, knotY, rx, ry, isHorizontal ? 0 : Math.PI / 2, 0, 2 * Math.PI);
    ctx.stroke();
  }

  ctx.globalAlpha = 1.0;
}

/**
 * Generates Travertine layered chocolate/beige stone texture
 */
function renderStoneTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  rand: () => number
) {
  // Travertine has horizontal stratified layers and micro-pores
  ctx.fillStyle = accentColor;

  // 1. Stratified horizontal layers
  const bands = 12;
  for (let b = 0; b < bands; b++) {
    ctx.globalAlpha = rand() * 0.12 + 0.02;
    const by = y + (b / bands) * h + (rand() - 0.5) * 10;
    const bh = rand() * (h * 0.15) + 5;
    ctx.fillRect(x, by, w, bh);
  }

  // 2. Micro porous details
  ctx.globalAlpha = 0.22;
  const pores = Math.floor((w * h) / 350);
  for (let p = 0; p < pores; p++) {
    const px = x + rand() * w;
    const py = y + rand() * h;
    const pr = rand() * 1.5 + 0.5;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.globalAlpha = 1.0;
}

/**
 * Generates Concrete speckled and pitted industrial texture
 */
function renderConcreteTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number
) {
  // Concrete has fine speckled spots, slight water staining, and a sandy feel
  // 1. Fine speckles (white & black micro particles)
  const speckles = Math.floor((w * h) / 100);
  for (let s = 0; s < speckles; s++) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#333333';
    ctx.globalAlpha = rand() * 0.15 + 0.02;
    const sx = x + rand() * w;
    const sy = y + rand() * h;
    const sz = rand() * 1.5 + 0.5;
    ctx.fillRect(sx, sy, sz, sz);
  }

  // 2. Cloud-like curing stains (darker areas)
  ctx.fillStyle = '#111111';
  for (let i = 0; i < 4; i++) {
    ctx.globalAlpha = rand() * 0.05 + 0.01;
    ctx.beginPath();
    ctx.arc(x + rand() * w, y + rand() * h, rand() * (w * 0.4) + 20, 0, 2 * Math.PI);
    ctx.fill();
  }

  // 3. Subtle edge shading for panels
  ctx.strokeStyle = '#222222';
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 15;
  ctx.strokeRect(x, y, w, h);

  ctx.globalAlpha = 1.0;
}

/**
 * Generates Terracotta rich clay variations and firing rings
 */
function renderClayTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  rand: () => number
) {
  // Terracotta has organic clay gradients, slightly dark borders from oven firing, and rustic texture
  // 1. Firing gradients (dark edges, lighter center)
  const grad = ctx.createRadialGradient(
    x + w / 2, y + h / 2, w * 0.1,
    x + w / 2, y + h / 2, w * 0.7
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.15)');

  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // 2. Sandy rustic pores
  ctx.fillStyle = accentColor;
  const grains = Math.floor((w * h) / 250);
  ctx.globalAlpha = 0.12;
  for (let g = 0; g < grains; g++) {
    const gx = x + rand() * w;
    const gy = y + rand() * h;
    const gr = rand() * 1.8 + 0.4;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.globalAlpha = 1.0;
}

/**
 * Generates Emerald Granite speckled crystalline mineral pattern
 */
function renderGraniteTexture(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  rand: () => number
) {
  // Granite is composed of thousands of overlapping quartz, mica, and feldspar crystals
  const numCrystals = Math.floor((w * h) / 15);

  for (let i = 0; i < numCrystals; i++) {
    const pick = rand();
    let fill = '#000000';
    let alpha = 0.4;

    if (pick < 0.25) {
      fill = accentColor; // Emerald mineral flecks
      alpha = rand() * 0.5 + 0.2;
    } else if (pick < 0.50) {
      fill = '#ffffff'; // White quartz flecks
      alpha = rand() * 0.3 + 0.1;
    } else if (pick < 0.70) {
      fill = '#d4af37'; // Golden pyrite sparkles
      alpha = rand() * 0.45 + 0.15;
    } else {
      fill = '#111827'; // Dark basalt crystals
      alpha = rand() * 0.6 + 0.3;
    }

    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha;

    const cx = x + rand() * w;
    const cy = y + rand() * h;
    const size = rand() * 5 + 1;

    // Draw little angular polygon crystals instead of perfect circles
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + size * (rand() - 0.5), cy - size * rand());
    ctx.lineTo(cx + size * rand(), cy + size * (rand() - 0.5));
    ctx.closePath();
    ctx.fill();
  }

  ctx.globalAlpha = 1.0;
}

/**
 * Adds a 3D bevel highlighting effect on the edges of each tile.
 * Gives immediate structural depth and realism.
 */
function addBevelBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glossiness: number
) {
  // Top/Left light highlights (simulates sunlight hitting rounded edges)
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 + glossiness * 0.15})`;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  // Bottom/Right dark shading (shadow side of tile bevels)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.stroke();
}

/**
 * Adds a smooth glossy reflection overlay representing ambient light source
 */
function addGlossHighlight(ctx: CanvasRenderingContext2D, w: number, h: number, gloss: number) {
  ctx.save();
  // Draw a giant diagonal soft-white reflective band across the floor
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.5, `rgba(255, 255, 255, ${gloss * 0.08})`);
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/**
 * Color helper to shift brightness and saturation of a HEX color
 */
function adjustColorBrightnessAndSaturate(hex: string, percent: number, satShift = 0): string {
  // Convert HEX to RGB
  let r = parseInt(hex.substring(1, 3), 16);
  let g = parseInt(hex.substring(3, 5), 16);
  let b = parseInt(hex.substring(5, 7), 16);

  // Apply percent lum change
  r = Math.min(255, Math.max(0, r + percent));
  g = Math.min(255, Math.max(0, g + percent));
  b = Math.min(255, Math.max(0, b + percent));

  // Convert to hex
  const rHex = Math.round(r).toString(16).padStart(2, '0');
  const gHex = Math.round(g).toString(16).padStart(2, '0');
  const bHex = Math.round(b).toString(16).padStart(2, '0');

  return `#${rHex}${gHex}${bHex}`;
}

/**
 * Procedural Persian medallion carpet design generator.
 */
function drawProceduralCarpet(ctx: CanvasRenderingContext2D, w: number, h: number, baseColor: string, accentColor: string) {
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Center medallion
  ctx.save();
  ctx.translate(w / 2, h / 2);

  // Outer concentric ornamental circles/diamonds
  for (let r = Math.min(w, h) * 0.4; r > 20; r -= 40) {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    // Alternating circular/star shapes
    for (let theta = 0; theta < Math.PI * 2; theta += Math.PI / 8) {
      const x = r * Math.cos(theta) * (1 + 0.1 * Math.sin(theta * 8));
      const y = r * Math.sin(theta) * (1 + 0.1 * Math.sin(theta * 8));
      if (theta === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Golden central sun medallion
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Realistic textile fringes helper without any artificial framing border.
 */
export function drawCarpetBorderAndFringes(ctx: CanvasRenderingContext2D, w: number, h: number, material: FlooringMaterial) {
  // Artificial frame border removed as requested - renders file textures edge-to-edge
  ctx.save();

  // Subtle natural textile fringes on top/bottom edges only for procedural carpet
  if (material.type === 'carpet') {
    ctx.strokeStyle = '#f1f5f9'; // Off-white fringe color
    ctx.lineWidth = 2.5;
    const fringeLen = 22;

    // Top Fringes
    for (let x = 12; x < w - 12; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.sin(x) * 2), fringeLen);
      ctx.stroke();
    }

    // Bottom Fringes
    for (let x = 12; x < w - 12; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + (Math.sin(x) * 2), h - fringeLen);
      ctx.stroke();
    }
  }

  ctx.restore();
}
