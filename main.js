import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createScene, createCamera, createRenderer, setupLighting,
  buildBowlingAlley, createBallMesh, createPinMesh, getPinPositions,
  LANE, BALL, PIN,
} from './src/scene.js';
import {
  createWorld, createLaneBodies, createBallBody, createPinBodies,
  isPinDown, isAllAtRest, resetBall, setupPins,
} from './src/physics.js';
import { BowlingScore } from './src/scoring.js';
import { BowlingControls } from './src/controls.js';
import { CameraController } from './src/camera-controller.js';
import { UI } from './src/ui.js';
import { AudioEngine } from './src/audio.js';

/* ===== ETAT GLOBAL ===== */
const state = {
  phase: 'AIMING',     // AIMING | THROWN | SETTLING | SETUP | OVER
  knockedThisRoll: new Set(),     // ids de quilles tombées CE lancer
  knockedThisFrame: new Set(),    // ids tombées dans cette frame
  settleTimer: 0,
  settleDuration: 3.5,            // sec max d'attente avant reset
  ballInPlay: false,
  pinHitCooldowns: new Map(),
};

/* ===== INIT ===== */
const ui = new UI();
const audio = new AudioEngine();
ui.setLoaderText('Construction de la piste...');

const canvas = document.getElementById('canvas');
const scene = createScene();
const camera = createCamera();
const renderer = createRenderer(canvas);

setupLighting(scene);
const alleyGroup = buildBowlingAlley(scene);

ui.setLoaderText('Initialisation de la physique...');

const { world, materials } = createWorld();
const laneBodies = createLaneBodies(world, materials);
const ballBody = createBallBody(world, materials);
const pinBodies = createPinBodies(world, materials);

ui.setLoaderText('Création des modèles...');

// Mesh boule
const ballMesh = createBallMesh();
ballMesh.position.copy(ballBody.position);
scene.add(ballMesh);

// Mesh quilles
const pinMeshes = pinBodies.map(() => {
  const m = createPinMesh();
  scene.add(m);
  return m;
});

// Sync initial
syncMeshes();

/* ===== CONTROLES ===== */
const controls = new BowlingControls(scene);
const cameraCtrl = new CameraController(camera);
cameraCtrl.setBallMesh(ballMesh);

const score = new BowlingScore();

/* ===== EVENEMENTS ===== */
controls.onLaunch = (params) => {
  audio.unlock();
  audio.ballDrop();
  launchBall(params);
};

controls.onCameraToggle = () => {
  const mode = cameraCtrl.cycleMode();
  ui.showPhase(`CAMÉRA : ${mode}`);
  audio.beep(800, 0.06);
  setTimeout(() => ui.showPhase(''), 1200);
};

controls.onReset = () => {
  if (state.phase === 'AIMING') {
    // Reset complet de la partie
    audio.beep(400, 0.1);
    score.reset();
    state.knockedThisFrame.clear();
    state.knockedThisRoll.clear();
    setupPins(pinBodies, null);
    syncMeshes();
    updateUI();
    ui.showMessage('NEW GAME', 'spare', 1200);
  }
};

document.getElementById('btn-camera').addEventListener('click', () => {
  controls.onCameraToggle();
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (confirm('Démarrer une nouvelle partie ?')) {
    score.reset();
    state.knockedThisFrame.clear();
    state.knockedThisRoll.clear();
    state.phase = 'AIMING';
    setupPins(pinBodies, null);
    resetBall(ballBody, 0);
    controls.resumeAiming();
    syncMeshes();
    updateUI();
    audio.beep(500, 0.1);
  }
});

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ===== COLLISIONS ===== */
ballBody.addEventListener('collide', (event) => {
  const other = event.body;
  const isPin = pinBodies.includes(other);
  if (isPin) {
    const id = other.userData.pinId;
    const lastHit = state.pinHitCooldowns.get(id) || 0;
    const now = performance.now();
    if (now - lastHit < 80) return;
    state.pinHitCooldowns.set(id, now);

    const speed = ballBody.velocity.length();
    audio.pinHit(Math.min(1, speed / 12));
  }
});

// Détecte les collisions entre quilles
pinBodies.forEach((pin, i) => {
  pin.addEventListener('collide', (event) => {
    if (!pinBodies.includes(event.body)) return;
    const id1 = pin.userData.pinId;
    const id2 = event.body.userData.pinId;
    if (id1 >= id2) return;     // évite les doublons
    const key = `${id1}-${id2}`;
    const lastHit = state.pinHitCooldowns.get(key) || 0;
    const now = performance.now();
    if (now - lastHit < 100) return;
    state.pinHitCooldowns.set(key, now);

    const v = event.contact.getImpactVelocityAlongNormal();
    if (Math.abs(v) > 0.6) {
      audio.pinHit(Math.min(1, Math.abs(v) / 5) * 0.6);
    }
  });
});

/* ===== LANCEMENT DE LA BOULE ===== */
function launchBall(params) {
  resetBall(ballBody, params.startX);
  // Vélocité linéaire
  ballBody.velocity.set(params.vx, 0, params.vz);
  // Roulement avant
  ballBody.angularVelocity.set(params.angularX, params.angularY, 0);
  ballBody.wakeUp();

  state.phase = 'THROWN';
  state.ballInPlay = true;
  state.knockedThisRoll.clear();
  state.settleTimer = 0;

  // Bascule la caméra en mode BALL pour les premiers lancers
  if (cameraCtrl.getMode() === 'PLAYER') {
    cameraCtrl.modeIdx = cameraCtrl.modes.indexOf('BROADCAST');
  }
}

/* ===== APPLICATION DE L'EFFET (HOOK BALL) ===== */
function applyBallSpin() {
  if (!state.ballInPlay) return;
  if (state.phase !== 'THROWN') return;

  const speed = Math.sqrt(ballBody.velocity.x ** 2 + ballBody.velocity.z ** 2);
  if (speed < 1) return;
  if (ballBody.position.z < 0) return;
  if (ballBody.position.z > LANE.LENGTH - 1) return;

  // Force latérale proportionnelle à l'effet et inverse à la zone d'huile
  // Sur les premiers 60% de la piste, peu d'effet (huilée), sur les 40% derniers, l'effet prend
  const t = ballBody.position.z / LANE.LENGTH;
  let curveStrength = 0;
  if (t > 0.6) {
    curveStrength = (t - 0.6) / 0.4;       // 0..1
  }
  const angY = ballBody.angularVelocity.y;
  const lateralForce = -angY * curveStrength * 1.3;     // négatif car right-hand rule

  // Limite la zone (boule sur la piste, pas dans le dalot)
  if (Math.abs(ballBody.position.x) < LANE.WIDTH / 2 - BALL.RADIUS) {
    ballBody.applyForce(
      new CANNON.Vec3(lateralForce * BALL.MASS, 0, 0),
      ballBody.position
    );
  }
}

/* ===== FIN DU LANCER ===== */
function checkSettled(dt) {
  if (state.phase !== 'THROWN') return;

  state.settleTimer += dt;

  // La boule est sortie de la piste (gutter, ou passée les pins)
  const ballOutOfPlay =
    ballBody.position.z > LANE.LENGTH + 1.0 ||
    Math.abs(ballBody.position.x) > LANE.WIDTH / 2 + LANE.GUTTER_WIDTH * 0.8;

  // Vérifie si tout est calme
  const restBodies = [ballBody, ...pinBodies.filter(p => p.position.y > -1)];
  const atRest = isAllAtRest(restBodies, 0.18);

  // On considère le lancer terminé si :
  //  - tout est immobile
  //  - OU le timer maxi est dépassé
  //  - OU la boule est dans le dalot ET au calme
  const timeout = state.settleTimer > state.settleDuration;
  const ballGutter = (ballBody.position.z > 2 && Math.abs(ballBody.position.x) > LANE.WIDTH / 2 + 0.05);

  if ((atRest && state.settleTimer > 1.0) || timeout) {
    finalizeRoll();
  }
}

function finalizeRoll() {
  state.phase = 'SETTLING';

  // Compte les quilles tombées CE lancer
  let downThisRoll = 0;
  const downIds = new Set(state.knockedThisFrame);

  pinBodies.forEach((pin) => {
    if (pin.position.y < -1) {
      // Déjà cachée (tombée d'un lancer précédent)
      return;
    }
    if (isPinDown(pin)) {
      downIds.add(pin.userData.pinId);
    }
  });

  downThisRoll = downIds.size - state.knockedThisFrame.size;
  state.knockedThisFrame = downIds;

  // Cas spécial : gutter ball (boule allée dans le dalot)
  const wasGutter = Math.abs(ballBody.position.x) > LANE.WIDTH / 2 + 0.05 && downThisRoll === 0;

  // Enregistre dans le score
  const pinsToSetupBefore = score.pinsToSetup();
  const pinsKnocked = Math.min(downThisRoll, pinsToSetupBefore);

  const result = score.addRoll(pinsKnocked);

  audio.stopRoll();

  // Effets visuels / sonores
  if (result.event === 'strike') {
    audio.strikeFanfare();
    cameraCtrl.triggerShake(0.08);
    ui.showMessage('STRIKE!', 'strike', 1800);
  } else if (result.event === 'spare') {
    audio.beep(700, 0.15);
    setTimeout(() => audio.beep(900, 0.2), 150);
    ui.showMessage('SPARE!', 'spare', 1500);
  } else if (wasGutter) {
    audio.gutterSound();
    ui.showMessage('GUTTER', 'gutter', 1200);
  } else if (pinsKnocked === 0) {
    ui.showMessage('AÏE...', 'gutter', 1000);
  }

  updateUI();

  // Préparer le prochain lancer
  setTimeout(() => prepareNextRoll(result), 1800);
}

function prepareNextRoll(result) {
  if (result.gameOver) {
    state.phase = 'OVER';
    showFinalScore();
    return;
  }

  // Quels pins remettre debout ?
  const isLast = score.currentFrame === 9;
  const isFirstRoll = score.currentRoll === 0;
  const keepStanding = score.shouldKeepStandingPins();

  let keepIds = null;        // null = tout remettre

  if (keepStanding) {
    // On garde les quilles encore debout (2e lancer après un open)
    const standing = new Set();
    pinBodies.forEach((p) => {
      if (p.position.y > -1 && !state.knockedThisFrame.has(p.userData.pinId)) {
        standing.add(p.userData.pinId);
      }
    });
    keepIds = standing;
  } else {
    // Reset complet (strike, spare, ou nouvelle frame)
    state.knockedThisFrame.clear();
  }

  setupPins(pinBodies, keepIds);
  resetBall(ballBody, controls.aimX);
  syncMeshes();

  state.phase = 'AIMING';
  state.ballInPlay = false;
  controls.resumeAiming();
  updateUI();
}

function showFinalScore() {
  const total = score.getTotal();
  let msg = 'FIN DE PARTIE';
  let type = 'spare';
  if (total === 300) { msg = 'PERFECT 300!'; type = 'strike'; }
  else if (total >= 200) { msg = 'EXCELLENT!'; type = 'strike'; }
  else if (total >= 150) { msg = 'BIEN JOUÉ!'; type = 'spare'; }
  ui.showMessage(`${msg} - ${total}`, type, 4000);
  audio.strikeFanfare();
}

/* ===== SYNCHRONISATION MESH ↔ BODY ===== */
function syncMeshes() {
  ballMesh.position.copy(ballBody.position);
  ballMesh.quaternion.copy(ballBody.quaternion);

  pinBodies.forEach((body, i) => {
    pinMeshes[i].position.copy(body.position);
    pinMeshes[i].quaternion.copy(body.quaternion);
    // Cache visuellement les quilles enlevées
    pinMeshes[i].visible = body.position.y > -1;
  });
}

/* ===== UI ===== */
function updateUI() {
  ui.updateScoreboard({
    frames: score.frames,
    currentFrame: score.currentFrame,
    currentRoll: score.currentRoll,
    gameOver: score.gameOver,
    total: score.getTotal(),
  });
}

/* ===== BOUCLE PRINCIPALE ===== */
const clock = new THREE.Clock();
const FIXED_DT = 1 / 120;
let accumulator = 0;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  accumulator += dt;

  // Physique à pas fixe
  while (accumulator >= FIXED_DT) {
    applyBallSpin();
    world.step(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  syncMeshes();

  // Roulement audio
  if (state.phase === 'THROWN' && ballBody.position.z > 0 && ballBody.position.z < LANE.LENGTH) {
    const speed = ballBody.velocity.length();
    audio.rollNoise(Math.min(1, speed / 12));
  } else {
    audio.stopRoll();
  }

  // Logique de jeu
  controls.update(dt);
  checkSettled(dt);

  // Caméra
  cameraCtrl.update(dt, ballBody.position, state.phase);

  // UI temps réel
  ui.updatePower(controls.power);
  ui.updateSpin(controls.spin);
  ui.updateAim(controls.aimAngle);

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

// Démarre
updateUI();
ui.setLoaderText('Prêt !');
setTimeout(() => {
  ui.hideLoader();
  ui.showPhase('FRAME 1 - À VOUS DE JOUER');
  setTimeout(() => ui.showPhase(''), 2500);
  tick();
}, 600);
