import * as THREE from 'three';

// Map constants
export const MAP_SIZE = 500;
export const TILE_SIZE = 50;
export const DARK_GREEN = 0x228B22;
export const LIGHT_GREEN = 0x90EE90;

/**
 * Creates a checkerboard floor map.
 * Shares geometry and materials between tiles for efficiency.
 * @returns {THREE.Group} The map group containing the checkerboard tiles.
 */
export function createMap() {
    const map = new THREE.Group();
    const tiles = Math.floor(MAP_SIZE / TILE_SIZE);
    const offset = (tiles * TILE_SIZE) / 2 - TILE_SIZE / 2;

    // Shared geometry for all tiles
    const geometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);

    // Shared materials — one for each color
    const darkMaterial = new THREE.MeshStandardMaterial({
        color: DARK_GREEN,
        roughness: 0.8,
        metalness: 0.1,
    });
    const lightMaterial = new THREE.MeshStandardMaterial({
        color: LIGHT_GREEN,
        roughness: 0.8,
        metalness: 0.1,
    });

    for (let x = 0; x < tiles; x++) {
        for (let y = 0; y < tiles; y++) {
            const isDark = (x + y) % 2 === 0;
            const material = isDark ? darkMaterial : lightMaterial;

            const tile = new THREE.Mesh(geometry, material);
            tile.rotation.x = -Math.PI / 2; // Rotate to lie flat on XY plane (Z is up)
            tile.position.set(
                x * TILE_SIZE - offset,
                y * TILE_SIZE - offset,
                0
            );
            tile.receiveShadow = true;

            map.add(tile);
        }
    }

    return map;
}

export default createMap;
