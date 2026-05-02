import * as THREE from 'three';
import { LANE, BALL } from './scene.js';

/**
 * Système de contrôles : visée, puissance (oscillante), effet
 *
 * États :
 *   AIMING   → flèches gauche/droite déplacent la position de départ + angle
 *   POWER    → barre oscillante de puissance, ESPACE pour valider
 *   THROWN   → boule lancée, on attend qu'elle s'arrête
 *   RESET    → animation de reset
 */

export class BowlingControls {
  constructor(scene) {
    this.scene = scene;

    // État
    this.phase = 'AIMING';
    this.aimX = 0;                         // décalage horizontal (-0.5 à 0.5)
    this.aimAngle = 0;                     // angle en radians (-0.15 à 0.15)
    this.spin = 0;                         // -1 (gauche) à +1 (droite)
    this.power = 0;                        // 0..1
    this.powerDirection = 1;
    this.powerSpeed = 1.6;                 // cycles par seconde environ

    // Touches
    this.keys = new Set();
    this.spacePressed = false;

    // Mire visuelle
    this.aimLine = this._createAimLine();
    scene.add(this.aimLine);

    // Indicateur de position de départ
    this.startMarker = this._createStartMarker();
    scene.add(this.startMarker);

    // Listeners
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));

    this.onLaunch = null;        // callback (vx, vz, spin) => void
    this.onCameraToggle = null;
    this.onReset = null;
  }

  _createAimLine() {
    const group = new THREE.Group();

    // Ligne pointillée animée
    const points = [];
    const numPoints = 80;
    for (let i = 0; i <= numPoints; i++) {
      points.push(new THREE.Vector3(0, 0.05, i * (LANE.LENGTH / numPoints)));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineDashedMaterial({
      color: 0xff8800,
      dashSize: 0.15,
      gapSize: 0.15,
      transparent: true,
      opacity: 0.6,
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    group.add(line);

    // Petite cible au bout de la mire
    const target = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.15, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffaa00,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      })
    );
    target.rotation.x = -Math.PI / 2;
    target.position.set(0, 0.05, LANE.LENGTH);
    group.add(target);
    group.userData = { target };

    return group;
  }

  _createStartMarker() {
    const geo = new THREE.RingGeometry(BALL.RADIUS, BALL.RADIUS + 0.02, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00ff88,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.04, -1.5);
    return mesh;
  }

  _onKeyDown(e) {
    const code = e.code;
    this.keys.add(code);

    if (code === 'KeyC' && this.onCameraToggle) {
      this.onCameraToggle();
    }
    if (code === 'KeyR' && this.onReset) {
      this.onReset();
    }

    if (code === 'Space') {
      e.preventDefault();
      if (this.phase === 'AIMING') {
        this.phase = 'POWER';
        this.power = 0;
        this.powerDirection = 1;
      } else if (this.phase === 'POWER') {
        this._launch();
      }
    }
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _launch() {
    // Calcul de la vélocité initiale en fonction de la puissance
    const minSpeed = 6;
    const maxSpeed = 14;
    const speed = minSpeed + this.power * (maxSpeed - minSpeed);

    // Direction (avec angle de visée)
    const dirX = Math.sin(this.aimAngle);
    const dirZ = Math.cos(this.aimAngle);

    const vx = dirX * speed;
    const vz = dirZ * speed;

    // L'effet (spin) sera appliqué comme vitesse angulaire autour de Y
    // + un peu de torque latéral pour la trajectoire courbe
    const angularY = -this.spin * 18;     // tour/sec autour de l'axe vertical
    const angularX = -speed / BALL.RADIUS; // roulement avant naturel

    if (this.onLaunch) {
      this.onLaunch({
        vx, vz,
        startX: this.aimX,
        spin: this.spin,
        angularY,
        angularX,
        power: this.power,
      });
    }

    this.phase = 'THROWN';
    this.aimLine.visible = false;
    this.startMarker.visible = false;
  }

  /**
   * Mise à jour à chaque frame
   */
  update(dt) {
    if (this.phase === 'AIMING') {
      this._updateAiming(dt);
    } else if (this.phase === 'POWER') {
      this._updatePower(dt);
    }
    this._updateAimLine();
  }

  _updateAiming(dt) {
    const speed = 0.6;
    const angSpeed = 0.4;
    const spinSpeed = 1.8;

    if (this.keys.has('ArrowLeft')) {
      this.aimX = Math.max(-0.4, this.aimX - speed * dt);
    }
    if (this.keys.has('ArrowRight')) {
      this.aimX = Math.min(0.4, this.aimX + speed * dt);
    }
    if (this.keys.has('ArrowUp')) {
      this.aimAngle = Math.max(-0.15, this.aimAngle - angSpeed * dt);
    }
    if (this.keys.has('ArrowDown')) {
      this.aimAngle = Math.min(0.15, this.aimAngle + angSpeed * dt);
    }
    if (this.keys.has('KeyA')) {
      this.spin = Math.max(-1, this.spin - spinSpeed * dt);
    }
    if (this.keys.has('KeyD')) {
      this.spin = Math.min(1, this.spin + spinSpeed * dt);
    }
    // Réinitialiser le spin si pas de touche
    if (!this.keys.has('KeyA') && !this.keys.has('KeyD')) {
      // Pas de retour automatique : on garde l'effet réglé
    }
  }

  _updatePower(dt) {
    this.power += this.powerDirection * this.powerSpeed * dt;
    if (this.power >= 1) {
      this.power = 1;
      this.powerDirection = -1;
    } else if (this.power <= 0) {
      this.power = 0;
      this.powerDirection = 1;
    }
  }

  _updateAimLine() {
    if (this.phase === 'AIMING' || this.phase === 'POWER') {
      this.aimLine.visible = true;
      this.startMarker.visible = true;

      this.aimLine.position.x = this.aimX;
      this.aimLine.rotation.y = -this.aimAngle;

      this.startMarker.position.x = this.aimX;

      // Couleur selon la puissance
      if (this.phase === 'POWER') {
        const target = this.aimLine.userData.target;
        const c = new THREE.Color().setHSL(0.3 - this.power * 0.3, 1, 0.55);
        this.aimLine.children[0].material.color = c;
        target.material.color = c;
      } else {
        const c = new THREE.Color(0xff8800);
        this.aimLine.children[0].material.color = c;
        this.aimLine.userData.target.material.color = new THREE.Color(0xffaa00);
      }
    } else {
      this.aimLine.visible = false;
      this.startMarker.visible = false;
    }
  }

  /**
   * Reprend la phase de visée pour le prochain lancer
   */
  resumeAiming() {
    this.phase = 'AIMING';
    this.power = 0;
    this.powerDirection = 1;
    this.aimLine.visible = true;
    this.startMarker.visible = true;
  }

  setThrown() {
    this.phase = 'THROWN';
    this.aimLine.visible = false;
    this.startMarker.visible = false;
  }
}
