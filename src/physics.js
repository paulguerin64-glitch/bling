import * as CANNON from 'cannon-es';
import { LANE, BALL, PIN, getPinPositions } from './scene.js';

/**
 * Crée le monde physique avec gravité réaliste
 */
export function createWorld() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0),
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 12;
  world.defaultContactMaterial.contactEquationStiffness = 1e7;
  world.defaultContactMaterial.contactEquationRelaxation = 4;

  // Matériaux
  const laneMat = new CANNON.Material('lane');
  const ballMat = new CANNON.Material('ball');
  const pinMat = new CANNON.Material('pin');
  const gutterMat = new CANNON.Material('gutter');

  // Boule sur piste : faible friction (huilée)
  world.addContactMaterial(new CANNON.ContactMaterial(ballMat, laneMat, {
    friction: 0.04,
    restitution: 0.15,
  }));

  // Boule sur dalot : friction modérée
  world.addContactMaterial(new CANNON.ContactMaterial(ballMat, gutterMat, {
    friction: 0.2,
    restitution: 0.1,
  }));

  // Boule sur quille : peu de friction, beaucoup de transfert d'énergie
  world.addContactMaterial(new CANNON.ContactMaterial(ballMat, pinMat, {
    friction: 0.08,
    restitution: 0.55,
  }));

  // Quille sur quille : élastique (effet domino)
  world.addContactMaterial(new CANNON.ContactMaterial(pinMat, pinMat, {
    friction: 0.1,
    restitution: 0.5,
  }));

  // Quille sur piste : friction forte (les quilles glissent peu)
  world.addContactMaterial(new CANNON.ContactMaterial(pinMat, laneMat, {
    friction: 0.35,
    restitution: 0.2,
  }));

  return { world, materials: { laneMat, ballMat, pinMat, gutterMat } };
}

/**
 * Crée les corps physiques de la piste (sol, dalots, murs)
 */
export function createLaneBodies(world, materials) {
  const bodies = [];

  // Plateau de la piste (kinematic, infiniment rigide)
  const lane = new CANNON.Body({
    mass: 0,
    material: materials.laneMat,
    shape: new CANNON.Box(new CANNON.Vec3(LANE.WIDTH / 2, 0.03, LANE.LENGTH / 2)),
  });
  lane.position.set(0, 0, LANE.LENGTH / 2);
  world.addBody(lane);
  bodies.push(lane);

  // Zone d'approche (avant la ligne de faute)
  const approach = new CANNON.Body({
    mass: 0,
    material: materials.laneMat,
    shape: new CANNON.Box(new CANNON.Vec3(
      (LANE.WIDTH + LANE.GUTTER_WIDTH * 2) / 2,
      0.03,
      LANE.APPROACH / 2,
    )),
  });
  approach.position.set(0, 0, -LANE.APPROACH / 2);
  world.addBody(approach);
  bodies.push(approach);

  // Pin deck (extension)
  const pinDeck = new CANNON.Body({
    mass: 0,
    material: materials.laneMat,
    shape: new CANNON.Box(new CANNON.Vec3((LANE.WIDTH + LANE.GUTTER_WIDTH * 2) / 2, 0.03, 0.75)),
  });
  pinDeck.position.set(0, 0, LANE.LENGTH + 0.5);
  world.addBody(pinDeck);
  bodies.push(pinDeck);

  // Dalots gauche/droit (forme en U approximée par un sol bas)
  for (const side of [-1, 1]) {
    const gutter = new CANNON.Body({
      mass: 0,
      material: materials.gutterMat,
      shape: new CANNON.Box(new CANNON.Vec3(LANE.GUTTER_WIDTH / 2, 0.05, LANE.LENGTH / 2)),
    });
    gutter.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH / 2),
      -0.06,
      LANE.LENGTH / 2
    );
    world.addBody(gutter);
    bodies.push(gutter);

    // Mur extérieur du dalot
    const outerWall = new CANNON.Body({
      mass: 0,
      material: materials.gutterMat,
      shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.15, LANE.LENGTH / 2)),
    });
    outerWall.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH + 0.025),
      0.05,
      LANE.LENGTH / 2
    );
    world.addBody(outerWall);
    bodies.push(outerWall);
  }

  // Mur de fond (pour bloquer la boule)
  const backWall = new CANNON.Body({
    mass: 0,
    material: materials.laneMat,
    shape: new CANNON.Box(new CANNON.Vec3(4, 2, 0.15)),
  });
  backWall.position.set(0, 1, LANE.LENGTH + 1.5);
  world.addBody(backWall);
  bodies.push(backWall);

  // Murs latéraux du pin deck (kickbacks)
  for (const side of [-1, 1]) {
    const kb = new CANNON.Body({
      mass: 0,
      material: materials.laneMat,
      shape: new CANNON.Box(new CANNON.Vec3(0.075, 0.6, 0.7)),
    });
    kb.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH + 0.075),
      0.6,
      LANE.LENGTH + 0.5
    );
    world.addBody(kb);
    bodies.push(kb);
  }

  return bodies;
}

/**
 * Crée le corps physique de la boule
 */
export function createBallBody(world, materials) {
  const body = new CANNON.Body({
    mass: BALL.MASS,
    material: materials.ballMat,
    shape: new CANNON.Sphere(BALL.RADIUS),
    linearDamping: 0.05,
    angularDamping: 0.05,
    allowSleep: true,
    sleepSpeedLimit: 0.05,
    sleepTimeLimit: 0.5,
  });
  body.position.set(0, BALL.RADIUS + 0.03, -1.5);
  world.addBody(body);
  return body;
}

/**
 * Crée les 10 quilles avec leurs corps physiques
 * Une quille = cylindre composé pour bien simuler le centre de gravité
 */
export function createPinBodies(world, materials) {
  const positions = getPinPositions();
  const pins = [];

  positions.forEach((pos) => {
    const body = new CANNON.Body({
      mass: PIN.MASS,
      material: materials.pinMat,
      linearDamping: 0.1,
      angularDamping: 0.15,
      allowSleep: true,
      sleepSpeedLimit: 0.08,
      sleepTimeLimit: 0.5,
    });

    // Cylindre principal pour le ventre
    const bellyShape = new CANNON.Cylinder(
      PIN.RADIUS_BELLY * 0.95,
      PIN.RADIUS_BASE * 1.2,
      PIN.HEIGHT * 0.45,
      12
    );
    body.addShape(bellyShape, new CANNON.Vec3(0, PIN.HEIGHT * 0.225, 0));

    // Cylindre fin pour le cou
    const neckShape = new CANNON.Cylinder(
      PIN.RADIUS_NECK,
      PIN.RADIUS_BELLY * 0.95,
      PIN.HEIGHT * 0.25,
      8
    );
    body.addShape(neckShape, new CANNON.Vec3(0, PIN.HEIGHT * 0.575, 0));

    // Sphère pour la tête
    const headShape = new CANNON.Sphere(PIN.RADIUS_HEAD);
    body.addShape(headShape, new CANNON.Vec3(0, PIN.HEIGHT * 0.85, 0));

    body.position.set(pos.x, 0.04, pos.z);
    body.userData = { pinId: pos.id, originalPos: { x: pos.x, z: pos.z } };

    world.addBody(body);
    pins.push(body);
  });

  return pins;
}

/**
 * Détecte si une quille est tombée
 * Critère : inclinaison > ~25° OU déplacement > 8cm
 */
export function isPinDown(pinBody) {
  const upVec = new CANNON.Vec3(0, 1, 0);
  const localUp = new CANNON.Vec3(0, 1, 0);
  pinBody.quaternion.vmult(localUp, localUp);
  const dot = localUp.dot(upVec);

  if (dot < 0.9) return true;       // incliné de plus de ~25°

  const op = pinBody.userData.originalPos;
  const dx = pinBody.position.x - op.x;
  const dz = pinBody.position.z - op.z;
  const distSq = dx * dx + dz * dz;
  if (distSq > 0.08 * 0.08) return true;

  return false;
}

/**
 * Vérifie si tous les corps sont au repos
 */
export function isAllAtRest(bodies, threshold = 0.15) {
  for (const b of bodies) {
    if (b.sleepState === CANNON.Body.SLEEPING) continue;
    const v = b.velocity.length();
    const w = b.angularVelocity.length();
    if (v > threshold || w > threshold) return false;
  }
  return true;
}

/**
 * Réinitialise une boule à sa position de départ
 */
export function resetBall(ballBody, x = 0) {
  ballBody.velocity.set(0, 0, 0);
  ballBody.angularVelocity.set(0, 0, 0);
  ballBody.position.set(x, BALL.RADIUS + 0.03, -1.5);
  ballBody.quaternion.set(0, 0, 0, 1);
  ballBody.wakeUp();
}

/**
 * Repositionne les quilles selon une liste à conserver (ids restant debout)
 */
export function setupPins(pinBodies, keepIds = null) {
  pinBodies.forEach((pin) => {
    const id = pin.userData.pinId;
    const op = pin.userData.originalPos;
    if (keepIds && !keepIds.has(id)) {
      // Cette quille était tombée, on la cache loin
      pin.position.set(0, -10, 0);
      pin.velocity.set(0, 0, 0);
      pin.angularVelocity.set(0, 0, 0);
      pin.quaternion.set(0, 0, 0, 1);
      pin.sleep();
      pin.userData.knockedDown = true;
      return;
    }
    pin.position.set(op.x, 0.04, op.z);
    pin.quaternion.set(0, 0, 0, 1);
    pin.velocity.set(0, 0, 0);
    pin.angularVelocity.set(0, 0, 0);
    pin.userData.knockedDown = false;
    pin.wakeUp();
  });
}
