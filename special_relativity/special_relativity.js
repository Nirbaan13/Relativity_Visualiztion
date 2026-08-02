/* Special Relativity — interactive science-fair visualization */

let canvas, context;
let speedSlider, speedDisplay, speedInput;
let gammaOut, timeOut, lengthOut, dopplerOut, modeHint;
let canvasWidth = 800;
let canvasHeight = 420;
let mobile = false;
let fps = 60;

let mode = "lightclock";
let beta = 0.7;
let gamma = 1.40028;
let dopplerFactor = 0.42007;

let time = 0;
let earthPhase = 0;
let shipPhase = 0;
let pulseEarth = 0;
let pulseShip = 0;
let shipTravel = 0;
let stars = [];
let rings = [];
let earthTicks = 0;
let shipTicks = 0;
let tickFlashEarth = 0;
let tickFlashShip = 0;
let lengthAnim = 1; // smoothed 1/gamma for length mode
let photonTrail = [];

const MODE_HINTS = {
  lightclock:
    "A light clock times each tick by how long a light pulse takes to bounce between mirrors. Same light speed + longer zigzag path = slower ticks on the moving ship.",
  length:
    "Only length along the direction of travel shrinks. Watch the flying ship compress compared with the same ship at rest — height stays the same.",
  doppler:
    "The ship sends out circular light waves while flying away. Earth receives stretched, redder waves — the relativistic Doppler redshift.",
};

function getGamma(v) {
  const b = Math.min(Math.max(v, 0), 0.999);
  return 1 / Math.sqrt(1 - b * b);
}

function getDoppler(v) {
  const b = Math.min(Math.max(v, 0), 0.999);
  return Math.sqrt((1 - b) / (1 + b));
}

function triangleWave(phase) {
  const p = ((phase % 2) + 2) % 2;
  return p < 1 ? p : 2 - p;
}

function resizeCanvas() {
  if (!canvas) return;
  const screenWidth = window.innerWidth || 900;
  mobile = screenWidth < 720;
  const cssWidth = Math.min(screenWidth - 32, 920);
  canvasWidth = Math.max(280, Math.floor(cssWidth));
  canvasHeight = Math.round(canvasWidth * (mobile ? 0.78 : 0.55));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvasWidth * dpr);
  canvas.height = Math.floor(canvasHeight * dpr);
  canvas.style.width = canvasWidth + "px";
  canvas.style.height = canvasHeight + "px";
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  seedStars();
}

function seedStars() {
  stars = [];
  const count = mobile ? 48 : 80;
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * canvasWidth,
      y: Math.random() * canvasHeight,
      r: Math.random() * 1.5 + 0.3,
      a: Math.random() * 0.55 + 0.2,
      tw: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 1.2,
    });
  }
}

function updateParams(source) {
  if (!speedSlider || !speedInput) return;

  let percent;
  if (source === "speed-slide") {
    percent = Number(speedSlider.value) / 10;
  } else {
    percent = Number.parseFloat(speedInput.value);
    if (Number.isNaN(percent) || percent < 0) percent = 0;
    if (percent >= 100) {
      percent = 99;
      speedInput.value = "99.0";
    }
    speedSlider.value = String(Math.round(percent * 10));
  }

  beta = Math.min(percent / 100, 0.99);
  gamma = getGamma(beta);
  dopplerFactor = getDoppler(beta);

  const pctText = percent.toFixed(1);
  if (speedDisplay) speedDisplay.innerHTML = pctText + "% of <em>c</em>";
  speedSlider.setAttribute("aria-valuenow", pctText);
  if (source === "speed-slide") speedInput.value = pctText;

  if (gammaOut) gammaOut.textContent = gamma.toFixed(4);
  if (timeOut) timeOut.textContent = gamma.toFixed(2) + " s on Earth";
  if (lengthOut) lengthOut.textContent = ((1 / gamma) * 100).toFixed(0) + "% as long";
  if (dopplerOut) dopplerOut.textContent = (dopplerFactor * 100).toFixed(0) + "% of transmitted";
}

function setMode(next) {
  if (!next || !MODE_HINTS[next]) return;
  mode = next;

  document.querySelectorAll(".mode-btn").forEach(function (btn) {
    const active = btn.getAttribute("data-mode") === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  if (modeHint) {
    modeHint.textContent = MODE_HINTS[mode];
  }

  // Reset mode-specific animation state
  rings = [];
  photonTrail = [];
  shipTravel = 0;
  if (mode === "lightclock") {
    earthPhase = 0;
    shipPhase = 0;
    earthTicks = 0;
    shipTicks = 0;
  }
}

function bindModeButtons() {
  const bar = document.querySelector(".mode-bar");
  if (!bar) return;

  // Event delegation — survives re-renders and is hard to miss
  bar.addEventListener("click", function (e) {
    const btn = e.target.closest(".mode-btn");
    if (!btn) return;
    e.preventDefault();
    setMode(btn.getAttribute("data-mode"));
  });

  // Keyboard support for tabs
  bar.addEventListener("keydown", function (e) {
    const btn = e.target.closest(".mode-btn");
    if (!btn) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setMode(btn.getAttribute("data-mode"));
    }
  });
}

function update(dt) {
  time += dt;

  const earthRate = 1.45;
  const shipRate = earthRate / Math.max(gamma, 1);

  const prevEarthCycle = Math.floor(earthPhase / 2);
  const prevShipCycle = Math.floor(shipPhase / 2);

  earthPhase += earthRate * dt;
  shipPhase += shipRate * dt;
  pulseEarth = triangleWave(earthPhase);
  pulseShip = triangleWave(shipPhase);

  if (Math.floor(earthPhase / 2) > prevEarthCycle) {
    earthTicks += 1;
    tickFlashEarth = 1;
  }
  if (Math.floor(shipPhase / 2) > prevShipCycle) {
    shipTicks += 1;
    tickFlashShip = 1;
  }

  tickFlashEarth = Math.max(0, tickFlashEarth - dt * 2.4);
  tickFlashShip = Math.max(0, tickFlashShip - dt * 2.4);

  shipTravel += (40 + beta * 180) * dt;

  // Smooth length animation toward 1/gamma
  const targetLen = 1 / gamma;
  lengthAnim += (targetLen - lengthAnim) * Math.min(1, dt * 6);

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    s.tw += dt * 2;
    s.x -= (8 + beta * 55) * s.speed * dt;
    if (s.x < 0) s.x += canvasWidth;
  }

  if (mode === "doppler") {
    // Emit a new spherical wavefront from the ship on a steady cadence
    const emitEvery = 0.38;
    if (rings.length === 0 || rings[0].age > emitEvery) {
      rings.unshift({
        age: 0,
        x0: null,
        y0: null,
        bornAt: time,
      });
    }
    for (let i = 0; i < rings.length; i++) {
      rings[i].age += dt;
    }
    rings = rings.filter(function (r) {
      return r.age < 4.5;
    });
  }
}

function drawBackground() {
  const g = context.createLinearGradient(0, 0, 0, canvasHeight);
  g.addColorStop(0, "#040a12");
  g.addColorStop(1, "#071622");
  context.fillStyle = g;
  context.fillRect(0, 0, canvasWidth, canvasHeight);

  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    context.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(s.tw));
    context.fillStyle = "#dce9f4";
    context.beginPath();
    context.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawTitle(text) {
  context.fillStyle = "rgba(7,20,30,0.6)";
  context.fillRect(0, 0, canvasWidth, 34);
  context.fillStyle = "#e7f0f6";
  context.font = (mobile ? 12 : 14) + 'px "UI Sans", sans-serif';
  context.textAlign = "left";
  context.fillText(text, 14, 22);
  context.textAlign = "right";
  context.fillStyle = "#3ecfbe";
  context.fillText("v = " + (beta * 100).toFixed(1) + "% c", canvasWidth - 14, 22);
}

function drawEarth(x, y, r) {
  const g = context.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r);
  g.addColorStop(0, "#9ec0ff");
  g.addColorStop(0.55, "#3d6fd4");
  g.addColorStop(1, "#1a356e");
  context.fillStyle = g;
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "rgba(80,180,110,0.55)";
  context.beginPath();
  context.ellipse(x - r * 0.15, y, r * 0.45, r * 0.28, -0.4, 0, Math.PI * 2);
  context.fill();
}

function drawShip(x, y, scale, lengthScale) {
  const len = 72 * scale * lengthScale;
  const h = 18 * scale;
  context.save();
  context.translate(x, y);

  context.fillStyle = "#3ecfbe";
  context.beginPath();
  context.moveTo(-len / 2, -h / 2);
  context.lineTo(len / 2 - 12 * scale, -h / 2);
  context.lineTo(len / 2, 0);
  context.lineTo(len / 2 - 12 * scale, h / 2);
  context.lineTo(-len / 2, h / 2);
  context.closePath();
  context.fill();

  context.fillStyle = "#0b1a26";
  context.fillRect(-len / 7, -h / 3.2, Math.max(4, len / 5), h / 1.6);

  const flame = (8 + beta * 32) * scale;
  const fg = context.createLinearGradient(-len / 2, 0, -len / 2 - flame, 0);
  fg.addColorStop(0, "rgba(232,163,92,0.95)");
  fg.addColorStop(1, "transparent");
  context.fillStyle = fg;
  context.beginPath();
  context.moveTo(-len / 2, -h / 3);
  context.lineTo(-len / 2 - flame * (0.7 + 0.3 * Math.sin(time * 20)), 0);
  context.lineTo(-len / 2, h / 3);
  context.closePath();
  context.fill();
  context.restore();
}

function drawLightClockPanel(cx, top, height, pulse, phase, color, label, flash, moving) {
  const mirrorW = mobile ? 34 : 46;
  const mirrorH = 7;
  const bottom = top + height;
  const travel = height - 2 * mirrorH;
  const goingUp = ((phase % 2) + 2) % 2 < 1;

  // Drift grows with speed — longer path in the lab frame
  const drift = moving ? 24 + beta * 90 : 0;
  const left = cx - drift / 2;
  const right = cx + drift / 2;

  // Mirror positions (moving clock slides during each bounce)
  let mirrorX;
  if (!moving) {
    mirrorX = cx;
  } else {
    mirrorX = goingUp ? left + pulse * drift : right - pulse * drift;
  }

  // Guide
  context.strokeStyle = "rgba(255,255,255,0.14)";
  context.setLineDash([3, 5]);
  context.beginPath();
  context.moveTo(mirrorX, top + 6);
  context.lineTo(mirrorX, bottom - 6);
  context.stroke();
  context.setLineDash([]);

  // Mirrors
  context.fillStyle = color;
  roundRect(mirrorX - mirrorW / 2, top, mirrorW, mirrorH, 2);
  roundRect(mirrorX - mirrorW / 2, bottom - mirrorH, mirrorW, mirrorH, 2);

  // Path
  context.lineWidth = 2.5;
  if (moving && drift > 1) {
    // Faint previous tick (shifted left) + bright current V path
    context.strokeStyle = color;
    context.globalAlpha = 0.2;
    context.beginPath();
    context.moveTo(left - drift * 0.55, bottom - mirrorH);
    context.lineTo(left - drift * 0.05, top + mirrorH);
    context.lineTo(left + drift * 0.45, bottom - mirrorH);
    context.stroke();

    context.globalAlpha = 0.6;
    context.beginPath();
    context.moveTo(left, bottom - mirrorH);
    context.lineTo(right, top + mirrorH);
    context.lineTo(left, bottom - mirrorH);
    context.stroke();
    context.globalAlpha = 1;
  } else {
    context.strokeStyle = color;
    context.globalAlpha = 0.35;
    context.beginPath();
    context.moveTo(cx, top + mirrorH);
    context.lineTo(cx, bottom - mirrorH);
    context.stroke();
    context.globalAlpha = 1;
  }

  // Photon position
  const y = top + mirrorH + travel * pulse;
  let x;
  if (!moving) {
    x = cx;
  } else {
    x = goingUp ? left + pulse * drift : right - pulse * drift;
  }

  // Soft trail
  if (moving) {
    photonTrail.push({ x: x, y: y, life: 1 });
    if (photonTrail.length > 40) photonTrail.shift();
    for (let i = 0; i < photonTrail.length; i++) {
      const p = photonTrail[i];
      p.life -= 0.03;
      if (p.life <= 0) continue;
      context.globalAlpha = p.life * 0.35;
      context.fillStyle = color;
      context.beginPath();
      context.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    photonTrail = photonTrail.filter(function (p) {
      return p.life > 0;
    });
  }

  const glow = context.createRadialGradient(x, y, 0, x, y, 16);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(0.3, color);
  glow.addColorStop(1, "transparent");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, 16, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#fff";
  context.beginPath();
  context.arc(x, y, 3.8, 0, Math.PI * 2);
  context.fill();

  if (flash > 0) {
    context.strokeStyle = color;
    context.globalAlpha = flash;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(mirrorX, (top + bottom) / 2, 18 + (1 - flash) * 36, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
  }

  context.fillStyle = "#e7f0f6";
  context.font = (mobile ? 12 : 15) + 'px "UI Sans", sans-serif';
  context.textAlign = "center";
  context.fillText(label, cx, top - 12);
}

function roundRect(x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
  context.fill();
}

function renderLightClockMode() {
  drawTitle("Light clocks — why moving clocks run slow");

  const midY = canvasHeight * 0.58;
  const clockH = canvasHeight * 0.4;
  const top = midY - clockH / 2;

  // Earth
  drawEarth(canvasWidth * 0.14, canvasHeight * 0.2, mobile ? 20 : 28);
  context.fillStyle = "#8aa3b5";
  context.font = (mobile ? 11 : 13) + 'px "UI Sans", sans-serif';
  context.textAlign = "center";
  context.fillText("Earth (at rest)", canvasWidth * 0.14, canvasHeight * 0.2 + (mobile ? 36 : 46));

  drawLightClockPanel(
    canvasWidth * 0.3,
    top,
    clockH,
    pulseEarth,
    earthPhase,
    "#6a9be8",
    "Clock on Earth",
    tickFlashEarth,
    false
  );

  // Ship
  const shipX = canvasWidth * 0.74 + Math.sin(shipTravel * 0.01) * 6;
  drawShip(shipX, canvasHeight * 0.18, mobile ? 0.9 : 1.05, lengthAnim);
  context.fillStyle = "#8aa3b5";
  context.fillText("Spaceship (moving)", shipX, canvasHeight * 0.18 + (mobile ? 28 : 34));

  drawLightClockPanel(
    canvasWidth * 0.72,
    top,
    clockH,
    pulseShip,
    shipPhase,
    "#3ecfbe",
    "Clock on ship",
    tickFlashShip,
    beta > 0.015
  );

  context.fillStyle = "#e7f0f6";
  context.font = (mobile ? 13 : 16) + 'px "UI Sans", sans-serif';
  context.fillText("ticks: " + earthTicks, canvasWidth * 0.3, top + clockH + 22);
  context.fillText("ticks: " + shipTicks, canvasWidth * 0.72, top + clockH + 22);

  context.fillStyle = "#e8a35c";
  context.font = (mobile ? 11 : 14) + 'px "UI Sans", sans-serif';
  const msg =
    beta < 0.04
      ? "At rest, both light paths are the same — clocks tick together."
      : "Longer zigzag path at speed c → ship clock ticks slower (γ = " + gamma.toFixed(2) + ")";
  context.fillText(msg, canvasWidth / 2, canvasHeight - 14);
}

function renderLengthMode() {
  drawTitle("Length contraction — why fast objects look shorter");

  const margin = canvasWidth * 0.07;
  const yRest = canvasHeight * 0.34;
  const yMove = canvasHeight * 0.68;
  const fullLen = canvasWidth * 0.62;
  const moveLen = fullLen * lengthAnim;

  // Labels
  context.fillStyle = "#8aa3b5";
  context.font = (mobile ? 12 : 14) + 'px "UI Sans", sans-serif';
  context.textAlign = "left";
  context.fillText("Ship at rest — proper length ℓ₀", margin, yRest - 40);
  context.fillText("Same ship flying by — length seen from Earth", margin, yMove - 40);

  // Rest measuring ticks
  drawRuler(margin, yRest + 34, fullLen, "#6a9be8");
  context.fillStyle = "rgba(106,155,232,0.18)";
  roundRect(margin, yRest - 22, fullLen, 44, 8);
  context.strokeStyle = "#6a9be8";
  context.lineWidth = 2;
  context.strokeRect(margin, yRest - 22, fullLen, 44);
  drawShip(margin + fullLen / 2, yRest, mobile ? 1.15 : 1.4, 1);

  // Moving / contracted
  // Ship slides along the contracted bay
  const flyX = margin + ((shipTravel * 0.35) % Math.max(moveLen, 40));
  context.fillStyle = "rgba(62,207,190,0.16)";
  roundRect(margin, yMove - 22, moveLen, 44, 8);
  context.strokeStyle = "#3ecfbe";
  context.lineWidth = 2;
  context.strokeRect(margin, yMove - 22, moveLen, 44);
  drawRuler(margin, yMove + 34, moveLen, "#3ecfbe");
  drawShip(margin + Math.min(flyX, moveLen), yMove, mobile ? 1.15 : 1.4, lengthAnim);

  // Ghost outline of full length behind contracted ship for comparison
  if (lengthAnim < 0.98) {
    context.strokeStyle = "rgba(106,155,232,0.35)";
    context.setLineDash([6, 5]);
    context.lineWidth = 1.5;
    context.strokeRect(margin, yMove - 22, fullLen, 44);
    context.setLineDash([]);
    context.fillStyle = "rgba(106,155,232,0.7)";
    context.font = (mobile ? 11 : 12) + 'px "UI Sans", sans-serif';
    context.textAlign = "right";
    context.fillText("ℓ₀ for comparison", margin + fullLen - 4, yMove - 28);
  }

  context.fillStyle = "#e7f0f6";
  context.textAlign = "center";
  context.font = (mobile ? 13 : 15) + 'px "UI Sans", sans-serif';
  context.fillText("ℓ₀", margin + fullLen / 2, yRest + 58);
  context.fillText(
    "ℓ = ℓ₀ / γ ≈ " + (lengthAnim * 100).toFixed(0) + "% of ℓ₀",
    margin + moveLen / 2,
    yMove + 58
  );

  context.fillStyle = "#e8a35c";
  context.font = (mobile ? 11 : 13) + 'px "UI Sans", sans-serif';
  context.fillText(
    "Raise the speed — only the length along motion shrinks",
    canvasWidth / 2,
    canvasHeight - 14
  );
}

function drawRuler(x, y, len, color) {
  context.strokeStyle = color;
  context.globalAlpha = 0.7;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x + len, y);
  context.stroke();
  const ticks = 8;
  for (let i = 0; i <= ticks; i++) {
    const tx = x + (len * i) / ticks;
    const h = i % 2 === 0 ? 8 : 5;
    context.beginPath();
    context.moveTo(tx, y);
    context.lineTo(tx, y + h);
    context.stroke();
  }
  context.globalAlpha = 1;
}

function renderDopplerMode() {
  drawTitle("Relativistic Doppler — why receding light looks redder");

  const shipY = canvasHeight * 0.42;
  const earthX = canvasWidth * 0.86;
  const earthY = canvasHeight * 0.42;

  // Ship flies left→right but stays in left half, emitting waves
  const shipSpan = canvasWidth * 0.28;
  const shipX = canvasWidth * 0.16 + (shipTravel * 0.08) % shipSpan;

  // Draw expanding rings (wavefronts) centered where they were born
  // Store birth x on first draw
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    if (r.x0 == null || r.x0 === 0 && r.age < 0.05) {
      r.x0 = shipX;
      r.y0 = shipY;
    }
    const radius = r.age * (95 + beta * 40);
    // Color shifts from cool (emitted) toward red (received) with radius / redshift
    const t = Math.min(1, r.age / 2.2);
    const redShift = 0.35 + (1 - dopplerFactor) * 0.65;
    const col = lerpColor([106, 155, 232], [232, 120, 80], t * redShift);
    context.strokeStyle = "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + (0.75 - t * 0.55) + ")";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(r.x0, r.y0, radius, 0, Math.PI * 2);
    context.stroke();
  }

  drawShip(shipX, shipY, mobile ? 1 : 1.2, lengthAnim);
  drawEarth(earthX, earthY, mobile ? 24 : 32);

  context.fillStyle = "#8aa3b5";
  context.font = (mobile ? 11 : 13) + 'px "UI Sans", sans-serif';
  context.textAlign = "center";
  context.fillText("Transmitter (ship)", shipX, shipY + 42);
  context.fillText("Receiver (Earth)", earthX, earthY + 50);

  // Wavelength comparison bars
  const barY = canvasHeight * 0.78;
  const barX = canvasWidth * 0.08;
  const barW = canvasWidth * 0.84;

  context.textAlign = "left";
  context.fillStyle = "#6a9be8";
  context.fillText("Emitted wavelength λ₀", barX, barY - 36);
  drawWaveBar(barX, barY - 22, barW, 5, "#6a9be8");

  context.fillStyle = "#e8a35c";
  context.fillText("Received wavelength (stretched)", barX, barY + 18);
  drawWaveBar(barX, barY + 32, barW, 5 * (1 / Math.max(dopplerFactor, 0.08)), "#e8a35c");

  context.textAlign = "center";
  context.fillStyle = "#e8a35c";
  context.font = (mobile ? 11 : 14) + 'px "UI Sans", sans-serif';
  context.fillText(
    beta < 0.04
      ? "At rest, emitted and received waves match."
      : "Ship receding → redshift  f = " + dopplerFactor.toFixed(2) + " × f₀",
    canvasWidth / 2,
    canvasHeight - 12
  );
}

function drawWaveBar(x, y, width, cycles, color) {
  context.beginPath();
  context.strokeStyle = color;
  context.lineWidth = 2;
  const amp = 10;
  for (let i = 0; i <= width; i += 2) {
    const yy = y + Math.sin((i / width) * cycles * Math.PI * 2 - time * 6) * amp;
    if (i === 0) context.moveTo(x + i, yy);
    else context.lineTo(x + i, yy);
  }
  context.stroke();
}

function lerpColor(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function render() {
  if (!context) return;
  drawBackground();
  if (mode === "length") renderLengthMode();
  else if (mode === "doppler") renderDopplerMode();
  else renderLightClockMode();
}

let lastTs = 0;
function step(ts) {
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  // Clamp so tab-switching / backgrounding doesn't jump
  if (dt > 0.05) dt = 0.05;
  update(dt);
  render();
  window.requestAnimationFrame(step);
}

function init() {
  canvas = document.getElementById("sr-canvas");
  if (!canvas) return;
  context = canvas.getContext("2d");

  speedSlider = document.getElementById("speed-slider");
  speedDisplay = document.getElementById("speed-display");
  speedInput = document.getElementById("speed-input");
  gammaOut = document.getElementById("gamma-out");
  timeOut = document.getElementById("time-out");
  lengthOut = document.getElementById("length-out");
  dopplerOut = document.getElementById("doppler-out");
  modeHint = document.getElementById("mode-hint");

  bindModeButtons();

  if (speedSlider) {
    speedSlider.addEventListener("input", function () {
      updateParams("speed-slide");
    });
  }
  if (speedInput) {
    speedInput.addEventListener("input", function () {
      updateParams("speed-typed");
    });
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  updateParams("speed-slide");
  setMode("lightclock");
  window.requestAnimationFrame(step);
}

// Expose for inline handlers / console debugging
window.updateParams = updateParams;
window.setMode = setMode;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
