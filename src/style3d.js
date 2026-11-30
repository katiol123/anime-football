import * as THREE from 'three';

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
    70, 70, 70, 255,
    155, 155, 155, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function createPitchTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Striped anime grass
  const stripes = 16;
  const sh = c.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1d9a4a' : '#26b559';
    ctx.fillRect(0, i * sh, c.width, sh + 1);
  }

  // Subtle turf grain lines
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 160; i++) {
    ctx.fillRect(0, (i * 7) % c.height, c.width, 2);
  }

  // Crisp pitch lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  // Touchlines & goal line
  ctx.strokeRect(48, 36, c.width - 96, c.height - 72);
  // Penalty box near top (z negative)
  ctx.strokeRect(212, 36, 600, 250);
  // 6-yard box
  ctx.strokeRect(352, 36, 320, 96);
  // Penalty arc
  ctx.beginPath();
  ctx.arc(512, 210, 110, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  // Penalty spot
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(512, 200, 9, 0, Math.PI * 2);
  ctx.fill();
  // Halfway line
  ctx.beginPath();
  ctx.moveTo(48, 720);
  ctx.lineTo(c.width - 48, 720);
  ctx.stroke();
  // Center circle
  ctx.beginPath();
  ctx.arc(512, 720, 130, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  return tex;
}

function createBallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, c.width, c.height);

  // Stylized anime football panels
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

  // Dynamic cyan accent seams
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  for (let i = 0; i < centers.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(centers[i][0], centers[i][1]);
    ctx.lineTo(centers[i + 1][0], centers[i + 1][1]);
    ctx.stroke();
  }

  return new THREE.CanvasTexture(c);
}

function addOutline(mesh, thickness = 1.055, color = 0x090d16) {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  mesh.add(outline);
  return outline;
}

export class Style3DRenderer {
  constructor(container) {
    this.container = container;

    // WebGL Canvas
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'stage-canvas';
    container.appendChild(this.renderer.domElement);

    // 2D Anime FX Overlay (speedlines, impact frames, aura, cut-in)
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'fx-overlay';
    container.appendChild(this.fxCanvas);
    this.fxCtx = this.fxCanvas.getContext('2d');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1b3a);
    this.scene.fog = new THREE.Fog(0x10254a, 24, 95);

    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 200);
    this.gradientMap = createToonGradient();

    this._buildLights();
    this._buildStadium();
    this._buildGoal();
    this._buildBall();
    this._buildFirstPersonLegs();
    this._buildDefender();
    this._buildGoalkeeper();
    this._buildShotTrail();

    this.resize();
  }

  _toonMat(color, extra = {}) {
    return new THREE.MeshToonMaterial({
      color,
      gradientMap: this.gradientMap,
      ...extra,
    });
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x164a28, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 2.2);
    sun.position.set(14, 24, 16);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rim.position.set(-16, 10, -22);
    this.scene.add(rim);
  }

  _buildStadium() {
    // Pitch
    const pitchGeo = new THREE.PlaneGeometry(54, 80);
    const pitchMat = new THREE.MeshToonMaterial({
      map: createPitchTexture(),
      gradientMap: this.gradientMap,
    });
    this.pitch = new THREE.Mesh(pitchGeo, pitchMat);
    this.pitch.rotation.x = -Math.PI / 2;
    this.pitch.position.set(0, 0, -6);
    this.scene.add(this.pitch);

    // Anime twilight sky dome ring / backdrop stands
    const standMat = this._toonMat(0x13203d);
    const standAccentMat = this._toonMat(0x1e3a6d);

    // Back stand behind goal
    const backStand = new THREE.Mesh(new THREE.BoxGeometry(72, 14, 10), standMat);
    backStand.position.set(0, 7, -42);
    addOutline(backStand, 1.015);
    this.scene.add(backStand);

    // Advertising boards behind goal
    const boardMat = this._toonMat(0x0284c7);
    const board = new THREE.Mesh(new THREE.BoxGeometry(44, 1.3, 0.4), boardMat);
    board.position.set(0, 0.65, -30.5);
    addOutline(board, 1.02);
    this.scene.add(board);

    // Side stands
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(10, 12, 84), standAccentMat);
      s.position.set(side * 33, 6, -6);
      this.scene.add(s);
    }

    // Stadium floodlights (4 iconic anime towers)
    const poleMat = this._toonMat(0x334155);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const towerPos = [
      [-26, -38],
      [26, -38],
      [-28, 16],
      [28, 16],
    ];
    for (const [tx, tz] of towerPos) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 28, 8), poleMat);
      pole.position.set(tx, 14, tz);
      this.scene.add(pole);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.7), lampMat);
      lamp.position.set(tx, 27.5, tz);
      lamp.lookAt(0, 0, -18);
      this.scene.add(lamp);
    }

    // Stylized crowd dots on back stand
    const crowdGeo = new THREE.BoxGeometry(0.55, 0.75, 0.4);
    const colors = [0x38bdf8, 0xf97316, 0xfacc15, 0xf43f5e, 0xe2e8f0];
    this.crowdGroup = new THREE.Group();
    for (let row = 0; row < 4; row++) {
      for (let col = -24; col <= 24; col += 2) {
        const m = new THREE.Mesh(
          crowdGeo,
          new THREE.MeshBasicMaterial({ color: colors[Math.abs(col + row * 3) % colors.length] })
        );
        m.position.set(col + (row % 2) * 0.6, 3.2 + row * 2.2, -36.5 - row * 0.4);
        this.crowdGroup.add(m);
      }
    }
    this.scene.add(this.crowdGroup);
  }

  _buildGoal() {
    this.goalGroup = new THREE.Group();
    this.goalGroup.position.set(0, 0, -25);

    const postMat = this._toonMat(0xf8fafc);
    const postRadius = 0.14;
    const goalW = 7.6;
    const goalH = 2.8;
    const goalD = 2.6;

    // Left, right posts & crossbar
    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(postRadius, postRadius, goalH, 10), postMat);
    leftPost.position.set(-goalW / 2, goalH / 2, 0);
    addOutline(leftPost, 1.18);
    this.goalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(postRadius, postRadius, goalH, 10), postMat);
    rightPost.position.set(goalW / 2, goalH / 2, 0);
    addOutline(rightPost, 1.18);
    this.goalGroup.add(rightPost);

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(postRadius, postRadius, goalW + postRadius * 2, 10), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, goalH, 0);
    addOutline(crossbar, 1.15);
    this.goalGroup.add(crossbar);

    // Back stanchions
    for (const side of [-1, 1]) {
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, goalD, 8), postMat);
      topBar.rotation.x = Math.PI / 2;
      topBar.position.set(side * (goalW / 2), goalH, -goalD / 2);
      this.goalGroup.add(topBar);

      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, goalH, 8), postMat);
      backPost.position.set(side * (goalW / 2), goalH / 2, -goalD);
      this.goalGroup.add(backPost);
    }

    // Procedural Net (wireframe plane that can ripple!)
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    this.backNetGeo = new THREE.PlaneGeometry(goalW, goalH, 18, 8);
    this.backNetBasePos = this.backNetGeo.attributes.position.array.slice();
    this.backNet = new THREE.Mesh(this.backNetGeo, netMat);
    this.backNet.position.set(0, goalH / 2, -goalD);
    this.goalGroup.add(this.backNet);

    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalD, 16, 6), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, goalH, -goalD / 2);
    this.goalGroup.add(topNet);

    for (const side of [-1, 1]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalH, 6, 8), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(side * (goalW / 2), goalH / 2, -goalD / 2);
      this.goalGroup.add(sideNet);
    }

    this.scene.add(this.goalGroup);
  }

  _buildBall() {
    this.ballGroup = new THREE.Group();
    const ballGeo = new THREE.SphereGeometry(0.34, 24, 20);
    const ballMat = new THREE.MeshToonMaterial({
      map: createBallTexture(),
      gradientMap: this.gradientMap,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    addOutline(this.ballMesh, 1.09, 0x050811);
    this.ballGroup.add(this.ballMesh);

    // Aura shell around ball for super shot
    const auraGeo = new THREE.SphereGeometry(0.47, 16, 14);
    this.ballAuraMat = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.ballAura = new THREE.Mesh(auraGeo, this.ballAuraMat);
    this.ballGroup.add(this.ballAura);

    this.scene.add(this.ballGroup);
  }

  _buildFirstPersonLegs() {
    this.fpRig = new THREE.Group();
    const sockMat = this._toonMat(0xf8fafc);
    const stripeMat = this._toonMat(0x0284c7);
    const bootMat = this._toonMat(0xf97316);

    const makeLeg = () => {
      const g = new THREE.Group();
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.65, 10), sockMat);
      shin.position.y = -0.32;
      addOutline(shin, 1.12);
      g.add(shin);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 10), stripeMat);
      band.position.y = -0.14;
      g.add(band);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.42), bootMat);
      boot.position.set(0, -0.66, -0.11);
      addOutline(boot, 1.12);
      g.add(boot);

      return g;
    };

    this.leftLeg = makeLeg();
    this.rightLeg = makeLeg();
    this.fpRig.add(this.leftLeg);
    this.fpRig.add(this.rightLeg);
    this.scene.add(this.fpRig);
  }

  _buildDefender() {
    this.defender = new THREE.Group();
    const jerseyMat = this._toonMat(0xe11d48);
    const shortsMat = this._toonMat(0x0f172a);
    const skinMat = this._toonMat(0xffd7b5);
    const hairMat = this._toonMat(0x1e1b4b);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.36), jerseyMat);
    torso.position.y = 1.25;
    addOutline(torso, 1.07);
    this.defender.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
    head.position.y = 1.88;
    addOutline(head, 1.09);
    this.defender.add(head);

    const hair = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.32, 7), hairMat);
    hair.position.set(0, 2.08, -0.02);
    addOutline(hair, 1.08);
    this.defender.add(hair);

    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.34), shortsMat);
    shorts.position.y = 0.72;
    addOutline(shorts, 1.07);
    this.defender.add(shorts);

    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.65, 8), skinMat);
      leg.position.set(s * 0.18, 0.32, 0);
      addOutline(leg, 1.1);
      this.defender.add(leg);
    }

    this.scene.add(this.defender);
  }

  _buildGoalkeeper() {
    this.gk = new THREE.Group();

    const jerseyMat = this._toonMat(0xfacc15); // Bright anime keeper yellow
    const trimMat = this._toonMat(0x0f172a);
    const shortsMat = this._toonMat(0x1e293b);
    const skinMat = this._toonMat(0xffd7b5);
    const hairMat = this._toonMat(0x0f172a);
    const headbandMat = this._toonMat(0xef4444);
    const gloveMat = this._toonMat(0xf8fafc);
    const glovePalmMat = this._toonMat(0xf97316);

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.88, 0.38), jerseyMat);
    torso.position.y = 0;
    addOutline(torso, 1.07);
    this.gk.add(torso);

    // Jersey #1 stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.4), trimMat);
    stripe.position.set(0, 0.04, 0.01);
    this.gk.add(stripe);

    // Head + spiky anime hair + red headband
    this.gkHead = new THREE.Group();
    this.gkHead.position.set(0, 0.68, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 14), skinMat);
    addOutline(head, 1.1);
    this.gkHead.add(head);

    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.075, 14), headbandMat);
    headband.position.y = 0.09;
    this.gkHead.add(headband);

    // Spiky hair cones
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), hairMat);
      spike.position.set((i - 2) * 0.09, 0.26, -0.02);
      spike.rotation.z = (i - 2) * -0.28;
      spike.rotation.x = -0.25;
      addOutline(spike, 1.1);
      this.gkHead.add(spike);
    }
    this.gk.add(this.gkHead);

    // Arms with oversized keeper gloves
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.45, 0.34, 0);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.72, 8), jerseyMat);
      arm.position.y = -0.34;
      addOutline(arm, 1.12);
      shoulder.add(arm);

      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.16), gloveMat);
      glove.position.set(0, -0.78, 0.03);
      addOutline(glove, 1.12);
      shoulder.add(glove);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.06), glovePalmMat);
      palm.position.set(0, -0.78, 0.11);
      shoulder.add(palm);

      return shoulder;
    };

    this.gkLeftArm = makeArm(-1);
    this.gkRightArm = makeArm(1);
    this.gk.add(this.gkLeftArm);
    this.gk.add(this.gkRightArm);

    // Shorts & Legs
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.36), shortsMat);
    shorts.position.y = -0.58;
    addOutline(shorts, 1.07);
    this.gk.add(shorts);

    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.2, -0.72, 0);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.78, 8), skinMat);
      leg.position.y = -0.38;
      addOutline(leg, 1.1);
      hip.add(leg);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.34), trimMat);
      boot.position.set(0, -0.8, 0.08);
      addOutline(boot, 1.12);
      hip.add(boot);

      return hip;
    };

    this.gkLeftLeg = makeLeg(-1);
    this.gkRightLeg = makeLeg(1);
    this.gk.add(this.gkLeftLeg);
    this.gk.add(this.gkRightLeg);

    this.scene.add(this.gk);
  }

  _buildShotTrail() {
    // 14 glowing trail spheres + shock rings
    this.trailSpheres = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i < 5 ? 0xfef08a : i < 10 ? 0xf97316 : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32 * (1 - i / 16), 12, 10), mat);
      this.scene.add(m);
      this.trailSpheres.push(m);
    }

    // Shockwave rings
    this.shockRings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.65 + i * 0.35, 0.055, 8, 28),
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

  _resetNet() {
    const pos = this.backNetGeo.attributes.position;
    pos.array.set(this.backNetBasePos);
    pos.needsUpdate = true;
  }

  _rippleNet(hitX, hitY, strength) {
    const pos = this.backNetGeo.attributes.position;
    const base = this.backNetBasePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const dist = Math.hypot(bx - hitX, by - hitY);
      const bulge = Math.exp(-dist * dist * 0.45) * strength;
      pos.array[i * 3 + 2] = base[i * 3 + 2] - bulge;
    }
    pos.needsUpdate = true;
  }

  _hideTrail() {
    for (const s of this.trailSpheres) s.material.opacity = 0;
    for (const r of this.shockRings) r.material.opacity = 0;
    this.ballAuraMat.opacity = 0;
  }

  render(anim, t) {
    this._hideTrail();
    this._resetNet();

    let speedlineIntensity = 0;
    let impactFlash = 0;
    let cutInProgress = 0;
    let cutInLabel = '';
    let cutInColor = '#38bdf8';

    if (anim === 'dribble') {
      this._animateDribble(t);
      speedlineIntensity = 0.45 + 0.25 * Math.sin(t * Math.PI * 8);
    } else if (anim === 'shot') {
      const fx = this._animateShot(t);
      speedlineIntensity = fx.speedlines;
      impactFlash = fx.impactFlash;
      cutInProgress = fx.cutIn;
      cutInLabel = 'DRIVE SHOT!!';
      cutInColor = '#f97316';
    } else if (anim === 'gk_dive') {
      const fx = this._animateGkDive(t);
      speedlineIntensity = fx.speedlines;
      impactFlash = fx.impactFlash;
      cutInProgress = fx.cutIn;
      cutInLabel = 'SUPER SAVE!!';
      cutInColor = '#facc15';
    }

    this.renderer.render(this.scene, this.camera);
    this._renderOverlayFX(speedlineIntensity, impactFlash, cutInProgress, cutInLabel, cutInColor, t);
  }

  _animateDribble(t) {
    // Player sprints from z = 14 toward z = -8 while weaving
    const z = lerp(14, -8, t);
    const weave = Math.sin(t * Math.PI * 2) * 1.4;
    const stridePhase = t * Math.PI * 10;
    const bob = Math.abs(Math.sin(stridePhase)) * 0.16;

    this.camera.fov = 66 + Math.sin(stridePhase) * 1.5;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(weave, 1.55 + bob, z);
    this.camera.lookAt(weave * 0.35, 1.15, z - 12);
    this.camera.rotation.z = -Math.cos(t * Math.PI * 2) * 0.06;

    // Ball bounces ahead of boots
    const tap = Math.pow(Math.abs(Math.sin(stridePhase * 0.5)), 0.7);
    const ballZ = z - 1.55 - tap * 0.55;
    const ballX = weave + Math.sin(stridePhase * 0.5) * 0.22;
    this.ballGroup.position.set(ballX, 0.34 + Math.abs(Math.sin(stridePhase)) * 0.08, ballZ);
    this.ballMesh.rotation.x = -t * Math.PI * 16;
    this.ballMesh.rotation.z = -weave * 0.4;

    // First-person boots running at bottom of view
    this.fpRig.visible = true;
    this.fpRig.position.set(weave, 0.85 + bob * 0.3, z - 0.55);
    this.fpRig.rotation.y = 0;
    this.leftLeg.position.set(-0.24, 0, Math.sin(stridePhase) * 0.42);
    this.leftLeg.rotation.x = Math.sin(stridePhase) * 0.65;
    this.rightLeg.position.set(0.24, 0, -Math.sin(stridePhase) * 0.42);
    this.rightLeg.rotation.x = -Math.sin(stridePhase) * 0.65;

    // Defender tries to lunge & gets feinted past (clear of camera lens)
    this.defender.visible = true;
    this.defender.position.set(lerp(2.9, 1.35, smoothstep(0.15, 0.65, t)), 0, 2.5);
    this.defender.rotation.y = Math.PI + Math.sin(t * 6) * 0.2;

    // Goalkeeper bouncing ready in goal
    this.gk.visible = true;
    this.gk.position.set(Math.sin(t * Math.PI * 4) * 0.5, 1.55, -24.2);
    this.gk.rotation.set(0, 0, 0);
    this.gkLeftArm.rotation.set(-0.5, 0, 0.55);
    this.gkRightArm.rotation.set(-0.5, 0, -0.55);
    this.gkLeftLeg.rotation.set(0, 0, 0.12);
    this.gkRightLeg.rotation.set(0, 0, -0.12);
  }

  _animateShot(t) {
    this.defender.visible = false;
    this.fpRig.visible = true;

    const ballStart = new THREE.Vector3(0, 0.34, -8.5);
    const ballEnd = new THREE.Vector3(2.85, 2.25, -26.8);

    // Phases:
    // 0.00 - 0.34: Charge & wind-up
    // 0.34 - 0.45: Kick swing
    // 0.45 - 0.53: Impact freeze frame!
    // 0.53 - 1.00: Blazing curved drive shot into top-right corner
    let speedlines = 0;
    let impactFlash = 0;
    let cutIn = 0;

    if (t < 0.45) {
      const p = t / 0.45;
      // Dramatic low zoom onto ball
      this.camera.fov = lerp(62, 46, easeInOutQuad(p));
      this.camera.updateProjectionMatrix();
      this.camera.position.set(lerp(-0.4, -0.15, p), lerp(1.55, 1.05, p), lerp(-5.5, -6.7, p));
      this.camera.lookAt(0, 0.55, -12);
      this.camera.rotation.z = lerp(0, -0.08, p);

      this.ballGroup.position.copy(ballStart);
      this.ballMesh.rotation.x -= 0.04;
      this.ballAuraMat.opacity = smoothstep(0.1, 0.44, t) * 0.65;
      this.ballAura.scale.setScalar(1 + Math.sin(t * 50) * 0.14);

      // Right leg draws back then snaps forward
      this.fpRig.position.set(0, 0.9, -7.2);
      this.leftLeg.position.set(-0.32, 0, -0.4);
      this.leftLeg.rotation.x = 0.25;
      const swing = t < 0.32 ? lerp(0.2, 1.15, t / 0.32) : lerp(1.15, -1.15, (t - 0.32) / 0.13);
      this.rightLeg.position.set(0.2, 0, -0.3);
      this.rightLeg.rotation.x = swing;

      speedlines = smoothstep(0.12, 0.45, t) * 0.85;
      cutIn = smoothstep(0.12, 0.22, t) * (1 - smoothstep(0.35, 0.44, t));
    } else if (t < 0.53) {
      // IMPACT FREEZE FRAME
      const p = (t - 0.45) / 0.08;
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
      const shake = (1 - p) * 0.18;
      this.camera.position.set(-0.15 + Math.sin(t * 220) * shake, 1.05 + Math.cos(t * 190) * shake, -6.7);
      this.camera.lookAt(0.2, 0.6, -12);

      this.ballGroup.position.copy(ballStart);
      this.ballGroup.scale.set(1.32, 0.78, 1.25); // Anime squash on impact!
      this.ballAuraMat.opacity = 0.95;

      this.fpRig.position.set(0, 0.9, -7.2);
      this.rightLeg.rotation.x = -1.2;

      // Shockwave rings
      this.shockRings.forEach((ring, i) => {
        ring.position.copy(ballStart).add(new THREE.Vector3(0, 0.1, -0.4 - i * 0.35));
        ring.scale.setScalar(0.5 + p * (2.2 + i * 0.7));
        ring.material.opacity = (1 - p) * 0.9;
      });

      impactFlash = 1 - p * 0.65;
      speedlines = 1.0;
    } else {
      // BALL ROCKETS AWAY
      this.ballGroup.scale.set(1, 1, 1);
      const p = (t - 0.53) / 0.47;
      const fly = easeOutCubic(p);

      // Curved anime trajectory (swerves out right then dips into top corner)
      const curveX = Math.sin(fly * Math.PI) * 1.45;
      const curveY = Math.sin(fly * Math.PI) * 1.35;
      const curPos = new THREE.Vector3(
        lerp(ballStart.x, ballEnd.x, fly) + curveX,
        lerp(ballStart.y, ballEnd.y, fly) + curveY,
        lerp(ballStart.z, ballEnd.z, fly)
      );
      this.ballGroup.position.copy(curPos);
      this.ballMesh.rotation.x = -p * Math.PI * 18;
      this.ballMesh.rotation.y = p * Math.PI * 10;
      this.ballAuraMat.opacity = 0.85;

      // Trail spheres behind ball
      this.trailSpheres.forEach((s, i) => {
        const tp = clamp(p - (i + 1) * 0.028, 0, 1);
        const tf = easeOutCubic(tp);
        s.position.set(
          lerp(ballStart.x, ballEnd.x, tf) + Math.sin(tf * Math.PI) * 1.45,
          lerp(ballStart.y, ballEnd.y, tf) + Math.sin(tf * Math.PI) * 1.35,
          lerp(ballStart.z, ballEnd.z, tf)
        );
        s.material.opacity = (1 - i / this.trailSpheres.length) * 0.78;
      });

      // Camera follows shot with recoil
      const shake = Math.max(0, 1 - p * 3) * 0.16;
      this.camera.fov = lerp(44, 58, p);
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        lerp(-0.15, 0.35, p) + Math.sin(t * 160) * shake,
        lerp(1.05, 1.65, p) + Math.cos(t * 140) * shake,
        lerp(-6.7, -7.8, p)
      );
      this.camera.lookAt(curPos.x * 0.7, Math.max(1.1, curPos.y * 0.75), -24);

      this.fpRig.visible = p < 0.35;
      speedlines = (1 - p * 0.45) * 0.95;

      // Net ripple when ball hits net
      if (p > 0.78) {
        this._rippleNet(ballEnd.x, ballEnd.y - 1.4, (p - 0.78) * 4.5);
      }
    }

    // GK reacts late to the blazing shot
    this.gk.visible = true;
    const diveP = smoothstep(0.62, 0.98, t);
    this.gk.position.set(lerp(0, 2.35, diveP), lerp(1.55, 1.9, Math.sin(diveP * Math.PI)), -24.3);
    this.gk.rotation.z = lerp(0, -1.25, diveP);
    this.gkLeftArm.rotation.set(0, 0, lerp(0.5, 2.9, diveP));
    this.gkRightArm.rotation.set(0, 0, lerp(-0.5, -2.9, diveP));

    return { speedlines, impactFlash, cutIn };
  }

  _animateGkDive(t) {
    this.defender.visible = false;
    this.fpRig.visible = false;
    this.ballGroup.scale.set(1, 1, 1);

    // First-person striker view zoomed dramatically onto the goal as the GK dives in slow-mo!
    const ballStart = new THREE.Vector3(-0.3, 1.15, -13.5);
    const ballPeak = new THREE.Vector3(2.95, 2.28, -24.1);
    const ballDeflect = new THREE.Vector3(4.35, 2.85, -25.4);

    // Slow-mo easing curve: fast launch, hangs in mid-air during GK stretch, then deflects!
    let ballPos;
    let impactFlash = 0;
    let cutIn = smoothstep(0.08, 0.16, t) * (1 - smoothstep(0.32, 0.4, t));
    let speedlines = 0.65;

    if (t < 0.74) {
      const p = t / 0.74;
      const slowP = p < 0.25 ? p * 1.8 : 0.45 + ((p - 0.25) / 0.75) * 0.55;
      ballPos = new THREE.Vector3().lerpVectors(ballStart, ballPeak, slowP);
      ballPos.y += Math.sin(slowP * Math.PI) * 0.55;
    } else {
      const p = (t - 0.74) / 0.26;
      ballPos = new THREE.Vector3().lerpVectors(ballPeak, ballDeflect, easeOutCubic(p));
      if (p < 0.28) impactFlash = (1 - p / 0.28) * 0.85;
      speedlines = 0.95;

      // Shockwave at fingertip deflection!
      this.shockRings.forEach((r, i) => {
        r.position.copy(ballPeak);
        r.lookAt(this.camera.position);
        r.scale.setScalar(0.35 + p * (2.6 + i * 0.8));
        r.material.opacity = Math.max(0, (1 - p * 1.4) * 0.9);
      });
    }

    this.ballGroup.position.copy(ballPos);
    this.ballMesh.rotation.x = -t * Math.PI * 22;
    this.ballMesh.rotation.z = t * Math.PI * 14;
    this.ballAuraMat.opacity = 0.85;

    // Blazing trail behind the ball
    this.trailSpheres.forEach((s, i) => {
      const tp = clamp(t - (i + 1) * 0.018, 0, 0.74) / 0.74;
      const slowP = tp < 0.25 ? tp * 1.8 : 0.45 + ((tp - 0.25) / 0.75) * 0.55;
      const p = new THREE.Vector3().lerpVectors(ballStart, ballPeak, slowP);
      p.y += Math.sin(slowP * Math.PI) * 0.55;
      s.position.copy(p);
      s.material.opacity = (1 - i / this.trailSpheres.length) * 0.72;
    });

    // Dramatic goalkeeper dive!
    this.gk.visible = true;
    const prep = smoothstep(0.0, 0.16, t);
    const dive = smoothstep(0.14, 0.76, t);
    const land = smoothstep(0.76, 1.0, t);

    const gkX = lerp(-0.35, 2.35, easeOutCubic(dive)) + land * 0.45;
    const gkY = 1.48 - prep * 0.25 + Math.sin(dive * Math.PI * 0.88) * 0.92 - land * 0.95;
    this.gk.position.set(gkX, Math.max(0.55, gkY), -24.1);
    this.gk.rotation.z = lerp(0, -1.42, easeOutCubic(dive)) - land * 0.15;
    this.gk.rotation.y = lerp(0, 0.25, dive);

    // Arms stretch straight overhead toward top-right corner!
    this.gkLeftArm.rotation.set(-0.2, 0, lerp(0.55, 2.95, easeOutCubic(dive)));
    this.gkRightArm.rotation.set(-0.2, 0, lerp(-0.55, -3.05, easeOutCubic(dive)));
    this.gkLeftLeg.rotation.set(0.25 * dive, 0, 0.18);
    this.gkRightLeg.rotation.set(-0.35 * dive, 0, -0.22);

    // Camera zooms in dramatically toward the top-right corner duel
    const zoom = smoothstep(0.05, 0.74, t);
    this.camera.fov = lerp(58, 34, zoom);
    this.camera.updateProjectionMatrix();
    const shake = t > 0.74 && t < 0.88 ? Math.sin(t * 210) * 0.14 : 0;
    this.camera.position.set(lerp(0.2, 1.15, zoom) + shake, lerp(1.55, 1.85, zoom), lerp(-12.5, -16.2, zoom));
    this.camera.lookAt(lerp(1.1, 2.55, zoom), lerp(1.7, 2.15, zoom), -24.2);
    this.camera.rotation.z = lerp(0, 0.055, zoom);

    return { speedlines, impactFlash, cutIn };
  }

  _renderOverlayFX(speedlines, impactFlash, cutIn, cutInLabel, cutInColor, t) {
    const ctx = this.fxCtx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Anime radial speedlines
    if (speedlines > 0.05) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.48);
      const count = 42;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.sin(t * 14 + i) * 0.02;
        const inner = Math.min(w, h) * (0.34 + ((i * 37) % 10) * 0.02 - speedlines * 0.08);
        const outer = Math.max(w, h) * 0.85;
        ctx.strokeStyle = i % 5 === 0
          ? `rgba(56, 189, 248, ${speedlines * 0.5})`
          : `rgba(255, 255, 255, ${speedlines * 0.38})`;
        ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Anime Cut-in Banner (stylized eyes / power bar)
    if (cutIn > 0.02) {
      ctx.save();
      ctx.globalAlpha = cutIn;
      const barH = h * 0.22;
      const barY = h * 0.14;
      ctx.translate(0, barY);
      ctx.transform(1, -0.04, 0, 1, 0, 0);

      // Dark dramatic strip
      ctx.fillStyle = 'rgba(9, 13, 28, 0.92)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillStyle = cutInColor;
      ctx.fillRect(0, 0, w, 5);
      ctx.fillRect(0, barH - 5, w, 5);

      // Stylized anime eyes drawn with vectors
      const cx = w * 0.28;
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

        // Glowing iris
        ctx.fillStyle = cutInColor;
        ctx.beginPath();
        ctx.arc(ex + 2 * dir, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(ex + 2 * dir, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bold anime callout text
      ctx.font = `900 italic ${Math.max(22, Math.floor(barH * 0.48))}px Impact, "Arial Black", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 6;
      ctx.strokeText(cutInLabel, w * 0.48, barH * 0.68);
      ctx.fillText(cutInLabel, w * 0.48, barH * 0.68);
      ctx.restore();
    }

    // 3. Impact Frame Flash
    if (impactFlash > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${impactFlash * 0.62})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
