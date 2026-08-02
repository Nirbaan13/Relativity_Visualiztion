let canvas, context;
let speedSlider, speedDisplay, speedInput;
let gammaOut, timeOut, lengthOut, dopplerOut, modeHint;
let canvasWidth, canvasHeight;
let mobile = false;
let fps = 60;
let animate;

let mode = "lightclock";
let beta = 0.7;
let gamma = 1;
let dopplerFactor = 1;

let earthPhase = 0;
let shipPhase = 0;
let pulseEarth = 0;
let pulseShip = 0;
let shipOffset = 0;
let stars = [];
let waveParticles = [];
let tickFlashEarth = 0;
let tickFlashShip = 0;
let earthTicks = 0;
let shipTicks = 0;

const MODE_HINTS = {
  lightclock:
    "A light clock times each “tick” by how long a light pulse takes to bounce. Same light speed + longer path = slower ticks for the moving clock.",
  length:
    "Only length along the direction of travel shrinks. The ship looks shorter from Earth as speed rises — height stays the same.",
  doppler:
    "The ship transmits waves while flying away. Earth receives stretched (redder, lower-frequency) waves — the relativistic Doppler shift.",
};

function getGamma(v) {
  const b = Math.min(Math.max(v, 0), 0.999);
  return 1 / Math.sqrt(1 - b * b);
}

function getDoppler(v) {
  const b = Math.min(Math.max(v, 0), 0.999);
  return Math.sqrt((1 - b) / (1 + b));
}

function resizeCanvas() {
  const screenWidth = window.innerWidth;
  mobile = screenWidth < 720;
  canvasWidth = Math.min(screenWidth - 32, 920);
  canvasHeight = Math.round(canvasWidth * (mobile ? 0.72 : 0.52));
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  seedStars();
}

function seedStars() {
  stars = [];
  const count = mobile ? 40 : 70;
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * canvasWidth,
      y: Math.random() * canvasHeight,
      r: Math.random() * 1.4 + 0.3,
      a: Math.random() * 0.5 + 0.2,
      tw: Math.random() * Math.PI * 2,
    });
  }
}

function updateParams(source) {
  let percent;
  if (source === "speed-slide") {
    percent = Number(speedSlider.value) / 10;
  } else {
    percent = Number.parseFloat(speedInput.value);
    if (Number.isNaN(percent) || percent < 0) percent = 0;
    if (percent >= 100) {
      percent = 99;
      speedInput.value = "99.0";
      speedInput.blur();
    }
    speedSlider.value = String(Math.round(percent * 10));
  }

  beta = Math.min(percent / 100, 0.99);
  gamma = getGamma(beta);
  dopplerFactor = getDoppler(beta);

  const pctText = percent.toFixed(1);
  speedDisplay.innerHTML = `${pctText}% of <em>c</em>`;
  speedSlider.setAttribute("aria-valuenow", pctText);
  if (source === "speed-slide") {
    speedInput.value = pctText;
  }

  gammaOut.textContent = gamma.toFixed(4);
  timeOut.textContent = `${gamma.toFixed(2)} s on Earth`;
  lengthOut.textContent = `${((1 / gamma) * 100).toFixed(0)}% as long`;
  dopplerOut.textContent = `${(dopplerFactor * 100).toFixed(0)}% of transmitted`;
}

function setMode(next) {
  mode = next;
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  modeHint.style.opacity = "0";
  window.setTimeout(() => {
    modeHint.textContent = MODE_HINTS[mode];
    modeHint.style.opacity = "1";
  }, 160);
  waveParticles = [];
}

function triangleWave(phase) {
  // 0→1→0 over each integer interval (one full up-down bounce)
  const p = phase % 2;
  return p < 1 ? p : 2 - p;
}

function update() {
  const dt = 1 / fps;
  const earthRate = 1.35;
  const shipRate = earthRate / gamma;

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

  tickFlashEarth = Math.max(0, tickFlashEarth - dt * 2.2);
  tickFlashShip = Math.max(0, tickFlashShip - dt * 2.2);
  shipOffset = (shipOffset + (20 + beta * 120) * dt) % (canvasWidth * 0.25);

  for (const s of stars) {
    s.tw += dt * 2;
    s.x -= beta * 25 * dt;
    if (s.x < 0) s.x += canvasWidth;
  }

  if (mode === "doppler") {
    const baseFreq = 4;
    const shifted = baseFreq * dopplerFactor;
    if (waveParticles.length === 0 || waveParticles[0].age > 0.08) {
      waveParticles.unshift({
        x: canvasWidth * 0.28,
        age: 0,
        kind: "tx",
        phase: earthPhase * baseFreq,
      });
      waveParticles.unshift({
        x: canvasWidth * 0.28,
        age: 0,
        kind: "rx",
        phase: earthPhase * shifted,
      });
    }
    for (const w of waveParticles) {
      w.age += dt;
      w.x += (w.kind === "tx" ? 140 : 140 * dopplerFactor + 40) * dt;
    }
    waveParticles = waveParticles.filter((w) => w.x < canvasWidth * 0.92);
  }
}

function drawBackground() {
  const g = context.createLinearGradient(0, 0, 0, canvasHeight);
  g.addColorStop(0, "#040a12");
  g.addColorStop(1, "#071622");
  context.fillStyle = g;
  context.fillRect(0, 0, canvasWidth, canvasHeight);

  for (const s of stars) {
    context.globalAlpha = s.a * (0.65 + 0.35 * Math.sin(s.tw));
    context.fillStyle = "#dce9f4";
    context.beginPath();
    context.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawLightClock(cx, top, height, pulse, color, label, flash, zigzag, phase) {
  const mirrorW = mobile ? 36 : 48;
  const mirrorH = 6;
  const bottom = top + height;
  const travel = height - 2 * mirrorH;
  // Horizontal drift of the moving clock during one bounce (visualizes longer path)
  const drift = zigzag ? (30 + beta * 70) : 0;
  const goingUp = (phase % 2) < 1;
  const clockX = cx + (zigzag ? (goingUp ? pulse : 1 - pulse) * drift - drift / 2 : 0);

  context.strokeStyle = "rgba(255,255,255,0.18)";
  context.lineWidth = 1;
  context.setLineDash([4, 5]);
  context.beginPath();
  context.moveTo(clockX, top + 8);
  context.lineTo(clockX, bottom - 8);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = color;
  context.fillRect(clockX - mirrorW / 2, top, mirrorW, mirrorH);
  context.fillRect(clockX - mirrorW / 2, bottom - mirrorH, mirrorW, mirrorH);

  const y = top + mirrorH + travel * pulse;
  let x = clockX;

  if (zigzag) {
    // Classic /\/ light path in the Earth frame
    context.strokeStyle = color;
    context.globalAlpha = 0.4;
    context.lineWidth = 2;
    context.beginPath();
    const left = cx - drift / 2;
    const right = cx + drift / 2;
    context.moveTo(left, bottom - mirrorH);
    context.lineTo(right, top + mirrorH);
    context.lineTo(left + drift * 0.15, bottom - mirrorH);
    context.stroke();
    context.globalAlpha = 1;
    // Photon rides the diagonal
    x = goingUp
      ? left + pulse * drift
      : right - pulse * drift;
  } else {
    context.strokeStyle = color;
    context.globalAlpha = 0.28;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cx, top + mirrorH);
    context.lineTo(cx, bottom - mirrorH);
    context.stroke();
    context.globalAlpha = 1;
  }

  const glow = context.createRadialGradient(x, y, 0, x, y, 14);
  glow.addColorStop(0, "#fff");
  glow.addColorStop(0.35, color);
  glow.addColorStop(1, "transparent");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, 14, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#fff";
  context.beginPath();
  context.arc(x, y, 3.5, 0, Math.PI * 2);
  context.fill();

  if (flash > 0) {
    context.strokeStyle = color;
    context.globalAlpha = flash;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(clockX, (top + bottom) / 2, 20 + (1 - flash) * 30, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
  }

  context.fillStyle = "#e7f0f6";
  context.font = `${mobile ? 12 : 15}px "UI Sans", sans-serif`;
  context.textAlign = "center";
  context.fillText(label, cx, top - 14);
}

function drawShip(x, y, scale, contracted) {
  const len = (contracted ? 70 / gamma : 70) * scale;
  const h = 18 * scale;
  context.save();
  context.translate(x, y);

  // Body
  context.fillStyle = "#3ecfbe";
  context.beginPath();
  context.moveTo(-len / 2, -h / 2);
  context.lineTo(len / 2 - 12 * scale, -h / 2);
  context.lineTo(len / 2, 0);
  context.lineTo(len / 2 - 12 * scale, h / 2);
  context.lineTo(-len / 2, h / 2);
  context.closePath();
  context.fill();

  // Window
  context.fillStyle = "#0b1a26";
  context.fillRect(-len / 6, -h / 4, len / 5, h / 2);

  // Exhaust
  const flame = 10 + beta * 28;
  const fg = context.createLinearGradient(-len / 2, 0, -len / 2 - flame, 0);
  fg.addColorStop(0, "rgba(232,163,92,0.9)");
  fg.addColorStop(1, "transparent");
  context.fillStyle = fg;
  context.beginPath();
  context.moveTo(-len / 2, -h / 3);
  context.lineTo(-len / 2 - flame, 0);
  context.lineTo(-len / 2, h / 3);
  context.closePath();
  context.fill();

  context.restore();
}

function drawEarth(x, y, r) {
  const g = context.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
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

function renderLightClockMode() {
  const midY = canvasHeight * 0.58;
  const clockH = canvasHeight * 0.42;
  const top = midY - clockH / 2;

  // Earth side
  drawEarth(canvasWidth * 0.16, canvasHeight * 0.22, mobile ? 22 : 30);
  context.fillStyle = "#8aa3b5";
  context.font = `${mobile ? 11 : 13}px "UI Sans", sans-serif`;
  context.textAlign = "center";
  context.fillText("Earth (at rest)", canvasWidth * 0.16, canvasHeight * 0.22 + (mobile ? 38 : 48));

  drawLightClock(
    canvasWidth * 0.28,
    top,
    clockH,
    pulseEarth,
    "#6a9be8",
    "Clock on Earth",
    tickFlashEarth,
    false,
    earthPhase
  );

  // Ship side
  const shipX = canvasWidth * 0.72 + shipOffset * 0.15;
  drawShip(shipX, canvasHeight * 0.2, mobile ? 0.85 : 1, true);
  context.fillStyle = "#8aa3b5";
  context.fillText("Spaceship (moving)", shipX, canvasHeight * 0.2 + (mobile ? 28 : 34));

  drawLightClock(
    canvasWidth * 0.72,
    top,
    clockH,
    pulseShip,
    "#3ecfbe",
    "Clock on ship",
    tickFlashShip,
    beta > 0.02,
    shipPhase
  );

  // Path length callout
  context.textAlign = "center";
  context.fillStyle = "#e8a35c";
  context.font = `${mobile ? 12 : 14}px "UI Sans", sans-serif`;
  const msg =
    beta < 0.05
      ? "At rest, both light paths are the same height — clocks tick together."
      : `Moving path is longer → ship clock runs slower (γ = ${gamma.toFixed(2)})`;
  context.fillText(msg, canvasWidth / 2, canvasHeight - 16);

  // Tick counters
  context.fillStyle = "#e7f0f6";
  context.font = `${mobile ? 13 : 16}px "UI Sans", sans-serif`;
  context.fillText(`ticks: ${earthTicks}`, canvasWidth * 0.28, top + clockH + 22);
  context.fillText(`ticks: ${shipTicks}`, canvasWidth * 0.72, top + clockH + 22);
}

function renderLengthMode() {
  const yRest = canvasHeight * 0.38;
  const yMove = canvasHeight * 0.7;
  const baseLen = canvasWidth * 0.55;
  const restLen = baseLen;
  const moveLen = baseLen / gamma;

  context.fillStyle = "#8aa3b5";
  context.font = `${mobile ? 12 : 14}px "UI Sans", sans-serif`;
  context.textAlign = "left";
  context.fillText("Proper length ℓ₀ (at rest on Earth)", canvasWidth * 0.08, yRest - 36);
  context.fillText("Length seen from Earth while ship flies by", canvasWidth * 0.08, yMove - 36);

  // Rest ruler
  context.fillStyle = "rgba(106,155,232,0.25)";
  context.fillRect(canvasWidth * 0.08, yRest - 18, restLen, 36);
  context.strokeStyle = "#6a9be8";
  context.lineWidth = 2;
  context.strokeRect(canvasWidth * 0.08, yRest - 18, restLen, 36);
  drawShip(canvasWidth * 0.08 + restLen / 2, yRest, mobile ? 1.1 : 1.35, false);

  // Contracted ruler
  context.fillStyle = "rgba(62,207,190,0.22)";
  context.fillRect(canvasWidth * 0.08, yMove - 18, moveLen, 36);
  context.strokeStyle = "#3ecfbe";
  context.strokeRect(canvasWidth * 0.08, yMove - 18, moveLen, 36);
  drawShip(canvasWidth * 0.08 + moveLen / 2, yMove, mobile ? 1.1 : 1.35, true);

  // Dimension brackets
  context.fillStyle = "#e7f0f6";
  context.textAlign = "center";
  context.font = `${mobile ? 13 : 15}px "UI Sans", sans-serif`;
  context.fillText(`ℓ₀`, canvasWidth * 0.08 + restLen / 2, yRest + 48);
  context.fillText(`ℓ = ℓ₀ / γ = ${(100 / gamma).toFixed(0)}% of ℓ₀`, canvasWidth * 0.08 + moveLen / 2, yMove + 48);
}

function renderDopplerMode() {
  drawShip(canvasWidth * 0.22, canvasHeight * 0.28, mobile ? 1 : 1.2, true);
  drawEarth(canvasWidth * 0.82, canvasHeight * 0.28, mobile ? 26 : 34);

  context.fillStyle = "#8aa3b5";
  context.font = `${mobile ? 12 : 14}px "UI Sans", sans-serif`;
  context.textAlign = "center";
  context.fillText("Transmitter on ship", canvasWidth * 0.22, canvasHeight * 0.28 + 40);
  context.fillText("Receiver on Earth", canvasWidth * 0.82, canvasHeight * 0.28 + 52);

  // Wave lanes
  const txY = canvasHeight * 0.58;
  const rxY = canvasHeight * 0.78;

  context.fillStyle = "#6a9be8";
  context.textAlign = "left";
  context.fillText("Transmitted wave (ship)", canvasWidth * 0.08, txY - 24);
  context.fillStyle = "#e8a35c";
  context.fillText("Received wave (Earth)", canvasWidth * 0.08, rxY - 24);

  for (const w of waveParticles) {
    const y = w.kind === "tx" ? txY : rxY;
    const amp = 18;
    const color = w.kind === "tx" ? "#6a9be8" : "#e8a35c";
    context.fillStyle = color;
    context.globalAlpha = 0.85;
    const yy = y + Math.sin(w.phase + w.age * 10) * amp;
    context.beginPath();
    context.arc(w.x, yy, 2.5, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  // Continuous sine sketches for clarity
  drawSineLane(txY, 5, "#6a9be8", 0.35);
  drawSineLane(rxY, 5 * dopplerFactor, "#e8a35c", 0.35);

  context.fillStyle = "#e8a35c";
  context.textAlign = "center";
  context.font = `${mobile ? 12 : 14}px "UI Sans", sans-serif`;
  context.fillText(
    beta < 0.05
      ? "At rest, transmitted and received frequencies match."
      : `Receding ship → redshift: f = ${(dopplerFactor).toFixed(2)} × f₀`,
    canvasWidth / 2,
    canvasHeight - 16
  );
}

function drawSineLane(y, freq, color, alpha) {
  context.beginPath();
  context.strokeStyle = color;
  context.globalAlpha = alpha;
  context.lineWidth = 2;
  const start = canvasWidth * 0.08;
  const end = canvasWidth * 0.92;
  for (let x = start; x <= end; x += 2) {
    const yy = y + Math.sin(((x - start) / canvasWidth) * freq * Math.PI * 2 + earthPhase * 3) * 16;
    if (x === start) context.moveTo(x, yy);
    else context.lineTo(x, yy);
  }
  context.stroke();
  context.globalAlpha = 1;
}

function render() {
  drawBackground();

  // Title strip
  context.fillStyle = "rgba(7,20,30,0.55)";
  context.fillRect(0, 0, canvasWidth, 34);
  context.fillStyle = "#e7f0f6";
  context.font = `${mobile ? 12 : 14}px "UI Sans", sans-serif`;
  context.textAlign = "left";
  const titles = {
    lightclock: "Light clocks — why moving clocks run slow",
    length: "Length contraction — why fast objects look shorter",
    doppler: "Relativistic Doppler — why receding light looks redder",
  };
  context.fillText(titles[mode], 14, 22);

  context.textAlign = "right";
  context.fillStyle = "#3ecfbe";
  context.fillText(`v = ${(beta * 100).toFixed(1)}% c`, canvasWidth - 14, 22);

  if (mode === "lightclock") renderLightClockMode();
  else if (mode === "length") renderLengthMode();
  else renderDopplerMode();
}

function step() {
  update();
  render();
  animate(step);
}

function initParams() {
  updateParams("speed-slide");
  earthTicks = 0;
  shipTicks = 0;
  setMode("lightclock");
}

window.onload = function () {
  canvas = document.getElementById("sr-canvas");
  context = canvas.getContext("2d");
  speedSlider = document.getElementById("speed-slider");
  speedDisplay = document.getElementById("speed-display");
  speedInput = document.getElementById("speed-input");
  gammaOut = document.getElementById("gamma-out");
  timeOut = document.getElementById("time-out");
  lengthOut = document.getElementById("length-out");
  dopplerOut = document.getElementById("doppler-out");
  modeHint = document.getElementById("mode-hint");

  animate =
    window.requestAnimationFrame ||
    window.webkitRequestAnimationFrame ||
    window.mozRequestAnimationFrame ||
    function (cb) {
      window.setTimeout(cb, 1000 / fps);
    };

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  resizeCanvas();
  window.addEventListener("resize", () => {
    resizeCanvas();
  });

  initParams();
  animate(step);
};
