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

export class Style2DRenderer {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.width = 640;
    this.height = 360;
    this.resize();
  }

  resize() {
    const w = Math.max(10, this.container.clientWidth);
    const h = Math.max(10, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
  }

  render(anim, t) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    if (anim === 'dribble') {
      this._renderDribble(ctx, w, h, t);
    } else if (anim === 'shot') {
      this._renderShot(ctx, w, h, t);
    } else if (anim === 'gk_dive') {
      this._renderGkDive(ctx, w, h, t);
    }
  }

  // ---- Shared Anime Background (Sky, Stadium, Floodlights, 2.5D Perspective Pitch) ----
  _drawAnimeBackdrop(ctx, w, h, horizonY, camX, scrollZ, zoom = 1) {
    // 1. Dramatic anime dusk sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#09142e');
    skyGrad.addColorStop(0.55, '#17346b');
    skyGrad.addColorStop(1, '#3b73b9');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 4);

    // Stylized cel-shaded clouds
    ctx.fillStyle = 'rgba(186, 230, 253, 0.2)';
    for (let i = 0; i < 4; i++) {
      const cx = ((w * (0.18 + i * 0.26) - camX * 16) % (w + 180) + (w + 180)) % (w + 180) - 90;
      const cy = horizonY * (0.28 + (i % 2) * 0.22);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70 * zoom, 15 * zoom, -0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Stadium bowl silhouette
    const standTop = horizonY - h * 0.16 * zoom;
    ctx.fillStyle = '#0d1933';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    ctx.lineTo(0, standTop + 14);
    ctx.quadraticCurveTo(w * 0.5 - camX * 25, standTop - 16 * zoom, w, standTop + 14);
    ctx.lineTo(w, horizonY + 2);
    ctx.closePath();
    ctx.fill();

    // Stadium crowd color strips (manga simplified crowd)
    const crowdColors = ['#38bdf8', '#facc15', '#f43f5e', '#e2e8f0'];
    for (let row = 0; row < 3; row++) {
      const ry = horizonY - (14 + row * 12) * zoom;
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = crowdColors[(i + row) % crowdColors.length];
        ctx.globalAlpha = 0.45;
        ctx.fillRect((i / 28) * w + ((row % 2) * 8) - camX * 18, ry, 8 * zoom, 4 * zoom);
      }
    }
    ctx.globalAlpha = 1;

    // Advertising board strip
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, horizonY - 8 * zoom, w, 9 * zoom);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY - 8 * zoom);
    ctx.lineTo(w, horizonY - 8 * zoom);
    ctx.stroke();

    // Floodlight towers + glowing anime light beams
    const towers = [w * 0.14 - camX * 26, w * 0.86 - camX * 26];
    for (const tx of towers) {
      const ty = standTop - 38 * zoom;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5 * zoom;
      ctx.beginPath();
      ctx.moveTo(tx, horizonY - 6 * zoom);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Light flare beam
      const beamGrad = ctx.createRadialGradient(tx, ty, 4, tx, ty, 130 * zoom);
      beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.9)');
      beamGrad.addColorStop(0.25, 'rgba(186, 230, 253, 0.35)');
      beamGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.arc(tx, ty, 130 * zoom, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.fillRect(tx - 18 * zoom, ty - 8 * zoom, 36 * zoom, 14 * zoom);
      ctx.strokeRect(tx - 18 * zoom, ty - 8 * zoom, 36 * zoom, 14 * zoom);
    }

    // 3. 2.5D Perspective Grass Pitch with scrolling stripes
    const pitchH = h - horizonY;
    const bands = 14;
    for (let i = 0; i < bands; i++) {
      const z0 = (i + (scrollZ % 1)) / bands;
      const z1 = (i + 1 + (scrollZ % 1)) / bands;
      const y0 = horizonY + Math.pow(z0, 1.85) * pitchH;
      const y1 = horizonY + Math.pow(z1, 1.85) * pitchH;
      const stripeIdx = Math.floor(i - Math.floor(scrollZ));
      ctx.fillStyle = ((stripeIdx % 2) + 2) % 2 === 0 ? '#1ea34d' : '#28bd5d';
      ctx.fillRect(0, y0, w, y1 - y0 + 2);
    }

    // Horizon ink line
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // Perspective pitch lines converging to vanishing point
    const vpX = w * 0.5 - camX * 55;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.lineWidth = 3 * zoom;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(vpX + side * w * 0.16 * zoom, horizonY + 2);
      ctx.lineTo(vpX + side * w * 0.85 * zoom, h + 10);
      ctx.stroke();
    }
    // Penalty box horizontal line
    const penY = horizonY + pitchH * clamp(0.24 + (scrollZ % 4) * 0.08, 0.14, 0.72);
    ctx.beginPath();
    ctx.moveTo(vpX - w * 0.36 * zoom, penY);
    ctx.lineTo(vpX + w * 0.36 * zoom, penY);
    ctx.stroke();
  }

  // ---- Vector Anime Goal ----
  _drawGoal(ctx, cx, baseY, gw, gh, netBulge = 0, bulgeX = 0.75, bulgeY = 0.25) {
    const left = cx - gw / 2;
    const right = cx + gw / 2;
    const top = baseY - gh;

    // Net shadow fill
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.fillRect(left + 6, top + 6, gw - 12, gh - 6);

    // Grid net with optional impact ripple
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.lineWidth = 1.4;
    const cols = 14;
    const rows = 6;
    for (let c = 1; c < cols; c++) {
      const u = c / cols;
      const x = left + u * gw;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const y = top + v * gh;
        const d = Math.hypot(u - bulgeX, v - bulgeY);
        const offset = Math.exp(-d * d * 18) * netBulge;
        if (r === 0) ctx.moveTo(x + offset * 0.4, y - offset * 0.35);
        else ctx.lineTo(x + offset * 0.4, y - offset * 0.35);
      }
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const v = r / rows;
      const y = top + v * gh;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = left + u * gw;
        const d = Math.hypot(u - bulgeX, v - bulgeY);
        const offset = Math.exp(-d * d * 18) * netBulge;
        if (c === 0) ctx.moveTo(x + offset * 0.4, y - offset * 0.35);
        else ctx.lineTo(x + offset * 0.4, y - offset * 0.35);
      }
      ctx.stroke();
    }

    // Thick cel-shaded white posts with black ink outline
    const postW = Math.max(6, gw * 0.032);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3;

    // Left post
    ctx.fillRect(left - postW / 2, top, postW, gh);
    ctx.strokeRect(left - postW / 2, top, postW, gh);
    // Right post
    ctx.fillRect(right - postW / 2, top, postW, gh);
    ctx.strokeRect(right - postW / 2, top, postW, gh);
    // Crossbar
    ctx.fillRect(left - postW / 2, top - postW / 2, gw + postW, postW);
    ctx.strokeRect(left - postW / 2, top - postW / 2, gw + postW, postW);
    ctx.restore();
  }

  // ---- Vector Anime Soccer Ball ----
  _drawAnimeBall(ctx, x, y, r, rot, aura = 0, squashX = 1, squashY = 1) {
    ctx.save();
    ctx.translate(x, y);

    // Fiery anime aura around ball
    if (aura > 0.05) {
      for (let layer = 2; layer >= 0; layer--) {
        ctx.save();
        ctx.fillStyle = layer === 2 ? `rgba(56, 189, 248, ${aura * 0.38})`
          : layer === 1 ? `rgba(249, 115, 22, ${aura * 0.65})`
          : `rgba(254, 240, 138, ${aura * 0.85})`;
        ctx.beginPath();
        const spikes = 10;
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2 + rot * (layer % 2 === 0 ? 1 : -1.3);
          const rad = r * (1.15 + layer * 0.22 + (i % 2 === 0 ? 0.35 * aura : 0));
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.scale(squashX, squashY);

    // Base white sphere
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Hard cel-shaded crescent shadow
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(r * 0.28, r * 0.32, r * 0.95, 0, Math.PI * 2);
    ctx.fill();

    // Rotating pentagon panels
    ctx.rotate(rot);
    ctx.fillStyle = '#0f172a';
    const drawPent = (px, py, pr) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(px + Math.cos(a) * pr, py + Math.sin(a) * pr);
        else ctx.lineTo(px + Math.cos(a) * pr, py + Math.sin(a) * pr);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawPent(0, 0, r * 0.34);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      drawPent(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, r * 0.32);
    }

    // Crisp anime specular highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bold black ink outline
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = Math.max(2.5, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  // ---- Vector Anime First-Person Boot ----
  _drawAnimeBoot(ctx, x, y, scale, angle, isRight = true) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(isRight ? scale : -scale, scale);

    // White sock + blue stripe
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-24, 95);
    ctx.lineTo(-18, -10);
    ctx.lineTo(24, -10);
    ctx.lineTo(30, 95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-20, 14, 44, 16);
    ctx.strokeRect(-20, 14, 44, 16);

    // Stylish orange anime cleat
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.lineTo(26, -12);
    ctx.quadraticCurveTo(56, -24, 62, -6);
    ctx.quadraticCurveTo(64, 18, 22, 22);
    ctx.lineTo(-24, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White lightning stripe on cleat
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-4, 6);
    ctx.lineTo(22, -2);
    ctx.lineTo(14, 7);
    ctx.lineTo(38, 1);
    ctx.lineTo(10, 14);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // ---- Vector Anime Goalkeeper (Full Articulated 2D Manga Pose!) ----
  _drawAnimeGoalkeeper(ctx, x, y, scale, diveAngle, armStretch) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(diveAngle);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';

    // Trailing Legs
    for (const [lx, ly, rot] of [[-12, 34, 0.25], [10, 38, -0.35]]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = '#ffd7b5';
      ctx.fillRect(-7, 0, 14, 34);
      ctx.strokeRect(-7, 0, 14, 34);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-9, 30, 18, 12);
      ctx.strokeRect(-9, 30, 18, 12);
      ctx.restore();
    }

    // Shorts
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-22, 16, 44, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Yellow Keeper Jersey with cel shadow & anime folds
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-24, -22);
    ctx.lineTo(24, -22);
    ctx.lineTo(20, 20);
    ctx.lineTo(-20, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cel shadow half on jersey
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.moveTo(4, -20);
    ctx.lineTo(22, -20);
    ctx.lineTo(18, 18);
    ctx.lineTo(4, 18);
    ctx.closePath();
    ctx.fill();

    // Bold #1 emblem
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 22px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('1', 0, 8);

    // Outstretched Arms + Oversized Keeper Gloves
    const armReach = lerp(24, 56, armStretch);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 22, -16);
      const a = side * lerp(0.55, 0.16, armStretch);
      ctx.rotate(a);

      // Sleeve
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-8, -armReach, 16, armReach + 6, 6);
      ctx.fill();
      ctx.stroke();

      // Oversized White & Orange Keeper Glove!
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-13, -armReach - 22, 26, 24, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f97316';
      ctx.fillRect(-9, -armReach - 18, 18, 12);
      ctx.restore();
    }

    // Anime Head + Red Headband + Spiky Hair
    ctx.save();
    ctx.translate(0, -34);

    // Spiky hair silhouette
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.lineTo(-28, -18);
    ctx.lineTo(-14, -15);
    ctx.lineTo(-10, -30);
    ctx.lineTo(0, -18);
    ctx.lineTo(12, -30);
    ctx.lineTo(15, -14);
    ctx.lineTo(28, -16);
    ctx.lineTo(19, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Face
    ctx.fillStyle = '#ffd7b5';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Red headband with trailing tails
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-15, -9, 30, 6);
    ctx.strokeRect(-15, -9, 30, 6);

    // Fierce anime eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-9, -1);
    ctx.lineTo(-2, 1);
    ctx.lineTo(-9, 3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -1);
    ctx.lineTo(2, 1);
    ctx.lineTo(9, 3);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  // ---- Anime Speedlines, Cut-In, and Comic Impact Frame ----
  _drawSpeedlines(ctx, w, h, cx, cy, intensity, t, color = 'rgba(255,255,255,0.45)') {
    if (intensity <= 0.04) return;
    ctx.save();
    ctx.translate(cx, cy);
    const n = 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.sin(t * 16 + i) * 0.015;
      const r0 = Math.min(w, h) * (0.28 + ((i * 29) % 9) * 0.025 - intensity * 0.08);
      const r1 = Math.max(w, h) * 0.9;
      ctx.strokeStyle = i % 6 === 0 ? `rgba(56, 189, 248, ${intensity * 0.6})` : color;
      ctx.lineWidth = i % 4 === 0 ? 3.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMangaCutIn(ctx, w, h, alpha, title, accentColor) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const bh = h * 0.24;
    const by = h * 0.12;
    ctx.translate(0, by);
    ctx.transform(1, -0.045, 0, 1, 0, 0);

    // Inked dark strip with halftone feel
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, bh);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, bh - 6, w, 6);

    // Dynamic diagonal speed streaks inside cut-in
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i / 8) * bh);
      ctx.lineTo(w, (i / 8) * bh);
      ctx.stroke();
    }

    // Sharp manga close-up eyes
    const cx = w * 0.26;
    const cy = bh * 0.54;
    for (const d of [-1, 1]) {
      const ex = cx + d * 46;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 28 * d, cy - 8);
      ctx.lineTo(ex + 24 * d, cy - 14);
      ctx.lineTo(ex + 18 * d, cy + 10);
      ctx.lineTo(ex - 20 * d, cy + 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(ex + 2 * d, cy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(ex + 2 * d, cy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2 * d, cy - 3, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Manga callout typography
    ctx.font = `900 italic ${Math.max(22, Math.floor(bh * 0.48))}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'left';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 7;
    ctx.strokeText(title, w * 0.46, bh * 0.68);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, w * 0.46, bh * 0.68);

    ctx.restore();
  }

  _drawComicBurst(ctx, x, y, text, color, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(-0.12);

    // Jagged starburst
    ctx.fillStyle = color;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const pts = 12;
    for (let i = 0; i < pts * 2; i++) {
      const a = (i / (pts * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? 58 : 34;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.65);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.65);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 italic 26px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 5;
    ctx.strokeText(text, 0, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // ==========================================================
  // ANIMATION 1: DRIBBLE (Бег с мячом от первого лица)
  // ==========================================================
  _renderDribble(ctx, w, h, t) {
    const stride = t * Math.PI * 10;
    const bob = Math.abs(Math.sin(stride)) * 12;
    const weave = Math.sin(t * Math.PI * 2) * 0.65;
    const horizonY = h * 0.44 + bob;

    ctx.save();
    // Subtle anime camera tilt on weave
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.cos(t * Math.PI * 2) * 0.04);
    ctx.translate(-w / 2, -h / 2);

    this._drawAnimeBackdrop(ctx, w, h, horizonY, weave, t * 8, 1);

    // Distant goal getting closer
    const goalScale = lerp(0.55, 1.05, t);
    const goalCx = w * 0.5 - weave * 45;
    this._drawGoal(ctx, goalCx, horizonY + 14 * goalScale, 155 * goalScale, 58 * goalScale);
    this._drawAnimeGoalkeeper(ctx, goalCx + Math.sin(t * Math.PI * 4) * 14, horizonY - 2 * goalScale, 0.36 * goalScale, 0, 0.1);

    // Rushing red-jersey defender gets feinted past!
    if (t > 0.12 && t < 0.72) {
      const dp = (t - 0.12) / 0.6;
      const ds = lerp(0.45, 2.2, dp * dp);
      const dx = w * 0.56 - dp * w * 0.38 - weave * 60;
      const dy = horizonY + dp * dp * h * 0.42;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(ds, ds);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      // Red torso
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-16, -24, 32, 34);
      ctx.strokeRect(-16, -24, 32, 34);
      // Head
      ctx.fillStyle = '#ffd7b5';
      ctx.beginPath();
      ctx.arc(0, -35, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Turf dust puffs under ball
    const ballTap = Math.abs(Math.sin(stride * 0.5));
    const ballX = w * 0.5 + Math.sin(stride * 0.5) * 32;
    const ballY = h * 0.78 - ballTap * 34 + bob * 0.5;
    const ballR = lerp(34, 27, ballTap);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.beginPath();
    ctx.ellipse(ballX, ballY + ballR * 0.85, ballR * 1.15, ballR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ball
    this._drawAnimeBall(ctx, ballX, ballY, ballR, -t * Math.PI * 14, 0.15);

    // First-person boots kicking into frame
    const leftY = h * 0.96 + Math.sin(stride) * 38;
    const rightY = h * 0.96 - Math.sin(stride) * 38;
    this._drawAnimeBoot(ctx, w * 0.34, leftY, 1.15, -0.25 + Math.sin(stride) * 0.25, false);
    this._drawAnimeBoot(ctx, w * 0.66, rightY, 1.15, 0.25 - Math.sin(stride) * 0.25, true);

    ctx.restore();

    this._drawSpeedlines(ctx, w, h, w * 0.5, horizonY, 0.5 + 0.2 * Math.sin(stride), t);
  }

  // ==========================================================
  // ANIMATION 2: SUPER SHOT (Суперудар в аниме-стиле)
  // ==========================================================
  _renderShot(ctx, w, h, t) {
    const horizonY = h * 0.42;

    if (t >= 0.45 && t < 0.53) {
      // HIGH-CONTRAST MANGA IMPACT FRAME! (Signature anime moment)
      const p = (t - 0.45) / 0.08;
      ctx.fillStyle = p < 0.45 ? '#090d16' : '#ffffff';
      ctx.fillRect(0, 0, w, h);

      this._drawSpeedlines(
        ctx, w, h, w * 0.5, h * 0.64, 1.0, t,
        p < 0.45 ? 'rgba(255,255,255,0.85)' : 'rgba(9,13,22,0.85)'
      );
      this._drawAnimeBall(ctx, w * 0.5, h * 0.64, 48, t * 20, 1.0, 1.38, 0.72);
      this._drawAnimeBoot(ctx, w * 0.62, h * 0.74, 1.45, -0.65, true);
      this._drawComicBurst(ctx, w * 0.72, h * 0.36, 'BAM!!', '#f97316', 1.15);
      return;
    }

    const shake = t > 0.53 && t < 0.68 ? (1 - (t - 0.53) / 0.15) * 10 : 0;
    ctx.save();
    ctx.translate(Math.sin(t * 210) * shake, Math.cos(t * 180) * shake);

    const zoom = t < 0.45 ? lerp(1.0, 1.22, t / 0.45) : lerp(1.22, 1.04, (t - 0.53) / 0.47);
    this._drawAnimeBackdrop(ctx, w, h, horizonY, 0, 1.2, zoom);

    // Goal ahead
    const goalW = w * 0.44 * zoom;
    const goalH = h * 0.25 * zoom;
    const netHit = t > 0.85 ? (t - 0.85) * 95 : 0;
    this._drawGoal(ctx, w * 0.5, horizonY + 18 * zoom, goalW, goalH, netHit, 0.84, 0.22);

    // Goalkeeper diving late
    const gkDive = smoothstep(0.62, 0.98, t);
    this._drawAnimeGoalkeeper(
      ctx,
      w * 0.5 + gkDive * goalW * 0.32,
      horizonY + 2 - Math.sin(gkDive * Math.PI) * 18,
      0.56 * zoom,
      gkDive * 1.25,
      gkDive
    );

    if (t < 0.45) {
      // Charge & wind-up on ball
      const p = t / 0.45;
      const aura = smoothstep(0.08, 0.42, t);
      this._drawAnimeBall(ctx, w * 0.5, h * 0.72, 42 * zoom, -t * 10, aura);

      // Right boot draws back then rockets toward ball
      const kickP = smoothstep(0.3, 0.45, t);
      const bx = lerp(w * 0.78, w * 0.58, kickP);
      const by = lerp(h * 0.98, h * 0.78, kickP);
      this._drawAnimeBoot(ctx, bx, by, 1.35, lerp(0.55, -0.7, kickP), true);

      this._drawSpeedlines(ctx, w, h, w * 0.5, h * 0.72, p * 0.85, t);
      const cutIn = smoothstep(0.12, 0.2, t) * (1 - smoothstep(0.35, 0.44, t));
      this._drawMangaCutIn(ctx, w, h, cutIn, 'TIGER SHOT!!', '#f97316');
    } else {
      // Blazing curved comet trajectory to top-right corner!
      const p = (t - 0.53) / 0.47;
      const fly = easeOutCubic(p);
      const startX = w * 0.5;
      const startY = h * 0.72;
      const endX = w * 0.5 + goalW * 0.34;
      const endY = horizonY + 18 * zoom - goalH * 0.76;

      // Fiery anime comet ribbon
      ctx.save();
      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.75)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0.95)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = lerp(44, 16, fly);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const curX = lerp(startX, endX, fly) + Math.sin(fly * Math.PI) * 58;
      const curY = lerp(startY, endY, fly) - Math.sin(fly * Math.PI) * 42;
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(w * 0.65, h * 0.48, curX, curY);
      ctx.stroke();
      ctx.restore();

      const br = lerp(42, 14, fly);
      this._drawAnimeBall(ctx, curX, curY, br, -p * Math.PI * 18, 0.95);
      this._drawSpeedlines(ctx, w, h, curX, curY, (1 - p * 0.4) * 0.9, t);

      if (p > 0.75) {
        this._drawComicBurst(ctx, endX - 20, endY + 10, 'GOAL!!', '#facc15', lerp(0.6, 1.05, (p - 0.75) / 0.25));
      }
    }

    ctx.restore();
  }

  // ==========================================================
  // ANIMATION 3: GOALKEEPER DIVE (Прыжок вратаря в слоу-мо)
  // ==========================================================
  _renderGkDive(ctx, w, h, t) {
    const zoom = lerp(1.1, 1.55, smoothstep(0.05, 0.74, t));
    const horizonY = h * 0.48;
    const shake = t > 0.74 && t < 0.88 ? Math.sin(t * 210) * 8 : 0;

    ctx.save();
    ctx.translate(shake, 0);

    // Dynamic pan toward top-right corner
    const camPan = smoothstep(0.08, 0.74, t) * 0.55;
    this._drawAnimeBackdrop(ctx, w, h, horizonY, camPan, 2.5, zoom);

    // Big looming anime goal frame
    const goalW = w * 0.56 * zoom;
    const goalH = h * 0.34 * zoom;
    const goalCx = w * 0.48 - camPan * 70;
    const goalBaseY = horizonY + 34 * zoom;
    this._drawGoal(ctx, goalCx, goalBaseY, goalW, goalH);

    // Ball position (blazing shot screaming toward top-right corner, then fingertip deflection!)
    const startX = w * 0.36;
    const startY = h * 0.74;
    const peakX = goalCx + goalW * 0.38;
    const peakY = goalBaseY - goalH * 0.78;
    const deflectX = peakX + w * 0.18;
    const deflectY = peakY - h * 0.14;

    let bx, by, br;
    if (t < 0.74) {
      const p = t / 0.74;
      const slowP = p < 0.24 ? p * 1.8 : 0.432 + ((p - 0.24) / 0.76) * 0.568;
      bx = lerp(startX, peakX, slowP);
      by = lerp(startY, peakY, slowP) - Math.sin(slowP * Math.PI) * 28;
      br = lerp(32, 19, slowP);
    } else {
      const p = (t - 0.74) / 0.26;
      const dp = easeOutCubic(p);
      bx = lerp(peakX, deflectX, dp);
      by = lerp(peakY, deflectY, dp);
      br = 18;
    }

    // Fiery trail
    ctx.save();
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(t < 0.74 ? bx : peakX, t < 0.74 ? by : peakY);
    ctx.stroke();
    ctx.restore();

    // Goalkeeper heroic horizontal dive!
    const dive = smoothstep(0.12, 0.76, t);
    const land = smoothstep(0.76, 1.0, t);
    const gkX = lerp(goalCx - goalW * 0.06, peakX - 66, easeOutCubic(dive)) + land * 28;
    const gkY = lerp(goalBaseY - 40, peakY + 26, Math.sin(dive * Math.PI * 0.56)) + land * 55;
    const gkAngle = lerp(0, 1.32, easeOutCubic(dive)) + land * 0.16;

    // Motion afterimages (classic anime speed ghosting!)
    if (dive > 0.15 && dive < 0.95) {
      for (let g = 2; g >= 1; g--) {
        ctx.save();
        ctx.globalAlpha = 0.18 / g;
        this._drawAnimeGoalkeeper(ctx, gkX - g * 28, gkY + g * 8, 0.92 * zoom * 0.8, gkAngle - g * 0.12, dive);
        ctx.restore();
      }
    }

    this._drawAnimeGoalkeeper(ctx, gkX, gkY, 0.95 * zoom * 0.8, gkAngle, easeOutCubic(dive));

    // Draw ball on top
    this._drawAnimeBall(ctx, bx, by, br, -t * Math.PI * 20, 0.9);

    // Fingertip deflection sparks & comic burst!
    if (t >= 0.72) {
      const sp = (t - 0.72) / 0.28;
      ctx.save();
      ctx.translate(peakX, peakY);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const d0 = sp * 18;
        const d1 = sp * 88 + 14;
        ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#38bdf8';
        ctx.lineWidth = 4 * (1 - sp * 0.6);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0);
        ctx.lineTo(Math.cos(a) * d1, Math.sin(a) * d1);
        ctx.stroke();
      }
      ctx.restore();

      if (sp < 0.85) {
        this._drawComicBurst(ctx, peakX - 30, peakY - 46, 'SAVE!!', '#38bdf8', lerp(0.55, 1.05, Math.min(1, sp * 2.5)));
      }
    }

    ctx.restore();

    this._drawSpeedlines(ctx, w, h, peakX, peakY, 0.65, t);
    const cutIn = smoothstep(0.08, 0.16, t) * (1 - smoothstep(0.32, 0.4, t));
    this._drawMangaCutIn(ctx, w, h, cutIn, 'SUPER SAVE!!', '#facc15');
  }
}
