import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MAP_SIZE } from './Map.js';

// House constants
export const HOUSE_SCALE = 65;
export const HOUSE_COUNT = 3;
export const HOUSE_MIN_SPAWN_DISTANCE = 60; // Minimum distance from player start and enemy spawn points
export const HOUSE_MIN_DISTANCE = 100; // Minimum distance between houses to prevent overlap

// Keep houses away from these positions
const EXCLUDED_POSITIONS = [
    { x: 0, y: 0 }, // Player start
    { x: -200, y: -200 }, // Enemy spawn corner 1
    { x: 200, y: -200 }, // Enemy spawn corner 2
    { x: -200, y: 200 }, // Enemy spawn corner 3
    { x: 200, y: 200 }, // Enemy spawn corner 4
];

/**
 * Load the house model once and return the loaded GLTF scene.
 * @returns {Promise<THREE.Scene>} The loaded house model scene.
 */
let cachedHouseModel = null;
function loadHouseModel() {
    return new Promise((resolve, reject) => {
        if (cachedHouseModel) {
            resolve(cachedHouseModel);
            return;
        }

        const loader = new GLTFLoader();
        loader.load(
            '/models/small_house.glb',
            (gltf) => {
                cachedHouseModel = gltf.scene;
                resolve(cachedHouseModel);
            },
            undefined,
            (error) => {
                console.error('An error occurred while loading small_house.glb:', error);
                reject(error);
            }
        );
    });
}

/**
 * Create a single house instance by cloning the loaded model.
 * @returns {Promise<THREE.Group>} The house group with collision data.
 */
async function createHouse() {
    const model = await loadHouseModel();
    // Clone the model so each house has its own instance
    const clonedModel = model.clone(true);

    const house = new THREE.Group();

    // Adjust rotation and scale per specification
    clonedModel.rotation.x = Math.PI / 2;
    clonedModel.scale.setScalar(HOUSE_SCALE);

    // Random Y-axis rotation in multiples of Math.PI / 2
    const randomRotation = Math.floor(Math.random() * 4) * (Math.PI / 2);
    clonedModel.rotation.y = randomRotation;

    // Calculate bounding box to position on ground (Z = 0)
    const box = new THREE.Box3().setFromObject(clonedModel);
    clonedModel.position.z = -box.min.z;

    // Enable shadows
    clonedModel.traverse((child) => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });

    house.add(clonedModel);
    house.model = clonedModel;

    // Store collision radius based on bounding box
    const size = new THREE.Vector3();
    box.getSize(size);
    house.collisionRadius = Math.max(size.x, size.y) / 2;

    return house;
}

/**
 * Check if a position is too close to excluded positions or existing houses.
 * @param {number} x - X position to check.
 * @param {number} y - Y position to check.
 * @param {Array<THREE.Group>} placedHouses - Already placed houses.
 * @returns {boolean} True if the position is valid (not too close to anything).
 */
function isValidPosition(x, y, placedHouses) {
    // Check distance from excluded positions (player start and enemy spawns)
    for (const pos of EXCLUDED_POSITIONS) {
        const dx = x - pos.x;
        const dy = y - pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < HOUSE_MIN_SPAWN_DISTANCE) {
            return false;
        }
    }

    // Check distance from already placed houses
    for (const house of placedHouses) {
        const dx = x - house.position.x;
        const dy = y - house.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < HOUSE_MIN_DISTANCE) {
            return false;
        }
    }

    return true;
}

/**
 * Creates multiple houses at random positions on the map.
 * Houses are placed avoiding overlap and keeping distance from spawn points.
 * @param {number} count - Number of houses to create.
 * @returns {Promise<THREE.Group>} Group containing all houses.
 */
export async function createHouses(count = HOUSE_COUNT) {
    const housesGroup = new THREE.Group();
    const houses = [];
    const halfMap = MAP_SIZE / 2 - 50; // Keep houses away from edges
    const placedHouses = []; // Track placed houses for overlap check
    const maxAttempts = 100; // Prevent infinite loop

    for (let i = 0; i < count; i++) {
        const house = await createHouse();
        let placed = false;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const x = (Math.random() - 0.5) * 2 * halfMap;
            const y = (Math.random() - 0.5) * 2 * halfMap;

            if (isValidPosition(x, y, placedHouses)) {
                house.position.x = x;
                house.position.y = y;
                placedHouses.push(house);
                placed = true;
                break;
            }
        }

        if (!placed) {
            console.warn(`Could not place house ${i + 1} after ${maxAttempts} attempts. Placing at fallback position.`);
            // Fallback: place at a safe position
            house.position.x = -halfMap + 50;
            house.position.y = -halfMap + 50;
            placedHouses.push(house);
        }

        houses.push(house);
        housesGroup.add(house);
    }

    housesGroup.houses = houses;
    return housesGroup;
}

export default createHouse;
