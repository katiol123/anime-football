import * as THREE from 'three';

export function addOutline(mesh, thickness = 1.06, color = 0x090d16) {
  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(thickness);
  mesh.add(outline);
  return outline;
}

function createFaceTexture(skinHex, eyeColorHex, browColorHex, expression = 'determined') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Skin base
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle anime chin/cheek blush & cel shade
  ctx.fillStyle = 'rgba(180, 90, 60, 0.14)';
  ctx.fillRect(0, 175, c.width, 81);

  // Face center on sphere UV (u = 0.5 -> x = 256, v = 0.5 -> y = 128)
  const cx = 256;
  const cy = 126;

  for (const side of [-1, 1]) {
    const ex = cx + side * 34;
    const ey = cy;

    // White sclera (sharp anime eye shape)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(ex - side * 20, ey - 2);
    ctx.lineTo(ex + side * 18, ey - 10);
    ctx.lineTo(ex + side * 15, ey + 10);
    ctx.lineTo(ex - side * 16, ey + 9);
    ctx.closePath();
    ctx.fill();

    // Colored iris
    ctx.fillStyle = eyeColorHex;
    ctx.beginPath();
    ctx.ellipse(ex + side * 1, ey + 1, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(ex + side * 1, ey + 1, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Anime catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - side * 2.5, ey - 3, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Thick upper eyelash line
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ex - side * 21, ey - 2);
    ctx.lineTo(ex + side * 20, ey - 11);
    ctx.stroke();

    // Expressive angled eyebrows
    ctx.strokeStyle = browColorHex;
    ctx.lineWidth = expression === 'fierce' ? 7 : 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const innerDrop = expression === 'fierce' ? 12 : 7;
    ctx.moveTo(ex - side * 20, ey - 15 + innerDrop);
    ctx.lineTo(ex + side * 22, ey - 24);
    ctx.stroke();
  }

  // Stylized anime nose shadow
  ctx.fillStyle = 'rgba(130, 70, 50, 0.45)';
  ctx.beginPath();
  ctx.moveTo(cx, cy + 12);
  ctx.lineTo(cx - 4, cy + 24);
  ctx.lineTo(cx + 3, cy + 25);
  ctx.closePath();
  ctx.fill();

  // Mouth
  ctx.strokeStyle = '#4a251d';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expression === 'fierce') {
    // Gritted determined shout
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 16, cy + 36, 32, 10);
    ctx.strokeRect(cx - 16, cy + 36, 32, 10);
  } else {
    ctx.moveTo(cx - 14, cy + 40);
    ctx.quadraticCurveTo(cx, cy + 37, cx + 15, cy + 42);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJerseyTexture(primaryHex, secondaryHex, numberStr, stripeStyle = 'vertical') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, c.width, c.height);

  // Team stripes / trim
  ctx.fillStyle = secondaryHex;
  if (stripeStyle === 'vertical') {
    ctx.fillRect(0, 0, 68, 512);
    ctx.fillRect(444, 0, 68, 512);
    ctx.fillRect(0, 0, 512, 42); // collar band
  } else if (stripeStyle === 'chest_band') {
    ctx.fillRect(0, 150, 512, 76);
    ctx.fillRect(0, 0, 512, 36);
  } else if (stripeStyle === 'diagonal') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(140, 0);
    ctx.lineTo(512, 420);
    ctx.lineTo(512, 512);
    ctx.lineTo(370, 512);
    ctx.lineTo(0, 90);
    ctx.closePath();
    ctx.fill();
  }

  // Bold jersey number
  ctx.font = '900 185px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 18;
  ctx.strokeText(numberStr, 256, 285);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(numberStr, 256, 285);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const CHARACTER_PRESETS = {
  tsubasa: {
    name: 'Цубаса #10 (Ловкий)',
    number: '10',
    build: 'agile',
    hairStyle: 'spiky',
    hairColor: 0x111827,
    skinColor: '#ffd6b5',
    eyeColor: '#1d4ed8',
    expression: 'determined',
    jerseyPrimary: '#f8fafc',
    jerseySecondary: '#0284c7',
    stripeStyle: 'vertical',
    shortsColor: 0x0369a1,
    socksColor: 0xf8fafc,
    bootsColor: 0xf97316,
    headbandColor: null,
    isKeeper: false,
  },
  hyuga: {
    name: 'Хьюга #9 (Мощный)',
    number: '9',
    build: 'power',
    hairStyle: 'wild_long',
    hairColor: 0x1e1b4b,
    skinColor: '#e9b289',
    eyeColor: '#b91c1c',
    expression: 'fierce',
    jerseyPrimary: '#0f172a',
    jerseySecondary: '#38bdf8',
    stripeStyle: 'diagonal',
    shortsColor: 0x090d16,
    socksColor: 0x0f172a,
    bootsColor: 0xef4444,
    headbandColor: null,
    isKeeper: false,
  },
  misaki: {
    name: 'Мисаки #11 (Технарь)',
    number: '11',
    build: 'slim',
    hairStyle: 'slick',
    hairColor: 0x5c3a21,
    skinColor: '#ffe0c4',
    eyeColor: '#059669',
    expression: 'determined',
    jerseyPrimary: '#0ea5e9',
    jerseySecondary: '#facc15',
    stripeStyle: 'chest_band',
    shortsColor: 0xf8fafc,
    socksColor: 0x0ea5e9,
    bootsColor: 0xfacc15,
    headbandColor: null,
    isKeeper: false,
  },
  rival_defender: {
    name: 'Защитник #4 (Силовой)',
    number: '4',
    build: 'power',
    hairStyle: 'wild_long',
    hairColor: 0xd97706,
    skinColor: '#f3c29c',
    eyeColor: '#dc2626',
    expression: 'fierce',
    jerseyPrimary: '#dc2626',
    jerseySecondary: '#111827',
    stripeStyle: 'chest_band',
    shortsColor: 0x111827,
    socksColor: 0xdc2626,
    bootsColor: 0xf8fafc,
    headbandColor: 0xf8fafc,
    isKeeper: false,
  },
  keeper: {
    name: 'Вратарь #1 (Высокий)',
    number: '1',
    build: 'tall',
    hairStyle: 'tall_spikes',
    hairColor: 0x0f172a,
    skinColor: '#ffd4b2',
    eyeColor: '#ea580c',
    expression: 'fierce',
    jerseyPrimary: '#facc15',
    jerseySecondary: '#0f172a',
    stripeStyle: 'vertical',
    shortsColor: 0x1e293b,
    socksColor: 0xfacc15,
    bootsColor: 0x0f172a,
    headbandColor: 0xef4444,
    isKeeper: true,
  },
};

export function createAnimePlayer(preset, gradientMap) {
  const toon = (color, extra = {}) =>
    new THREE.MeshToonMaterial({ color, gradientMap, ...extra });

  // Body proportions per build
  const dims =
    preset.build === 'power'
      ? { scale: 1.08, chestW: 0.78, chestH: 0.76, chestD: 0.4, waistW: 0.64, limbR: 0.115, legLen: 0.86 }
      : preset.build === 'tall'
        ? { scale: 1.12, chestW: 0.7, chestH: 0.82, chestD: 0.36, waistW: 0.6, limbR: 0.1, legLen: 0.94 }
        : preset.build === 'slim'
          ? { scale: 0.96, chestW: 0.6, chestH: 0.72, chestD: 0.32, waistW: 0.52, limbR: 0.088, legLen: 0.84 }
          : { scale: 1.0, chestW: 0.66, chestH: 0.75, chestD: 0.35, waistW: 0.56, limbR: 0.095, legLen: 0.86 };

  const root = new THREE.Group();
  root.scale.setScalar(dims.scale);

  const hips = new THREE.Group();
  hips.position.y = dims.legLen + 0.15;
  root.add(hips);

  // Materials
  const jerseyTex = createJerseyTexture(
    preset.jerseyPrimary,
    preset.jerseySecondary,
    preset.number,
    preset.stripeStyle
  );
  const jerseyPlainMat = toon(preset.jerseyPrimary);
  const jerseyFrontBackMat = new THREE.MeshToonMaterial({ map: jerseyTex, gradientMap });
  const torsoMats = [
    jerseyPlainMat,
    jerseyPlainMat,
    jerseyPlainMat,
    jerseyPlainMat,
    jerseyFrontBackMat, // +Z front
    jerseyFrontBackMat, // -Z back
  ];

  const shortsMat = toon(preset.shortsColor);
  const skinMat = toon(preset.skinColor);
  const hairMat = toon(preset.hairColor);
  const socksMat = toon(preset.socksColor);
  const bootsMat = toon(preset.bootsColor);

  // Pelvis / Shorts
  const shorts = new THREE.Mesh(
    new THREE.BoxGeometry(dims.waistW, 0.34, dims.chestD * 0.94),
    shortsMat
  );
  shorts.position.y = -0.05;
  addOutline(shorts, 1.07);
  hips.add(shorts);

  // Torso pivot
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.12;
  hips.add(torsoGroup);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(dims.chestW, dims.chestH, dims.chestD),
    torsoMats
  );
  torso.position.y = dims.chestH * 0.5;
  addOutline(torso, 1.06);
  torsoGroup.add(torso);

  // Collar accent
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10),
    toon(preset.jerseySecondary)
  );
  collar.position.y = dims.chestH + 0.03;
  torsoGroup.add(collar);

  // Neck + Head
  const headGroup = new THREE.Group();
  headGroup.position.y = dims.chestH + 0.3;
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.16, 8), skinMat);
  neck.position.y = -0.18;
  headGroup.add(neck);

  const faceTex = createFaceTexture(
    preset.skinColor,
    preset.eyeColor,
    '#' + new THREE.Color(preset.hairColor).getHexString(),
    preset.expression
  );
  const headMat = new THREE.MeshToonMaterial({ map: faceTex, gradientMap });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), headMat);
  // Rotate sphere so UV center (u=0.5) faces +Z (toward camera!)
  headMesh.rotation.y = -Math.PI / 2;
  addOutline(headMesh, 1.08);
  headGroup.add(headMesh);

  // Hair styles!
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  // Base hair cap on back/top of skull
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.268, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  cap.rotation.x = -0.32;
  cap.position.set(0, 0.02, -0.02);
  addOutline(cap, 1.06);
  hairGroup.add(cap);

  if (preset.hairStyle === 'spiky') {
    // Classic Tsubasa swept spiky bangs & crown
    const spikes = [
      [-0.14, 0.24, 0.08, 0.35, 0.5, 0.16, 0.32],
      [0.0, 0.28, 0.06, 0.28, 0.0, 0.17, 0.36],
      [0.14, 0.25, 0.08, 0.35, -0.5, 0.16, 0.32],
      [-0.22, 0.14, 0.0, 0.1, 0.9, 0.14, 0.28],
      [0.22, 0.14, 0.0, 0.1, -0.9, 0.14, 0.28],
      [0.0, 0.2, -0.18, -0.75, 0.0, 0.18, 0.32],
      [-0.14, 0.16, -0.16, -0.65, 0.4, 0.15, 0.28],
      [0.14, 0.16, -0.16, -0.65, -0.4, 0.15, 0.28],
    ];
    for (const [x, y, z, rx, rz, r, h] of spikes) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), hairMat);
      s.position.set(x, y, z);
      s.rotation.set(rx, 0, rz);
      addOutline(s, 1.08);
      hairGroup.add(s);
    }
  } else if (preset.hairStyle === 'wild_long') {
    // Hyuga / Rival fierce swept-back mane + back spikes (looks awesome from behind too!)
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 0.85;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 5), hairMat);
      s.position.set(Math.sin(a) * 0.2, 0.24 - Math.abs(i - 3) * 0.03, -0.06 - Math.cos(a) * 0.08);
      s.rotation.set(-0.75, 0, -a * 0.8);
      addOutline(s, 1.08);
      hairGroup.add(s);
    }
    // Lower back mane locks
    for (const x of [-0.14, 0, 0.14]) {
      const lock = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 5), hairMat);
      lock.position.set(x, -0.04, -0.22);
      lock.rotation.x = -2.6;
      addOutline(lock, 1.08);
      hairGroup.add(lock);
    }
  } else if (preset.hairStyle === 'tall_spikes') {
    // High keeper spikes
    for (let i = 0; i < 6; i++) {
      const t = (i - 2.5) * 0.11;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 5), hairMat);
      s.position.set(t, 0.28, -0.02);
      s.rotation.set(-0.2, 0, -t * 1.4);
      addOutline(s, 1.08);
      hairGroup.add(s);
    }
  } else if (preset.hairStyle === 'slick') {
    // Swept side fringe
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.38), hairMat);
    crest.position.set(0.05, 0.2, -0.01);
    crest.rotation.z = -0.18;
    addOutline(crest, 1.07);
    hairGroup.add(crest);
    const fringe = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 5), hairMat);
    fringe.position.set(-0.14, 0.12, 0.18);
    fringe.rotation.set(0.85, 0, 0.5);
    addOutline(fringe, 1.08);
    hairGroup.add(fringe);
  }

  // Optional Headband + trailing anime tails
  if (preset.headbandColor !== null && preset.headbandColor !== undefined) {
    const hbMat = toon(preset.headbandColor);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.262, 0.075, 16), hbMat);
    band.position.y = 0.08;
    headGroup.add(band);

    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.025), hbMat);
      tail.position.set(s * 0.07, 0.0, -0.29);
      tail.rotation.set(-0.65, 0, s * 0.28);
      addOutline(tail, 1.12);
      headGroup.add(tail);
    }
  }

  // Articulated Arms
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (dims.chestW * 0.5 + dims.limbR * 1.25), dims.chestH - 0.11, 0);

    // Rounded shoulder cap so joint looks clean at all angles
    const capJoint = new THREE.Mesh(
      new THREE.SphereGeometry(dims.limbR * 1.05, 10, 8),
      jerseyPlainMat
    );
    addOutline(capJoint, 1.1);
    shoulder.add(capJoint);

    // Sleeve
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(dims.limbR * 0.95, dims.limbR * 0.85, 0.32, 8),
      jerseyPlainMat
    );
    upper.position.y = -0.16;
    addOutline(upper, 1.1);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(
      new THREE.CylinderGeometry(dims.limbR * 0.82, dims.limbR * 0.72, 0.34, 8),
      preset.isKeeper ? jerseyPlainMat : skinMat
    );
    fore.position.y = -0.16;
    addOutline(fore, 1.1);
    elbow.add(fore);

    if (preset.isKeeper) {
      // Oversized Keeper Gloves!
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.14), toon(0xf8fafc));
      glove.position.set(0, -0.4, 0.02);
      addOutline(glove, 1.12);
      elbow.add(glove);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.05), toon(0xf97316));
      palm.position.set(0, -0.4, 0.09);
      elbow.add(palm);
    } else {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(dims.limbR * 0.85, 8, 8), skinMat);
      hand.position.y = -0.36;
      addOutline(hand, 1.12);
      elbow.add(hand);
    }

    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Legs
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * (dims.waistW * 0.28), -0.16, 0);

    const thighLen = dims.legLen * 0.48;
    const shinLen = dims.legLen * 0.52;

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(dims.limbR * 1.15, dims.limbR * 0.95, thighLen, 8),
      skinMat
    );
    thigh.position.y = -thighLen * 0.5;
    addOutline(thigh, 1.1);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(dims.limbR * 0.9, dims.limbR * 0.78, shinLen, 8),
      socksMat
    );
    shin.position.y = -shinLen * 0.5;
    addOutline(shin, 1.1);
    knee.add(shin);

    const sockStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(dims.limbR * 0.95, dims.limbR * 0.92, 0.08, 8),
      toon(preset.jerseySecondary)
    );
    sockStripe.position.y = -0.1;
    knee.add(sockStripe);

    // Cleat pointing +Z (forward)
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.34), bootsMat);
    boot.position.set(0, -shinLen - 0.04, 0.08);
    addOutline(boot, 1.12);
    knee.add(boot);

    hips.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    hips,
    torso: torsoGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    baseHipY: dims.legLen + 0.15,
  };
}
