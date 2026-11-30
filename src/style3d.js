import * as THREE from 'three';
import { addOutline, CHARACTER_PRESETS, createAnimePlayer } from './playerBuilder.js';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeInOutQuad(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function createToonGradient() {
  const data = new Uint8Array([
    72, 72, 72, 255,
    160, 160, 160, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Universal seamless grass texture (NO pitch markings — works anywhere on the field!)
function createUniversalGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // 2 alternating turf bands per tile so scrolling is seamless
  ctx.fillStyle = '#1d9a4a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#26b85a';
  ctx.fillRect(0, 256, 512, 256);

  // Subtle anime grass blades / motion grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let i = 0; i < 120; i++) {
    const x = (i * 47) % 512;
    const y = (i * 83) % 512;
    ctx.fillRect(x, y, 4, 18);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 18);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#0f172a';
  const centers = [
    [64, 64], [192, 64], [320, 64], [448, 64],
    [128, 128], [256, 128], [384, 128], [0, 128], [512, 128],
    [64, 192], [192, 192], [320, 192], [448, 192],
  ];
  for (const [cx, cy] of centers) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * 26;
      const py = cy + Math.sin(a) * 26;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  for (let i = 0; i < centers.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(centers[i][0], centers[i][1]);
    ctx.lineTo(centers[i + 1][0], centers[i + 1][1]);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function resetPose(p) {
  p.root.position.set(0, 0, 0);
  p.root.rotation.set(0, 0, 0);
  p.hips.position.set(0, p.baseHipY, 0);
  p.hips.rotation.set(0, 0, 0);
  p.torso.rotation.set(0, 0, 0);
  p.head.rotation.set(0, 0, 0);
  p.leftArm.shoulder.rotation.set(0, 0, 0);
  p.leftArm.elbow.rotation.set(0, 0, 0);
  p.rightArm.shoulder.rotation.set(0, 0, 0);
  p.rightArm.elbow.rotation.set(0, 0, 0);
  p.leftLeg.hip.rotation.set(0, 0, 0);
  p.leftLeg.knee.rotation.set(0, 0, 0);
  p.rightLeg.hip.rotation.set(0, 0, 0);
  p.rightLeg.knee.rotation.set(0, 0, 0);
}

export class Style3DRenderer {
  constructor(container) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'stage-canvas';
    container.appendChild(this.renderer.domElement);

    // 2D Anime FX overlay (speedlines, cut-ins, impact flash, duel lightning)
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'fx-overlay';
    container.appendChild(this.fxCanvas);
    this.fxCtx = this.fxCanvas.getContext('2d');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1b3a);
    this.scene.fog = new THREE.Fog(0x10254a, 18, 72);

    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 160);
    this.gradientMap = createToonGradient();

    this._buildLights();
    this._buildUniversalPitchAndBackdrop();
    this._buildGoal();
    this._buildBall();
    this._buildShotTrail();

    // Characters
    this.heroPresetKey = 'tsubasa';
    this.hero = createAnimePlayer(CHARACTER_PRESETS.tsubasa, this.gradientMap);
    this.scene.add(this.hero.root);

    this.rival = createAnimePlayer(CHARACTER_PRESETS.rival_defender, this.gradientMap);
    this.scene.add(this.rival.root);

    this.keeper = createAnimePlayer(CHARACTER_PRESETS.keeper, this.gradientMap);
    this.scene.add(this.keeper.root);

    this.resize();
  }

  setHeroPreset(presetKey) {
    if (!CHARACTER_PRESETS[presetKey] || presetKey === this.heroPresetKey) return;
    this.heroPresetKey = presetKey;
    this.scene.remove(this.hero.root);
    this.hero = createAnimePlayer(CHARACTER_PRESETS[presetKey], this.gradientMap);
    this.scene.add(this.hero.root);
  }

  _toonMat(color, extra = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.gradientMap, ...extra });
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x164a28, 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5db, 2.2);
    keyLight.position.set(10, 18, 14);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-12, 10, -14);
    this.scene.add(rimLight);
  }

  _buildUniversalPitchAndBackdrop() {
    // Seamless scrolling grass (zero pitch lines!)
    this.grassTex = createUniversalGrassTexture();
    const pitchMat = new THREE.MeshToonMaterial({
      map: this.grassTex,
      gradientMap: this.gradientMap,
    });
    this.pitch = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), pitchMat);
    this.pitch.rotation.x = -Math.PI / 2;
    this.pitch.position.y = 0;
    this.scene.add(this.pitch);

    // Distant universal stadium horizon ring (far behind so it works anywhere on the field)
    this.stadiumBackdrop = new THREE.Group();
    const standMat = this._toonMat(0x132242);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 12, 32, 1, true), standMat);
    ring.material.side = THREE.BackSide;
    ring.position.y = 6;
    this.stadiumBackdrop.add(ring);

    // Distant floodlight towers around the horizon
    const poleMat = this._toonMat(0x334155);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const tx = Math.cos(a) * 44;
      const tz = Math.sin(a) * 44;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 26, 8), poleMat);
      pole.position.set(tx, 13, tz);
      this.stadiumBackdrop.add(pole);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 2.2, 0.8), lampMat);
      lamp.position.set(tx, 25.5, tz);
      lamp.lookAt(0, 2, 0);
      this.stadiumBackdrop.add(lamp);
    }

    // Stylized colorful crowd dots around the far stadium bowl
    const crowdGeo = new THREE.BoxGeometry(0.7, 0.8, 0.5);
    const colors = [0x38bdf8, 0xf97316, 0xfacc15, 0xf43f5e, 0xe2e8f0];
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const m = new THREE.Mesh(
          crowdGeo,
          new THREE.MeshBasicMaterial({ color: colors[(i + row * 2) % colors.length] })
        );
        m.position.set(Math.cos(a) * 44.5, 3.0 + row * 2.4, Math.sin(a) * 44.5);
        m.lookAt(0, 3.0 + row * 2.4, 0);
        this.stadiumBackdrop.add(m);
      }
    }

    this.scene.add(this.stadiumBackdrop);
  }

  _buildGoal() {
    // Only shown in the universal Goalkeeper Dive scene!
    this.goalGroup = new THREE.Group();
    this.goalGroup.position.set(0, 0, -2.5);

    const postMat = this._toonMat(0xf8fafc);
    const r = 0.14;
    const gw = 7.6;
    const gh = 2.85;
    const gd = 2.5;

    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(r, r, gh, 10), postMat);
    leftPost.position.set(-gw / 2, gh / 2, 0);
    addOutline(leftPost, 1.18);
    this.goalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(r, r, gh, 10), postMat);
    rightPost.position.set(gw / 2, gh / 2, 0);
    addOutline(rightPost, 1.18);
    this.goalGroup.add(rightPost);

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, gw + r * 2, 10), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, gh, 0);
    addOutline(crossbar, 1.15);
    this.goalGroup.add(crossbar);

    for (const s of [-1, 1]) {
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, gd, 8), postMat);
      topBar.rotation.x = Math.PI / 2;
      topBar.position.set(s * (gw / 2), gh, -gd / 2);
      this.goalGroup.add(topBar);

      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, gh, 8), postMat);
      backPost.position.set(s * (gw / 2), gh / 2, -gd);
      this.goalGroup.add(backPost);
    }

    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh, 18, 8), netMat);
    backNet.position.set(0, gh / 2, -gd);
    this.goalGroup.add(backNet);

    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd, 16, 6), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, gh, -gd / 2);
    this.goalGroup.add(topNet);

    for (const s of [-1, 1]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(gd, gh, 6, 8), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(s * (gw / 2), gh / 2, -gd / 2);
      this.goalGroup.add(sideNet);
    }

    this.scene.add(this.goalGroup);
  }

  _buildBall() {
    this.ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 24, 20),
      new THREE.MeshToonMaterial({ map: createBallTexture(), gradientMap: this.gradientMap })
    );
    addOutline(ballMesh, 1.09, 0x050811);
    this.ballMesh = ballMesh;
    this.ballGroup.add(ballMesh);

    this.ballAuraMat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.ballAura = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), this.ballAuraMat);
    this.ballGroup.add(this.ballAura);

    this.scene.add(this.ballGroup);
  }

  _buildShotTrail() {
    this.trailSpheres = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i < 5 ? 0xfef08a : i < 10 ? 0xf97316 : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.28 * (1 - i / 16), 12, 10), mat);
      this.scene.add(m);
      this.trailSpheres.push(m);
    }

    this.shockRings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 + i * 0.3, 0.05, 8, 28),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xffffff : 0x38bdf8,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
        })
      );
      this.scene.add(r);
      this.shockRings.push(r);
    }
  }

  resize() {
    const w = Math.max(10, this.container.clientWidth);
    const h = Math.max(10, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.fxCanvas.width = Math.floor(w * dpr);
    this.fxCanvas.height = Math.floor(h * dpr);
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
  }

  _hideFX() {
    for (const s of this.trailSpheres) s.material.opacity = 0;
    for (const r of this.shockRings) r.material.opacity = 0;
    this.ballAuraMat.opacity = 0;
    this.ballGroup.scale.set(1, 1, 1);
  }

  render(anim, t) {
    this._hideFX();
    resetPose(this.hero);
    resetPose(this.rival);
    resetPose(this.keeper);

    this.hero.root.visible = false;
    this.rival.root.visible = false;
    this.keeper.root.visible = false;
    this.goalGroup.visible = false;
    this.ballGroup.visible = true;

    let fx = { speedlines: 0, impactFlash: 0, cutIn: 0, cutInLabel: '', cutInColor: '#38bdf8', duelSparks: 0 };

    if (anim === 'dribble') {
      fx = this._animateDribble(t);
    } else if (anim === 'clash') {
      fx = this._animateClash(t);
    } else if (anim === 'shot') {
      fx = this._animateShot(t);
    } else if (anim === 'gk_dive') {
      fx = this._animateGkDive(t);
    }

    this.renderer.render(this.scene, this.camera);
    this._renderOverlayFX(fx, t);
  }

  // =========================================================================
  // 1. DRIBBLE — Universal Captain Tsubasa Vol. II Front-Facing Run!
  //    NO other players, NO goal, NO pitch markings!
  // =========================================================================
  _animateDribble(t) {
    this.hero.root.visible = true;
    this.goalGroup.visible = false;

    // Seamless grass scrolls backward under the running player
    this.grassTex.offset.y = -(t * 6.0);
    this.stadiumBackdrop.rotation.y = t * 0.12;

    const cycle = t * Math.PI * 8;
    const bounce = Math.abs(Math.sin(cycle)) * 0.14;
    const sway = Math.sin(cycle * 0.5) * 0.14;

    this.hero.root.position.set(sway, 0, 0);
    this.hero.hips.position.y = this.hero.baseHipY + bounce;
    this.hero.torso.rotation.x = 0.24; // Dynamic forward sprint lean!
    this.hero.torso.rotation.y = Math.sin(cycle) * 0.16;
    this.hero.head.rotation.x = -0.18; // Eyes locked forward!

    // Pumping arms (leftArm at -X swings outward with negative Z; rightArm at +X with positive Z)
    this.hero.leftArm.shoulder.rotation.x = Math.sin(cycle) * 0.9;
    this.hero.leftArm.shoulder.rotation.z = -0.26;
    this.hero.leftArm.elbow.rotation.x = -1.1;

    this.hero.rightArm.shoulder.rotation.x = -Math.sin(cycle) * 0.9;
    this.hero.rightArm.shoulder.rotation.z = 0.26;
    this.hero.rightArm.elbow.rotation.x = -1.1;

    // Running legs
    const lSwing = Math.sin(cycle);
    const rSwing = -Math.sin(cycle);
    this.hero.leftLeg.hip.rotation.x = lSwing * 0.85;
    this.hero.leftLeg.knee.rotation.x = lSwing > 0 ? 0.2 : Math.abs(lSwing) * 1.15;
    this.hero.rightLeg.hip.rotation.x = rSwing * 0.85;
    this.hero.rightLeg.knee.rotation.x = rSwing > 0 ? 0.2 : Math.abs(rSwing) * 1.15;

    // Ball tapped ahead of player (+Z, toward camera!)
    const tap = Math.abs(Math.sin(cycle * 0.5));
    this.ballGroup.position.set(sway * 1.2 + Math.sin(cycle * 0.5) * 0.2, 0.3 + tap * 0.1, 1.05 + tap * 0.45);
    this.ballMesh.rotation.x = t * Math.PI * 16;

    // Iconic Captain Tsubasa Vol. II low front-facing camera!
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(sway * 0.4, 1.18 + bounce * 0.25, 4.75);
    this.camera.lookAt(sway * 0.3, 1.08, 0);
    this.camera.rotation.z = -sway * 0.06;

    return {
      speedlines: 0.55 + 0.2 * Math.sin(cycle),
      impactFlash: 0,
      cutIn: 0,
      cutInLabel: '',
      cutInColor: '#38bdf8',
      duelSparks: 0,
    };
  }

  // =========================================================================
  // 2. CLASH / 1v1 DUEL — Runner facing camera (+Z) meets Defender from behind (-Z)!
  //    Universal (no goal, no pitch markings)
  // =========================================================================
  _animateClash(t) {
    this.hero.root.visible = true;
    this.rival.root.visible = true;
    this.goalGroup.visible = false;

    // Grass scrolls fast then brakes to a dramatic stop as the duel freezes!
    const approach = smoothstep(0.0, 0.42, t);
    this.grassTex.offset.y = -approach * 2.4;

    // Hero runs toward camera then plants into a fierce dribble-duel stance!
    const runPhase = t < 0.4 ? t * Math.PI * 10 : Math.PI * 4;
    const stance = smoothstep(0.28, 0.5, t);
    const heroZ = lerp(-2.8, -0.55, easeOutCubic(approach));
    const heroX = lerp(-0.25, -0.32, stance);

    this.hero.root.position.set(heroX, 0, heroZ);
    this.hero.root.rotation.y = lerp(0, 0.18, stance);
    this.hero.hips.position.y = this.hero.baseHipY - stance * 0.16 + (1 - stance) * Math.abs(Math.sin(runPhase)) * 0.1;
    this.hero.torso.rotation.x = lerp(0.22, 0.32, stance);
    this.hero.head.rotation.x = -0.22;

    // Hero duel arms (shielding balance outward) & legs
    this.hero.leftArm.shoulder.rotation.set(lerp(Math.sin(runPhase) * 0.8, -0.35, stance), 0, lerp(-0.26, -0.72, stance));
    this.hero.leftArm.elbow.rotation.x = -0.85;
    this.hero.rightArm.shoulder.rotation.set(lerp(-Math.sin(runPhase) * 0.8, 0.25, stance), 0, lerp(0.26, 0.68, stance));
    this.hero.rightArm.elbow.rotation.x = -0.8;

    this.hero.leftLeg.hip.rotation.x = lerp(Math.sin(runPhase) * 0.75, -0.45, stance);
    this.hero.leftLeg.knee.rotation.x = lerp(0.3, 0.65, stance);
    this.hero.rightLeg.hip.rotation.x = lerp(-Math.sin(runPhase) * 0.75, 0.42, stance);
    this.hero.rightLeg.knee.rotation.x = lerp(0.3, 0.55, stance);

    // Ball right at hero's front foot between both players
    this.ballGroup.position.set(heroX + 0.18, 0.3, heroZ + 0.78);
    this.ballMesh.rotation.x = approach * Math.PI * 6;

    // Rival Defender (#4) steps into the foreground WITH HIS BACK TO THE CAMERA!
    const defStep = smoothstep(0.08, 0.48, t);
    const defZ = lerp(3.4, 1.55, easeOutCubic(defStep));
    const defX = lerp(1.25, 0.68, easeOutCubic(defStep));

    this.rival.root.position.set(defX, 0, defZ);
    this.rival.root.rotation.y = Math.PI - 0.22; // Back to camera, angled slightly toward hero!
    this.rival.hips.position.y = this.rival.baseHipY - 0.2; // Low athletic defensive crouch!
    this.rival.torso.rotation.x = 0.34;
    this.rival.head.rotation.x = -0.25;

    // Wide defensive blocking arms (outward away from torso) & planted legs
    this.rival.leftArm.shoulder.rotation.set(-0.2, 0, -0.82);
    this.rival.leftArm.elbow.rotation.x = -0.65;
    this.rival.rightArm.shoulder.rotation.set(-0.2, 0, 0.82);
    this.rival.rightArm.elbow.rotation.x = -0.65;
    this.rival.leftLeg.hip.rotation.set(-0.35, 0, 0.22);
    this.rival.leftLeg.knee.rotation.x = 0.6;
    this.rival.rightLeg.hip.rotation.set(0.35, 0, -0.22);
    this.rival.rightLeg.knee.rotation.x = 0.55;

    // Over-the-shoulder Tsubasa confrontation camera (pushing in slightly during tense standoff!)
    const zoom = smoothstep(0.35, 0.95, t);
    this.camera.fov = lerp(48, 38, zoom);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(lerp(0.15, -0.05, zoom), lerp(1.38, 1.24, zoom), lerp(4.85, 3.95, zoom));
    this.camera.lookAt(0.05, 1.15, -0.2);

    const duelSparks = smoothstep(0.42, 0.55, t);
    const cutIn = smoothstep(0.46, 0.54, t) * (1 - smoothstep(0.76, 0.86, t));

    return {
      speedlines: 0.35 + duelSparks * 0.55,
      impactFlash: t > 0.44 && t < 0.52 ? (1 - (t - 0.44) / 0.08) * 0.5 : 0,
      cutIn,
      cutInLabel: '1 VS 1 DUEL!!',
      cutInColor: '#ef4444',
      duelSparks,
    };
  }

  // =========================================================================
  // 3. SUPER SHOT — Epic Realistic + Anime Multi-Phase Kick!
  //    Phases: Run-Up -> Deep Plant & Coiled Twist -> Whip Kick -> Impact -> Airborne Follow-Through
  //    Universal (NO goal, NO pitch markings)
  // =========================================================================
  _animateShot(t) {
    this.hero.root.visible = true;
    this.goalGroup.visible = false;

    const ballStart = new THREE.Vector3(0.32, 0.32, 1.15);
    const ballEnd = new THREE.Vector3(2.45, 2.05, 7.2);

    let speedlines = 0;
    let impactFlash = 0;
    let cutIn = 0;

    if (t < 0.22) {
      // PHASE 1: Dynamic angled approach run-up toward the ball!
      const p = t / 0.22;
      const runCycle = p * Math.PI * 3.0;
      this.grassTex.offset.y = -p * 1.1;

      const rx = lerp(-1.1, -0.32, easeOutCubic(p));
      const rz = lerp(-1.85, 0.22, easeOutCubic(p));
      this.hero.root.position.set(rx, 0, rz);
      this.hero.root.rotation.y = lerp(0.42, 0.24, p);

      this.hero.hips.position.y = this.hero.baseHipY + Math.abs(Math.sin(runCycle)) * 0.14 - p * 0.08;
      this.hero.hips.rotation.set(0.08, Math.sin(runCycle) * 0.18, -0.08 * p);
      this.hero.torso.rotation.set(0.28, Math.sin(runCycle) * 0.22, -0.06 * p);
      this.hero.head.rotation.set(-0.16, -0.08, 0);

      this.hero.leftArm.shoulder.rotation.set(Math.sin(runCycle) * 0.9, 0, -0.32);
      this.hero.leftArm.elbow.rotation.x = -1.1;
      this.hero.rightArm.shoulder.rotation.set(-Math.sin(runCycle) * 0.9, 0, 0.32);
      this.hero.rightArm.elbow.rotation.x = -1.1;

      const ls = Math.sin(runCycle);
      this.hero.leftLeg.hip.rotation.x = ls * 0.85;
      this.hero.leftLeg.knee.rotation.x = ls > 0 ? 0.2 : Math.abs(ls) * 1.1;
      this.hero.rightLeg.hip.rotation.x = -ls * 0.85;
      this.hero.rightLeg.knee.rotation.x = -ls > 0 ? 0.2 : Math.abs(ls) * 1.1;

      this.ballGroup.position.copy(ballStart);
      this.ballAuraMat.opacity = p * 0.3;

      this.camera.fov = lerp(50, 46, p);
      this.camera.updateProjectionMatrix();
      this.camera.position.set(lerp(2.0, 1.75, p), lerp(1.3, 1.05, p), lerp(5.8, 5.25, p));
      this.camera.lookAt(lerp(-0.2, 0.0, p), 1.18, 0.35);
      this.camera.rotation.z = lerp(0.0, -0.04, p);

      speedlines = p * 0.45;
    } else if (t < 0.42) {
      // PHASE 2: Deep Athletic Plant & Extreme Coiled Bow-Tension Wind-Up!
      const p = (t - 0.22) / 0.2;
      const coil = easeOutCubic(p);
      this.grassTex.offset.y = -1.1;

      this.hero.root.position.set(lerp(-0.32, -0.22, coil), 0, lerp(0.22, 0.42, coil));
      this.hero.root.rotation.y = lerp(0.24, -0.12, coil);

      this.hero.hips.position.y = this.hero.baseHipY - lerp(0.08, 0.22, coil);
      this.hero.hips.rotation.set(
        lerp(0.08, -0.14, coil),
        lerp(0.0, -0.4, coil),
        lerp(-0.08, -0.26, coil)
      );
      this.hero.torso.rotation.set(
        lerp(0.28, -0.26, coil),
        lerp(0.0, -0.5, coil),
        lerp(-0.06, -0.16, coil)
      );
      this.hero.head.rotation.set(0.16, 0.52 * coil, 0.16 * coil);

      // Left balance arm reaches high out to the side (clear of legs); right arm whips back!
      this.hero.leftArm.shoulder.rotation.set(lerp(-0.2, -0.45, coil), 0, lerp(-0.32, -1.35, coil));
      this.hero.leftArm.elbow.rotation.x = lerp(-1.0, -0.28, coil);
      this.hero.rightArm.shoulder.rotation.set(lerp(0.2, 0.85, coil), 0, lerp(0.32, 0.92, coil));
      this.hero.rightArm.elbow.rotation.x = lerp(-1.0, -0.55, coil);

      // Left leg deeply planted & bent; Right kicking leg swept WAY back in clear silhouette!
      this.hero.leftLeg.hip.rotation.set(lerp(-0.2, -0.44, coil), 0, -0.12 * coil);
      this.hero.leftLeg.knee.rotation.x = lerp(0.3, 0.68, coil);
      this.hero.rightLeg.hip.rotation.set(lerp(0.2, 1.48, coil), 0, 0.22 * coil);
      this.hero.rightLeg.knee.rotation.x = lerp(0.4, 1.55, coil);

      this.ballGroup.position.copy(ballStart);
      this.ballAuraMat.opacity = lerp(0.3, 0.82, p);
      this.ballAura.scale.setScalar(1 + Math.sin(t * 55) * 0.18);

      // Full-body dramatic low 3/4 framing (head to boots completely visible!)
      this.camera.fov = lerp(46, 42, easeInOutQuad(p));
      this.camera.updateProjectionMatrix();
      this.camera.position.set(lerp(1.75, 1.55, p), lerp(1.05, 0.92, p), lerp(5.25, 4.95, p));
      this.camera.lookAt(0.05, 1.15, 0.45);
      this.camera.rotation.z = lerp(-0.04, -0.07, p);

      speedlines = lerp(0.45, 0.9, p);
      cutIn = smoothstep(0.23, 0.29, t) * (1 - smoothstep(0.37, 0.42, t));
    } else if (t < 0.49) {
      // PHASE 3: Explosive Catapult Whip Uncoiling Into the Ball!
      const p = (t - 0.42) / 0.07;
      const whip = easeInOutQuad(p);
      this.grassTex.offset.y = -1.1;

      this.hero.root.position.set(lerp(-0.22, -0.12, whip), 0, lerp(0.42, 0.52, whip));
      this.hero.root.rotation.y = lerp(-0.12, 0.22, whip);

      this.hero.hips.position.y = this.hero.baseHipY - lerp(0.22, 0.18, whip);
      this.hero.hips.rotation.set(
        lerp(-0.14, 0.1, whip),
        lerp(-0.4, 0.36, whip),
        lerp(-0.26, -0.36, whip)
      );
      this.hero.torso.rotation.set(
        lerp(-0.26, 0.18, whip),
        lerp(-0.5, 0.34, whip),
        lerp(-0.16, -0.2, whip)
      );
      this.hero.head.rotation.set(0.06, lerp(0.52, -0.22, whip), 0.18);

      this.hero.leftArm.shoulder.rotation.set(lerp(-0.45, 0.55, whip), 0, lerp(-1.35, -1.12, whip));
      this.hero.leftArm.elbow.rotation.x = -0.45;
      this.hero.rightArm.shoulder.rotation.set(lerp(0.85, -0.62, whip), 0, lerp(0.92, 0.65, whip));
      this.hero.rightArm.elbow.rotation.x = -0.55;

      this.hero.leftLeg.hip.rotation.set(lerp(-0.44, -0.24, whip), 0, -0.16);
      this.hero.leftLeg.knee.rotation.x = lerp(0.68, 0.32, whip);
      this.hero.rightLeg.hip.rotation.set(lerp(1.48, -0.72, whip), 0, lerp(0.22, -0.06, whip));
      this.hero.rightLeg.knee.rotation.x = lerp(1.55, 0.1, whip);

      this.ballGroup.position.copy(ballStart);
      this.ballAuraMat.opacity = 0.92;

      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(1.45, 0.95, 4.95);
      this.camera.lookAt(0.1, 1.14, 0.55);
      this.camera.rotation.z = -0.07;

      speedlines = 0.95;
    } else if (t < 0.57) {
      // PHASE 4: IMPACT FREEZE-FRAME! (Clean instep strike right behind compressed ball!)
      const p = (t - 0.49) / 0.08;
      this.grassTex.offset.y = -1.1;

      this.hero.root.position.set(-0.1, 0, 0.52);
      this.hero.root.rotation.y = 0.26;

      this.hero.hips.position.y = this.hero.baseHipY - 0.16;
      this.hero.hips.rotation.set(0.12, 0.42, -0.38);
      this.hero.torso.rotation.set(0.22, 0.4, -0.2);
      this.hero.head.rotation.set(-0.08, -0.32, 0.22);

      this.hero.leftArm.shoulder.rotation.set(0.65, 0, -1.18);
      this.hero.leftArm.elbow.rotation.x = -0.38;
      this.hero.rightArm.shoulder.rotation.set(-0.82, 0, 0.68);
      this.hero.rightArm.elbow.rotation.x = -0.45;

      this.hero.leftLeg.hip.rotation.set(-0.22, 0, -0.18);
      this.hero.leftLeg.knee.rotation.x = 0.28;
      this.hero.rightLeg.hip.rotation.set(-0.78, 0, -0.08);
      this.hero.rightLeg.knee.rotation.x = 0.06;

      // Ball compressed along Z (kick impact axis!) cleanly in front of boot instep
      this.ballGroup.position.copy(ballStart).add(new THREE.Vector3(0.08, 0.06, 0.16));
      this.ballGroup.scale.set(1.22, 1.24, 0.68);
      this.ballAuraMat.opacity = 0.95;

      this.shockRings.forEach((ring, i) => {
        ring.position.copy(ballStart).add(new THREE.Vector3(0.08, 0.08, 0.35 + i * 0.28));
        ring.scale.setScalar(0.5 + p * (2.1 + i * 0.65));
        ring.material.opacity = (1 - p) * 0.9;
      });

      const shake = (1 - p) * 0.12;
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(1.42 + Math.sin(t * 260) * shake, 0.96 + Math.cos(t * 210) * shake, 5.05);
      this.camera.lookAt(0.12, 1.16, 0.6);
      this.camera.rotation.z = -0.08;

      impactFlash = (1 - p) * 0.45;
      speedlines = 1.0;
    } else {
      // PHASE 5: EPIC AIRBORNE FOLLOW-THROUGH & BLAZING BALL LAUNCH!
      const p = (t - 0.57) / 0.43;
      const fly = easeOutCubic(Math.min(1, p * 1.1));
      const follow = easeOutCubic(Math.min(1, p * 1.4));
      this.grassTex.offset.y = -1.1;

      const hopArc = Math.sin(Math.min(1, p * 1.5) * Math.PI) * 0.26;
      this.hero.root.position.set(lerp(-0.1, 0.12, follow), hopArc, lerp(0.52, 0.96, follow));
      this.hero.root.rotation.y = lerp(0.26, 0.58, follow);

      this.hero.hips.position.y = this.hero.baseHipY - lerp(0.16, 0.12, follow);
      this.hero.hips.rotation.set(
        lerp(0.12, 0.22, follow),
        lerp(0.42, 0.74, follow),
        lerp(-0.38, -0.44, follow)
      );
      this.hero.torso.rotation.set(
        lerp(0.22, 0.32, follow),
        lerp(0.4, 0.58, follow),
        lerp(-0.2, -0.16, follow)
      );
      this.hero.head.rotation.set(-0.14, -0.52, 0.24);

      this.hero.leftArm.shoulder.rotation.set(lerp(0.65, 0.92, follow), 0, -1.25);
      this.hero.leftArm.elbow.rotation.x = -0.25;
      this.hero.rightArm.shoulder.rotation.set(lerp(-0.82, -1.28, follow), 0, 0.74);
      this.hero.rightArm.elbow.rotation.x = -0.3;

      this.hero.leftLeg.hip.rotation.set(lerp(-0.22, 0.48, follow), 0, -0.18);
      this.hero.leftLeg.knee.rotation.x = lerp(0.28, 0.82, follow);
      this.hero.rightLeg.hip.rotation.set(lerp(-0.78, -1.55, follow), 0, -0.25);
      this.hero.rightLeg.knee.rotation.x = lerp(0.06, 0.2, follow);

      const curPos = new THREE.Vector3().lerpVectors(ballStart, ballEnd, fly);
      curPos.x += Math.sin(fly * Math.PI) * 0.65;
      curPos.y += Math.sin(fly * Math.PI) * 0.5;
      this.ballGroup.position.copy(curPos);
      this.ballMesh.rotation.x = p * Math.PI * 22;
      this.ballAuraMat.opacity = 0.9;

      this.trailSpheres.forEach((s, i) => {
        const tp = clamp(p - (i + 1) * 0.022, 0, 1);
        const tf = easeOutCubic(Math.min(1, tp * 1.1));
        const pos = new THREE.Vector3().lerpVectors(ballStart, ballEnd, tf);
        pos.x += Math.sin(tf * Math.PI) * 0.65;
        pos.y += Math.sin(tf * Math.PI) * 0.5;
        s.position.copy(pos);
        s.material.opacity = (1 - i / this.trailSpheres.length) * 0.82;
      });

      const shake = Math.max(0, 1 - p * 3) * 0.12;
      this.camera.fov = lerp(42, 50, p);
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        lerp(1.42, 1.75, p) + Math.sin(t * 170) * shake,
        lerp(0.96, 1.35, p),
        lerp(5.05, 5.95, p)
      );
      this.camera.lookAt(lerp(0.12, 0.35, p), lerp(1.16, 1.28, p), 0.8);
      this.camera.rotation.z = lerp(-0.08, -0.03, p);

      speedlines = (1 - p * 0.45) * 0.95;
    }

    return {
      speedlines,
      impactFlash,
      cutIn,
      cutInLabel: 'DRIVE SHOT!!',
      cutInColor: '#f97316',
      duelSparks: 0,
    };
  }

  // =========================================================================
  // 4. GOALKEEPER DIVE — Universal Front Goalmouth Save in Slow-Mo!
  //    NO striker, NO pitch markings — only goal, keeper & incoming fiery ball!
  // =========================================================================
  _animateGkDive(t) {
    this.keeper.root.visible = true;
    this.goalGroup.visible = true;
    this.grassTex.offset.y = 0;

    // Goal is at z = -2.5; ball screams in from foreground (+5.5) toward top-right corner!
    const ballStart = new THREE.Vector3(-0.6, 1.2, 6.2);
    const ballPeak = new THREE.Vector3(2.85, 2.35, -1.7);
    const ballDeflect = new THREE.Vector3(4.5, 2.95, -2.5);

    let ballPos;
    let impactFlash = 0;
    let speedlines = 0.62;
    const cutIn = smoothstep(0.08, 0.16, t) * (1 - smoothstep(0.32, 0.4, t));

    if (t < 0.74) {
      const p = t / 0.74;
      const slowP = p < 0.25 ? p * 1.8 : 0.45 + ((p - 0.25) / 0.75) * 0.55;
      ballPos = new THREE.Vector3().lerpVectors(ballStart, ballPeak, slowP);
      ballPos.y += Math.sin(slowP * Math.PI) * 0.5;
    } else {
      const p = (t - 0.74) / 0.26;
      ballPos = new THREE.Vector3().lerpVectors(ballPeak, ballDeflect, easeOutCubic(p));
      if (p < 0.28) impactFlash = (1 - p / 0.28) * 0.85;
      speedlines = 0.95;

      this.shockRings.forEach((r, i) => {
        r.position.copy(ballPeak);
        r.lookAt(this.camera.position);
        r.scale.setScalar(0.35 + p * (2.5 + i * 0.75));
        r.material.opacity = Math.max(0, (1 - p * 1.4) * 0.9);
      });
    }

    this.ballGroup.position.copy(ballPos);
    this.ballMesh.rotation.x = -t * Math.PI * 22;
    this.ballAuraMat.opacity = 0.85;

    this.trailSpheres.forEach((s, i) => {
      const tp = clamp(t - (i + 1) * 0.018, 0, 0.74) / 0.74;
      const slowP = tp < 0.25 ? tp * 1.8 : 0.45 + ((tp - 0.25) / 0.75) * 0.55;
      const p = new THREE.Vector3().lerpVectors(ballStart, ballPeak, slowP);
      p.y += Math.sin(slowP * Math.PI) * 0.5;
      s.position.copy(p);
      s.material.opacity = (1 - i / this.trailSpheres.length) * 0.72;
    });

    // Keeper heroic horizontal dive across the goalmouth!
    const prep = smoothstep(0.0, 0.16, t);
    const dive = smoothstep(0.14, 0.76, t);
    const land = smoothstep(0.76, 1.0, t);

    const gkX = lerp(-0.35, 2.05, easeOutCubic(dive)) + land * 0.45;
    const gkY = 0.0 - prep * 0.18 + Math.sin(dive * Math.PI * 0.88) * 1.15 - land * 0.55;
    this.keeper.root.position.set(gkX, Math.max(0.0, gkY), -1.75);
    this.keeper.hips.position.y = this.keeper.baseHipY;
    this.keeper.hips.rotation.z = lerp(0, -1.42, easeOutCubic(dive)) - land * 0.15;

    // Arms stretch straight overhead (outward then up) toward the top-right corner!
    this.keeper.leftArm.shoulder.rotation.set(-0.15, 0, lerp(-0.5, -2.95, easeOutCubic(dive)));
    this.keeper.rightArm.shoulder.rotation.set(-0.15, 0, lerp(0.5, 3.05, easeOutCubic(dive)));
    this.keeper.leftLeg.hip.rotation.x = 0.22 * dive;
    this.keeper.rightLeg.hip.rotation.x = -0.35 * dive;
    this.keeper.rightLeg.knee.rotation.x = 0.5 * dive;

    // Front camera zooming dramatically onto the diving save
    const zoom = smoothstep(0.05, 0.74, t);
    this.camera.fov = lerp(52, 36, zoom);
    this.camera.updateProjectionMatrix();
    const shake = t > 0.74 && t < 0.88 ? Math.sin(t * 210) * 0.12 : 0;
    this.camera.position.set(lerp(0.15, 1.05, zoom) + shake, lerp(1.5, 1.85, zoom), lerp(7.8, 5.2, zoom));
    this.camera.lookAt(lerp(0.9, 2.25, zoom), lerp(1.65, 2.05, zoom), -1.8);
    this.camera.rotation.z = lerp(0, 0.05, zoom);

    return {
      speedlines,
      impactFlash,
      cutIn,
      cutInLabel: 'SUPER SAVE!!',
      cutInColor: '#facc15',
      duelSparks: 0,
    };
  }

  _renderOverlayFX(fx, t) {
    const ctx = this.fxCtx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Anime radial speedlines
    if (fx.speedlines > 0.05) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.48);
      const count = 44;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.sin(t * 14 + i) * 0.02;
        const inner = Math.min(w, h) * (0.35 + ((i * 37) % 10) * 0.02 - fx.speedlines * 0.08);
        const outer = Math.max(w, h) * 0.85;
        ctx.strokeStyle = i % 5 === 0
          ? `rgba(56, 189, 248, ${fx.speedlines * 0.5})`
          : `rgba(255, 255, 255, ${fx.speedlines * 0.36})`;
        ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Electric 1v1 Duel Sparks between striker and defender
    if (fx.duelSparks > 0.05) {
      ctx.save();
      ctx.globalAlpha = fx.duelSparks;
      const cx = w * 0.52;
      const cy = h * 0.54;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.5;
      for (let b = 0; b < 4; b++) {
        const angle = (b / 4) * Math.PI * 2 + t * 8;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        for (let seg = 1; seg <= 4; seg++) {
          px += Math.cos(angle + Math.sin(t * 40 + seg + b) * 0.7) * 28;
          py += Math.sin(angle + Math.cos(t * 36 + seg + b) * 0.7) * 28;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Anime Cut-in Banner
    if (fx.cutIn > 0.02) {
      ctx.save();
      ctx.globalAlpha = fx.cutIn;
      const barH = h * 0.2;
      const barY = h * 0.1;
      ctx.translate(0, barY);
      ctx.transform(1, -0.035, 0, 1, 0, 0);

      ctx.fillStyle = 'rgba(9, 13, 28, 0.92)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillStyle = fx.cutInColor;
      ctx.fillRect(0, 0, w, 5);
      ctx.fillRect(0, barH - 5, w, 5);

      const cx = w * 0.26;
      const cy = barH * 0.52;
      for (const dir of [-1, 1]) {
        const ex = cx + dir * 48;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ex - 26 * dir, cy - 6);
        ctx.lineTo(ex + 22 * dir, cy - 12);
        ctx.lineTo(ex + 16 * dir, cy + 10);
        ctx.lineTo(ex - 20 * dir, cy + 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.fillStyle = fx.cutInColor;
        ctx.beginPath();
        ctx.arc(ex + 2 * dir, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(ex + 2 * dir, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = `900 italic ${Math.max(24, Math.floor(barH * 0.48))}px Impact, "Arial Black", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 6;
      ctx.strokeText(fx.cutInLabel, w * 0.46, barH * 0.68);
      ctx.fillText(fx.cutInLabel, w * 0.46, barH * 0.68);
      ctx.restore();
    }

    // 4. Impact Frame Flash
    if (fx.impactFlash > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${fx.impactFlash * 0.62})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
