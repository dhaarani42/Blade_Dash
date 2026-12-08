(() => {
  "use strict";

  const W = 1000;
  const H = 600;
  const FLOOR = 468;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const panels = ["menu-screen", "help-screen", "pause-screen", "level-complete-screen", "victory-screen", "gameover-screen"];
  const keys = new Set();
  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const levelData = {
    1: {
      name: "TRAINING ARENA",
      total: 4,
      limit: 2,
      exposure: 1.04,
      perfect: .42,
      spawnGap: 2.45,
      blockers: false,
      enemies: [
        { type: "sentinel", hp: 1, speed: 37, damage: 6 },
        { type: "sentinel", hp: 1, speed: 40, damage: 6 },
        { type: "sentinel", hp: 1, speed: 42, damage: 6 },
        { type: "sentinel", hp: 1, speed: 44, damage: 6 }
      ]
    },
    2: {
      name: "SHATTERED ARENA",
      total: 6,
      limit: 2,
      exposure: .88,
      perfect: .32,
      spawnGap: 2.05,
      blockers: true,
      enemies: [
        { type: "sentinel", hp: 2, speed: 54, damage: 4 },
        { type: "rusher", hp: 2, speed: 65, damage: 5 },
        { type: "lancer", hp: 2, speed: 46, damage: 4 },
        { type: "rusher", hp: 2, speed: 69, damage: 5 },
        { type: "lancer", hp: 2, speed: 50, damage: 4 },
        { type: "warden", hp: 4, speed: 44, damage: 7, boss: true }
      ]
    }
  };

  let state = "menu";
  let activeLevel = 1;
  let unlockedLevel = 1;
  let level = levelData[1];
  let player;
  let enemies = [];
  let spawnIndex = 0;
  let spawnClock = 0;
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let defeated = 0;
  let particles = [];
  let floatingTexts = [];
  let blockers = [];
  let shake = 0;
  let hitStop = 0;
  let muted = false;
  let audioContext = null;
  let lastTime = 0;
  let hudClock = 0;
  let tutorialToast = "";
  let tutorialTimer = 0;
  let pointerWorld = { x: W / 2, y: FLOOR };
  let mouseAttackHeld = false;
  let time = 0;

  function makePlayer() {
    return {
      x: 250, y: FLOOR, vx: 0, vy: 0, facing: 1, onGround: true,
      health: activeLevel === 2 ? 150 : 100,
      maxHealth: activeLevel === 2 ? 150 : 100,
      dashTime: 0, dashDuration: .19,
      dashCooldown: 0, dashCooldownMax: 1.18, dashDirection: 1,
      attackTime: 0, attackCooldown: 0, invulnerable: 0,
      knockback: 0, hurtFlash: 0, animation: 0
    };
  }

  function showPanel(id) {
    panels.forEach((panelId) => $(panelId).classList.toggle("hidden", panelId !== id));
  }

  function setSoundLabel() {
    document.querySelectorAll(".sound-toggle").forEach((button) => {
      button.querySelector(".sound-label").textContent = muted ? "SOUND OFF" : "SOUND ON";
      button.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
      button.classList.toggle("is-muted", muted);
    });
  }

  function sound(frequency, duration = .08, wave = "sine", volume = .045, slide = 0) {
    if (muted) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(frequency, audioContext.currentTime);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(35, frequency + slide), audioContext.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.start();
      osc.stop(audioContext.currentTime + duration);
    } catch (error) {
      console.warn("Audio could not be started.", error);
    }
  }

  function resetLevel(levelNumber, start = true) {
    activeLevel = levelNumber;
    level = levelData[activeLevel];
    player = makePlayer();
    enemies = [];
    particles = [];
    floatingTexts = [];
    blockers = level.blockers ? [
      { x: 370, baseX: 370, phase: .2, speed: 1.15, amplitude: 105, size: 23, color: "#b16aff", lastHit: 0 },
      { x: 720, baseX: 720, phase: 2.3, speed: .82, amplitude: 88, size: 29, color: "#529cff", lastHit: 0 }
    ] : [];
    spawnIndex = 0;
    spawnClock = .7;
    defeated = 0;
    score = 0;
    combo = 0;
    bestCombo = 0;
    shake = 0;
    hitStop = 0;
    tutorialTimer = 0;
    tutorialToast = activeLevel === 1 ? "ATTACK TO HIT · DASH THROUGH FOR A PERFECT STRIKE" : "WATCH THE TELEGRAPH. USE THE SHIFT TO EVADE.";
    state = start ? "playing" : "menu";
    if (start) showPanel(null);
    $("level-value").textContent = level.name;
    $("enemy-value").textContent = `0 / ${level.total}`;
    updateHud();
  }

  function startGame(levelNumber = 1) {
    if (levelNumber > unlockedLevel) return;
    resetLevel(levelNumber, true);
    sound(440, .13, "triangle", .035, 180);
  }

  function returnToMenu() {
    state = "menu";
    showPanel("menu-screen");
    $("level-two-button").disabled = unlockedLevel < 2;
    $("level-two-button").classList.toggle("selected", activeLevel === 2 && unlockedLevel >= 2);
    $("level-two-button").classList.toggle("locked", unlockedLevel < 2);
    $("level-two-button").querySelector("small").textContent = unlockedLevel >= 2 ? "A harder rhythm · 6 opponents" : "Earn access in the first trial";
    $("level-two-button").querySelector(".level-status").textContent = unlockedLevel >= 2 ? "OPEN" : "LOCKED";
    $("level-one-button").classList.toggle("selected", activeLevel === 1);
    updateHud();
  }

  function setToast(text, seconds = 1.4) {
    tutorialToast = text;
    tutorialTimer = seconds;
  }

  function emit(x, y, color, count = 10, speed = 180, size = 3) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2);
      const velocity = random(speed * .25, speed);
      particles.push({
        x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life: random(.25, .65), maxLife: .65, size: random(size * .45, size), color,
        drag: random(.88, .97)
      });
    }
  }

  function textBurst(x, y, text, color = "#f4d781", size = 14) {
    floatingTexts.push({ x, y, text, color, life: .9, maxLife: .9, size });
  }

  function spawnEnemy(config, ordinal) {
    const side = ordinal % 2 === 0 ? 1 : -1;
    const x = side > 0 ? 922 : 78;
    const boss = !!config.boss;
    enemies.push({
      ...config, id: ordinal, x, y: FLOOR, side, facing: side > 0 ? -1 : 1,
      maxHp: config.hp, exposed: 0, exposedTotal: level.exposure,
      attackCooldown: random(.5, 1.25), attackTimer: 0, attackPhase: "",
      attackSign: 0, rushTime: 0, rushHit: false,
      hurtTime: 0, flash: 0, alive: true, animation: random(0, 10),
      width: boss ? 67 : config.type === "lancer" ? 48 : 46,
      height: boss ? 105 : 82
    });
    emit(x, FLOOR - 48, boss ? "#ff9d69" : "#c282ff", 12, 100, 3);
    sound(boss ? 125 : 190, .12, "sine", .023, -42);
  }

  function beginDash(aimAtPointer = false) {
    if (state !== "playing" || !player || player.dashCooldown > 0 || player.dashTime > 0) return;
    if (aimAtPointer && Math.abs(pointerWorld.x - player.x) > 16) player.facing = Math.sign(pointerWorld.x - player.x);
    else if (Math.abs(player.vx) > 20) player.facing = Math.sign(player.vx);
    player.dashDirection = player.facing;
    player.dashTime = player.dashDuration;
    player.dashCooldown = player.dashCooldownMax;
    player.invulnerable = Math.max(player.invulnerable, player.dashDuration + .06);
    player.vx = 0;
    sound(300, .18, "sawtooth", .035, 900);
    emit(player.x, player.y - 42, "#53e9f4", 9, 170, 3);
    setToast("PHASE SHIFT", .45);
  }

  function beginAttack(aimAtPointer = false) {
    if (state !== "playing" || !player || player.attackCooldown > 0) return;
    if (aimAtPointer && Math.abs(pointerWorld.x - player.x) > 14) player.facing = Math.sign(pointerWorld.x - player.x);
    player.attackCooldown = .36;
    player.attackTime = .2;
    sound(540, .09, "triangle", .028, 520);
    emit(player.x + player.facing * 28, player.y - 48, "#83f4ff", 5, 110, 2.4);

    const candidates = enemies.filter((enemy) => enemy.alive &&
      Math.abs(enemy.x - player.x) <= 136 && Math.abs(enemy.y - player.y) < 82);
    candidates.sort((a, b) =>
      Number(b.exposed > 0) - Number(a.exposed > 0) ||
      Math.abs(a.x - player.x) - Math.abs(b.x - player.x));
    const target = candidates[0];
    if (!target) {
      setToast("STEP CLOSER TO ATTACK", .95);
      return;
    }

    player.facing = Math.sign(target.x - player.x || player.facing);
    const exposed = target.exposed > 0;
    const perfect = exposed && target.exposed > target.exposedTotal - level.perfect;
    const damage = perfect ? 2 : 1;
    target.hp -= damage;
    target.exposed = 0;
    target.hurtTime = .28;
    target.flash = .2;
    target.attackPhase = "";
    combo += 1;
    bestCombo = Math.max(bestCombo, combo);
    const points = perfect ? 220 + combo * 25 : 120 + combo * 15;
    score += points;
    textBurst(target.x, target.y - target.height - 14, perfect ? "PERFECT  +" + points : "CLEAN  +" + points, perfect ? "#ffe58b" : "#9bf5ff", perfect ? 16 : 13);
    emit(target.x, target.y - 45, perfect ? "#ffe27e" : "#72eaff", perfect ? 24 : 15, perfect ? 260 : 190, perfect ? 4 : 3);
    shake = perfect ? .22 : .12;
    hitStop = perfect ? .075 : .035;
    sound(perfect ? 760 : 420, perfect ? .19 : .12, "triangle", .055, perfect ? 450 : 200);
    if (perfect) {
      player.dashCooldown = 0;
      setToast("PERFECT TIMING — SHIFT RECHARGED", 1.1);
    } else {
      setToast(target.hp > 0 ? `HIT — ${target.hp} ${exposed ? "EXPOSED " : ""}${target.hp === 1 ? "POINT" : "POINTS"} LEFT` :
        (exposed ? "GUARD SHATTERED" : "HOSTILE DOWN"), .8);
    }

    if (target.hp <= 0) {
      target.alive = false;
      defeated++;
      combo += target.boss ? 2 : 0;
      bestCombo = Math.max(bestCombo, combo);
      score += target.boss ? 600 : 180;
      textBurst(target.x, target.y - 85, target.boss ? "WARDEN FALLEN" : "HOSTILE DOWN", "#a9f6ff", 15);
      emit(target.x, target.y - 48, target.boss ? "#ffae6a" : "#b88aff", target.boss ? 40 : 25, 275, 4);
      shake = .28;
      sound(target.boss ? 115 : 170, .27, "sawtooth", .04, -100);
    } else {
      target.attackCooldown = Math.max(target.attackCooldown, .72);
    }
  }

  function damagePlayer(amount, sourceX, label = "HIT") {
    if (player.invulnerable > 0 || state !== "playing") return;
    player.health = Math.max(0, player.health - amount);
    player.invulnerable = 1.2;
    player.hurtFlash = .3;
    player.vx = Math.sign(player.x - sourceX || -player.facing) * 260;
    player.vy = -145;
    combo = 0;
    shake = .24;
    emit(player.x, player.y - 42, "#ff6d74", 18, 220, 3);
    textBurst(player.x, player.y - 84, label + "  -" + amount, "#ff8b82", 13);
    sound(150, .2, "sawtooth", .05, -80);
    if (player.health <= 0) endGame();
  }

  function endGame() {
    updateHud();
    state = "gameover";
    $("defeat-score").textContent = String(score).padStart(4, "0");
    $("defeat-progress").textContent = `${defeated} / ${level.total}`;
    showPanel("gameover-screen");
  }

  function finishLevel() {
    if (state !== "playing") return;
    updateHud();
    if (activeLevel === 1) {
      unlockedLevel = 2;
      $("level-score").textContent = String(score).padStart(4, "0");
      $("level-combo").textContent = `× ${bestCombo}`;
      $("level-health").textContent = `${Math.round(player.health / player.maxHealth * 100)}%`;
      $("level-two-button").disabled = false;
      $("level-two-button").classList.remove("locked");
      $("level-two-button").querySelector("small").textContent = "A harder rhythm · 6 opponents";
      $("level-two-button").querySelector(".level-status").textContent = "OPEN";
      showPanel("level-complete-screen");
      state = "levelComplete";
    } else {
      $("final-score").textContent = String(score).padStart(4, "0");
      $("final-combo").textContent = `× ${bestCombo}`;
      $("final-health").textContent = `${Math.round(player.health / player.maxHealth * 100)}%`;
      showPanel("victory-screen");
      state = "victory";
    }
    sound(560, .34, "triangle", .045, 500);
  }

  function pauseGame() {
    if (state === "playing") {
      state = "paused";
      showPanel("pause-screen");
    } else if (state === "paused") {
      state = "playing";
      showPanel(null);
    }
  }

  function startEnemyAttack(enemy) {
    enemy.attackCooldown = enemy.type === "warden" ? 2.05 : enemy.type === "rusher" ? 1.65 : 1.9;
    enemy.attackTimer = enemy.type === "warden" ? .92 : enemy.type === "lancer" ? .78 : enemy.type === "rusher" ? .58 : .68;
    enemy.attackPhase = "windup";
    enemy.attackSign = Math.sign(player.x - enemy.x) || enemy.facing;
    enemy.facing = enemy.attackSign;
    enemy.rushHit = false;
    sound(enemy.type === "warden" ? 105 : 175, .1, "sine", .02, -28);
  }

  function updateEnemy(enemy, dt) {
    if (!enemy.alive) return;
    enemy.animation += dt;
    enemy.flash = Math.max(0, enemy.flash - dt);
    enemy.hurtTime = Math.max(0, enemy.hurtTime - dt);
    enemy.exposed = Math.max(0, enemy.exposed - dt);
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    const dx = player.x - enemy.x;
    const distance = Math.abs(dx);
    enemy.facing = Math.sign(dx || enemy.facing);

    if (enemy.attackPhase === "windup") {
      enemy.attackTimer -= dt;
      if (enemy.type === "rusher" && enemy.attackTimer < .3) {
        enemy.x += enemy.attackSign * (enemy.boss ? 460 : 510) * dt;
      }
      if (enemy.attackTimer <= 0) {
        enemy.attackPhase = "active";
        enemy.attackTimer = enemy.type === "warden" ? .25 : enemy.type === "lancer" ? .19 : .16;
        if (enemy.type === "rusher" && !enemy.rushHit &&
          Math.abs(player.x - enemy.x) < 54 && player.y > FLOOR - 50) {
          damagePlayer(enemy.damage, enemy.x, "RUSH");
          enemy.rushHit = true;
        }
        emit(enemy.x + enemy.attackSign * 32, FLOOR - 52, "#ff8a63", 11, 150, 3);
      }
      return;
    }
    if (enemy.attackPhase === "active") {
      enemy.attackTimer -= dt;
      const reach = enemy.type === "warden" ? 190 : enemy.type === "lancer" ? 150 : 90;
      const facingPlayer = Math.sign(player.x - enemy.x || enemy.facing) === enemy.attackSign;
      if (!enemy.rushHit && enemy.type !== "rusher" && facingPlayer &&
          Math.abs(player.x - enemy.x) < reach && player.y > FLOOR - 53) {
        damagePlayer(enemy.damage, enemy.x, enemy.type === "warden" ? "SWEEP" : "STRIKE");
        enemy.rushHit = true;
      }
      if (enemy.attackTimer <= 0) {
        enemy.attackPhase = "recovery";
        enemy.attackTimer = .58;
      }
      return;
    }
    if (enemy.attackPhase === "recovery") {
      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0) enemy.attackPhase = "";
      return;
    }
    if (enemy.exposed > 0 || enemy.hurtTime > 0) return;
    const preferred = enemy.type === "lancer" ? 190 : enemy.type === "warden" ? 170 : 126;
    if (distance > preferred) {
      enemy.x += enemy.facing * Math.min(distance - preferred, enemy.speed * dt);
    } else if (enemy.attackCooldown <= 0 && distance < (enemy.type === "lancer" ? 260 : 180)) {
      startEnemyAttack(enemy);
    }
  }

  function dashCollision(oldX, newX) {
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.exposed > 0) continue;
      const minX = Math.min(oldX, newX) - enemy.width * .42;
      const maxX = Math.max(oldX, newX) + enemy.width * .42;
      if (enemy.x >= minX && enemy.x <= maxX && Math.abs(player.y - enemy.y) < 78) {
        enemy.exposed = level.exposure;
        enemy.exposedTotal = level.exposure;
        enemy.attackPhase = "";
        enemy.attackCooldown = Math.max(enemy.attackCooldown, .6);
        emit(enemy.x, enemy.y - 48, "#ffd46e", 20, 230, 3.5);
        textBurst(enemy.x, enemy.y - enemy.height - 6, "GUARD BROKEN", "#ffd979", 13);
        shake = .13;
        sound(245, .14, "triangle", .04, 360);
      }
    }
  }

  function update(dt) {
    time += dt;
    if (state !== "playing" || !player) return;
    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
      updateParticles(dt * .2);
      return;
    }
    const p = player;
    p.animation += dt * (Math.abs(p.vx) > 15 ? 8 : 2);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.attackTime = Math.max(0, p.attackTime - dt);
    if (p.attackCooldown <= 0 && (keys.has("j") || keys.has("z") || mouseAttackHeld)) {
      beginAttack(mouseAttackHeld);
    }
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.dashTime = Math.max(0, p.dashTime - dt);
    tutorialTimer = Math.max(0, tutorialTimer - dt);
    shake = Math.max(0, shake - dt);

    const left = keys.has("a") || keys.has("arrowleft");
    const right = keys.has("d") || keys.has("arrowright");
    const movement = (right ? 1 : 0) - (left ? 1 : 0);
    if (p.dashTime > 0) {
      const oldX = p.x;
      p.x += p.dashDirection * 820 * dt;
      p.x = clamp(p.x, 34, W - 34);
      p.vx = 0;
      p.invulnerable = Math.max(p.invulnerable, .05);
      dashCollision(oldX, p.x);
    } else {
      const targetVelocity = movement * 310;
      p.vx += (targetVelocity - p.vx) * Math.min(1, dt * (movement ? 14 : 11));
      if (Math.abs(p.vx) < 3) p.vx = 0;
      if (movement) p.facing = movement;
      const beforeX = p.x;
      p.x += p.vx * dt;
      p.x = clamp(p.x, 34, W - 34);
      if (p.x !== beforeX + p.vx * dt) p.vx = 0;
    }

    if (p.knockback) {
      p.x = clamp(p.x + p.knockback * dt, 34, W - 34);
      p.knockback *= Math.pow(.03, dt);
      if (Math.abs(p.knockback) < 5) p.knockback = 0;
    }
    p.vy += 1500 * dt;
    p.y += p.vy * dt;
    if (p.y >= FLOOR) {
      p.y = FLOOR;
      p.vy = 0;
      p.onGround = true;
    } else p.onGround = false;

    for (const blocker of blockers) {
      blocker.x = blocker.baseX + Math.sin(time * blocker.speed + blocker.phase) * blocker.amplitude;
      if (Math.abs(blocker.x - p.x) < blocker.size + 22 && p.y > FLOOR - 55 &&
          p.dashTime <= 0 && p.invulnerable <= 0 && time - blocker.lastHit > 1.3) {
        blocker.lastHit = time;
        damagePlayer(3, blocker.x, "SHARD");
        p.vx = Math.sign(p.x - blocker.x || -p.facing) * 210;
      }
    }

    if (spawnIndex < level.enemies.length && enemies.filter((enemy) => enemy.alive).length < level.limit) {
      spawnClock -= dt;
      if (spawnClock <= 0) {
        spawnEnemy(level.enemies[spawnIndex], spawnIndex);
        spawnIndex++;
        spawnClock = level.spawnGap;
      }
    }

    for (const enemy of enemies) updateEnemy(enemy, dt);
    enemies = enemies.filter((enemy) => enemy.alive || enemy.hurtTime > 0);
    updateParticles(dt);
    if (spawnIndex >= level.total && defeated >= level.total) finishLevel();

    hudClock -= dt;
    if (hudClock <= 0) {
      updateHud();
      hudClock = .09;
    }
  }

  function updateParticles(dt) {
    for (const particle of particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.pow(particle.drag, dt * 60);
      particle.vy = particle.vy * Math.pow(particle.drag, dt * 60) + 60 * dt;
    }
    particles = particles.filter((particle) => particle.life > 0);
    for (const text of floatingTexts) {
      text.life -= dt;
      text.y -= 30 * dt;
    }
    floatingTexts = floatingTexts.filter((text) => text.life > 0);
  }

  function updateHud() {
    if (!player) return;
    $("health-value").textContent = String(Math.ceil(player.health));
    $("health-fill").style.width = `${player.health / player.maxHealth * 100}%`;
    $("score-value").textContent = String(score).padStart(4, "0");
    $("combo-value").textContent = `COMBO × ${combo}`;
    const ready = player.dashCooldown <= 0;
    $("dash-value").textContent = ready ? "READY" : `${player.dashCooldown.toFixed(1)}s`;
    $("dash-fill").style.width = `${ready ? 100 : (1 - player.dashCooldown / player.dashCooldownMax) * 100}%`;
    $("enemy-value").textContent = String(level.total - defeated);
    $("level-value").textContent = `${level.name} · ${defeated} / ${level.total} CLEARED`;
    $("health-value").style.color = player.health <= 30 ? "#ff777d" : "";
    $("dash-value").style.color = ready ? "#66eaf5" : "";
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, "#0b0d20");
    gradient.addColorStop(.58, "#151633");
    gradient.addColorStop(1, "#101126");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    const moon = ctx.createRadialGradient(510, 178, 15, 510, 178, 240);
    moon.addColorStop(0, "rgba(70, 76, 151, .2)");
    moon.addColorStop(1, "rgba(57, 55, 121, 0)");
    ctx.fillStyle = moon;
    ctx.fillRect(230, 0, 550, 420);
    ctx.strokeStyle = "rgba(122, 128, 208, .12)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(500, 300, 240 + i * 70, 58 + i * 21, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 13; i++) {
      const x = 25 + i * 82;
      const top = 106 + Math.sin(i * 2.2) * 26;
      const width = i % 3 === 0 ? 32 : 20;
      ctx.fillStyle = i % 2 ? "rgba(29,31,67,.82)" : "rgba(34,34,73,.72)";
      ctx.beginPath();
      ctx.moveTo(x, FLOOR - 15);
      ctx.lineTo(x + 2, top + 28);
      ctx.lineTo(x + width * .5, top);
      ctx.lineTo(x + width - 2, top + 28);
      ctx.lineTo(x + width, FLOOR - 15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(109,118,193,.15)";
      ctx.beginPath();
      ctx.moveTo(x + 4, FLOOR - 45);
      ctx.lineTo(x + 5, top + 33);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = "rgba(69,221,238,.32)";
        ctx.fillRect(x + width / 2 - 1, top + 54, 2, 22);
      }
    }
    const floorGradient = ctx.createLinearGradient(0, FLOOR - 8, 0, H);
    floorGradient.addColorStop(0, "#1a1b3c");
    floorGradient.addColorStop(1, "#0b0d1d");
    ctx.fillStyle = floorGradient;
    ctx.fillRect(0, FLOOR, W, H - FLOOR);
    ctx.strokeStyle = "rgba(91,220,241,.35)";
    ctx.shadowColor = "#48d7ef";
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR);
    ctx.lineTo(W, FLOOR);
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (let i = 0; i < 15; i++) {
      const x = i * 78 - 15;
      ctx.strokeStyle = "rgba(123,128,196,.1)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, FLOOR + 2);
      ctx.lineTo(x + 38, H);
      ctx.stroke();
    }
    for (let i = 0; i < 22; i++) {
      const x = (i * 131 + 47) % W;
      const y = 31 + (i * 73) % 254;
      const flicker = .25 + .16 * Math.sin(time * 1.3 + i);
      ctx.fillStyle = `rgba(148,185,255,${flicker})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = "rgba(105,131,204,.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(23, 23, W - 46, FLOOR - 36);
    ctx.strokeStyle = "rgba(86,222,239,.5)";
    for (const x of [23, W - 23]) {
      ctx.beginPath();
      ctx.moveTo(x, 23);
      ctx.lineTo(x + (x < W / 2 ? 20 : -20), 23);
      ctx.lineTo(x + (x < W / 2 ? 20 : -20), 39);
      ctx.stroke();
    }
  }

  function drawBlocker(blocker) {
    const y = FLOOR - blocker.size * .67;
    ctx.save();
    ctx.translate(blocker.x, y + Math.sin(time * 2 + blocker.phase) * 4);
    ctx.rotate(time * .65 + blocker.phase);
    ctx.shadowColor = blocker.color;
    ctx.shadowBlur = 20;
    ctx.fillStyle = "rgba(28,29,60,.95)";
    ctx.strokeStyle = blocker.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -blocker.size);
    ctx.lineTo(blocker.size * .72, 0);
    ctx.lineTo(0, blocker.size);
    ctx.lineTo(-blocker.size * .72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e7f2ff";
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(129,133,190,.23)";
    ctx.beginPath();
    ctx.ellipse(blocker.x, FLOOR - 1, blocker.size * 1.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer() {
    if (!player) return;
    const p = player;
    const x = p.x;
    const feet = p.y;
    const bob = p.onGround && Math.abs(p.vx) < 20 ? Math.sin(p.animation * 2) * 2 : 0;
    const airborne = Math.max(0, FLOOR - p.y);
    const alpha = p.invulnerable > 0 && Math.floor(time * 22) % 2 === 0 ? .55 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, feet + bob);
    ctx.scale(p.facing, 1);
    ctx.fillStyle = `rgba(0,0,0,${clamp(.24 - airborne / 500, .07, .24)})`;
    ctx.beginPath();
    ctx.ellipse(0, airborne + 1, Math.max(10, 25 - airborne * .09), 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.dashTime > 0) {
      for (let i = 1; i <= 4; i++) {
        ctx.globalAlpha = alpha * (1 - i * .17);
        ctx.fillStyle = i % 2 ? "#3fcbef" : "#6b9bff";
        ctx.beginPath();
        ctx.ellipse(-p.dashDirection * i * 22, -45, 28 - i * 3, 16 - i * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
    }
    ctx.shadowColor = "#39d8ef";
    ctx.shadowBlur = 13;
    ctx.fillStyle = "#161d39";
    ctx.strokeStyle = "#77eaff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-17, -48);
    ctx.lineTo(-24, -23 + bob);
    ctx.lineTo(-10, -5);
    ctx.lineTo(15, -12);
    ctx.lineTo(13, -51);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#293655";
    roundRect(-13, -73, 26, 34, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(136,241,255,.8)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#c8f7ff";
    roundRect(0, -69, 13, 7, 3);
    ctx.fill();
    ctx.fillStyle = "#202a48";
    ctx.beginPath();
    ctx.arc(1, -82, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#77eaff";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#71efff";
    ctx.shadowColor = "#4be8ff";
    ctx.shadowBlur = 10;
    roundRect(4, -85, 10, 4, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#18213d";
    ctx.beginPath();
    ctx.moveTo(-3, -96);
    ctx.lineTo(-15, -104);
    ctx.lineTo(-11, -88);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#6edced";
    ctx.stroke();
    const swing = p.attackTime > 0 ? (1 - p.attackTime / .2) : 0;
    ctx.save();
    ctx.translate(9, -53);
    ctx.rotate(p.attackTime > 0 ? -1.05 + swing * 2.05 : -.22);
    ctx.shadowColor = "#69edff";
    ctx.shadowBlur = 16;
    const blade = ctx.createLinearGradient(0, -5, 0, -54);
    blade.addColorStop(0, "#2286df");
    blade.addColorStop(.35, "#81f5ff");
    blade.addColorStop(1, "#efffff");
    ctx.strokeStyle = blade;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -50);
    ctx.stroke();
    ctx.strokeStyle = "#3379b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(6, 3);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    if (p.attackTime > 0) {
      ctx.save();
      ctx.globalAlpha = .7 * (p.attackTime / .2);
      ctx.strokeStyle = "#8ff9ff";
      ctx.shadowColor = "#54e6ff";
      ctx.shadowBlur = 16;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const start = p.facing > 0 ? -1.05 : Math.PI + .05;
      ctx.arc(x, feet - 51, 68, start, start + p.facing * 1.8, p.facing < 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(enemy) {
    if (!enemy.alive && enemy.hurtTime <= 0) return;
    const x = enemy.x;
    const feet = enemy.y;
    const boss = !!enemy.boss;
    const scale = boss ? 1.18 : 1;
    ctx.save();
    ctx.translate(x, feet);
    ctx.scale(enemy.facing, 1);
    if (enemy.hurtTime > 0) ctx.globalAlpha = clamp(enemy.hurtTime * 3, .15, 1);
    const color = enemy.exposed > 0 ? "#ffd56d" : enemy.type === "warden" ? "#ff8d70" : enemy.type === "lancer" ? "#c086ff" : "#ff765f";
    const pulse = 1 + Math.sin(time * 6 + enemy.id) * .06;
    ctx.fillStyle = "rgba(0,0,0,.22)";
    ctx.beginPath();
    ctx.ellipse(0, 3, boss ? 32 : 23, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = color;
    ctx.shadowBlur = enemy.exposed > 0 ? 22 : 12;
    ctx.fillStyle = boss ? "#301b39" : "#291a37";
    ctx.strokeStyle = color;
    ctx.lineWidth = boss ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(-17 * scale, -enemy.height * .63);
    ctx.lineTo(-23 * scale, -27);
    ctx.lineTo(-9 * scale, -7);
    ctx.lineTo(19 * scale, -11);
    ctx.lineTo(18 * scale, -enemy.height * .64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#3b284a";
    ctx.beginPath();
    ctx.ellipse(0, -enemy.height * .76, 15 * scale, 17 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    roundRect(2, -enemy.height * .79, boss ? 15 : 12, boss ? 5 : 4, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#20182f";
    ctx.beginPath();
    ctx.moveTo(-7, -enemy.height * .87);
    ctx.lineTo(-22 * scale, -enemy.height * .97);
    ctx.lineTo(-17 * scale, -enemy.height * .78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.globalAlpha *= .8;
    ctx.lineWidth = boss ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(10 * scale, -47);
    ctx.lineTo(31 * scale, -58);
    ctx.stroke();
    ctx.restore();

    if (enemy.attackPhase === "windup") {
      const progress = 1 - enemy.attackTimer / (enemy.type === "warden" ? .92 : enemy.type === "lancer" ? .78 : enemy.type === "rusher" ? .58 : .68);
      const reach = enemy.type === "warden" ? 190 : enemy.type === "lancer" ? 150 : enemy.type === "rusher" ? 110 : 90;
      ctx.save();
      ctx.globalAlpha = .2 + progress * .45;
      ctx.strokeStyle = "#ff735e";
      ctx.fillStyle = "rgba(255,93,76,.08)";
      ctx.lineWidth = enemy.type === "rusher" ? 3 : 2;
      ctx.setLineDash(enemy.type === "rusher" ? [8, 6] : [5, 7]);
      ctx.beginPath();
      ctx.moveTo(enemy.x, FLOOR - 8);
      ctx.lineTo(enemy.x + enemy.attackSign * reach, FLOOR - 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(enemy.x, FLOOR - enemy.height * .72, 24 + progress * 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (enemy.attackPhase === "active") {
      const reach = enemy.type === "warden" ? 190 : enemy.type === "lancer" ? 150 : 92;
      ctx.save();
      ctx.globalAlpha = .2;
      ctx.fillStyle = "#ff654f";
      ctx.beginPath();
      ctx.moveTo(enemy.x, FLOOR);
      ctx.lineTo(enemy.x + enemy.attackSign * reach, FLOOR - 5);
      ctx.lineTo(enemy.x + enemy.attackSign * reach, FLOOR - 95);
      ctx.lineTo(enemy.x, FLOOR - 48);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (enemy.alive) {
      const barWidth = boss ? 66 : 42;
      const barY = FLOOR - enemy.height - (boss ? 25 : 19);
      ctx.fillStyle = "rgba(4,5,15,.8)";
      ctx.fillRect(x - barWidth / 2, barY, barWidth, 4);
      ctx.fillStyle = enemy.exposed > 0 ? "#ffe17a" : "#ff7d73";
      ctx.fillRect(x - barWidth / 2, barY, barWidth * Math.max(0, enemy.hp / enemy.maxHp), 4);
      if (enemy.exposed > 0) {
        ctx.save();
        const ratio = enemy.exposed / enemy.exposedTotal;
        ctx.strokeStyle = enemy.exposed > enemy.exposedTotal - level.perfect ? "#fff0a0" : "#ffd66a";
        ctx.shadowColor = "#ffd45f";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, barY - 10, 9 + Math.sin(time * 16) * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
        ctx.fillStyle = "#ffe68c";
        ctx.font = "700 9px 'DM Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(enemy.exposed > enemy.exposedTotal - level.perfect ? "PERFECT" : "STRIKE", x, barY - 24);
        ctx.restore();
      }
      if (boss) {
        ctx.fillStyle = "#ffb092";
        ctx.font = "700 9px 'DM Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("ARENA WARDEN", x, barY - 8);
      }
    }
  }

  function drawParticles() {
    for (const particle of particles) {
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    for (const text of floatingTexts) {
      ctx.globalAlpha = clamp(text.life / text.maxLife, 0, 1);
      ctx.fillStyle = text.color;
      ctx.shadowColor = text.color;
      ctx.shadowBlur = 9;
      ctx.font = `700 ${text.size}px "DM Mono", monospace`;
      ctx.textAlign = "center";
      ctx.fillText(text.text, text.x, text.y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  function drawTutorial() {
    if (state !== "playing") return;
    const text = tutorialTimer > 0 ? tutorialToast :
      activeLevel === 1 && defeated === 0 ? "ATTACK NEARBY FOES · DASH THROUGH FOR A PERFECT STRIKE" :
      activeLevel === 1 && defeated > 0 && defeated < level.total ? "HOLD ATTACK TO REPEAT · DASH THROUGH FOR BONUS DAMAGE" :
      activeLevel === 2 ? "SHARDS HURT ON CONTACT · JUMP OR SHIFT THROUGH" : "";
    if (!text) return;
    ctx.save();
    ctx.globalAlpha = tutorialTimer > 0 ? .95 : .7;
    ctx.fillStyle = "rgba(7,10,24,.76)";
    roundRect(W / 2 - 220, 28, 440, 29, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(108,158,216,.25)";
    ctx.stroke();
    ctx.fillStyle = tutorialTimer > 0 ? "#e6f4ff" : "#9da8c8";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(text, W / 2, 46);
    ctx.restore();
  }

  function drawIdleWarrior() {
    if (state !== "menu" && state !== "help") return;
    const idleX = 695 + Math.sin(time * .65) * 12;
    const idlePlayer = player;
    if (!idlePlayer) {
      const temp = makePlayer();
      temp.x = idleX;
      temp.facing = -1;
      temp.animation = time;
      player = temp;
      drawPlayer();
      player = idlePlayer;
    } else {
      const oldX = player.x;
      player.x = idleX;
      player.facing = -1;
      drawPlayer();
      player.x = oldX;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) ctx.translate(random(-shake * 22, shake * 22), random(-shake * 15, shake * 15));
    drawBackground();
    blockers.forEach(drawBlocker);
    enemies.forEach(drawEnemy);
    drawPlayer();
    drawParticles();
    drawTutorial();
    drawIdleWarrior();
    ctx.restore();
  }

  function frame(timestamp) {
    const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, .033) : 0;
    lastTime = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function jump() {
    if (state === "playing" && player.onGround && player.dashTime <= 0) {
      player.vy = -605;
      player.onGround = false;
      sound(240, .08, "sine", .02, 130);
      emit(player.x, FLOOR - 3, "#8c9fff", 6, 85, 2.2);
    }
  }

  function updatePointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    pointerWorld = {
      x: (event.clientX - rect.left) / rect.width * W,
      y: (event.clientY - rect.top) / rect.height * H
    };
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "shift"].includes(key)) event.preventDefault();
    if (keys.has(key)) return;
    keys.add(key);
    if (key === "p" || key === "escape") {
      if (state === "playing" || state === "paused") pauseGame();
    } else if (key === "m") {
      muted = !muted;
      setSoundLabel();
      if (!muted) sound(500, .08, "sine", .025, 150);
    } else if (["w", "arrowup", " "].includes(key)) jump();
    else if (["shift", "k"].includes(key)) beginDash();
    else if (["j", "z"].includes(key)) beginAttack();
  });
  document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => {
    keys.clear();
    mouseAttackHeld = false;
  });

  canvas.addEventListener("pointermove", updatePointerPosition);
  canvas.addEventListener("pointerdown", (event) => {
    updatePointerPosition(event);
    if (event.button === 2) beginDash(true);
    else if (event.button === 0) {
      mouseAttackHeld = true;
      beginAttack(true);
    }
    canvas.focus({ preventScroll: true });
  });
  window.addEventListener("pointerup", () => { mouseAttackHeld = false; });
  window.addEventListener("pointercancel", () => { mouseAttackHeld = false; });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  $("start-button").addEventListener("click", () => startGame(activeLevel));
  $("guide-start-button").addEventListener("click", () => startGame(activeLevel));
  $("how-button").addEventListener("click", () => { state = "help"; showPanel("help-screen"); });
  $("back-button").addEventListener("click", returnToMenu);
  $("help-close").addEventListener("click", returnToMenu);
  $("level-one-button").addEventListener("click", () => {
    activeLevel = 1;
    $("level-one-button").classList.add("selected");
    $("level-two-button").classList.remove("selected");
  });
  $("level-two-button").addEventListener("click", () => {
    if (unlockedLevel < 2) return;
    activeLevel = 2;
    $("level-two-button").classList.add("selected");
    $("level-one-button").classList.remove("selected");
  });
  $("pause-button").addEventListener("click", pauseGame);
  $("resume-button").addEventListener("click", pauseGame);
  $("restart-button").addEventListener("click", () => startGame(activeLevel));
  $("pause-restart-button").addEventListener("click", () => startGame(activeLevel));
  $("pause-menu-button").addEventListener("click", returnToMenu);
  $("continue-button").addEventListener("click", () => startGame(2));
  $("level-replay-button").addEventListener("click", () => startGame(1));
  $("play-again-button").addEventListener("click", () => startGame(1));
  $("retry-button").addEventListener("click", () => startGame(activeLevel));
  $("victory-menu-button").addEventListener("click", returnToMenu);
  $("defeat-menu-button").addEventListener("click", returnToMenu);
  document.querySelectorAll(".sound-toggle").forEach((button) => button.addEventListener("click", () => {
    muted = !muted;
    setSoundLabel();
    if (!muted) sound(500, .08, "sine", .025, 150);
  }));
  $("level-two-button").disabled = true;
  setSoundLabel();
  requestAnimationFrame(frame);
})();
