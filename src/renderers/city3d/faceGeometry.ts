import { BoxGeometry, Float32BufferAttribute } from 'three';

/**
 * Low-poly face shading: explicit per-face vertex tones so every volume reads
 * as a top / front / side block even under flat light.
 * Face order in BoxGeometry: +x, -x, +y, -y, +z, -z.
 */
const FACE_TONES = [0.86, 0.6, 1.0, 0.36, 0.94, 0.52];

export function faceGeometry(width: number, height: number, depth: number): BoxGeometry {
  const geometry = new BoxGeometry(width, height, depth);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) {
    const tone = FACE_TONES[Math.floor(index / 4)] ?? 0.8;
    colors[index * 3] = tone;
    colors[index * 3 + 1] = tone;
    colors[index * 3 + 2] = tone;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
