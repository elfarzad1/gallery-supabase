import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { renderFlooring } from './procedural';

export interface SingleProductAROptions {
  id: string;
  title: string;
  imageUrl: string;
  category?: string;
  width?: number; // cm
  height?: number; // cm
  placementMode?: 'floor' | 'wall';
  repeat?: {
    surfaceSize: number;
    surfaceWidthM?: number;
    surfaceHeightM?: number;
    tileWidth: number;
    tileHeight: number;
    pattern: 'grid' | 'staggered' | 'herringbone' | 'basketweave' | 'random';
  };
}

export interface SingleProductARResult {
  isApple: boolean;
  usdzUrl?: string;
  glbUrl?: string;
  isWall: boolean;
  widthM: number;
  heightM: number;
}

const MAX_AR_TEXTURE_DIM = 2048;

// Detect iOS / iPadOS devices for Quick Look USDZ
export function isAppleDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function createCrispCanvasTexture(sourceCanvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(sourceCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 16;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createFallbackTexture(): THREE.CanvasTexture {
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 512;
  fallbackCanvas.height = 512;
  const ctx = fallbackCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2B2623';
    ctx.fillRect(0, 0, 512, 512);
  }
  return createCrispCanvasTexture(fallbackCanvas);
}

interface LoadedARImage {
  texture: THREE.CanvasTexture;
  imageEl?: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
}

/**
 * Loads image via CORS / proxy fallback and renders to a full-resolution (up to 2048px)
 * CanvasTexture matching the crisp rendering pipeline of FinalSelectionTest.
 */
async function loadHighResProductTexture(url: string): Promise<LoadedARImage> {
  if (!url || typeof url !== 'string') {
    return { texture: createFallbackTexture(), naturalWidth: 512, naturalHeight: 512 };
  }

  let finalSrc = url;
  let createdObjectUrl: string | null = null;
  const isExternal =
    (url.startsWith('http://') || url.startsWith('https://')) &&
    !url.includes(window.location.host);

  if (isExternal) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (res.ok) {
        const blob = await res.blob();
        createdObjectUrl = URL.createObjectURL(blob);
        finalSrc = createdObjectUrl;
      } else {
        throw new Error('Direct fetch failed');
      }
    } catch {
      try {
        const proxyRes = await fetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
        if (proxyRes.ok) {
          const blob = await proxyRes.blob();
          createdObjectUrl = URL.createObjectURL(blob);
          finalSrc = createdObjectUrl;
        }
      } catch {
        // Fallback to raw url
      }
    }
  }

  return new Promise<LoadedARImage>((resolve) => {
    const img = new Image();
    if (finalSrc.startsWith('blob:') || isExternal) {
      img.crossOrigin = 'anonymous';
    }

    const cleanupObjectUrl = () => {
      if (createdObjectUrl) {
        try {
          URL.revokeObjectURL(createdObjectUrl);
        } catch {}
        createdObjectUrl = null;
      }
    };

    img.onload = () => {
      try {
        const rawW = Math.max(16, img.naturalWidth || img.width || 1024);
        const rawH = Math.max(16, img.naturalHeight || img.height || 1024);
        const scale = Math.min(1, MAX_AR_TEXTURE_DIM / Math.max(rawW, rawH));
        const targetW = Math.max(16, Math.round(rawW * scale));
        const targetH = Math.max(16, Math.round(rawH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, targetW, targetH);
        }
        const texture = createCrispCanvasTexture(canvas);
        cleanupObjectUrl();
        resolve({
          texture,
          imageEl: img,
          naturalWidth: rawW,
          naturalHeight: rawH,
        });
      } catch {
        cleanupObjectUrl();
        resolve({ texture: createFallbackTexture(), naturalWidth: 512, naturalHeight: 512 });
      }
    };

    img.onerror = () => {
      cleanupObjectUrl();
      resolve({ texture: createFallbackTexture(), naturalWidth: 512, naturalHeight: 512 });
    };

    img.src = finalSrc;
  });
}

/**
 * Generates high-fidelity single-product 3D model (GLB + USDZ when Apple)
 * aligned with FinalSelectionTest's studio lighting, full-resolution texturing, and UV repeat tiling.
 */
export async function generateSingleProductAR(
  product: SingleProductAROptions
): Promise<SingleProductARResult> {
  const isApple = isAppleDevice();
  const rawCat = (product.category || 'rug').toLowerCase().trim();
  const isWall = product.placementMode
    ? product.placementMode === 'wall'
    : rawCat.includes('wall') ||
      rawCat.includes('tablo') ||
      rawCat === 'table-rug' ||
      rawCat === 'wallpaper';

  // Physical dimensions in meters
  let widthM = product.width && product.width > 20 ? product.width / 100 : 1.5;
  let heightM = product.height && product.height > 20 ? product.height / 100 : 2.0;

  // Load crisp product texture at native aspect ratio
  const loaded = await loadHighResProductTexture(product.imageUrl);
  let texture: THREE.CanvasTexture = loaded.texture;
  const imgAspect =
    loaded.naturalHeight > 0 ? loaded.naturalWidth / loaded.naturalHeight : 4 / 3;

  if (!product.width || !product.height) {
    if (imgAspect >= 1) {
      widthM = 2.0;
      heightM = Number((2.0 / imgAspect).toFixed(2));
    } else {
      heightM = 2.0;
      widthM = Number((2.0 * imgAspect).toFixed(2));
    }
  }

  if (product.repeat) {
    const { surfaceSize, surfaceWidthM, surfaceHeightM, tileWidth, tileHeight, pattern } = product.repeat;
    const effectiveSurfaceW =
      surfaceWidthM && Number.isFinite(surfaceWidthM) && surfaceWidthM > 0
        ? surfaceWidthM
        : surfaceSize;
    const effectiveSurfaceH =
      surfaceHeightM && Number.isFinite(surfaceHeightM) && surfaceHeightM > 0
        ? surfaceHeightM
        : surfaceSize;

    widthM = effectiveSurfaceW;
    heightM = effectiveSurfaceH;
    const safeTileW = Math.max(10, tileWidth || 60);
    const safeTileH = Math.max(10, tileHeight || 60);

    if (pattern === 'grid') {
      // Preserve full native tile sharpness with hardware UV RepeatWrapping (same as FinalSelectionTest)
      const repeatX = Math.max(1, (effectiveSurfaceW * 100) / safeTileW);
      const repeatY = Math.max(1, (effectiveSurfaceH * 100) / safeTileH);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.needsUpdate = true;
    } else if (loaded.imageEl) {
      // Non-grid procedural layouts scaled proportionally up to MAX_AR_TEXTURE_DIM so non-square surfaces don't distort tiles
      const canvas = document.createElement('canvas');
      if (effectiveSurfaceW >= effectiveSurfaceH) {
        canvas.width = MAX_AR_TEXTURE_DIM;
        canvas.height = Math.max(
          256,
          Math.round(MAX_AR_TEXTURE_DIM * (effectiveSurfaceH / effectiveSurfaceW))
        );
      } else {
        canvas.height = MAX_AR_TEXTURE_DIM;
        canvas.width = Math.max(
          256,
          Math.round(MAX_AR_TEXTURE_DIM * (effectiveSurfaceW / effectiveSurfaceH))
        );
      }
      const scale = canvas.width / (effectiveSurfaceW * 100);
      renderFlooring(
        canvas,
        {
          id: product.id,
          nameFa: product.title || '',
          nameEn: product.title || '',
          type: 'custom',
          descriptionFa: '',
          descriptionEn: '',
          baseColor: '#ffffff',
          accentColor: '#888888',
          thumbnailGradient: '',
        },
        {
          width: safeTileW * scale,
          height: safeTileH * scale,
          groutWidth: 0,
          groutColor: '#ffffff',
          rotation: 0,
          pattern,
          hasGrout: false,
          disableBevel: true,
          glossiness: 0,
          opacity: 1,
          blendMode: 'normal',
          saturation: 1,
          contrast: 1,
        },
        loaded.imageEl
      );
      texture.dispose();
      texture = createCrispCanvasTexture(canvas);
    }
  }

  // Isolated Three.js scene with studio lighting parity to FinalSelectionTest
  const scene = new THREE.Scene();

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
  keyLight.position.set(4, 8, 4);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xfffaf0, 0.3);
  fillLight.position.set(-4, 5, -3);
  scene.add(fillLight);

  let mesh: THREE.Mesh;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: isWall ? 0.68 : 0.8,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  if (isWall) {
    const thicknessM = 0.02;
    const geometry = new THREE.BoxGeometry(widthM, heightM, thicknessM);
    mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, heightM / 2, 0);
  } else {
    const thicknessM = 0.01;
    const geometry = new THREE.BoxGeometry(widthM, thicknessM, heightM);
    mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, thicknessM / 2, 0);
  }

  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  scene.updateMatrixWorld(true);

  if (isApple) {
    const usdzExporter = new USDZExporter();
    const usdzBuffer = await usdzExporter.parseAsync(scene, {
      quickLookCompatible: true,
      includeAnchoringProperties: true,
      ar: {
        anchoring: { type: (isWall ? 'wall' : 'plane') as any },
        planeAnchoring: {
          alignment: isWall ? 'vertical' : 'horizontal',
        },
      },
    });

    const usdzBlob = new Blob([usdzBuffer], { type: 'model/vnd.usdz+zip' });
    const usdzUrl = URL.createObjectURL(usdzBlob);
    texture.dispose();
    material.dispose();
    mesh.geometry.dispose();

    return {
      isApple: true,
      usdzUrl,
      isWall,
      widthM: Number(widthM.toFixed(2)),
      heightM: Number(heightM.toFixed(2)),
    };
  }

  const gltfExporter = new GLTFExporter();
  const glbBuffer: ArrayBuffer = await new Promise((resolve, reject) => {
    gltfExporter.parse(
      scene,
      (gltf) => {
        if (gltf instanceof ArrayBuffer) {
          resolve(gltf);
        } else {
          reject(new Error('GLTFExporter returned non-binary output'));
        }
      },
      (err) => reject(err),
      { binary: true, maxTextureSize: MAX_AR_TEXTURE_DIM } as any
    );
  });

  const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  const glbUrl = URL.createObjectURL(glbBlob);

  texture.dispose();
  material.dispose();
  mesh.geometry.dispose();

  return {
    isApple: false,
    glbUrl,
    isWall,
    widthM: Number(widthM.toFixed(2)),
    heightM: Number(heightM.toFixed(2)),
  };
}

/**
 * Triggers native Apple Quick Look AR view via <a rel="ar">
 */
export function triggerAppleQuickLook(usdzUrl: string, previewImageUrl?: string) {
  const link = document.createElement('a');
  link.setAttribute('rel', 'ar');
  const img = document.createElement('img');
  if (previewImageUrl) {
    img.src = previewImageUrl;
  }
  img.style.width = '0px';
  img.style.height = '0px';
  link.appendChild(img);
  link.href = usdzUrl;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
  }, 100);
}
