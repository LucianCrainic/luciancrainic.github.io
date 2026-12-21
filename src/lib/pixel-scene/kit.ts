/**
 * Shared building blocks for the low-poly pixel-art three.js scenes.
 *
 * `SceneKit` caches flat-shaded materials and geometries by key and owns every texture and
 * one-off resource, so a scene can be torn down with a single `dispose()` call.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  SRGBColorSpace,
  type BufferGeometry,
  type ColorRepresentation,
  type Material,
  type Object3D
} from 'three';

export type Vec3 = readonly [number, number, number];

export interface MeshOptions {
  cast?: boolean;
  receive?: boolean;
  rotation?: Vec3;
}

/* -------------------------------------------------------------------------------------------- */
/* Kit: shared materials, geometries, and disposal                                               */
/* -------------------------------------------------------------------------------------------- */

export interface PixelCanvas {
  texture: CanvasTexture;
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
}

export class SceneKit {
  private readonly materials = new Map<string, MeshLambertMaterial>();
  private readonly geometries = new Map<string, BufferGeometry>();
  private readonly owned = new Set<{ dispose(): void }>();

  /** Shared flat-shaded material for a colour. */
  mat(color: ColorRepresentation): MeshLambertMaterial {
    const key = String(color);
    let material = this.materials.get(key);
    if (!material) {
      material = new MeshLambertMaterial({ color, flatShading: true });
      this.materials.set(key, material);
    }
    return material;
  }

  /** Material that may later be recoloured without affecting other meshes. */
  unique(color: ColorRepresentation): MeshLambertMaterial {
    return this.own(new MeshLambertMaterial({ color, flatShading: true }));
  }

  glow(color: ColorRepresentation): MeshBasicMaterial {
    return this.own(new MeshBasicMaterial({ color, toneMapped: false }));
  }

  own<T extends { dispose(): void }>(resource: T): T {
    this.owned.add(resource);
    return resource;
  }

  pixelCanvas(
    width: number,
    height: number,
    draw?: (context: CanvasRenderingContext2D) => void
  ): PixelCanvas {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is unavailable.');
    draw?.(context);
    const texture = this.own(new CanvasTexture(canvas));
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = SRGBColorSpace;
    return { texture, context, width, height };
  }

  boxGeometry(width: number, height: number, depth: number): BufferGeometry {
    const key = `box:${width}:${height}:${depth}`;
    let geometry = this.geometries.get(key);
    if (!geometry) {
      geometry = new BoxGeometry(width, height, depth);
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  geometry<T extends BufferGeometry>(key: string, create: () => T): BufferGeometry {
    let geometry = this.geometries.get(key);
    if (!geometry) {
      geometry = create();
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  /** Adds a box whose `at` position is its bottom-centre. */
  block(
    parent: Object3D,
    material: Material,
    size: Vec3,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    return this.centered(parent, material, size, [at[0], at[1] + size[1] / 2, at[2]], options);
  }

  /** Adds a box whose `at` position is its centre. */
  centered(
    parent: Object3D,
    material: Material,
    size: Vec3,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    return this.mesh(parent, this.boxGeometry(...size), material, at, options);
  }

  mesh(
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    if (options.rotation) mesh.rotation.set(...options.rotation);
    mesh.castShadow = options.cast ?? true;
    mesh.receiveShadow = options.receive ?? true;
    parent.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const resource of this.owned) resource.dispose();
    this.materials.clear();
    this.geometries.clear();
    this.owned.clear();
  }
}
