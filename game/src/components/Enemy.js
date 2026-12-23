import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Enemy constants
export const ENEMY_SPEED = 8; // units per second
export const ENEMY_SCALE = 5;
export const SPAWN_DELAY = 5000; // milliseconds between spawns

// Collision constants — based on model dimensions
// Player model scale is 20, so radius ≈ 10 (half of scaled model)
// Enemy model scale is 5, so radius ≈ 2.5 (half of scaled model)
export const PLAYER_COLLISION_RADIUS = 10;
export const ENEMY_COLLISION_RADIUS = 2.5;
// Minimum distance between centers to avoid overlap
export const MIN_ENEMY_TO_ENEMY_DISTANCE = ENEMY_COLLISION_RADIUS * 2 + 2; // ~7
export const MIN_PLAYER_TO_ENEMY_DISTANCE = PLAYER_COLLISION_RADIUS + ENEMY_COLLISION_RADIUS + 2; // ~14.5
export const SPAWN_LOCATIONS = [
    { x: -200, y: -200 },
    { x: 200, y: -200 },
    { x: -200, y: 200 },
    { x: 200, y: 200 },
];

/**
 * Creates an enemy at the given position.
 * @param {number} x - X position on the ground plane.
 * @param {number} y - Y position on the ground plane.
 * @returns {THREE.Group} The enemy group.
 */
export function createEnemy(x, y) {
    const enemy = new THREE.Group();
    enemy.position.set(x, y, 0);

    const loader = new GLTFLoader();
    loader.load(
        '/models/enemy.glb',
        (gltf) => {
            const model = gltf.scene;

            // Adjust rotation and scale per specification
            model.rotation.x = Math.PI / 2;
            model.scale.setScalar(ENEMY_SCALE);

            // Calculate Z-offset based on model height to position on ground
            const box = new THREE.Box3().setFromObject(model);
            model.position.z = -box.min.z;

            // Enable shadows
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            enemy.add(model);
            enemy.model = model;
        },
        undefined,
        (error) => {
            console.error('An error occurred while loading enemy.glb:', error);
        }
    );

    // Collision radius for this enemy (half of scaled model size)
    enemy.collisionRadius = ENEMY_COLLISION_RADIUS;

    return enemy;
}

/**
 * Updates enemy behavior: move toward the player and rotate to face them.
 * @param {THREE.Group} enemy - The enemy group.
 * @param {THREE.Vector3} playerPos - Current player position.
 * @param {number} delta - Elapsed frame time in seconds.
 * @param {number} [speedMultiplier=1] - Multiplier for enemy speed (for difficulty scaling).
 */
export function updateEnemy(enemy, playerPos, delta, speedMultiplier = 1) {
    // Calculate direction vector in XY plane
    const dx = playerPos.x - enemy.position.x;
    const dy = playerPos.y - enemy.position.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > 0) {
        // Move toward player
        const speed = ENEMY_SPEED * speedMultiplier;
        const moveX = (dx / distance) * speed * delta;
        const moveY = (dy / distance) * speed * delta;

        enemy.position.x += moveX;
        enemy.position.y += moveY;

        // Rotate enemy to face the player (in XY plane, Z is up)
        const angle = Math.atan2(dy, dx);
        enemy.rotation.z = angle;
    }
}

export default createEnemy;
