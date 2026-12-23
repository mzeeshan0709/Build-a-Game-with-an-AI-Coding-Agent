import * as THREE from 'three';
import './style.css';
import { createCamera } from './components/Camera.js';
import { createPlayer, getEffectiveJumpDuration } from './components/Player.js';
import { createRenderer } from './components/Renderer.js';
import { createEnemy, updateEnemy, ENEMY_SPEED, SPAWN_DELAY, SPAWN_LOCATIONS, MIN_ENEMY_TO_ENEMY_DISTANCE, MIN_PLAYER_TO_ENEMY_DISTANCE, PLAYER_COLLISION_RADIUS, ENEMY_COLLISION_RADIUS } from './components/Enemy.js';
import { createMap } from './components/Map.js';
import { createHouses, HOUSE_COUNT } from './components/House.js';

// --- Constants ---
const ATTACK_COOLDOWN = 1000; // ms — initial cooldown
const ATTACK_RADIUS = 30; // initial attack radius
const SCORE_PER_SECOND = 0.1; // 1 point per 10 seconds
const SCORE_PER_KILL = 10;
const COMPLEXITY_GROWTH_RATE = 0.02; // Difficulty factor per score point

// --- Difficulty limits ---
const MIN_ATTACK_COOLDOWN = 200; // ms — fastest attack cooldown
const MAX_ATTACK_COOLDOWN = 1000; // ms — slowest (initial) attack cooldown
const MIN_ATTACK_RADIUS = 30; // minimum attack radius
const MAX_ATTACK_RADIUS = 60; // maximum attack radius
const MIN_SPAWN_DELAY = 1000; // ms — fastest spawn rate
const MAX_SPAWN_DELAY = 5000; // ms — slowest (initial) spawn rate
const MIN_ENEMY_SPEED = 8; // units/s — initial enemy speed
const MAX_ENEMY_SPEED = 24; // units/s — cap enemy speed
const MIN_PLAYER_SPEED_MULT = 1; // initial player speed multiplier
const MAX_PLAYER_SPEED_MULT = 2; // cap player speed multiplier

// --- Scene setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f4f8);

// Base ambient lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
scene.add(ambientLight);

// Directional lighting for depth and shadows
const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
directionalLight.position.set(-100, -100, 200);
directionalLight.castShadow = true;
scene.add(directionalLight);

// --- Game World: Map ---
const map = createMap();
scene.add(map);

// --- Game World: Houses ---
let housesGroup = null;
let houses = [];

// --- Player setup ---
const player = createPlayer();
scene.add(player);

// Player collision radius
player.collisionRadius = 10;

// --- Camera setup ---
const camera = createCamera();
player.add(camera);

// --- Renderer setup ---
const renderer = createRenderer();

// --- Score UI ---
const scoreDiv = document.createElement('div');
scoreDiv.className = 'score';
scoreDiv.textContent = 'Score: 0';
document.body.appendChild(scoreDiv);

// --- Game state ---
let enemies = [];
let gameOver = false;
let score = 0;
let displayedScore = 0;
let lastSpawnTime = 0;
let attackCooldownTimer = 0;
let attackVisual = null;
const clock = new THREE.Clock();

// Starting position for reset
const startPos = new THREE.Vector3(0, 0, 0);

// --- Enemy spawning ---
function spawnInitialEnemies() {
    SPAWN_LOCATIONS.forEach((loc) => {
        const enemy = createEnemy(loc.x, loc.y);
        enemies.push(enemy);
        scene.add(enemy);
    });
}

function spawnEnemy() {
    const loc = SPAWN_LOCATIONS[Math.floor(Math.random() * SPAWN_LOCATIONS.length)];
    const enemy = createEnemy(loc.x, loc.y);
    enemies.push(enemy);
    scene.add(enemy);
}

// --- Collision detection ---
// Reusable temporary vector to avoid GC pressure
const tempVec = new THREE.Vector3();

/**
 * Check collision between two objects using their collision radii.
 * Uses ground-plane (XY) distance only.
 */
function checkCollision(a, b) {
    const dx = a.position.x - b.position.x;
    const dy = a.position.y - b.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = (a.collisionRadius || 0) + (b.collisionRadius || 0);
    return dist < minDist;
}

/**
 * Check if a position (x, y) is too close to any enemy.
 * Uses MIN_PLAYER_TO_ENEMY_DISTANCE for player checks.
 * Uses MIN_ENEMY_TO_ENEMY_DISTANCE for enemy-to-enemy checks.
 */
function isPositionBlocked(x, y, excludeEnemy, minDistance) {
    for (const enemy of enemies) {
        if (enemy === excludeEnemy) continue;
        const dx = x - enemy.position.x;
        const dy = y - enemy.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < minDistance) {
            return true;
        }
    }
    return false;
}

function checkHouseCollision(position, radius) {
    for (const house of houses) {
        const dx = position.x - house.position.x;
        const dy = position.y - house.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = radius + (house.collisionRadius || 0);
        if (dist < minDist) {
            return true;
        }
    }
    return false;
}

// --- Attack system ---
function triggerAttack() {
    if (gameOver) return;
    const now = Date.now();
    const cooldown = getAttackCooldown();
    if (now - attackCooldownTimer < cooldown) return;

    attackCooldownTimer = now;

    // Get dynamic attack radius
    const radius = getAttackRadius();

    // Visual feedback: yellow circle around player
    if (attackVisual) {
        scene.remove(attackVisual);
    }

    const geometry = new THREE.CircleGeometry(radius, 32);
    const material = new THREE.MeshBasicMaterial({
        color: 0xffff00,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
    });
    attackVisual = new THREE.Mesh(geometry, material);
    attackVisual.rotation.x = -Math.PI / 2;
    attackVisual.position.set(player.position.x, player.position.y, 0.25);
    scene.add(attackVisual);

    // Remove visual after a short duration
    setTimeout(() => {
        if (attackVisual) {
            scene.remove(attackVisual);
            attackVisual = null;
        }
    }, 200);

    // Check for enemies within attack radius
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        const dx = enemy.position.x - player.position.x;
        const dy = enemy.position.y - player.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < radius + (enemy.collisionRadius || 0)) {
            // Remove enemy
            scene.remove(enemy);
            enemies.splice(i, 1);
            score += SCORE_PER_KILL;
            updateScoreUI();
        }
    }
}

// --- Game Over ---
function triggerGameOver() {
    if (gameOver) return;
    gameOver = true;

    // Hide player
    player.visible = false;

    // Show Game Over overlay
    const overlay = document.createElement('div');
    overlay.className = 'game-over';
    overlay.innerHTML = `
        <h1>GAME OVER</h1>
        <p>Score: ${Math.floor(score)}</p>
        <p>Press Space to restart</p>
    `;
    document.body.appendChild(overlay);
}

function resetGame() {
    // Clear enemies
    enemies.forEach((enemy) => scene.remove(enemy));
    enemies = [];

    // Reset player
    player.position.copy(startPos);
    player.visible = true;
    player.isMoving = false;
    player.progress = 0;
    if (player.inputQueue) {
        player.inputQueue.length = 0;
    }

    // Reset score
    score = 0;
    displayedScore = 0;
    updateScoreUI();

    // Reset game state
    gameOver = false;
    lastSpawnTime = 0;
    attackCooldownTimer = 0;

    // Remove Game Over overlay
    const overlay = document.querySelector('.game-over');
    if (overlay) overlay.remove();

    // Remove attack visual
    if (attackVisual) {
        scene.remove(attackVisual);
        attackVisual = null;
    }

    // Re-spawn enemies at corners
    spawnInitialEnemies();

    // Re-create houses
    if (housesGroup) {
        map.remove(housesGroup);
    }
    initHouses();
}

function updateScoreUI() {
    const currentScore = Math.floor(score);
    if (currentScore !== displayedScore) {
        displayedScore = currentScore;
        scoreDiv.textContent = `Score: ${displayedScore}`;
    }
}

// --- Difficulty scaling ---
/**
 * Calculate the difficulty factor based on the current score.
 * Formula: difficultyFactor = 1 + score * COMPLEXITY_GROWTH_RATE
 * @returns {number} The difficulty factor (>= 1).
 */
function getDifficultyFactor() {
    return 1 + Math.max(0, score) * COMPLEXITY_GROWTH_RATE;
}

/**
 * Calculate the effective enemy speed multiplier.
 * Scales more aggressively than player speed to maintain challenge.
 * @returns {number} The enemy speed multiplier (>= 1).
 */
function getEnemySpeedMultiplier() {
    // Enemy speed scales with difficulty factor, capped at MAX_ENEMY_SPEED
    const factor = getDifficultyFactor();
    const effectiveSpeed = ENEMY_SPEED * factor;
    return Math.min(effectiveSpeed / ENEMY_SPEED, MAX_ENEMY_SPEED / ENEMY_SPEED);
}

/**
 * Calculate the effective player speed multiplier.
 * Scales modestly to give the player a slight advantage.
 * @returns {number} The player speed multiplier (>= 1).
 */
function getPlayerSpeedMultiplier() {
    // Player speed scales at half the rate of enemy speed
    const factor = getDifficultyFactor();
    const playerMult = 1 + (factor - 1) * 0.5;
    return Math.min(playerMult, MAX_PLAYER_SPEED_MULT);
}

/**
 * Calculate the effective attack cooldown in milliseconds.
 * Decreases as difficulty increases, allowing more frequent attacks.
 * @returns {number} The attack cooldown in ms (between MIN and MAX).
 */
function getAttackCooldown() {
    const factor = getDifficultyFactor();
    // Reduce cooldown as difficulty increases
    const cooldown = ATTACK_COOLDOWN / factor;
    return Math.max(MIN_ATTACK_COOLDOWN, Math.min(MAX_ATTACK_COOLDOWN, cooldown));
}

/**
 * Calculate the effective attack radius.
 * Slightly increases as difficulty increases.
 * @returns {number} The attack radius (between MIN and MAX).
 */
function getAttackRadius() {
    const factor = getDifficultyFactor();
    // Increase radius slightly with difficulty
    const radius = ATTACK_RADIUS * (1 + (factor - 1) * 0.3);
    return Math.max(MIN_ATTACK_RADIUS, Math.min(MAX_ATTACK_RADIUS, radius));
}

/**
 * Calculate the effective spawn delay in milliseconds.
 * Decreases as difficulty increases, spawning enemies more frequently.
 * @returns {number} The spawn delay in ms (between MIN and MAX).
 */
function getSpawnDelay() {
    const factor = getDifficultyFactor();
    // Reduce spawn delay as difficulty increases
    const delay = SPAWN_DELAY / factor;
    return Math.max(MIN_SPAWN_DELAY, Math.min(MAX_SPAWN_DELAY, delay));
}

// --- Keyboard handler for attack & reset ---
window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') {
        event.preventDefault();
        if (event.repeat) return; // Ignore key-repeat to prevent spam attacks
        if (gameOver) {
            resetGame();
        } else {
            triggerAttack();
        }
    }
});

// --- Responsive resizing ---
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// --- Initialize houses asynchronously ---
async function initHouses() {
    housesGroup = await createHouses(HOUSE_COUNT);
    houses = housesGroup.houses || [];
    // Add houses to the map group as per spec
    map.add(housesGroup);
}

// --- Start the game ---
spawnInitialEnemies();
initHouses();

// --- Render loop ---
renderer.setAnimationLoop(() => {
    const delta = clock.getDelta();
    const cappedDelta = Math.min(delta, 0.1);

    if (!gameOver) {
        // Update player movement with collision checking
        const playerSpeedMult = getPlayerSpeedMultiplier();
        const effectiveJumpDuration = getEffectiveJumpDuration(playerSpeedMult);
        const playerBeforeX = player.position.x;
        const playerBeforeY = player.position.y;
        player.update(cappedDelta, effectiveJumpDuration);

        // Check if player moved into a house or enemy — revert if blocked
        let playerBlocked = false;

        // Check house collision
        if (checkHouseCollision(player.position, player.collisionRadius)) {
            playerBlocked = true;
        }

        // Check enemy collision — block player from moving into enemies
        if (!playerBlocked && isPositionBlocked(player.position.x, player.position.y, null, MIN_PLAYER_TO_ENEMY_DISTANCE)) {
            playerBlocked = true;
        }

        if (playerBlocked) {
            player.position.x = playerBeforeX;
            player.position.y = playerBeforeY;
        }

        // Update enemies - they chase the player to trigger Game Over
        // Enemy-vs-enemy collision blocking is kept to prevent overlap,
        // house collision blocking prevents enemies from passing through houses,
        // but enemies must be able to reach the player to trigger Game Over.
        const enemySpeedMult = getEnemySpeedMultiplier();
        for (const enemy of enemies) {
            // Calculate intended new position before applying movement
            const oldX = enemy.position.x;
            const oldY = enemy.position.y;

            updateEnemy(enemy, player.position, cappedDelta, enemySpeedMult);

            // Check if the new position is blocked by another enemy
            let blocked = isPositionBlocked(enemy.position.x, enemy.position.y, enemy, MIN_ENEMY_TO_ENEMY_DISTANCE);

            // Check if the new position is inside a house
            if (!blocked && checkHouseCollision(enemy.position, enemy.collisionRadius || 0)) {
                blocked = true;
            }

            // If blocked, revert to previous position
            if (blocked) {
                enemy.position.x = oldX;
                enemy.position.y = oldY;
            }
        }

        // Continuous player vs enemy collision check (triggers Game Over)
        // This runs every frame, even when the player is standing still.
        // Enemies are allowed to reach the player — this is how Game Over triggers.
        for (const enemy of enemies) {
            if (checkCollision(player, enemy)) {
                triggerGameOver();
                break;
            }
        }

        // Update score (survival time)
        score += SCORE_PER_SECOND * cappedDelta;
        updateScoreUI();

        // Spawn new enemies periodically
        const elapsed = clock.getElapsedTime() * 1000;
        if (elapsed - lastSpawnTime > getSpawnDelay()) {
            spawnEnemy();
            lastSpawnTime = elapsed;
        }
    }

    // Render
    renderer.render(scene, camera);
});

