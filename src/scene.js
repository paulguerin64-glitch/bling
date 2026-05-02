import * as THREE from 'three';

// Constantes du jeu (en mètres, échelle réaliste)
export const LANE = {
  LENGTH: 18.288,         // 60 pieds
  WIDTH: 1.0668,          // 42 pouces
  GUTTER_WIDTH: 0.235,    // largeur dalot
  APPROACH: 4.572,        // approche 15 pieds
  PIN_DIST_FROM_FOUL: 18.288,
  HEIGHT: 0.5,            // hauteur du plateau
};

export const BALL = {
  RADIUS: 0.108,          // 21,6cm de diamètre
  MASS: 7.26,             // ~16 livres
};

export const PIN = {
  HEIGHT: 0.381,          // 15 pouces
  RADIUS_BELLY: 0.0603,   // rayon du ventre
  RADIUS_BASE: 0.0254,
  RADIUS_NECK: 0.034,
  RADIUS_HEAD: 0.045,
  MASS: 1.5,
  SPACING: 0.305,         // 12 pouces entre pins
};

/**
 * Crée la scène 3D principale
 */
export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a14);
  scene.fog = new THREE.Fog(0x0a0a14, 25, 50);
  return scene;
}

/**
 * Crée la caméra de jeu
 */
export function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    0.1,
    200
  );
  camera.position.set(0, 1.7, -3);
  camera.lookAt(0, 0.5, LANE.LENGTH / 2);
  return camera;
}

/**
 * Crée le rendu WebGL avec ombres réalistes
 */
export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/**
 * Configure l'éclairage de la salle de bowling
 */
export function setupLighting(scene) {
  // Lumière ambiante très douce
  const ambient = new THREE.AmbientLight(0x404060, 0.35);
  scene.add(ambient);

  // Hémisphérique pour un peu de remplissage
  const hemi = new THREE.HemisphereLight(0xfff4d6, 0x1a1a2e, 0.25);
  scene.add(hemi);

  // Spots au-dessus de la piste (style salle de bowling)
  const spotPositions = [
    [0, 4, 2],
    [0, 4, 6],
    [0, 4, 10],
    [0, 4, 14],
    [0, 4, 17],
  ];

  spotPositions.forEach((pos, i) => {
    const spot = new THREE.SpotLight(0xfff0d0, 1.4, 12, Math.PI / 5, 0.4, 1.5);
    spot.position.set(pos[0], pos[1], pos[2]);
    spot.target.position.set(pos[0], 0, pos[2]);
    spot.castShadow = i >= 3;       // ombres uniquement près des pins
    spot.shadow.mapSize.width = 1024;
    spot.shadow.mapSize.height = 1024;
    spot.shadow.bias = -0.0005;
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 8;
    scene.add(spot);
    scene.add(spot.target);
  });

  // Lumière dramatique sur les pins
  const pinLight = new THREE.PointLight(0xffe0aa, 1.2, 6, 1.5);
  pinLight.position.set(0, 2.5, LANE.LENGTH - 0.5);
  scene.add(pinLight);

  // Néon arrière (ambiance)
  const neon1 = new THREE.PointLight(0xff3366, 0.6, 8);
  neon1.position.set(-3, 2.2, LANE.LENGTH + 1);
  scene.add(neon1);

  const neon2 = new THREE.PointLight(0x3366ff, 0.6, 8);
  neon2.position.set(3, 2.2, LANE.LENGTH + 1);
  scene.add(neon2);
}

/**
 * Crée une texture procédurale pour le bois verni de la piste
 */
function createLaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  // Fond bois clair
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#c89a64');
  grad.addColorStop(0.5, '#dba775');
  grad.addColorStop(1, '#b88858');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1024);

  // Lattes verticales (planches du bois)
  ctx.strokeStyle = 'rgba(60, 35, 15, 0.4)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }

  // Veines de bois (bruit horizontal)
  for (let i = 0; i < 200; i++) {
    ctx.strokeStyle = `rgba(${60 + Math.random() * 30}, ${30 + Math.random() * 20}, 10, ${0.05 + Math.random() * 0.15})`;
    ctx.lineWidth = 0.5 + Math.random();
    const y = Math.random() * 1024;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x < 256; x += 4) {
      ctx.lineTo(x, y + (Math.random() - 0.5) * 3);
    }
    ctx.stroke();
  }

  // Fléchettes de visée (arrows) à 4,5m du foul line
  ctx.fillStyle = 'rgba(40, 20, 10, 0.65)';
  const arrowY = 1024 * (4.5 / LANE.LENGTH);
  for (let i = -3; i <= 3; i++) {
    const x = 128 + i * 16;
    ctx.beginPath();
    ctx.moveTo(x, arrowY);
    ctx.lineTo(x - 5, arrowY + 18);
    ctx.lineTo(x + 5, arrowY + 18);
    ctx.closePath();
    ctx.fill();
  }

  // Points de visée (dots) sur la foul line
  for (let i = -3; i <= 3; i++) {
    const x = 128 + i * 16;
    ctx.beginPath();
    ctx.arc(x, 6, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Texture pour le sol des dalots (gutter)
 */
function createGutterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c2c2c';
  ctx.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = `rgba(${50 + Math.random() * 20}, ${50 + Math.random() * 20}, ${50 + Math.random() * 20}, 0.6)`;
    ctx.fillRect(Math.random() * 64, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  return tex;
}

/**
 * Construit la piste, dalots, approche, retour de boule, etc.
 */
export function buildBowlingAlley(scene) {
  const group = new THREE.Group();

  // ---------- PISTE PRINCIPALE ----------
  const laneTex = createLaneTexture();
  const laneMat = new THREE.MeshStandardMaterial({
    map: laneTex,
    roughness: 0.18,
    metalness: 0.05,
    envMapIntensity: 0.6,
  });
  const lane = new THREE.Mesh(
    new THREE.BoxGeometry(LANE.WIDTH, 0.06, LANE.LENGTH),
    laneMat
  );
  lane.position.set(0, 0, LANE.LENGTH / 2);
  lane.receiveShadow = true;
  group.add(lane);

  // Vernis brillant (couche au-dessus)
  const shineMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const shine = new THREE.Mesh(
    new THREE.PlaneGeometry(LANE.WIDTH, LANE.LENGTH),
    shineMat
  );
  shine.rotation.x = -Math.PI / 2;
  shine.position.set(0, 0.031, LANE.LENGTH / 2);
  group.add(shine);

  // ---------- DALOTS (gutters) ----------
  const gutterTex = createGutterTexture();
  const gutterMat = new THREE.MeshStandardMaterial({
    map: gutterTex,
    roughness: 0.7,
    metalness: 0.4,
  });

  for (const side of [-1, 1]) {
    // Forme en U arrondie
    const gutterGeo = new THREE.CylinderGeometry(
      LANE.GUTTER_WIDTH / 2,
      LANE.GUTTER_WIDTH / 2,
      LANE.LENGTH,
      16,
      1,
      false,
      0,
      Math.PI
    );
    const gutter = new THREE.Mesh(gutterGeo, gutterMat);
    gutter.rotation.z = Math.PI / 2;
    gutter.rotation.y = Math.PI / 2;
    gutter.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH / 2),
      -LANE.GUTTER_WIDTH / 2 + 0.03,
      LANE.LENGTH / 2
    );
    gutter.receiveShadow = true;
    group.add(gutter);
  }

  // ---------- BORDS RAILS ----------
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x2a1810,
    roughness: 0.4,
    metalness: 0.1,
  });
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.18, LANE.LENGTH),
      railMat
    );
    rail.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH + 0.025),
      0.06,
      LANE.LENGTH / 2
    );
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // ---------- APPROCHE (zone du joueur) ----------
  const approachMat = new THREE.MeshStandardMaterial({
    map: laneTex.clone(),
    roughness: 0.35,
    metalness: 0,
    color: 0x886644,
  });
  approachMat.map.repeat.set(1, 0.3);
  const approach = new THREE.Mesh(
    new THREE.BoxGeometry(LANE.WIDTH + LANE.GUTTER_WIDTH * 2 + 0.1, 0.06, LANE.APPROACH),
    approachMat
  );
  approach.position.set(0, 0, -LANE.APPROACH / 2);
  approach.receiveShadow = true;
  group.add(approach);

  // Foul line (ligne de faute rouge)
  const foulLine = new THREE.Mesh(
    new THREE.PlaneGeometry(LANE.WIDTH + LANE.GUTTER_WIDTH * 2, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xff0000 })
  );
  foulLine.rotation.x = -Math.PI / 2;
  foulLine.position.set(0, 0.032, 0);
  group.add(foulLine);

  // ---------- ZONE PIN DECK ----------
  const pinDeckMat = new THREE.MeshStandardMaterial({
    color: 0xddc090,
    roughness: 0.25,
    metalness: 0,
  });
  const pinDeck = new THREE.Mesh(
    new THREE.BoxGeometry(LANE.WIDTH + LANE.GUTTER_WIDTH * 2, 0.06, 1.5),
    pinDeckMat
  );
  pinDeck.position.set(0, 0.001, LANE.LENGTH + 0.5);
  pinDeck.receiveShadow = true;
  group.add(pinDeck);

  // ---------- MUR DE FOND (kickback) ----------
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1a0f08,
    roughness: 0.6,
    metalness: 0.2,
  });
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(8, 4, 0.3),
    wallMat
  );
  backWall.position.set(0, 1.5, LANE.LENGTH + 1.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Murs latéraux (kickback)
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 1.2, 1.4),
      wallMat
    );
    sw.position.set(
      side * (LANE.WIDTH / 2 + LANE.GUTTER_WIDTH + 0.15),
      0.6,
      LANE.LENGTH + 0.5
    );
    sw.castShadow = true;
    sw.receiveShadow = true;
    group.add(sw);
  }

  // ---------- SOL DE LA SALLE ----------
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111118,
    roughness: 0.85,
    metalness: 0.1,
  });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 50),
    floorMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.5, LANE.LENGTH / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // ---------- PLAFOND ----------
  const ceilMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a14,
    roughness: 1,
    metalness: 0,
  });
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 50),
    ceilMat
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 5, LANE.LENGTH / 2);
  group.add(ceil);

  // ---------- POSITIONS DES MARQUEURS DE PINS ----------
  // Petits cercles sur le pin deck (10 emplacements)
  const positions = getPinPositions();
  positions.forEach((pos) => {
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 16),
      new THREE.MeshBasicMaterial({ color: 0x222222 })
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(pos.x, 0.033, pos.z);
    group.add(dot);
  });

  // ---------- RACK DE BOULES ----------
  const rackGroup = createBallRack();
  rackGroup.position.set(-1.5, 0, -2.5);
  group.add(rackGroup);

  // ---------- ECRAN SCORE LED AU-DESSUS ----------
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.4, 0.1), screenMat);
  screen.position.set(0, 3.5, LANE.LENGTH + 1.4);
  group.add(screen);

  // Cadre lumineux
  const screenFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.7, 1.6, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xff6b00, emissive: 0xff6b00, emissiveIntensity: 0.5 })
  );
  screenFrame.position.set(0, 3.5, LANE.LENGTH + 1.39);
  group.add(screenFrame);

  scene.add(group);
  return group;
}

/**
 * Retourne les 10 positions des pins en formation triangulaire
 */
export function getPinPositions() {
  const z0 = LANE.LENGTH;          // foul line à pin 1 ≈ 18.288m
  const sp = PIN.SPACING;
  // Espacement Z de la formation : sin(60°) * spacing
  const dz = sp * Math.sin(Math.PI / 3);

  return [
    { x: 0,           z: z0,           id: 1 }, // tête
    { x: -sp/2,       z: z0 + dz,      id: 2 },
    { x:  sp/2,       z: z0 + dz,      id: 3 },
    { x: -sp,         z: z0 + 2*dz,    id: 4 },
    { x:  0,          z: z0 + 2*dz,    id: 5 },
    { x:  sp,         z: z0 + 2*dz,    id: 6 },
    { x: -1.5*sp,     z: z0 + 3*dz,    id: 7 },
    { x: -0.5*sp,     z: z0 + 3*dz,    id: 8 },
    { x:  0.5*sp,     z: z0 + 3*dz,    id: 9 },
    { x:  1.5*sp,     z: z0 + 3*dz,    id: 10 },
  ];
}

/**
 * Râtelier de boules visuel
 */
function createBallRack() {
  const group = new THREE.Group();

  const rackMat = new THREE.MeshStandardMaterial({
    color: 0x222222,
    roughness: 0.5,
    metalness: 0.6,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.5), rackMat);
  base.position.set(0, 0.4, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const supports = [-0.55, 0.55];
  supports.forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), rackMat);
    leg.position.set(x, 0.2, 0);
    group.add(leg);
  });

  // Boules colorées sur le rack
  const ballColors = [0xff3300, 0x00aaff, 0x33cc33, 0xffcc00, 0xaa00ff];
  ballColors.forEach((color, i) => {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.108, 32, 32),
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.15,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      })
    );
    ball.position.set(-0.5 + i * 0.25, 0.55, 0);
    ball.castShadow = true;
    group.add(ball);
  });

  return group;
}

/**
 * Crée la boule de bowling (mesh visuel) avec 3 trous pour les doigts
 */
export function createBallMesh() {
  const group = new THREE.Group();

  // Sphère principale
  const ballMat = new THREE.MeshPhysicalMaterial({
    color: 0x111111,
    roughness: 0.12,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
  });

  // Texture marbrée
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1a2a';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const r = 5 + Math.random() * 25;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const hue = 240 + Math.random() * 60;
    g.addColorStop(0, `hsla(${hue}, 80%, 50%, 0.6)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const ballTex = new THREE.CanvasTexture(canvas);
  ballMat.map = ballTex;

  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.RADIUS, 64, 64), ballMat);
  ball.castShadow = true;
  ball.receiveShadow = true;
  group.add(ball);

  // 3 trous pour les doigts (sphères noires en relief)
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1 });
  const holePositions = [
    { x: 0, y: 0.07, z: 0.075 },
    { x: -0.025, y: 0.085, z: 0.06 },
    { x: 0.025, y: 0.085, z: 0.06 },
  ];
  holePositions.forEach((p) => {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 16), holeMat);
    hole.position.set(p.x, p.y, p.z);
    group.add(hole);
  });

  return group;
}

/**
 * Crée le mesh d'une quille avec sa forme caractéristique
 */
export function createPinMesh() {
  const group = new THREE.Group();

  // Profil de la quille (lathe)
  const points = [];
  const segments = 20;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = t * PIN.HEIGHT;
    let r;
    if (t < 0.05) {
      // Base
      r = PIN.RADIUS_BASE + (PIN.RADIUS_BELLY - PIN.RADIUS_BASE) * (t / 0.05) * 0.3;
    } else if (t < 0.45) {
      // Ventre arrondi
      const u = (t - 0.05) / 0.4;
      r = PIN.RADIUS_BASE * 0.3 + (PIN.RADIUS_BELLY - PIN.RADIUS_BASE * 0.3) * Math.sin(u * Math.PI / 2);
    } else if (t < 0.7) {
      // Cou rétréci
      const u = (t - 0.45) / 0.25;
      r = PIN.RADIUS_BELLY - (PIN.RADIUS_BELLY - PIN.RADIUS_NECK) * u;
    } else {
      // Tête bulbeuse
      const u = (t - 0.7) / 0.3;
      r = PIN.RADIUS_NECK + (PIN.RADIUS_HEAD - PIN.RADIUS_NECK) * Math.sin(u * Math.PI);
    }
    points.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(points, 32);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xfffff8,
    roughness: 0.2,
    metalness: 0.0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });
  const pin = new THREE.Mesh(geo, mat);
  pin.castShadow = true;
  pin.receiveShadow = true;
  group.add(pin);

  // Bandes rouges décoratives sur le cou
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xcc0000, roughness: 0.3 });
  const bandGeo = new THREE.TorusGeometry(PIN.RADIUS_NECK + 0.001, 0.005, 8, 32);
  const band1 = new THREE.Mesh(bandGeo, bandMat);
  band1.rotation.x = Math.PI / 2;
  band1.position.y = PIN.HEIGHT * 0.62;
  group.add(band1);
  const band2 = new THREE.Mesh(bandGeo, bandMat);
  band2.rotation.x = Math.PI / 2;
  band2.position.y = PIN.HEIGHT * 0.58;
  group.add(band2);

  return group;
}
