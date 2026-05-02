import * as THREE from 'three';
import { LANE } from './scene.js';

/**
 * Contrôleur de caméra avec plusieurs vues :
 *  - PLAYER  : vue 3e personne derrière le joueur
 *  - BROADCAST : vue cinématique latérale
 *  - BALL    : caméra qui suit la boule
 *  - PINS    : zoom sur les quilles
 *  - TOP     : vue de dessus
 */
export class CameraController {
  constructor(camera) {
    this.camera = camera;
    this.modes = ['PLAYER', 'BROADCAST', 'BALL', 'PINS', 'TOP'];
    this.modeIdx = 0;
    this.target = new THREE.Vector3(0, 0.2, LANE.LENGTH);
    this.smoothPos = new THREE.Vector3();
    this.smoothLookAt = new THREE.Vector3();
    this.smoothPos.copy(camera.position);
    this.smoothLookAt.copy(this.target);

    this.ballMesh = null;        // référence pour le mode BALL
    this.shake = 0;
  }

  setBallMesh(mesh) { this.ballMesh = mesh; }

  cycleMode() {
    this.modeIdx = (this.modeIdx + 1) % this.modes.length;
    return this.modes[this.modeIdx];
  }

  getMode() { return this.modes[this.modeIdx]; }

  triggerShake(amount = 0.05) { this.shake = amount; }

  update(dt, ballPos = null, phase = 'AIMING') {
    let desiredPos = new THREE.Vector3();
    let desiredLook = new THREE.Vector3();
    const mode = this.modes[this.modeIdx];

    switch (mode) {
      case 'PLAYER':
        desiredPos.set(0, 1.7, -3.2);
        desiredLook.set(0, 0.3, LANE.LENGTH);
        break;
      case 'BROADCAST':
        desiredPos.set(2.8, 1.4, 1.5);
        desiredLook.set(0, 0.3, LANE.LENGTH);
        break;
      case 'BALL':
        if (ballPos) {
          desiredPos.set(ballPos.x - 0.4, 0.6, ballPos.z - 1.2);
          desiredLook.set(ballPos.x, 0.1, ballPos.z + 2);
        } else {
          desiredPos.set(0, 1.5, -2);
          desiredLook.set(0, 0.3, LANE.LENGTH);
        }
        break;
      case 'PINS':
        desiredPos.set(0, 1.0, LANE.LENGTH - 3);
        desiredLook.set(0, 0.3, LANE.LENGTH + 0.5);
        break;
      case 'TOP':
        desiredPos.set(0, 8, LANE.LENGTH / 2 - 1);
        desiredLook.set(0, 0, LANE.LENGTH / 2 + 1);
        break;
    }

    // Lissage exponentiel
    const lerpFactor = 1 - Math.exp(-dt * 4);
    this.smoothPos.lerp(desiredPos, lerpFactor);
    this.smoothLookAt.lerp(desiredLook, lerpFactor);

    // Camera shake (sur strike etc.)
    if (this.shake > 0) {
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      this.camera.position.set(
        this.smoothPos.x + sx,
        this.smoothPos.y + sy,
        this.smoothPos.z
      );
      this.shake *= 0.9;
      if (this.shake < 0.001) this.shake = 0;
    } else {
      this.camera.position.copy(this.smoothPos);
    }
    this.camera.lookAt(this.smoothLookAt);
  }
}
