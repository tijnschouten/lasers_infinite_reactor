(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const SAVE_KEY = 'lasers-infinite-reactor-v1';

  const upgradeDefs = [
    {
      key: 'damage', name: 'BEAM OUTPUT', icon: '⌁', base: 25, growth: 1.55, max: Infinity,
      effect: () => `${Math.round(getDamage())} DPS · +65% PER LEVEL`
    },
    {
      key: 'turrets', name: 'AUTO TURRETS', icon: '✦', base: 75, growth: 1.72, max: 12,
      effect: () => `${save.upgrades.turrets} TURRETS · ${Math.round(getTurretDamage())} DMG EACH`
    },
    {
      key: 'cooling', name: 'CRYO LOOP', icon: '❄', base: 45, growth: 1.62, max: Infinity,
      effect: () => `${getHeatMax()} HEAT · ${Math.round(getCoolRate())}/S COOLING`
    },
    {
      key: 'shield', name: 'CORE ARMOR', icon: '⬡', base: 55, growth: 1.65, max: Infinity,
      effect: () => `${getCoreMax()} CORE INTEGRITY`
    },
    {
      key: 'crit', name: 'PHOTON SIGHT', icon: '◈', base: 90, growth: 1.85, max: 15,
      effect: () => `${Math.round(getCritChance() * 100)}% CRITICAL CHANCE · ×3 DAMAGE`
    }
  ];

  const sectorNames = [
    'IGNITION', 'NEON VOID', 'HELIX', 'ION STORM', 'GLASS HORIZON',
    'PHOTON GRAVEYARD', 'CHROMA WELL', 'ZERO HOUR', 'EVENT HORIZON', 'HYPERDRIVE'
  ];

  const modifiers = [
    { id: 'clear', name: 'CLEAR SKIES', desc: 'NO ANOMALIES', speed: 1, hp: 1, reward: 1, count: 0 },
    { id: 'surge', name: 'SOLAR SURGE', desc: 'FASTER TARGETS · +25% ENERGY', speed: 1.35, hp: 1, reward: 1.25, count: 0 },
    { id: 'dense', name: 'DENSE FIELD', desc: '+2 TARGETS · -10% HEALTH', speed: 1, hp: .9, reward: 1, count: 2 },
    { id: 'armored', name: 'ARMORED FIELD', desc: '+35% HEALTH · +30% ENERGY', speed: 1, hp: 1.35, reward: 1.3, count: 0 },
    { id: 'fragile', name: 'FRAGILE FIELD', desc: '-20% HEALTH · -15% ENERGY', speed: 1, hp: .8, reward: .85, count: 0 }
  ];

  const enemyTypes = {
    ion: { hp: 1, speed: 1, radius: 15, damage: 12, reward: 1, color: '#45f3ff', sides: 6 },
    sprinter: { hp: .65, speed: 1.8, radius: 11, damage: 9, reward: 1.25, color: '#ff4ea8', sides: 3 },
    bulwark: { hp: 2.1, speed: .65, radius: 23, damage: 20, reward: 1.6, color: '#ffbf69', sides: 8 },
    splitter: { hp: 1.1, speed: 1, radius: 17, damage: 14, reward: 1.35, color: '#b78cff', sides: 4 }
  };

  function defaultSave() {
    return {
      energy: 30,
      sector: 1,
      bestSector: 1,
      totalKills: 0,
      lifetimeEnergy: 0,
      photons: 0,
      upgrades: { damage: 0, turrets: 0, cooling: 0, shield: 0, crit: 0 },
      sound: true,
      seed: Math.random().toString(36).slice(2, 10),
      lastSaved: Date.now()
    };
  }

  function loadGame() {
    const base = defaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const loaded = JSON.parse(raw);
      const result = { ...base, ...loaded };
      result.upgrades = { ...base.upgrades, ...(loaded.upgrades || {}) };
      for (const key of ['energy', 'sector', 'bestSector', 'totalKills', 'lifetimeEnergy', 'photons', 'lastSaved']) {
        if (!Number.isFinite(result[key])) result[key] = base[key];
      }
      result.sector = Math.max(1, Math.floor(result.sector));
      result.bestSector = Math.max(result.sector, Math.floor(result.bestSector));
      result.energy = Math.max(0, result.energy);
      result.photons = Math.max(0, Math.floor(result.photons));
      result.sound = loaded.sound !== false;
      result.seed = typeof result.seed === 'string' ? result.seed : base.seed;
      for (const def of upgradeDefs) {
        const value = Number(result.upgrades[def.key]);
        result.upgrades[def.key] = Number.isFinite(value) ? Math.max(0, Math.min(def.max, Math.floor(value))) : 0;
      }
      return result;
    } catch (error) {
      return base;
    }
  }

  let save = loadGame();
  let audioCtx = null;
  let announcementTimer = null;
  let toastTimer = null;
  let lastFrame = performance.now();
  let lastSave = performance.now();
  let uiClock = 0;

  const game = {
    width: 0, height: 0, cx: 0, cy: 0,
    nodes: [], particles: [], beams: [], floaters: [], stars: [],
    sectorName: '', sectorMod: modifiers[0],
    coreMax: 100, coreHP: 100,
    heat: 0, overheated: false,
    firing: false, usingKeyboard: false,
    pointer: { x: 0, y: 0, active: false },
    combo: 1, comboTimer: 0,
    beamClock: 0, turretClock: 0, sectorHits: 0,
    transition: 0, shake: 0,
    paused: false, gameOver: false
  };

  const awaySeconds = Math.max(0, (Date.now() - save.lastSaved) / 1000);
  let offlineEnergy = 0;
  if (awaySeconds > 60 && save.upgrades.turrets > 0) {
    offlineEnergy = Math.floor(Math.min(awaySeconds, 7200) * save.upgrades.turrets * .12);
    save.energy += offlineEnergy;
  }

  game.coreMax = getCoreMax();
  game.coreHP = game.coreMax;

  function getDamage() {
    return 24 * (1 + save.upgrades.damage * .65) * (1 + save.photons * .15);
  }

  function getTurretDamage() {
    return 11 * (1 + save.upgrades.turrets * .45) * (1 + save.photons * .15);
  }

  function getHeatMax() { return 100 + save.upgrades.cooling * 30; }
  function getCoolRate() { return 32 + save.upgrades.cooling * 7; }
  function getCoreMax() { return 100 + save.upgrades.shield * 45; }
  function getCritChance() { return Math.min(.65, .05 + save.upgrades.crit * .04); }
  function getTurretInterval() { return Math.max(1.15, 2.6 - save.upgrades.turrets * .07); }
  function getCost(def) { return Math.floor(def.base * Math.pow(def.growth, save.upgrades[def.key])); }
  function prestigeGain() { return Math.max(1, Math.floor((save.sector - 4) / 2)); }
  function formatNumber(value) { return Math.floor(value).toLocaleString('en-US'); }
  function padSector(value) { return String(value).padStart(2, '0'); }

  function hashString(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    return function () {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, 1 | t);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function buildUpgradeButtons() {
    const list = $('upgradeList');
    list.innerHTML = '';
    for (const def of upgradeDefs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'upgrade-button';
      button.dataset.key = def.key;
      button.innerHTML = `
        <span class="upgrade-icon" aria-hidden="true">${def.icon}</span>
        <span class="upgrade-copy"><strong>${def.name}</strong><small data-effect></small></span>
        <span class="upgrade-buy"><span data-level></span><span data-cost></span></span>`;
      button.addEventListener('click', () => buyUpgrade(def.key));
      list.appendChild(button);
    }
  }

  function buyUpgrade(key) {
    const def = upgradeDefs.find((item) => item.key === key);
    if (!def) return;
    const level = save.upgrades[key];
    if (level >= def.max) return;
    const cost = getCost(def);
    if (save.energy < cost) return;
    save.energy -= cost;
    save.upgrades[key]++;
    if (key === 'shield') {
      game.coreMax = getCoreMax();
      game.coreHP = Math.min(game.coreMax, game.coreHP + 45);
    }
    if (key === 'cooling') game.heat = Math.min(game.heat, getHeatMax());
    announce(`${def.name} // LEVEL ${save.upgrades[key]}`, '#d9ff6a');
    tone(420, .09, 'square', .025, 840);
    saveGame();
    updateUI();
  }

  function generateSector(sector, initial = false) {
    const rng = mulberry32(hashString(`${save.seed}:${sector}`));
    const mod = modifiers[Math.floor(rng() * modifiers.length)];
    const count = Math.min(11, 3 + Math.floor((sector - 1) * .65) + mod.count);
    game.sectorName = sectorNames[(sector - 1) % sectorNames.length];
    game.sectorMod = mod;
    game.nodes = [];
    game.beams = [];
    game.floaters = [];
    game.transition = 0;
    game.heat = 0;
    game.overheated = false;
    game.firing = false;
    game.combo = 1;
    game.comboTimer = 0;
    game.turretClock = 0;
    game.sectorHits = 0;
    game.stars = Array.from({ length: 75 }, () => ({ x: rng(), y: rng(), a: .08 + rng() * .25 }));

    for (let i = 0; i < count; i++) {
      let type = 'ion';
      if (sector >= 2 && rng() < .22) type = 'sprinter';
      else if (sector >= 3 && rng() < .22) type = 'bulwark';
      else if (sector >= 4 && rng() < .18) type = 'splitter';
      const typeDef = enemyTypes[type];
      const angle = (i / count) * TAU + (rng() - .5) * .65;
      const radius = Math.min(game.width, game.height) * (.43 + rng() * .07);
      const maxHp = 32 * Math.pow(1.25, sector - 1) * mod.hp * (.85 + rng() * .3) * typeDef.hp;
      game.nodes.push({
        id: `${sector}-${i}-${rng()}`,
        x: game.cx + Math.cos(angle) * radius,
        y: game.cy + Math.sin(angle) * radius,
        hp: maxHp, maxHp,
        r: typeDef.radius,
        speed: (18 + Math.min(sector, 20) * .45) * mod.speed * typeDef.speed,
        damage: typeDef.damage * (1 + sector * .025),
        reward: Math.round((5 + sector * 1.6) * typeDef.reward * mod.reward),
        color: typeDef.color,
        sides: typeDef.sides,
        type,
        rot: rng() * TAU,
        spin: (rng() - .5) * 2,
        dead: false,
        isMinion: false
      });
    }
    save.bestSector = Math.max(save.bestSector, sector);
    if (!initial) announce(`SECTOR ${padSector(sector)} // ${mod.name}`, '#45f3ff');
    updateUI();
  }

  function spawnSplit(node) {
    for (let i = 0; i < 2; i++) {
      const angle = Math.atan2(node.y - game.cy, node.x - game.cx) + (i === 0 ? -.22 : .22);
      const hp = node.maxHp * .22;
      game.nodes.push({
        id: `${node.id}-split-${i}-${Math.random()}`,
        x: node.x + Math.cos(angle) * 18,
        y: node.y + Math.sin(angle) * 18,
        hp, maxHp: hp,
        r: node.r * .72,
        speed: node.speed * 1.25,
        damage: node.damage * .5,
        reward: Math.max(1, Math.round(node.reward * .45)),
        color: node.color,
        sides: 3,
        type: 'ion',
        rot: angle,
        spin: 2,
        dead: false,
        isMinion: true
      });
    }
  }

  function killNode(node) {
    if (node.dead) return;
    node.dead = true;
    game.combo = game.comboTimer > 0 ? Math.min(9, game.combo + 1) : 1;
    game.comboTimer = 4;
    const reward = Math.round(node.reward * game.combo);
    save.energy += reward;
    save.lifetimeEnergy += reward;
    save.totalKills++;
    spawnExplosion(node.x, node.y, node.color, node.type === 'bulwark' ? 28 : 17);
    addFloater(node.x, node.y - node.r - 8, `+${reward} J`, '#d9ff6a');
    game.shake = Math.min(8, game.shake + 2);
    tone(480 + game.combo * 45, .07, 'square', .018, 760 + game.combo * 55);
    if (node.type === 'splitter' && !node.isMinion) spawnSplit(node);
  }

  function damageNode(node, amount, critical = false) {
    if (node.dead) return;
    node.hp -= amount;
    if (critical) addFloater(node.x, node.y - node.r - 18, 'CRIT ×3', '#ff4ea8');
    if (node.hp <= 0) killNode(node);
  }

  function hitCore(node) {
    if (node.dead) return;
    node.dead = true;
    game.sectorHits++;
    game.coreHP -= node.damage;
    game.combo = 1;
    game.comboTimer = 0;
    game.shake = 12;
    spawnExplosion(node.x, node.y, '#ff4ea8', 24);
    addFloater(game.cx, game.cy - 45, `CORE -${Math.round(node.damage)}`, '#ff4ea8');
    tone(110, .22, 'sawtooth', .035, 45);
    if (game.coreHP <= 0) triggerGameOver();
  }

  function triggerGameOver(breach = false) {
    if (!breach) game.coreHP = 0;
    game.gameOver = true;
    game.firing = false;
    const overlay = $('coreOverlay');
    overlay.querySelector('h2').textContent = breach ? 'SECTOR BREACH' : 'REACTOR BREACH';
    overlay.querySelector('p').textContent = breach
      ? 'A target reached the core. Destroy every target with lasers to clear a sector.'
      : 'The core took too much damage. Your upgrades and energy are safe.';
    overlay.hidden = false;
    announce(breach ? 'SECTOR BREACH // REBOOT REQUIRED' : 'CORE INTEGRITY ZERO', '#ff4ea8');
    saveGame();
  }

  function clearSector() {
    const bonus = Math.round((20 + save.sector * 8) * game.sectorMod.reward);
    save.energy += bonus;
    save.lifetimeEnergy += bonus;
    game.transition = 1.8;
    game.coreHP = Math.min(game.coreMax, game.coreHP + 25);
    game.firing = false;
    announce(`SECTOR CLEARED // +${bonus} J // NEXT SECTOR INBOUND`, '#d9ff6a');
    tone(330, .16, 'sine', .03, 660);
    saveGame();
  }

  function getBeamEnd() {
    let target = null;
    if (game.usingKeyboard || !game.pointer.active) {
      let nearest = Infinity;
      for (const node of game.nodes) {
        if (node.dead) continue;
        const distance = Math.hypot(node.x - game.cx, node.y - game.cy);
        if (distance < nearest) { nearest = distance; target = node; }
      }
    }
    let x = target ? target.x : game.pointer.x;
    let y = target ? target.y : game.pointer.y;
    if (!target && !game.pointer.active) { x = game.cx; y = game.cy - 100; }
    return {
      x: Math.max(0, Math.min(game.width, x)),
      y: Math.max(0, Math.min(game.height, y))
    };
  }

  function distanceToBeam(node, end) {
    const vx = end.x - game.cx;
    const vy = end.y - game.cy;
    const lengthSq = vx * vx + vy * vy;
    if (lengthSq < 1) return Math.hypot(node.x - game.cx, node.y - game.cy);
    const t = Math.max(0, Math.min(1, ((node.x - game.cx) * vx + (node.y - game.cy) * vy) / lengthSq));
    const px = game.cx + vx * t;
    const py = game.cy + vy * t;
    return Math.hypot(node.x - px, node.y - py);
  }

  function turretPosition(index, count) {
    const angle = (index / Math.max(1, count)) * TAU + performance.now() * .00025;
    return { x: game.cx + Math.cos(angle) * 48, y: game.cy + Math.sin(angle) * 48, angle };
  }

  function update(dt) {
    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) game.combo = 1;
    }

    const wantsFire = game.firing && !game.overheated && !game.transition && !game.gameOver;
    if (wantsFire) {
      game.heat += 30 * dt;
      if (game.heat >= getHeatMax()) {
        game.heat = getHeatMax();
        game.overheated = true;
        game.firing = false;
        announce('OVERHEATED // RELEASE AND LET THE BEAM COOL', '#ff4ea8');
        tone(130, .25, 'sawtooth', .03, 45);
      } else {
        const end = getBeamEnd();
        game.beamClock += dt;
        if (game.beamClock >= .1) {
          game.beamClock -= .1;
          const tickDamage = getDamage() * .1;
          for (const node of game.nodes) {
            if (node.dead) continue;
            if (distanceToBeam(node, end) <= node.r + 7) {
              const critical = Math.random() < getCritChance();
              damageNode(node, tickDamage * (critical ? 3 : 1), critical);
            }
          }
        }
      }
    }
    if (!wantsFire || game.overheated) {
      game.heat = Math.max(0, game.heat - getCoolRate() * dt);
      if (game.overheated && game.heat <= getHeatMax() * .3) game.overheated = false;
    }

    if (!game.transition && game.nodes.some((node) => !node.dead) && save.upgrades.turrets > 0) {
      game.turretClock -= dt;
      if (game.turretClock <= 0) {
        const count = save.upgrades.turrets;
        for (let i = 0; i < count; i++) {
          const targets = game.nodes.filter((node) => !node.dead);
          if (!targets.length) break;
          const target = targets[Math.floor(Math.random() * targets.length)];
          const position = turretPosition(i, count);
          game.beams.push({ x1: position.x, y1: position.y, x2: target.x, y2: target.y, life: .16, maxLife: .16, color: '#ffbf69', width: 3 });
          damageNode(target, getTurretDamage());
        }
        game.turretClock = getTurretInterval();
      }
    }

    for (const node of game.nodes) {
      if (node.dead || game.gameOver) continue;
      const dx = game.cx - node.x;
      const dy = game.cy - node.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 38) {
        hitCore(node);
      } else {
        const tangent = .12;
        node.x += (dx / distance * node.speed - dy / distance * node.speed * tangent) * dt;
        node.y += (dy / distance * node.speed + dx / distance * node.speed * tangent) * dt;
        node.rot += node.spin * dt;
      }
    }
    game.nodes = game.nodes.filter((node) => !node.dead);

    for (const particle of game.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.exp(-2 * dt);
      particle.vy *= Math.exp(-2 * dt);
    }
    game.particles = game.particles.filter((particle) => particle.life > 0);
    if (game.particles.length > 700) game.particles.splice(0, game.particles.length - 700);

    for (const beam of game.beams) beam.life -= dt;
    game.beams = game.beams.filter((beam) => beam.life > 0);
    for (const floater of game.floaters) {
      floater.life -= dt;
      floater.y -= 22 * dt;
    }
    game.floaters = game.floaters.filter((floater) => floater.life > 0);
    game.shake = Math.max(0, game.shake - dt * 24);

    if (!game.nodes.length && !game.transition && !game.gameOver) {
      if (game.sectorHits > 0) triggerGameOver(true);
      else clearSector();
    }
    if (game.transition > 0) {
      game.transition -= dt;
      if (game.transition <= 0) {
        save.sector++;
        generateSector(save.sector);
        saveGame();
      }
    }
  }

  function spawnExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const speed = 35 + Math.random() * 170;
      game.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .35 + Math.random() * .55,
        maxLife: .9,
        size: 1 + Math.random() * 3,
        color
      });
    }
  }

  function addFloater(x, y, text, color) {
    game.floaters.push({ x, y, text, color, life: .8 });
    if (game.floaters.length > 40) game.floaters.shift();
  }

  function drawGrid() {
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(69, 243, 255, .045)';
    ctx.beginPath();
    for (let x = 0; x <= game.width; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, game.height); }
    for (let y = 0; y <= game.height; y += 48) { ctx.moveTo(0, y); ctx.lineTo(game.width, y); }
    ctx.stroke();
    for (const star of game.stars) {
      ctx.fillStyle = `rgba(160, 235, 255, ${star.a})`;
      ctx.fillRect(star.x * game.width, star.y * game.height, 1.5, 1.5);
    }
    ctx.save();
    ctx.setLineDash([4, 12]);
    ctx.strokeStyle = 'rgba(69, 243, 255, .12)';
    for (const radius of [92, 168, 252]) {
      ctx.beginPath();
      ctx.arc(game.cx, game.cy, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCore() {
    const time = performance.now() * .001;
    const pulse = 1 + Math.sin(time * 4) * .06;
    const integrity = Math.max(0, game.coreHP / game.coreMax);
    const color = integrity < .3 ? '#ff4ea8' : '#45f3ff';
    ctx.save();
    ctx.translate(game.cx, game.cy);
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 29 * pulse, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = .18;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 23 * pulse, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.rotate(time * .7);
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, TAU);
    ctx.stroke();
    ctx.rotate(-time * 1.4);
    ctx.setLineDash([5, 13]);
    ctx.beginPath();
    ctx.arc(0, 0, 49, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawTurrets() {
    const count = save.upgrades.turrets;
    for (let i = 0; i < count; i++) {
      const position = turretPosition(i, count);
      ctx.save();
      ctx.translate(position.x, position.y);
      ctx.rotate(position.angle + Math.PI / 2);
      ctx.fillStyle = '#ffbf69';
      ctx.shadowColor = '#ffbf69';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 6);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawNode(node) {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(node.rot);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = node.color;
    ctx.fillStyle = node.color;
    ctx.shadowColor = node.color;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2;
    ctx.globalAlpha = .16;
    ctx.beginPath();
    ctx.arc(0, 0, node.r + 7, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < node.sides; i++) {
      const angle = (i / node.sides) * TAU;
      const x = Math.cos(angle) * node.r;
      const y = Math.sin(angle) * node.r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3, node.r * .28), 0, TAU);
    ctx.fill();
    ctx.restore();

    const hpWidth = node.r * 2;
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(node.x - node.r, node.y - node.r - 12, hpWidth, 3);
    ctx.fillStyle = node.color;
    ctx.fillRect(node.x - node.r, node.y - node.r - 12, hpWidth * Math.max(0, node.hp / node.maxHp), 3);
  }

  function drawBeam(x1, y1, x2, y2, color, width, alpha = 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 20;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.shadowBlur = 8;
    ctx.lineWidth = Math.max(2, width * .38);
    ctx.strokeStyle = '#efffff';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of game.particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.restore();
  }

  function drawFloaters() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 12px "Courier New", monospace';
    for (const floater of game.floaters) {
      ctx.globalAlpha = Math.min(1, floater.life * 2);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.restore();
  }

  function drawReticle() {
    if (!game.pointer.active || game.gameOver) return;
    const end = getBeamEnd();
    ctx.save();
    ctx.strokeStyle = game.overheated ? '#ff4ea8' : '#45f3ff';
    ctx.globalAlpha = .75;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(end.x, end.y, 10, 0, TAU);
    ctx.moveTo(end.x - 16, end.y); ctx.lineTo(end.x - 5, end.y);
    ctx.moveTo(end.x + 5, end.y); ctx.lineTo(end.x + 16, end.y);
    ctx.moveTo(end.x, end.y - 16); ctx.lineTo(end.x, end.y - 5);
    ctx.moveTo(end.x, end.y + 5); ctx.lineTo(end.x, end.y + 16);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    if (!game.width || !game.height) return;
    ctx.clearRect(0, 0, game.width, game.height);
    ctx.fillStyle = '#050810';
    ctx.fillRect(0, 0, game.width, game.height);
    ctx.save();
    if (game.shake > 0) ctx.translate((Math.random() - .5) * game.shake, (Math.random() - .5) * game.shake);
    drawGrid();
    drawCore();
    drawTurrets();
    for (const node of game.nodes) if (!node.dead) drawNode(node);
    if (game.firing && !game.overheated && !game.transition && !game.gameOver) {
      const end = getBeamEnd();
      drawBeam(game.cx, game.cy, end.x, end.y, '#45f3ff', 13);
    }
    for (const beam of game.beams) {
      drawBeam(beam.x1, beam.y1, beam.x2, beam.y2, beam.color, beam.width, beam.life / beam.maxLife);
    }
    drawParticles();
    drawFloaters();
    drawReticle();
    ctx.restore();
  }

  function updateUI() {
    $('sectorValue').textContent = padSector(save.sector);
    $('energyValue').textContent = formatNumber(save.energy);
    $('bestValue').textContent = padSector(save.bestSector);
    $('photonValue').textContent = formatNumber(save.photons);
    $('sectorName').textContent = `${game.sectorName} // ${padSector(save.sector)}`;
    $('sectorModifier').textContent = `${game.sectorMod.name} // ${game.sectorMod.desc}`;
    $('comboValue').textContent = `×${game.combo} COMBO`;
    $('comboValue').classList.toggle('hot', game.combo >= 3);
    $('coreText').textContent = `${Math.ceil(Math.max(0, game.coreHP))} / ${game.coreMax}`;
    $('coreBar').style.width = `${Math.max(0, Math.min(100, game.coreHP / game.coreMax * 100))}%`;
    $('heatText').textContent = `${Math.floor(game.heat)} / ${getHeatMax()}`;
    $('heatBar').style.width = `${Math.min(100, game.heat / getHeatMax() * 100)}%`;
    $('heatBar').classList.toggle('overheated', game.overheated);
    $('enemyCount').textContent = `${game.nodes.filter((node) => !node.dead).length} TARGET${game.nodes.length === 1 ? '' : 'S'}`;
    $('pauseButton').textContent = game.paused ? 'RESUME [P]' : 'PAUSE [P]';
    $('soundButton').textContent = save.sound ? 'SOUND ON' : 'SOUND OFF';

    for (const def of upgradeDefs) {
      const button = document.querySelector(`.upgrade-button[data-key="${def.key}"]`);
      if (!button) continue;
      const level = save.upgrades[def.key];
      const maxed = level >= def.max;
      const cost = getCost(def);
      button.querySelector('[data-effect]').textContent = def.effect();
      button.querySelector('[data-level]').textContent = Number.isFinite(def.max) ? `LV ${level} / ${def.max}` : `LV ${level}`;
      button.querySelector('[data-cost]').textContent = maxed ? 'MAX' : `${formatNumber(cost)} J`;
      button.disabled = maxed || save.energy < cost;
    }

    const prestigeButton = $('prestigeButton');
    if (save.sector >= 5) {
      prestigeButton.disabled = false;
      prestigeButton.textContent = `OVERCLOCK · +${prestigeGain()} PHOTONS`;
    } else {
      prestigeButton.disabled = true;
      prestigeButton.textContent = 'REACH SECTOR 5';
    }
  }

  function saveGame() {
    try {
      save.lastSaved = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (error) {
      // The game remains playable when storage is unavailable.
    }
  }

  function announce(text, color = '#45f3ff') {
    const element = $('announcement');
    element.textContent = text;
    element.style.color = color;
    element.classList.add('show');
    clearTimeout(announcementTimer);
    announcementTimer = setTimeout(() => element.classList.remove('show'), 2200);
  }

  function toast(text) {
    const element = $('toast');
    element.textContent = text;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), 4500);
  }

  function ensureAudio() {
    if (!save.sound) return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(frequency, duration = .08, type = 'sine', volume = .025, endFrequency = frequency) {
    const audio = ensureAudio();
    if (!audio) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const oldWidth = game.width;
    const oldHeight = game.height;
    const oldCx = game.cx;
    const oldCy = game.cy;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    game.width = rect.width;
    game.height = rect.height;
    game.cx = game.width / 2;
    game.cy = game.height / 2;
    canvas.width = Math.round(game.width * dpr);
    canvas.height = Math.round(game.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (oldWidth && oldHeight) {
      const scaleX = game.width / oldWidth;
      const scaleY = game.height / oldHeight;
      for (const node of game.nodes) {
        node.x = game.cx + (node.x - oldCx) * scaleX;
        node.y = game.cy + (node.y - oldCy) * scaleY;
      }
    }
    if (!game.pointer.active) { game.pointer.x = game.cx; game.pointer.y = game.cy - 100; }
  }

  function togglePause() {
    if (game.gameOver) return;
    game.paused = !game.paused;
    game.firing = false;
    announce(game.paused ? 'REACTOR PAUSED' : 'REACTOR RESUMED', '#45f3ff');
    updateUI();
  }

  function reboot() {
    game.coreHP = game.coreMax;
    game.gameOver = false;
    game.paused = false;
    game.heat = 0;
    game.overheated = false;
    $('coreOverlay').hidden = true;
    generateSector(save.sector, true);
    announce(`SECTOR ${padSector(save.sector)} // REBOOTED`, '#45f3ff');
    saveGame();
  }

  function overclock() {
    if (save.sector < 5) return;
    const gain = prestigeGain();
    if (!window.confirm(`Overclock for ${gain} photon${gain === 1 ? '' : 's'}?\n\nThis resets your sector, energy, and upgrades. Photons and best sector are kept.`)) return;
    save.photons += gain;
    save.energy = 30;
    save.sector = 1;
    save.upgrades = { damage: 0, turrets: 0, cooling: 0, shield: 0, crit: 0 };
    save.seed = Math.random().toString(36).slice(2, 10);
    game.coreMax = getCoreMax();
    game.coreHP = game.coreMax;
    game.gameOver = false;
    game.paused = false;
    $('coreOverlay').hidden = true;
    generateSector(1, true);
    announce(`OVERCLOCKED // +${gain} PHOTON${gain === 1 ? '' : 'S'} // +15% DAMAGE EACH`, '#ff4ea8');
    toast(`Permanent damage is now +${save.photons * 15}%.`);
    saveGame();
    updateUI();
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    ensureAudio();
    const position = pointerPosition(event);
    game.pointer.x = position.x;
    game.pointer.y = position.y;
    game.pointer.active = true;
    game.usingKeyboard = false;
    canvas.setPointerCapture(event.pointerId);
    if (!game.paused && !game.gameOver && !game.transition) {
      game.firing = true;
      game.beamClock = 0;
      tone(160, .06, 'sawtooth', .014, 420);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const position = pointerPosition(event);
    game.pointer.x = position.x;
    game.pointer.y = position.y;
    game.pointer.active = true;
  });

  window.addEventListener('pointerup', () => {
    game.firing = false;
    game.beamClock = 0;
  });
  window.addEventListener('blur', () => { game.firing = false; });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && event.target.tagName !== 'BUTTON' && !event.repeat) {
      event.preventDefault();
      if (!game.paused && !game.gameOver && !game.transition) {
        ensureAudio();
        game.firing = true;
        game.usingKeyboard = true;
        game.beamClock = 0;
      }
    }
    if (event.key.toLowerCase() === 'p' && event.target.tagName !== 'BUTTON') togglePause();
    if (event.key.toLowerCase() === 'm' && event.target.tagName !== 'BUTTON') {
      save.sound = !save.sound;
      updateUI();
      saveGame();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') {
      game.firing = false;
      game.usingKeyboard = false;
      game.beamClock = 0;
    }
  });

  $('soundButton').addEventListener('click', () => {
    save.sound = !save.sound;
    if (save.sound) tone(440, .08, 'sine', .025, 660);
    updateUI();
    saveGame();
  });
  $('pauseButton').addEventListener('click', togglePause);
  $('rebootButton').addEventListener('click', reboot);
  $('prestigeButton').addEventListener('click', overclock);
  $('resetButton').addEventListener('click', () => {
    if (window.confirm('Erase all LASERS progress, including photons and upgrades?')) {
      try { localStorage.removeItem(SAVE_KEY); } catch (error) { /* ignore */ }
      window.location.reload();
    }
  });
  window.addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { game.firing = false; saveGame(); }
  });
  window.addEventListener('beforeunload', saveGame);

  function frame(now) {
    const dt = Math.min(.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!game.paused && !game.gameOver) update(dt);
    draw();
    uiClock += dt;
    if (uiClock >= .1) { updateUI(); uiClock = 0; }
    if (now - lastSave >= 5000) { saveGame(); lastSave = now; }
    requestAnimationFrame(frame);
  }

  buildUpgradeButtons();
  resizeCanvas();
  generateSector(save.sector, true);
  updateUI();
  if (offlineEnergy > 0) toast(`AUTO TURRETS HARVESTED ${formatNumber(offlineEnergy)} J WHILE YOU WERE AWAY.`);
  requestAnimationFrame(frame);
})();
