import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Movement constants
export const MOVE_DISTANCE = 20;
export const JUMP_DURATION = 0.2; // seconds per hop (base duration)
export const JUMP_HEIGHT = 15; // peak height along Z-axis
export const MAX_QUEUE_SIZE = 4; // prevent unlimited queue growth

/**
 * Calculate the effective jump duration based on a speed multiplier.
 * Higher multiplier = shorter duration = faster movement.
 * @param {number} speedMultiplier - The speed multiplier (>= 1).
 * @returns {number} The effective jump duration in seconds.
 */
export function getEffectiveJumpDuration(speedMultiplier) {
    return JUMP_DURATION / Math.max(1, speedMultiplier);
}

// Cardinal movement direction definitions with corresponding model rotation angles
export const DIRECTIONS = {
  ArrowUp: { dx: 0, dy: 1, rotation: Math.PI },
  ArrowDown: { dx: 0, dy: -1, rotation: 0 },
  ArrowLeft: { dx: -1, dy: 0, rotation: -Math.PI / 2 },
  ArrowRight: { dx: 1, dy: 0, rotation: Math.PI / 2 },
  up: { dx: 0, dy: 1, rotation: Math.PI },
  down: { dx: 0, dy: -1, rotation: 0 },
  left: { dx: -1, dy: 0, rotation: -Math.PI / 2 },
  right: { dx: 1, dy: 0, rotation: Math.PI / 2 },
};

/**
 * Creates and configures the Player group, loads the 3D model,
 * and attaches keyboard listeners and grid hopping physics.
 * @returns {THREE.Group} The player group containing the loaded character model and movement logic.
 */
export function createPlayer() {
  const player = new THREE.Group();
  player.position.set(0, 0, 0);

  // Movement state
  const inputQueue = [];
  const startPosition = new THREE.Vector3(0, 0, 0);
  const targetPosition = new THREE.Vector3(0, 0, 0);
  let progress = 0;
  let isMoving = false;
  let currentRotation = 0;

  // Expose state references on player object
  player.inputQueue = inputQueue;
  Object.defineProperty(player, 'isMoving', {
    get: () => isMoving,
    set: (val) => { isMoving = val; },
    configurable: true,
  });
  Object.defineProperty(player, 'progress', {
    get: () => progress,
    set: (val) => { progress = val; },
    configurable: true,
  });

  const loader = new GLTFLoader();
  loader.load(
    '/models/tode.glb',
    (gltf) => {
      const model = gltf.scene;

      // Adjust rotation and scale per specification
      model.rotation.x = Math.PI / 2;
      model.rotation.y = currentRotation;
      model.scale.setScalar(20);

      // Calculate Z-offset based on model height to ensure Tode sits flush on the ground
      const box = new THREE.Box3().setFromObject(model);
      model.position.z = -box.min.z;

      // Enable shadows if meshes exist
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      player.add(model);
      player.model = model;
    },
    undefined,
    (error) => {
      console.error('An error occurred while loading tode.glb:', error);
    }
  );

  /**
   * Starts a new jump towards the specified direction.
   * @param {{dx: number, dy: number, rotation: number}} dir
   */
  function startHop(dir) {
    startPosition.set(player.position.x, player.position.y, 0);
    targetPosition.set(
      startPosition.x + dir.dx * MOVE_DISTANCE,
      startPosition.y + dir.dy * MOVE_DISTANCE,
      0
    );
    progress = 0;
    isMoving = true;
    currentRotation = dir.rotation;

    // Rotate model instead of the player group so camera orientation remains intact
    if (player.model) {
      player.model.rotation.y = currentRotation;
    }
  }

  /**
   * Adds a movement direction to the queue.
   * @param {string|{dx: number, dy: number, rotation: number}} direction
   */
  player.queueMove = function (direction) {
    const dir = typeof direction === 'string' ? DIRECTIONS[direction] : direction;
    if (!dir) return;

    if (inputQueue.length < MAX_QUEUE_SIZE) {
      inputQueue.push(dir);
    }
  };

  /**
   * Updates player movement, processes queued input, and handles hopping animation.
   * @param {number} delta - Elapsed frame time in seconds.
   * @param {number} [jumpDuration=JUMP_DURATION] - Effective jump duration for speed scaling.
   */
  player.update = function (delta, jumpDuration = JUMP_DURATION) {
    if (isMoving) {
      progress += delta / jumpDuration;
      if (progress >= 1) {
        progress = 1;
        isMoving = false;
        player.position.set(targetPosition.x, targetPosition.y, 0);
      } else {
        // Linear interpolation across horizontal plane (XY)
        player.position.x = startPosition.x + (targetPosition.x - startPosition.x) * progress;
        player.position.y = startPosition.y + (targetPosition.y - startPosition.y) * progress;
        // Parabolic arc for jump height along vertical axis (Z)
        player.position.z = Math.sin(progress * Math.PI) * JUMP_HEIGHT;
      }
    }

    // Process the next move from the queue when idle
    if (!isMoving && inputQueue.length > 0) {
      const nextDir = inputQueue.shift();
      startHop(nextDir);
    }
  };

  // Keyboard event handling
  const onKeyDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        player.queueMove(event.code);
      }
    } else if (['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(event.code)) {
      if (!event.repeat) {
        const wasdMap = {
          KeyW: 'ArrowUp',
          KeyS: 'ArrowDown',
          KeyA: 'ArrowLeft',
          KeyD: 'ArrowRight',
        };
        player.queueMove(wasdMap[event.code]);
      }
    }
  };

  window.addEventListener('keydown', onKeyDown);

  return player;
}

export default createPlayer;
