import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.min.js';

const canvas = document.querySelector('#game-canvas');
const menu = document.querySelector('#menu');
const pauseOverlay = document.querySelector('#pause-overlay');
const endOverlay = document.querySelector('#end-overlay');
const hud = document.querySelector('#hud');
const touchControls = document.querySelector('#touch-controls');
const messageBanner = document.querySelector('#message-banner');

const ui = {
  start: document.querySelector('#start-button'),
  resume: document.querySelector('#resume-button'),
  restartPause: document.querySelector('#restart-from-pause'),
  restart: document.querySelector('#restart-button'),
  healthFill: document.querySelector('#health-fill'),
  healthText: document.querySelector('#health-text'),
  rocketText: document.querySelector('#rocket-text'),
  scoreText: document.querySelector('#score-text'),
  progressFill: document.querySelector('#progress-fill'),
  objective: document.querySelector('#objective-text'),
  bossPanel: document.querySelector('#boss-panel'),
  bossFill: document.querySelector('#boss-health-fill'),
  bossText: document.querySelector('#boss-health-text'),
  endKicker: document.querySelector('#end-kicker'),
  endTitle: document.querySelector('#end-title'),
  endDescription: document.querySelector('#end-description'),
  finalScore: document.querySelector('#final-score'),
};

const LEVEL_LENGTH = 505;
const WORLD_START_Z = 24;
const PLAYER_HEIGHT = 5.2;
const keys = new Set();
let pointerFiring = false;
let messageTimer = 0;
let audioContext = null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8da79a);
scene.fog = new THREE.Fog(0x8da79a, 38, 112);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 300);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

scene.add(new THREE.HemisphereLight(0xdff5ff, 0x35452c, 1.65));
const sun = new THREE.DirectionalLight(0xfff0cf, 2.5);
sun.position.set(-28, 55, 26);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -38;
sun.shadow.camera.right = 38;
sun.shadow.camera.top = 50;
sun.shadow.camera.bottom = -50;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 120;
scene.add(sun);

const clock = new THREE.Clock();
const dynamicRoot = new THREE.Group();
const worldRoot = new THREE.Group();
scene.add(worldRoot, dynamicRoot);

const materials = {
  ground: new THREE.MeshStandardMaterial({ color: 0x536b43, roughness: 0.95 }),
  groundAlt: new THREE.MeshStandardMaterial({ color: 0x425d39, roughness: 1 }),
  road: new THREE.MeshStandardMaterial({ color: 0x4b4d47, roughness: 1 }),
  river: new THREE.MeshStandardMaterial({ color: 0x315c70, roughness: 0.45, metalness: 0.08 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x16221e, roughness: 0.74, metalness: 0.18 }),
  player: new THREE.MeshStandardMaterial({ color: 0xd85c12, roughness: 0.58, metalness: 0.3 }),
  playerAccent: new THREE.MeshStandardMaterial({ color: 0xf4b13d, roughness: 0.45, metalness: 0.26 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x263d42, roughness: 0.16, metalness: 0.5 }),
  enemy: new THREE.MeshStandardMaterial({ color: 0x596258, roughness: 0.77, metalness: 0.25 }),
  enemyDark: new THREE.MeshStandardMaterial({ color: 0x232a27, roughness: 0.82, metalness: 0.25 }),
  boss: new THREE.MeshStandardMaterial({ color: 0x6b2d23, roughness: 0.7, metalness: 0.3 }),
  bullet: new THREE.MeshBasicMaterial({ color: 0xffed8b }),
  enemyBullet: new THREE.MeshBasicMaterial({ color: 0xff4e2f }),
  rocket: new THREE.MeshStandardMaterial({ color: 0xe5e2d7, emissive: 0x3a1600, emissiveIntensity: 0.6 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x60432a, roughness: 1 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x254f2d, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x64665e, roughness: 1 }),
  pickupHealth: new THREE.MeshStandardMaterial({ color: 0x7edd61, emissive: 0x143c0d, emissiveIntensity: 0.8 }),
  pickupRocket: new THREE.MeshStandardMaterial({ color: 0xffa139, emissive: 0x4a1d00, emissiveIntensity: 0.8 }),
};

const state = {
  mode: 'menu',
  elapsed: 0,
  progress: 0,
  scrollSpeed: 3.5,
  score: 0,
  health: 100,
  rockets: 12,
  gunCooldown: 0,
  rocketCooldown: 0,
  hitCooldown: 0,
  objectiveStage: 0,
  bossStarted: false,
  winDelay: -1,
};

const player = {
  group: null,
  mainRotor: null,
  tailRotor: null,
  offsetZ: 0,
  velocityX: 0,
  velocityZ: 0,
};

const enemies = [];
const projectiles = [];
const effects = [];
const pickups = [];
let boss = null;

function setShadow(object, cast = true, receive = false) {
  object.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function mesh(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position);
  item.rotation.set(...rotation);
  return item;
}

function createHelicopter(isPlayer = false) {
  const group = new THREE.Group();
  const bodyMat = isPlayer ? materials.player : materials.enemy;
  const accentMat = isPlayer ? materials.playerAccent : materials.enemyDark;

  const body = mesh(new THREE.CapsuleGeometry(1.05, 2.2, 5, 10), bodyMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  body.scale.set(1.05, 1, 0.95);
  group.add(body);

  const cockpit = mesh(new THREE.SphereGeometry(0.82, 14, 9), materials.glass, [0, 0.15, -1.25]);
  cockpit.scale.set(1, 0.72, 1.25);
  group.add(cockpit);

  const tail = mesh(new THREE.BoxGeometry(0.38, 0.38, 3.8), bodyMat, [0, 0.05, 2.75], [-0.06, 0, 0]);
  group.add(tail);

  const tailFin = mesh(new THREE.BoxGeometry(0.12, 1.15, 0.85), accentMat, [0, 0.58, 4.38], [0.1, 0, 0]);
  group.add(tailFin);

  const skidGeo = new THREE.CylinderGeometry(0.055, 0.055, 3.3, 6);
  const skidLeft = mesh(skidGeo, materials.dark, [-0.85, -0.82, 0.2], [Math.PI / 2, 0, 0]);
  const skidRight = skidLeft.clone();
  skidRight.position.x = 0.85;
  group.add(skidLeft, skidRight);

  const strutGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.95, 6);
  [-0.8, 0.8].forEach((x) => {
    [-0.75, 0.85].forEach((z) => {
      const strut = mesh(strutGeo, materials.dark, [x, -0.45, z], [0, 0, x < 0 ? -0.45 : 0.45]);
      group.add(strut);
    });
  });

  const rotor = new THREE.Group();
  rotor.position.y = 1.22;
  const hub = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.28, 8), accentMat);
  const bladeGeo = new THREE.BoxGeometry(0.16, 0.055, 7.8);
  const blade1 = mesh(bladeGeo, materials.dark);
  const blade2 = blade1.clone();
  blade2.rotation.y = Math.PI / 2;
  rotor.add(hub, blade1, blade2);
  group.add(rotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.28, 0.28, 4.35);
  tailRotor.rotation.z = Math.PI / 2;
  const tailBlade = mesh(new THREE.BoxGeometry(0.07, 0.08, 1.35), materials.dark);
  const tailBlade2 = tailBlade.clone();
  tailBlade2.rotation.y = Math.PI / 2;
  tailRotor.add(tailBlade, tailBlade2);
  group.add(tailRotor);

  if (isPlayer) {
    const gunLeft = mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.45, 8), materials.dark, [-1.05, -0.18, -0.65], [Math.PI / 2, 0, 0]);
    const gunRight = gunLeft.clone();
    gunRight.position.x = 1.05;
    group.add(gunLeft, gunRight);
  }

  setShadow(group, true, false);
  return { group, mainRotor: rotor, tailRotor };
}

function createTank() {
  const group = new THREE.Group();
  const hull = mesh(new THREE.BoxGeometry(2.5, 0.7, 3.35), materials.enemy, [0, 0.55, 0]);
  const turret = mesh(new THREE.CylinderGeometry(0.72, 0.83, 0.52, 10), materials.enemyDark, [0, 1.18, -0.25]);
  const barrel = mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.4, 8), materials.enemyDark, [0, 1.2, -1.45], [Math.PI / 2, 0, 0]);
  const trackGeo = new THREE.BoxGeometry(0.46, 0.58, 3.7);
  group.add(hull, turret, barrel, mesh(trackGeo, materials.dark, [-1.22, 0.38, 0]), mesh(trackGeo, materials.dark, [1.22, 0.38, 0]));
  setShadow(group);
  return group;
}

function createTurret() {
  const group = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(1.2, 1.45, 0.75, 10), materials.enemyDark, [0, 0.38, 0]);
  const mount = mesh(new THREE.SphereGeometry(0.75, 10, 7), materials.enemy, [0, 1.12, 0]);
  mount.scale.y = 0.72;
  const barrelA = mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 8), materials.dark, [-0.26, 1.38, -1], [Math.PI / 2, 0, 0]);
  const barrelB = barrelA.clone();
  barrelB.position.x = 0.26;
  group.add(base, mount, barrelA, barrelB);
  setShadow(group);
  return group;
}

function createBoss() {
  const group = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(5.4, 6.8, 2.6, 12), materials.boss, [0, 1.3, 0]);
  const core = mesh(new THREE.CylinderGeometry(2.2, 3.2, 3.1, 12), materials.enemyDark, [0, 3.4, 0]);
  const radar = mesh(new THREE.SphereGeometry(1.2, 14, 9, 0, Math.PI), materials.glass, [0, 5.2, 0], [0, 0, Math.PI / 2]);
  group.add(base, core, radar);

  for (const x of [-3.4, 3.4]) {
    const turret = createTurret();
    turret.scale.setScalar(1.05);
    turret.position.set(x, 2.05, -0.4);
    group.add(turret);
  }

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const block = mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), materials.enemyDark, [Math.cos(angle) * 5.1, 2.6, Math.sin(angle) * 5.1]);
    group.add(block);
  }

  setShadow(group);
  return group;
}

function createTree(x, z, scale = 1) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  group.add(mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 6), materials.trunk, [0, 0.9, 0]));
  group.add(mesh(new THREE.ConeGeometry(0.9, 2.5, 7), materials.leaves, [0, 2.2, 0]));
  setShadow(group, true, true);
  worldRoot.add(group);
}

function createRock(x, z, scale = 1) {
  const rock = mesh(new THREE.DodecahedronGeometry(0.9, 0), materials.rock, [x, 0.55, z]);
  rock.scale.set(scale, scale * 0.7, scale * 1.1);
  rock.rotation.y = Math.random() * Math.PI;
  rock.castShadow = true;
  rock.receiveShadow = true;
  worldRoot.add(rock);
}

function createWorld() {
  worldRoot.clear();

  const ground = mesh(new THREE.PlaneGeometry(64, 650, 1, 1), materials.ground, [0, -0.03, -285], [-Math.PI / 2, 0, 0]);
  ground.receiveShadow = true;
  worldRoot.add(ground);

  const road = mesh(new THREE.PlaneGeometry(7.5, 570), materials.road, [-9, 0.015, -270], [-Math.PI / 2, 0, -0.015]);
  road.receiveShadow = true;
  worldRoot.add(road);

  const river = mesh(new THREE.PlaneGeometry(9, 155), materials.river, [12.5, 0.02, -262], [-Math.PI / 2, 0, 0.035]);
  river.receiveShadow = true;
  worldRoot.add(river);

  for (let z = 18; z > -535; z -= 12) {
    const corridor = z < -230 && z > -330;
    const count = corridor ? 1 : 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const side = Math.random() > 0.5 ? 1 : -1;
      const x = side * (17 + Math.random() * 12);
      Math.random() > 0.26 ? createTree(x, z + Math.random() * 7, 0.75 + Math.random() * 0.8) : createRock(x, z, 0.65 + Math.random() * 1.2);
    }
  }

  for (let z = 5; z > -510; z -= 20) {
    const stripe = mesh(new THREE.BoxGeometry(0.28, 0.035, 5), new THREE.MeshStandardMaterial({ color: 0xb5aa7a, roughness: 1 }), [-9, 0.035, z]);
    stripe.receiveShadow = true;
    worldRoot.add(stripe);
  }

  const bridge = new THREE.Group();
  bridge.position.set(7.5, 0, -260);
  bridge.add(mesh(new THREE.BoxGeometry(24, 0.65, 6.5), materials.road, [0, 0.33, 0]));
  for (const x of [-10.5, -5.2, 5.2, 10.5]) {
    bridge.add(mesh(new THREE.BoxGeometry(0.55, 2.2, 5.5), materials.dark, [x, -0.8, 0]));
  }
  setShadow(bridge, true, true);
  worldRoot.add(bridge);

  const bossPad = mesh(new THREE.CylinderGeometry(12, 13.5, 0.7, 14), materials.groundAlt, [0, 0.35, -480]);
  bossPad.receiveShadow = true;
  worldRoot.add(bossPad);
}

function spawnEnemy(type, x, z, health, score) {
  let group;
  let radius;
  let hover = false;

  if (type === 'tank') {
    group = createTank();
    radius = 1.75;
  } else if (type === 'turret') {
    group = createTurret();
    radius = 1.6;
  } else if (type === 'heli') {
    const built = createHelicopter(false);
    group = built.group;
    group.userData.mainRotor = built.mainRotor;
    group.userData.tailRotor = built.tailRotor;
    group.scale.setScalar(0.78);
    radius = 1.65;
    hover = true;
  } else {
    group = createBoss();
    radius = 6.2;
  }

  group.position.set(x, hover ? 5.4 : 0, z);
  dynamicRoot.add(group);

  const enemy = {
    type,
    group,
    health,
    maxHealth: health,
    score,
    radius,
    fireTimer: 0.6 + Math.random() * 1.4,
    active: false,
    dead: false,
    phase: Math.random() * Math.PI * 2,
  };
  enemies.push(enemy);
  if (type === 'boss') boss = enemy;
  return enemy;
}

function spawnLevelEnemies() {
  enemies.length = 0;
  boss = null;

  const layout = [
    ['tank', -8, -42, 35, 150], ['turret', 9, -58, 45, 190],
    ['tank', 6, -82, 35, 150], ['tank', -13, -96, 35, 150],
    ['heli', 5, -118, 48, 260], ['turret', -7, -138, 45, 190],
    ['tank', 12, -160, 38, 160], ['heli', -8, -178, 48, 260],
    ['turret', 9, -205, 50, 210], ['tank', -11, -222, 42, 170],
    ['tank', 7, -247, 42, 170], ['turret', -8, -270, 55, 230],
    ['heli', 9, -291, 55, 290], ['heli', -7, -309, 55, 290],
    ['tank', 13, -335, 45, 180], ['turret', -12, -356, 58, 240],
    ['tank', 2, -380, 45, 180], ['heli', -9, -401, 60, 310],
    ['turret', 10, -420, 62, 260], ['tank', -5, -438, 50, 200],
  ];
  layout.forEach((args) => spawnEnemy(...args));
  spawnEnemy('boss', 0, -480, 520, 2500);
}

function resetDynamicObjects() {
  while (dynamicRoot.children.length) dynamicRoot.remove(dynamicRoot.children[0]);
  projectiles.length = 0;
  effects.length = 0;
  pickups.length = 0;
}

function resetGame() {
  resetDynamicObjects();
  createWorld();

  const built = createHelicopter(true);
  player.group = built.group;
  player.mainRotor = built.mainRotor;
  player.tailRotor = built.tailRotor;
  player.group.position.set(0, PLAYER_HEIGHT, WORLD_START_Z);
  player.offsetZ = 0;
  player.velocityX = 0;
  player.velocityZ = 0;
  dynamicRoot.add(player.group);

  spawnLevelEnemies();

  Object.assign(state, {
    mode: 'running', elapsed: 0, progress: 0, score: 0, health: 100, rockets: 12,
    gunCooldown: 0, rocketCooldown: 0, hitCooldown: 0, objectiveStage: 0,
    bossStarted: false, winDelay: -1,
  });

  ui.objective.textContent = 'Xuyên thủng tuyến phòng thủ';
  ui.bossPanel.classList.add('hidden');
  endOverlay.classList.remove('active');
  pauseOverlay.classList.remove('active');
  menu.classList.remove('active');
  hud.classList.remove('hidden');
  if (matchMedia('(pointer: coarse)').matches) touchControls.classList.remove('hidden');
  updateHud();
  showMessage('NHIỆM VỤ BẮT ĐẦU — TIẾN VỀ PHÍA BẮC', 2.4);
  clock.start();
}

function updateHud() {
  const health = Math.max(0, state.health);
  ui.healthFill.style.width = `${health}%`;
  ui.healthText.textContent = Math.ceil(health).toString();
  ui.rocketText.textContent = state.rockets.toString();
  ui.scoreText.textContent = Math.floor(state.score).toString().padStart(6, '0');
  ui.progressFill.style.width = `${Math.min(100, (state.progress / LEVEL_LENGTH) * 100)}%`;

  if (boss) {
    const ratio = Math.max(0, boss.health / boss.maxHealth);
    ui.bossFill.style.width = `${ratio * 100}%`;
    ui.bossText.textContent = `${Math.ceil(ratio * 100)}%`;
  }
}

function showMessage(text, duration = 2) {
  messageBanner.textContent = text;
  messageBanner.classList.remove('hidden');
  messageTimer = duration;
}

function tone(frequency, duration, type = 'square', volume = 0.035, slideTo = null) {
  if (!audioContext) return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, audioContext.currentTime + duration);
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function ensureAudio() {
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();
}

function fireGun() {
  if (state.gunCooldown > 0 || state.mode !== 'running') return;
  state.gunCooldown = 0.105;
  tone(185, 0.035, 'square', 0.025, 120);

  for (const xOffset of [-0.75, 0.75]) {
    const bullet = mesh(new THREE.SphereGeometry(0.105, 5, 4), materials.bullet);
    bullet.position.copy(player.group.position).add(new THREE.Vector3(xOffset, -0.1, -1.8));
    bullet.scale.z = 2.3;
    dynamicRoot.add(bullet);
    projectiles.push({ kind: 'playerBullet', mesh: bullet, velocity: new THREE.Vector3(0, -1.2, -58), damage: 10, radius: 0.35, life: 1.55 });
  }
}

function fireRocket() {
  if (state.rocketCooldown > 0 || state.rockets <= 0 || state.mode !== 'running') return;
  state.rocketCooldown = 0.72;
  state.rockets -= 1;
  tone(90, 0.3, 'sawtooth', 0.05, 45);

  const rocket = mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.4, 7), materials.rocket, [0, 0, 0], [Math.PI / 2, 0, 0]);
  rocket.position.copy(player.group.position).add(new THREE.Vector3(0, -0.2, -1.8));
  dynamicRoot.add(rocket);
  projectiles.push({ kind: 'rocket', mesh: rocket, velocity: new THREE.Vector3(0, -1.7, -37), damage: 48, radius: 1.25, life: 2.8 });
  updateHud();
}

function fireEnemy(enemy, spread = 0) {
  if (!player.group) return;
  const start = enemy.group.position.clone();
  start.y += enemy.type === 'boss' ? 3.5 : enemy.type === 'heli' ? 0 : 1.1;
  const target = player.group.position.clone();
  target.x += spread;
  const direction = target.sub(start).normalize();
  const bullet = mesh(new THREE.SphereGeometry(enemy.type === 'boss' ? 0.19 : 0.13, 6, 5), materials.enemyBullet);
  bullet.position.copy(start);
  dynamicRoot.add(bullet);
  projectiles.push({ kind: 'enemyBullet', mesh: bullet, velocity: direction.multiplyScalar(enemy.type === 'boss' ? 24 : 20), damage: enemy.type === 'boss' ? 11 : 8, radius: 0.45, life: 3.4 });
  tone(105, 0.05, 'square', 0.012, 75);
}

function createExplosion(position, size = 1.2, color = 0xff7a20) {
  tone(70, 0.34, 'sawtooth', Math.min(0.09, 0.025 + size * 0.008), 28);
  const group = new THREE.Group();
  group.position.copy(position);
  dynamicRoot.add(group);

  const flashMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
  const flash = mesh(new THREE.SphereGeometry(0.55 * size, 9, 7), flashMat);
  group.add(flash);

  const particles = [];
  for (let i = 0; i < 10; i++) {
    const particleMat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffc04f : 0x3a332c, transparent: true, opacity: 0.9 });
    const particle = mesh(new THREE.SphereGeometry(0.12 * size, 5, 4), particleMat);
    const velocity = new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 5).multiplyScalar(size);
    group.add(particle);
    particles.push({ mesh: particle, velocity });
  }

  effects.push({ group, flash, particles, life: 0.72, maxLife: 0.72, size });
}

function spawnPickup(position, forced = null) {
  const kind = forced || (Math.random() > 0.54 ? 'health' : 'rocket');
  const group = new THREE.Group();
  group.position.copy(position);
  group.position.y = 4.35;

  if (kind === 'health') {
    group.add(mesh(new THREE.BoxGeometry(1.2, 0.38, 0.38), materials.pickupHealth));
    group.add(mesh(new THREE.BoxGeometry(0.38, 1.2, 0.38), materials.pickupHealth));
  } else {
    const item = mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.45, 8), materials.pickupRocket, [0, 0, 0], [Math.PI / 2, 0, 0]);
    group.add(item);
  }
  setShadow(group);
  dynamicRoot.add(group);
  pickups.push({ kind, group, phase: Math.random() * Math.PI * 2, life: 12 });
}

function damageEnemy(enemy, damage, hitPosition) {
  if (enemy.dead || !enemy.active) return;
  enemy.health -= damage;
  createExplosion(hitPosition, damage > 20 ? 0.65 : 0.28, damage > 20 ? 0xff8c24 : 0xffe074);

  if (enemy.health <= 0) {
    enemy.dead = true;
    enemy.group.visible = false;
    state.score += enemy.score;
    createExplosion(enemy.group.position.clone().add(new THREE.Vector3(0, enemy.type === 'boss' ? 3 : 1, 0)), enemy.type === 'boss' ? 4.2 : 1.65);

    if (enemy.type === 'boss') {
      state.score += 1500;
      state.progress = LEVEL_LENGTH;
      state.winDelay = 2.2;
      ui.objective.textContent = 'Pháo đài đã bị tiêu diệt';
      showMessage('MỤC TIÊU ĐÃ BỊ TIÊU DIỆT', 2.3);
    } else if (Math.random() < 0.24) {
      spawnPickup(enemy.group.position);
    }
    updateHud();
  }
}

function damagePlayer(amount) {
  if (state.hitCooldown > 0 || state.mode !== 'running') return;
  state.health -= amount;
  state.hitCooldown = 0.22;
  createExplosion(player.group.position.clone().add(new THREE.Vector3(0, -0.1, 0)), 0.5, 0xff3925);
  updateHud();

  if (state.health <= 0) {
    state.health = 0;
    createExplosion(player.group.position, 3.4);
    player.group.visible = false;
    finishGame(false);
  }
}

function updatePlayer(dt, cameraZ) {
  const inputX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const inputZ = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const acceleration = 31;
  const drag = Math.pow(0.0009, dt);

  player.velocityX = (player.velocityX + inputX * acceleration * dt) * drag;
  player.velocityZ = (player.velocityZ + inputZ * acceleration * dt) * drag;
  player.group.position.x = THREE.MathUtils.clamp(player.group.position.x + player.velocityX * dt, -17.2, 17.2);
  player.offsetZ = THREE.MathUtils.clamp(player.offsetZ + player.velocityZ * dt, -7.5, 8.5);
  player.group.position.z = cameraZ + player.offsetZ;
  player.group.position.y = PLAYER_HEIGHT + Math.sin(state.elapsed * 4.2) * 0.12;

  player.group.rotation.z = THREE.MathUtils.lerp(player.group.rotation.z, -inputX * 0.2, 7 * dt);
  player.group.rotation.x = THREE.MathUtils.lerp(player.group.rotation.x, -inputZ * 0.12, 7 * dt);
  player.mainRotor.rotation.y += 27 * dt;
  player.tailRotor.rotation.x += 36 * dt;

  if (keys.has('Space') || pointerFiring) fireGun();
  if (keys.has('KeyR')) fireRocket();
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    const dz = enemy.group.position.z - player.group.position.z;
    enemy.active = enemy.type === 'boss' ? (dz < 64 && dz > -48) : (dz < 64 && dz > -26);
    enemy.group.visible = enemy.active || enemy.type === 'boss';
    if (!enemy.active) continue;

    enemy.fireTimer -= dt;
    if (enemy.type === 'heli') {
      enemy.group.userData.mainRotor.rotation.y += 24 * dt;
      enemy.group.userData.tailRotor.rotation.x += 31 * dt;
      enemy.group.position.x += Math.sin(state.elapsed * 1.8 + enemy.phase) * dt * 2.1;
      enemy.group.position.y = 5.3 + Math.sin(state.elapsed * 2.7 + enemy.phase) * 0.55;
      enemy.group.rotation.z = Math.sin(state.elapsed * 1.8 + enemy.phase) * 0.12;
    }

    if (enemy.type === 'boss') {
      if (!state.bossStarted && dz < 52) {
        state.bossStarted = true;
        ui.bossPanel.classList.remove('hidden');
        ui.objective.textContent = 'Tiêu diệt pháo đài chỉ huy';
        showMessage('CẢNH BÁO — PHÁO ĐÀI CHỈ HUY', 2.6);
      }
      if (!state.bossStarted) continue;
      enemy.group.rotation.y = Math.sin(state.elapsed * 0.3) * 0.08;
      if (enemy.fireTimer <= 0) {
        fireEnemy(enemy, -2.6);
        fireEnemy(enemy, 0);
        fireEnemy(enemy, 2.6);
        enemy.fireTimer = enemy.health < enemy.maxHealth * 0.45 ? 0.7 : 1.15;
      }
    } else if (enemy.fireTimer <= 0 && dz > -14) {
      fireEnemy(enemy);
      enemy.fireTimer = enemy.type === 'turret' ? 1.2 + Math.random() * 0.6 : 1.55 + Math.random() * 0.9;
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const shot = projectiles[i];
    shot.life -= dt;
    shot.mesh.position.addScaledVector(shot.velocity, dt);
    if (shot.kind === 'rocket') shot.mesh.rotation.z += 8 * dt;

    let remove = shot.life <= 0 || shot.mesh.position.y < -0.5;

    if (!remove && (shot.kind === 'playerBullet' || shot.kind === 'rocket')) {
      for (const enemy of enemies) {
        if (enemy.dead || !enemy.active) continue;
        const dx = shot.mesh.position.x - enemy.group.position.x;
        const dz = shot.mesh.position.z - enemy.group.position.z;
        const horizontalDistance = Math.hypot(dx, dz);
        const verticalOkay = enemy.type !== 'heli' || Math.abs(shot.mesh.position.y - enemy.group.position.y) < 2.4;
        if (horizontalDistance < enemy.radius + shot.radius && verticalOkay) {
          damageEnemy(enemy, shot.damage, shot.mesh.position.clone());
          if (shot.kind === 'rocket') {
            for (const splash of enemies) {
              if (!splash.dead && splash.active && splash !== enemy && splash.group.position.distanceTo(shot.mesh.position) < 4.4) {
                damageEnemy(splash, shot.damage * 0.45, splash.group.position.clone());
              }
            }
          }
          remove = true;
          break;
        }
      }
    }

    if (!remove && shot.kind === 'enemyBullet' && shot.mesh.position.distanceTo(player.group.position) < 1.25) {
      damagePlayer(shot.damage);
      remove = true;
    }

    if (remove) {
      dynamicRoot.remove(shot.mesh);
      projectiles.splice(i, 1);
    }
  }
}

function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    effect.life -= dt;
    const t = 1 - effect.life / effect.maxLife;
    effect.flash.scale.setScalar(1 + t * 2.8);
    effect.flash.material.opacity = Math.max(0, 1 - t * 1.2);
    for (const particle of effect.particles) {
      particle.velocity.y -= 7 * dt;
      particle.mesh.position.addScaledVector(particle.velocity, dt);
      particle.mesh.material.opacity = Math.max(0, 1 - t);
    }
    if (effect.life <= 0) {
      dynamicRoot.remove(effect.group);
      effects.splice(i, 1);
    }
  }
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pickup = pickups[i];
    pickup.life -= dt;
    pickup.group.rotation.y += dt * 2.4;
    pickup.group.position.y = 4.35 + Math.sin(state.elapsed * 3 + pickup.phase) * 0.28;

    const pickupDistance = Math.hypot(
      pickup.group.position.x - player.group.position.x,
      pickup.group.position.z - player.group.position.z,
    );
    if (pickupDistance < 2.15) {
      if (pickup.kind === 'health') {
        state.health = Math.min(100, state.health + 28);
        showMessage('GIÁP +28', 1.1);
        tone(520, 0.22, 'sine', 0.04, 860);
      } else {
        state.rockets += 4;
        showMessage('ROCKET +4', 1.1);
        tone(330, 0.22, 'square', 0.03, 520);
      }
      updateHud();
      pickup.life = 0;
    }

    if (pickup.life <= 0 || pickup.group.position.z - player.group.position.z > 32) {
      dynamicRoot.remove(pickup.group);
      pickups.splice(i, 1);
    }
  }
}

function updateMission(dt) {
  state.elapsed += dt;
  const progressLimit = state.bossStarted && boss && !boss.dead ? 480 : LEVEL_LENGTH;
  state.progress = Math.min(progressLimit, state.progress + state.scrollSpeed * dt);
  const cameraZ = WORLD_START_Z - state.progress;

  if (state.progress > 155 && state.objectiveStage === 0) {
    state.objectiveStage = 1;
    ui.objective.textContent = 'Vượt qua cầu Black Ridge';
    showMessage('PHÒNG KHÔNG TĂNG CƯỜNG PHÍA TRƯỚC', 2.1);
  }
  if (state.progress > 305 && state.objectiveStage === 1) {
    state.objectiveStage = 2;
    ui.objective.textContent = 'Tiếp cận trung tâm chỉ huy';
    showMessage('ĐÃ VƯỢT QUA CẦU — TIẾP TỤC TIẾN CÔNG', 2.1);
    spawnPickup(new THREE.Vector3(0, 0, cameraZ - 18), state.health < 58 ? 'health' : 'rocket');
  }

  updatePlayer(dt, cameraZ);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateEffects(dt);
  updatePickups(dt);

  camera.position.set(player.group.position.x * 0.16, 34, cameraZ + 25);
  camera.lookAt(player.group.position.x * 0.1, 1.2, cameraZ - 9.5);
  sun.position.z = cameraZ + 24;
  sun.target.position.set(0, 0, cameraZ - 8);
  scene.add(sun.target);

  if (state.gunCooldown > 0) state.gunCooldown -= dt;
  if (state.rocketCooldown > 0) state.rocketCooldown -= dt;
  if (state.hitCooldown > 0) state.hitCooldown -= dt;

  if (state.winDelay > 0) {
    state.winDelay -= dt;
    if (state.winDelay <= 0) finishGame(true);
  }

  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) messageBanner.classList.add('hidden');
  }

  updateHud();
}

function finishGame(won) {
  if (state.mode === 'won' || state.mode === 'lost') return;
  state.mode = won ? 'won' : 'lost';
  keys.clear();
  pointerFiring = false;
  touchControls.classList.add('hidden');
  hud.classList.add('hidden');
  messageBanner.classList.add('hidden');

  ui.endKicker.textContent = won ? 'NHIỆM VỤ HOÀN THÀNH' : 'NHIỆM VỤ THẤT BẠI';
  ui.endTitle.textContent = won ? 'TARGET DESTROYED' : 'HELICOPTER DOWN';
  ui.endDescription.textContent = won
    ? 'Tuyến phòng thủ Black Ridge đã bị phá vỡ. Đây là kết thúc của bản thử nghiệm màn đầu tiên.'
    : 'Trực thăng đã bị phá hủy trước khi hoàn thành nhiệm vụ. Hãy tận dụng địa hình và rocket tốt hơn.';
  ui.finalScore.textContent = Math.floor(state.score).toString().padStart(6, '0');
  endOverlay.classList.add('active');
}

function togglePause(force = null) {
  if (!['running', 'paused'].includes(state.mode)) return;
  const shouldPause = force ?? state.mode === 'running';
  state.mode = shouldPause ? 'paused' : 'running';
  pauseOverlay.classList.toggle('active', shouldPause);
  if (!shouldPause) clock.getDelta();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.033, clock.getDelta() || 0.016);

  if (state.mode === 'running') {
    updateMission(dt);
  } else if (state.mode === 'menu') {
    const t = performance.now() * 0.001;
    camera.position.set(Math.sin(t * 0.18) * 2, 30, 37);
    camera.lookAt(0, 1, 8);
  } else {
    updateEffects(dt);
  }

  renderer.render(scene, camera);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
}

window.addEventListener('resize', onResize);
window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  ensureAudio();
  keys.add(event.code);
  if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
  if (event.code === 'Enter' && state.mode === 'menu') resetGame();
  if (event.code === 'KeyR' && !event.repeat) fireRocket();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  pointerFiring = false;
  if (state.mode === 'running') togglePause(true);
});
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  if (event.button === 2) fireRocket(); else pointerFiring = true;
});
window.addEventListener('pointerup', () => { pointerFiring = false; });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

document.querySelectorAll('[data-key]').forEach((button) => {
  const code = button.dataset.key;
  const press = (event) => {
    event.preventDefault();
    ensureAudio();
    keys.add(code);
    if (code === 'KeyR') fireRocket();
  };
  const release = (event) => {
    event.preventDefault();
    keys.delete(code);
  };
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('pointerleave', release);
});

ui.start.addEventListener('click', () => { ensureAudio(); resetGame(); });
ui.resume.addEventListener('click', () => togglePause(false));
ui.restartPause.addEventListener('click', resetGame);
ui.restart.addEventListener('click', resetGame);

createWorld();
const preview = createHelicopter(true);
preview.group.position.set(0, 5, 8);
preview.group.rotation.y = 0.1;
player.group = preview.group;
player.mainRotor = preview.mainRotor;
player.tailRotor = preview.tailRotor;
dynamicRoot.add(preview.group);

(function previewLoop() {
  if (state.mode === 'menu') {
    preview.mainRotor.rotation.y += 0.34;
    preview.tailRotor.rotation.x += 0.5;
    preview.group.position.y = 5 + Math.sin(performance.now() * 0.002) * 0.15;
  }
  requestAnimationFrame(previewLoop);
})();

animate();
