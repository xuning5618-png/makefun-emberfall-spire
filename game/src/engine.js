'use strict';
/* Emberfall Spire - game engine: run state, map generation, combat rules.
   Rendering lives in render.js; this file only mutates state and queues
   visual effects (floaters) for the renderer to play back. */
(function () {
  var EF = window.EF = window.EF || {};
  var D = EF.data;

  /* ---------- small utilities ---------- */
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var uidSeq = 1;
  function cardInst(id, up) { return { uid: uidSeq++, id: id, up: !!up }; }
  function cardDef(inst) {
    var base = D.cardById[inst.id];
    if (!inst.up) return base;
    var merged = {};
    Object.keys(base).forEach(function (k) { merged[k] = base[k]; });
    Object.keys(base.up || {}).forEach(function (k) { merged[k] = base.up[k]; });
    return merged;
  }
  function cardText(inst) {
    var def = cardDef(inst);
    return def.text.replace(/\{(\w+)\}/g, function (_, key) {
      return def[key] !== undefined ? def[key] : '?';
    });
  }

  /* ---------- global state ---------- */
  var G = {
    screen: 'title',        // title | map | combat | reward | rest | shop | chest | over
    run: null,              // persistent run data
    combat: null,           // active combat or null
    pending: null,          // reward / shop / chest payload
    fx: [],                 // queued floaters for the renderer
    log: [],                // recent combat log lines
    helpSeen: false
  };
  EF.G = G;

  function fx(target, text, cls) { G.fx.push({ target: target, text: text, cls: cls || '' }); }
  function log(line) {
    G.log.push(line);
    if (G.log.length > 40) G.log.shift();
  }
  function sfx(name) { if (EF.audio) EF.audio.play(name); }
  function hasRelic(id) { return G.run && G.run.relics.indexOf(id) >= 0; }

  /* ---------- map generation ---------- */
  var ROWS = 15; // rows 0..13 climb, row 14 is the boss
  function nodeType(row) {
    if (row === 0) return 'battle';
    if (row === 7) return Math.random() < 0.5 ? 'chest' : 'battle';
    var roll = Math.random();
    if (row >= 3 && roll < 0.13) return 'elite';
    if (roll < 0.24) return 'rest';
    if (roll < 0.34) return 'shop';
    if (roll < 0.39) return 'chest';
    return 'battle';
  }
  function genMap() {
    var rows = [];
    var id = 0;
    for (var r = 0; r < ROWS; r++) {
      var width;
      if (r === ROWS - 1) width = 1;            // boss
      else if (r === ROWS - 2) width = 2;       // guaranteed rest before boss
      else if (r === 0) width = 3;
      else width = randInt(2, 4);
      var row = [];
      for (var c = 0; c < width; c++) {
        var type = r === ROWS - 1 ? 'boss' : (r === ROWS - 2 ? 'rest' : nodeType(r));
        if (r === 7 && c === 0) type = 'chest'; // one guaranteed treasure mid-climb
        row.push({ id: id++, row: r, col: c, width: width, type: type, next: [], visited: false });
      }
      rows.push(row);
    }
    // Wire edges: each node links to the nearest node(s) above; then make
    // sure every node above has at least one incoming edge.
    for (var r2 = 0; r2 < ROWS - 1; r2++) {
      var cur = rows[r2], nxt = rows[r2 + 1];
      cur.forEach(function (node) {
        var pos = nxt.length === 1 ? 0 : Math.round(node.col * (nxt.length - 1) / Math.max(1, cur.length - 1));
        node.next.push(nxt[clamp(pos, 0, nxt.length - 1)].id);
        if (nxt.length > 1 && Math.random() < 0.45) {
          var alt = clamp(pos + (Math.random() < 0.5 ? -1 : 1), 0, nxt.length - 1);
          if (node.next.indexOf(nxt[alt].id) < 0) node.next.push(nxt[alt].id);
        }
      });
      nxt.forEach(function (node) {
        var hasIn = cur.some(function (n) { return n.next.indexOf(node.id) >= 0; });
        if (!hasIn) {
          var nearest = cur.reduce(function (best, n) {
            return Math.abs(n.col - node.col) < Math.abs(best.col - node.col) ? n : best;
          }, cur[0]);
          nearest.next.push(node.id);
        }
      });
    }
    var flat = [];
    rows.forEach(function (row) { row.forEach(function (n) { flat.push(n); }); });
    return { rows: rows, byId: flat };
  }

  /* ---------- run lifecycle ---------- */
  function newRun() {
    G.run = {
      hp: 72, maxHp: 72, gold: 99,
      deck: D.starterDeck.map(function (id) { return cardInst(id, false); }),
      relics: [], map: genMap(), currentNode: null, row: -1,
      featherUsed: false, removesBought: 0,
      stats: { kills: 0, cardsPlayed: 0, turns: 0, goldEarned: 0 }
    };
    G.combat = null;
    G.pending = null;
    G.log = [];
    G.screen = 'map';
  }

  function availableNodes() {
    var run = G.run;
    if (!run) return [];
    if (run.currentNode === null) return run.map.rows[0].slice();
    var cur = run.map.byId[run.currentNode];
    return cur.next.map(function (id) { return run.map.byId[id]; });
  }

  function heal(amount) {
    var run = G.run;
    var before = run.hp;
    run.hp = clamp(run.hp + amount, 0, run.maxHp);
    return run.hp - before;
  }

  function gainGold(amount) {
    if (hasRelic('coin_purse')) amount = Math.round(amount * 1.3);
    G.run.gold += amount;
    G.run.stats.goldEarned += amount;
    return amount;
  }

  function grantRelic(id) {
    var run = G.run;
    if (run.relics.indexOf(id) >= 0) { gainGold(40); return; }
    run.relics.push(id);
    if (id === 'iron_heart') { run.maxHp += 12; heal(12); }
  }
  function randomRelicChoices(n) {
    var pool = D.relics.filter(function (r) { return !hasRelic(r.id); });
    return shuffle(pool.slice()).slice(0, n).map(function (r) { return r.id; });
  }

  /* ---------- combat setup ---------- */
  function makeEnemy(def, row) {
    var hp = randInt(def.hp[0], def.hp[1]);
    hp = Math.round(hp * (1 + row * 0.035));
    return {
      defId: def.id, name: def.name, tier: def.tier, glyph: def.glyph,
      hp: hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, burn: 0,
      intent: null, lastMove: -1, sameMove: 0, dead: false, enraged: false
    };
  }
  function chooseIntent(enemy, row) {
    var def = D.enemies.filter(function (e) { return e.id === enemy.defId; })[0];
    var idx = randInt(0, def.moves.length - 1);
    if (idx === enemy.lastMove && enemy.sameMove >= 2 && def.moves.length > 1) {
      idx = (idx + 1) % def.moves.length;
    }
    enemy.sameMove = idx === enemy.lastMove ? enemy.sameMove + 1 : 1;
    enemy.lastMove = idx;
    var move = def.moves[idx];
    var intent = { kind: move.kind, hits: move.hits || 1 };
    if (move.dmg) intent.dmg = move.dmg + Math.floor(row / 5) + enemy.str;
    if (move.block) intent.block = move.block;
    if (move.str) intent.str = move.str;
    if (move.weakP) intent.weakP = move.weakP;
    if (move.vulnP) intent.vulnP = move.vulnP;
    enemy.intent = intent;
    return intent;
  }

  function startCombat(node) {
    var run = G.run;
    var row = node.row;
    var foes = [];
    if (node.type === 'boss') {
      foes = [makeEnemy(D.enemies.filter(function (e) { return e.tier === 'boss'; })[0], row)];
    } else if (node.type === 'elite') {
      foes = [makeEnemy(pick(D.enemies.filter(function (e) { return e.tier === 'elite'; })), row)];
    } else {
      var normals = D.enemies.filter(function (e) { return e.tier === 'normal'; });
      var count = row < 2 ? 1 : (Math.random() < 0.55 ? 2 : 1);
      if (row >= 9 && Math.random() < 0.25) count = 3;
      for (var i = 0; i < count; i++) foes.push(makeEnemy(pick(normals), row));
    }
    G.combat = {
      nodeType: node.type, row: row, enemies: foes,
      drawPile: shuffle(run.deck.map(function (c) { return cardInst(c.id, c.up); })),
      hand: [], discard: [], exhausted: [],
      energy: 3, maxEnergy: 3, turn: 0,
      playerBlock: hasRelic('ash_cloak') ? 5 : 0,
      playerStr: hasRelic('whetstone') ? 1 : 0,
      playerWeak: 0, playerVuln: 0,
      powers: {}, over: false, won: false
    };
    foes.forEach(function (e) { chooseIntent(e, row); });
    G.screen = 'combat';
    log('You face ' + foes.map(function (e) { return e.name; }).join(', ') + '.');
    beginPlayerTurn(true);
  }

  function drawCards(n) {
    var c = G.combat;
    for (var i = 0; i < n; i++) {
      if (c.hand.length >= 10) return;
      if (c.drawPile.length === 0) {
        if (c.discard.length === 0) return;
        c.drawPile = shuffle(c.discard);
        c.discard = [];
        log('Shuffled discard into draw pile.');
      }
      c.hand.push(c.drawPile.pop());
    }
    sfx('draw');
  }

  function beginPlayerTurn(first) {
    var c = G.combat;
    c.turn++;
    G.run.stats.turns++;
    if (!first) c.playerBlock = 0;
    c.energy = c.maxEnergy + (first && hasRelic('ember_charm') ? 1 : 0);
    // Powers tick at the start of the player's turn.
    if (c.powers.stoneForm) {
      c.playerBlock += c.powers.stoneForm;
      fx('player', '+' + c.powers.stoneForm + ' Block', 'block');
    }
    if (c.powers.phoenix) {
      var healed = heal(c.powers.phoenix);
      if (healed > 0) fx('player', '+' + healed + ' HP', 'heal');
    }
    if (c.powers.emberHeart) {
      c.enemies.forEach(function (e, i) {
        if (!e.dead) { e.burn += c.powers.emberHeart; fx('enemy' + i, 'Burn +' + c.powers.emberHeart, 'burn'); }
      });
    }
    var draw = 5 + (first && hasRelic('scholar_lens') ? 1 : 0);
    drawCards(draw);
    sfx('turn');
  }

  /* ---------- damage helpers ---------- */
  function damageEnemy(enemy, idx, raw, pierce) {
    if (enemy.dead) return 0;
    var amount = raw;
    if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
    var dealt = amount;
    if (!pierce && enemy.block > 0) {
      var absorbed = Math.min(enemy.block, amount);
      enemy.block -= absorbed;
      dealt = amount - absorbed;
      if (absorbed > 0) fx('enemy' + idx, 'Blocked ' + absorbed, 'block');
    }
    enemy.hp -= dealt;
    if (dealt > 0) fx('enemy' + idx, '-' + dealt, 'dmg');
    if (enemy.hp <= 0 && !enemy.dead) {
      enemy.hp = 0;
      enemy.dead = true;
      G.run.stats.kills++;
      fx('enemy' + idx, 'Slain!', 'kill');
      log(enemy.name + ' is slain.');
      sfx('death');
    } else if (enemy.tier === 'boss' && !enemy.enraged && enemy.hp <= enemy.maxHp / 2) {
      enemy.enraged = true;
      enemy.str += 3;
      fx('enemy' + idx, 'ENRAGED +3 Str', 'kill');
      log('THE FURNACE HEART enrages!');
    }
    return dealt;
  }

  function damagePlayer(raw) {
    var c = G.combat;
    var amount = raw;
    if (c.playerVuln > 0) amount = Math.floor(amount * 1.5);
    var dealt = amount;
    if (c.playerBlock > 0) {
      var absorbed = Math.min(c.playerBlock, amount);
      c.playerBlock -= absorbed;
      dealt = amount - absorbed;
      if (absorbed > 0) fx('player', 'Blocked ' + absorbed, 'block');
    }
    if (dealt > 0) {
      G.run.hp -= dealt;
      fx('player', '-' + dealt, 'dmg');
      sfx('hurt');
    }
    if (G.run.hp <= 0) {
      if (hasRelic('phoenix_feather') && !G.run.featherUsed) {
        G.run.featherUsed = true;
        G.run.hp = Math.max(1, Math.round(G.run.maxHp * 0.3));
        fx('player', 'Phoenix Feather!', 'heal');
        log('The Phoenix Feather burns bright - you rise again!');
        sfx('heal');
      } else {
        G.run.hp = 0;
        c.over = true;
        c.won = false;
      }
    }
    return dealt;
  }

  /* ---------- playing cards ---------- */
  function livingEnemies() {
    return G.combat.enemies.map(function (e, i) { return { e: e, i: i }; })
      .filter(function (x) { return !x.e.dead; });
  }

  function playCard(uid, targetIdx) {
    var c = G.combat;
    if (!c || c.over) return { ok: false, why: 'No combat.' };
    var handIdx = -1;
    c.hand.forEach(function (card, i) { if (card.uid === uid) handIdx = i; });
    if (handIdx < 0) return { ok: false, why: 'Card not in hand.' };
    var inst = c.hand[handIdx];
    var def = cardDef(inst);
    if (def.cost > c.energy) return { ok: false, why: 'Not enough Energy.' };
    var targets = [];
    if (def.target === 'enemy') {
      if (targetIdx === undefined || !c.enemies[targetIdx] || c.enemies[targetIdx].dead) {
        return { ok: false, why: 'Choose a target.' };
      }
      targets = [targetIdx];
    } else if (def.target === 'all') {
      targets = livingEnemies().map(function (x) { return x.i; });
    }

    c.energy -= def.cost;
    c.hand.splice(handIdx, 1);
    G.run.stats.cardsPlayed++;
    sfx(def.type === 'power' ? 'power' : 'play');
    log('Played ' + def.name + (inst.up ? '+' : '') + '.');

    if (def.block && def.type !== 'power') {
      c.playerBlock += def.block;
      fx('player', '+' + def.block + ' Block', 'block');
      sfx('block');
    }
    if (def.str && def.type !== 'power') {
      c.playerStr += def.str;
      fx('player', '+' + def.str + ' Strength', 'buff');
    }
    if (def.type === 'power') {
      if (def.power === 'might') {
        c.playerStr += def.str;
        fx('player', '+' + def.str + ' Strength', 'buff');
      } else if (def.power === 'emberHeart') {
        c.powers.emberHeart = (c.powers.emberHeart || 0) + def.burn;
        fx('player', 'Ember Heart', 'buff');
      } else if (def.power === 'stoneForm') {
        c.powers.stoneForm = (c.powers.stoneForm || 0) + def.block;
        fx('player', 'Stone Form', 'buff');
      } else if (def.power === 'phoenix') {
        c.powers.phoenix = (c.powers.phoenix || 0) + def.heal;
        fx('player', 'Phoenix Prayer', 'buff');
      }
    }
    targets.forEach(function (ti) {
      var enemy = c.enemies[ti];
      if (def.dmg || def.shieldBash) {
        var hits = def.hits || 1;
        for (var h = 0; h < hits; h++) {
          if (enemy.dead) break;
          var base = def.shieldBash ? c.playerBlock + (def.bonus || 0) : def.dmg + c.playerStr;
          if (def.execute && enemy.hp <= enemy.maxHp / 2) base += def.execute;
          if (c.playerWeak > 0) base = Math.floor(base * 0.75);
          damageEnemy(enemy, ti, Math.max(0, base), def.pierce);
          sfx(base >= 12 ? 'heavyHit' : 'hit');
        }
      }
      if (!enemy.dead) {
        if (def.burn && def.type !== 'power') {
          enemy.burn += def.burn;
          fx('enemy' + ti, 'Burn +' + def.burn, 'burn');
          sfx('burn');
        }
        if (def.vuln) { enemy.vuln += def.vuln; fx('enemy' + ti, 'Vulnerable', 'debuff'); }
        if (def.weak) { enemy.weak += def.weak; fx('enemy' + ti, 'Weak', 'debuff'); }
      }
    });
    if (def.heal && def.type !== 'power') {
      var healed = heal(def.heal);
      if (healed > 0) { fx('player', '+' + healed + ' HP', 'heal'); sfx('heal'); }
    }
    if (def.energy) { c.energy += def.energy; fx('player', '+' + def.energy + ' Energy', 'buff'); }
    if (def.draw) drawCards(def.draw);

    if (def.exhaust || def.type === 'power') c.exhausted.push(inst);
    else c.discard.push(inst);

    checkCombatEnd();
    return { ok: true };
  }

  function checkCombatEnd() {
    var c = G.combat;
    if (!c || c.over) return;
    if (c.enemies.every(function (e) { return e.dead; })) {
      c.over = true;
      c.won = true;
    }
  }

  /* ---------- enemy phase ---------- */
  function endTurn() {
    var c = G.combat;
    if (!c || c.over) return;
    // Discard hand; player debuffs tick down at end of the player's turn.
    c.discard = c.discard.concat(c.hand);
    c.hand = [];
    if (c.playerWeak > 0) c.playerWeak--;
    if (c.playerVuln > 0) c.playerVuln--;
    c.enemies.forEach(function (e) { if (e.vuln > 0) e.vuln--; });

    c.enemies.forEach(function (enemy, idx) {
      if (enemy.dead || c.over) return;
      // Burn ticks before the enemy acts, then fades by 1.
      if (enemy.burn > 0) {
        var burnDmg = enemy.burn;
        enemy.burn--;
        enemy.hp -= burnDmg;
        fx('enemy' + idx, 'Burn -' + burnDmg, 'burn');
        sfx('burn');
        if (enemy.hp <= 0) {
          enemy.hp = 0; enemy.dead = true; G.run.stats.kills++;
          fx('enemy' + idx, 'Burned out!', 'kill');
          log(enemy.name + ' burns away.');
          return;
        }
      }
      var intent = enemy.intent;
      if (intent.kind === 'attack' || intent.kind === 'mixed') {
        var hits = intent.hits || 1;
        for (var h = 0; h < hits; h++) {
          var dmg = intent.dmg;
          if (enemy.weak > 0) dmg = Math.floor(dmg * 0.75);
          damagePlayer(Math.max(0, dmg));
          if (c.over) break;
        }
        log(enemy.name + ' attacks.');
      }
      if (intent.block) {
        enemy.block += intent.block;
        fx('enemy' + idx, '+' + intent.block + ' Block', 'block');
      }
      if (intent.str) {
        enemy.str += intent.str;
        fx('enemy' + idx, '+' + intent.str + ' Strength', 'buff');
      }
      if (intent.weakP) { c.playerWeak += intent.weakP; fx('player', 'Weak', 'debuff'); }
      if (intent.vulnP) { c.playerVuln += intent.vulnP; fx('player', 'Vulnerable', 'debuff'); }
      if (enemy.weak > 0) enemy.weak--;
    });

    checkCombatEnd();
    if (c.over) return;
    c.enemies.forEach(function (e) { if (!e.dead) chooseIntent(e, c.row); });
    beginPlayerTurn(false);
  }

  /* ---------- rewards & node resolution ---------- */
  function rollRewardCards(n) {
    var out = [];
    var guard = 0;
    while (out.length < n && guard++ < 60) {
      var roll = Math.random();
      var rarity = roll < 0.58 ? 'common' : (roll < 0.9 ? 'uncommon' : 'rare');
      var pool = D.rewardPool.filter(function (id) { return D.cardById[id].rarity === rarity; });
      var id = pick(pool);
      if (out.indexOf(id) < 0) out.push(id);
    }
    return out;
  }

  function finishCombat() {
    var c = G.combat;
    var run = G.run;
    if (!c.won) {
      G.screen = 'over';
      sfx('defeat');
      return;
    }
    if (hasRelic('blood_vial')) heal(3);
    var goldBase = c.nodeType === 'boss' ? 120 : c.nodeType === 'elite' ? randInt(35, 55) : randInt(12, 24);
    var gold = gainGold(goldBase);
    sfx('coin');
    G.pending = {
      kind: 'reward', gold: gold,
      cards: rollRewardCards(3),
      relic: c.nodeType === 'elite' || c.nodeType === 'boss' ? (randomRelicChoices(1)[0] || null) : null,
      boss: c.nodeType === 'boss'
    };
    if (G.pending.relic) grantRelic(G.pending.relic);
    G.combat = null;
    G.screen = 'reward';
    sfx('victory');
  }

  function claimRewardCard(id) {
    if (id) G.run.deck.push(cardInst(id, false));
    var wasBoss = G.pending && G.pending.boss;
    G.pending = null;
    G.screen = wasBoss ? 'over' : 'map';
  }

  function enterNode(nodeId) {
    var run = G.run;
    var node = run.map.byId[nodeId];
    node.visited = true;
    run.currentNode = nodeId;
    run.row = node.row;
    sfx('step');
    if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
      startCombat(node);
    } else if (node.type === 'rest') {
      G.screen = 'rest';
    } else if (node.type === 'shop') {
      openShop();
    } else if (node.type === 'chest') {
      var gold = gainGold(randInt(30, 60));
      G.pending = { kind: 'chest', gold: gold, relics: randomRelicChoices(2) };
      G.screen = 'chest';
      sfx('coin');
    }
  }

  function restHeal() {
    var amount = Math.round(G.run.maxHp * 0.3);
    var healed = heal(amount);
    sfx('heal');
    G.screen = 'map';
    return healed;
  }
  function restUpgrade(uid) {
    var card = G.run.deck.filter(function (c) { return c.uid === uid; })[0];
    if (card && !card.up) card.up = true;
    sfx('power');
    G.screen = 'map';
  }

  function cardPrice(id) {
    var rarity = D.cardById[id].rarity;
    var base = rarity === 'rare' ? 150 : rarity === 'uncommon' ? 85 : 50;
    return Math.round(base * (0.9 + Math.random() * 0.2));
  }
  function openShop() {
    var cards = rollRewardCards(4).map(function (id) {
      return { id: id, price: cardPrice(id), sold: false };
    });
    var relics = randomRelicChoices(2).map(function (id) {
      return { id: id, price: randInt(130, 170), sold: false };
    });
    G.pending = { kind: 'shop', cards: cards, relics: relics, removePrice: 50 + G.run.removesBought * 25 };
    G.screen = 'shop';
  }
  function shopBuyCard(index) {
    var item = G.pending.cards[index];
    if (!item || item.sold || G.run.gold < item.price) return false;
    G.run.gold -= item.price;
    item.sold = true;
    G.run.deck.push(cardInst(item.id, false));
    sfx('coin');
    return true;
  }
  function shopBuyRelic(index) {
    var item = G.pending.relics[index];
    if (!item || item.sold || G.run.gold < item.price) return false;
    G.run.gold -= item.price;
    item.sold = true;
    grantRelic(item.id);
    sfx('coin');
    return true;
  }
  function shopRemove(uid) {
    if (G.run.gold < G.pending.removePrice) return false;
    var idx = -1;
    G.run.deck.forEach(function (c, i) { if (c.uid === uid) idx = i; });
    if (idx < 0) return false;
    G.run.gold -= G.pending.removePrice;
    G.run.removesBought++;
    G.pending.removePrice = 50 + G.run.removesBought * 25;
    G.run.deck.splice(idx, 1);
    sfx('click');
    return true;
  }
  function leaveShop() { G.pending = null; G.screen = 'map'; }
  function claimChestRelic(id) {
    if (id) grantRelic(id);
    G.pending = null;
    G.screen = 'map';
  }

  EF.engine = {
    newRun: newRun, availableNodes: availableNodes, enterNode: enterNode,
    playCard: playCard, endTurn: endTurn, finishCombat: finishCombat,
    claimRewardCard: claimRewardCard, restHeal: restHeal, restUpgrade: restUpgrade,
    shopBuyCard: shopBuyCard, shopBuyRelic: shopBuyRelic, shopRemove: shopRemove,
    leaveShop: leaveShop, claimChestRelic: claimChestRelic,
    cardDef: cardDef, cardText: cardText, hasRelic: hasRelic
  };
})();
