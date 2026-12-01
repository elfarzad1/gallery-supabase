/**
 * GLB & USDZ 3D Execution Engine Utility
 * Provides procedural canvas texture rendering, dynamic binary glTF 2.0 generation,
 * and THREE.js USDZ mesh export for iOS Quick Look & WebXR AR sessions.
 */

import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { FlooringMaterial, TileParams } from '../types';
import { renderFlooring } from './procedural';

export interface GltfEngineOptions {
  selectedMaterial: FlooringMaterial;
  params: TileParams;
  preloadedImage: HTMLImageElement | null;
  placementMode: 'floor' | 'wall';
  metallic: number;
  emissive: number;
  heightOffset: number;
  slabSize: number;
  textureSize: number;
  isRepeating: boolean;
}

export interface UsdzEngineOptions {
  canvas: HTMLCanvasElement;
  selectedMaterial: FlooringMaterial;
  params: TileParams;
  placementMode: 'floor' | 'wall';
  metallic: number;
  heightOffset: number;
  slabSize: number;
  isRepeating: boolean;
}

/**
 * Builds a dynamic inline binary glTF 2.0 Blob URL based on canvas texture and dimensional parameters.
 */
export function buildGltfBlobUrl(
  canvas: HTMLCanvasElement,
  options: GltfEngineOptions
): string {
  const {
    selectedMaterial,
    params,
    preloadedImage,
    placementMode,
    metallic,
    emissive,
    heightOffset,
    slabSize,
    textureSize,
    isRepeating
  } = options;

  canvas.width = textureSize;
  canvas.height = textureSize;

  // Render procedural pattern or custom image onto canvas
  renderFlooring(canvas, selectedMaterial, params, preloadedImage);

  const canvasDataUrl = canvas.toDataURL('image/jpeg', 0.95);

  const indices = new Uint16Array([0, 2, 1, 0, 3, 2]);

  let halfWidth: number;
  let halfHeight: number;
  if (!isRepeating) {
    halfWidth = (params.width / 100) / 2;
    halfHeight = (params.height / 100) / 2;
  } else {
    halfWidth = slabSize / 2;
    halfHeight = slabSize / 2;
  }

  let positions: Float32Array;
  let maxBounds: number[];
  let minBounds: number[];

  if (placementMode === 'floor') {
    positions = new Float32Array([
      -halfWidth, heightOffset, -halfHeight,
       halfWidth, heightOffset, -halfHeight,
       halfWidth, heightOffset,  halfHeight,
      -halfWidth, heightOffset,  halfHeight
    ]);
    maxBounds = [halfWidth, heightOffset, halfHeight];
    minBounds = [-halfWidth, heightOffset, -halfHeight];
  } else {
    positions = new Float32Array([
      -halfWidth,  halfHeight, heightOffset,
       halfWidth,  halfHeight, heightOffset,
       halfWidth, -halfHeight, heightOffset,
      -halfWidth, -halfHeight, heightOffset
    ]);
    maxBounds = [halfWidth, halfHeight, heightOffset];
    minBounds = [-halfWidth, halfHeight, heightOffset];
  }

  const texCoords = new Float32Array([
    0.0, 0.0,
    1.0, 0.0,
    1.0, 1.0,
    0.0, 1.0
  ]);

  const buffer = new ArrayBuffer(92);
  new Uint16Array(buffer, 0, 6).set(indices);
  new Float32Array(buffer, 12, 12).set(positions);
  new Float32Array(buffer, 60, 8).set(texCoords);

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64Buffer = btoa(binary);

  const gltf = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 1, TEXCOORD_0: 2 },
        indices: 0,
        material: 0
      }]
    }],
    materials: [{
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: metallic,
        roughnessFactor: Math.max(0.01, 1.0 - params.glossiness)
      },
      emissiveTexture: { index: 0 },
      emissiveFactor: [emissive, emissive, emissive],
      doubleSided: true
    }],
    textures: [{ source: 0 }],
    images: [{ uri: canvasDataUrl }],
    buffers: [{
      uri: `data:application/octet-stream;base64,${base64Buffer}`,
      byteLength: 92
    }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 12, target: 34963 },
      { buffer: 0, byteOffset: 12, byteLength: 48, target: 34962 },
      { buffer: 0, byteOffset: 60, byteLength: 32, target: 34962 }
    ],
    accessors: [
      { bufferView: 0, byteOffset: 0, componentType: 5123, count: 6, type: "SCALAR", max: [3], min: [0] },
      { bufferView: 1, byteOffset: 0, componentType: 5126, count: 4, type: "VEC3", max: maxBounds, min: minBounds },
      { bufferView: 2, byteOffset: 0, componentType: 5126, count: 4, type: "VEC2", max: [1.0, 1.0], min: [0.0, 0.0] }
    ]
  };

  const gltfString = JSON.stringify(gltf);
  const gltfBlob = new Blob([gltfString], { type: 'model/gltf+json' });
  return URL.createObjectURL(gltfBlob);
}

/**
 * Generates USDZ blob URL for Apple iOS Quick Look AR.
 */
export async function buildUsdzBlobUrl(options: UsdzEngineOptions): Promise<string> {
  const {
    canvas,
    params,
    placementMode,
    metallic,
    heightOffset,
    slabSize,
    isRepeating
  } = options;

  const scene = new THREE.Scene();

  const img = new Image();
  const promise = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load canvas image for USDZ'));
  });
  img.src = canvas.toDataURL('image/jpeg', 0.95);
  await promise;

  const texture = new THREE.Texture(img);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: Math.max(0.01, 1.0 - params.glossiness),
    metalness: metallic,
    side: THREE.DoubleSide
  });

  let widthM: number;
  let heightM: number;
  if (!isRepeating) {
    widthM = params.width / 100;
    heightM = params.height / 100;
  } else {
    widthM = slabSize;
    heightM = slabSize;
  }

  const geometry = new THREE.PlaneGeometry(widthM, heightM);
  geometry.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = heightOffset;

  scene.add(mesh);

  const exporter = new USDZExporter();
  const parseOptions = {
    quickLookCompatible: true,
    includeAnchoringProperties: true,
    ar: {
      anchoring: { type: 'plane' as const },
      planeAnchoring: {
        alignment: placementMode === 'floor' ? ('horizontal' as const) : ('vertical' as const)
      }
    }
  };

  const arrayBuffer = await exporter.parseAsync(scene, parseOptions);
  const usdzBlob = new Blob([arrayBuffer], { type: 'model/vnd.usdz+zip' });
  return URL.createObjectURL(usdzBlob);
}
