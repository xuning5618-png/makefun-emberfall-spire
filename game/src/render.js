'use strict';
/* Emberfall Spire - DOM renderer and pointer interaction.
   Reads EF.G state, draws the current screen, and forwards player
   actions to EF.engine, then re-renders and plays queued floaters. */
(function () {
  var EF = window.EF = window.EF || {};
  var G = EF.G;
  var E = EF.engine;
  var D = EF.data;

  var ui = { selectedUid: null, busy: false, overlay: null };
  EF.ui = ui;

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- enemy artwork: hand-drawn inline SVG per glyph ---------- */
  var GLYPH_STYLE = {
    imp:     { body: '#c9502a', dark: '#7a2a12', horns: true,  eyes: 2, mouth: 'grin' },
    hound:   { body: '#8a5a3a', dark: '#4a2c16', horns: false, eyes: 2, mouth: 'fangs', ears: true },
    acolyte: { body: '#5a4a7a', dark: '#2e2444', horns: false, eyes: 2, mouth: 'flat', hood: true },
    brute:   { body: '#7a6a52', dark: '#40341f', horns: true,  eyes: 2, mouth: 'fangs', bulky: true },
    knight:  { body: '#9a4a2a', dark: '#4a2010', horns: true,  eyes: 2, mouth: 'flat', helm: true },
    witch:   { body: '#6a3a7a', dark: '#341a44', horns: false, eyes: 2, mouth: 'grin', hat: true },
    golem:   { body: '#4a4a58', dark: '#22222c', horns: false, eyes: 1, mouth: 'flat', bulky: true },
    heart:   { body: '#d84e14', dark: '#7a1e05', horns: true,  eyes: 1, mouth: 'grin', heart: true }
  };
  function enemyArt(glyph, size) {
    var s = GLYPH_STYLE[glyph] || GLYPH_STYLE.imp;
    var w = size || 150, h = Math.round(w * 1.05);
    var parts = [];
    parts.push('<svg width="' + w + '" height="' + h + '" viewBox="0 0 150 158" xmlns="http://www.w3.org/2000/svg">');
    parts.push('<defs><radialGradient id="g-' + glyph + '" cx="42%" cy="32%">' +
      '<stop offset="0%" stop-color="' + s.body + '"/><stop offset="100%" stop-color="' + s.dark + '"/>' +
      '</radialGradient></defs>');
    // ground shadow
    parts.push('<ellipse cx="75" cy="146" rx="46" ry="9" fill="rgba(0,0,0,.45)"/>');
    if (s.heart) {
      parts.push('<path d="M75 138 C30 104 22 70 38 48 C52 29 75 38 75 56 C75 38 98 29 112 48 C128 70 120 104 75 138 Z" fill="url(#g-' + glyph + ')" stroke="#ffb36b" stroke-width="2"/>');
      parts.push('<path d="M48 44 Q40 22 26 16 M102 44 Q110 22 124 16" stroke="#ffb36b" stroke-width="5" fill="none" stroke-linecap="round"/>');
    } else {
      var bw = s.bulky ? 52 : 42;
      parts.push('<path d="M' + (75 - bw) + ' 142 Q' + (75 - bw - 6) + ' 62 75 34 Q' + (75 + bw + 6) + ' 62 ' + (75 + bw) + ' 142 Q75 154 ' + (75 - bw) + ' 142 Z" fill="url(#g-' + glyph + ')" stroke="rgba(255,190,130,.5)" stroke-width="2"/>');
      // belly glow cracks
      parts.push('<path d="M56 132 L68 118 L62 108 M94 134 L84 120 L92 110" stroke="#ff9a3c" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/>');
    }
    if (s.horns && !s.heart) {
      parts.push('<path d="M48 44 Q36 18 20 14 M102 44 Q114 18 130 14" stroke="#e8d8b8" stroke-width="7" fill="none" stroke-linecap="round"/>');
    }
    if (s.ears) {
      parts.push('<path d="M44 46 L34 16 L60 34 M106 46 L116 16 L90 34" fill="' + s.dark + '"/>');
    }
    if (s.hood) {
      parts.push('<path d="M38 74 Q40 26 75 22 Q110 26 112 74 Q96 52 75 52 Q54 52 38 74 Z" fill="' + s.dark + '"/>');
    }
    if (s.helm) {
      parts.push('<path d="M40 58 Q42 24 75 22 Q108 24 110 58 L100 58 Q98 38 75 36 Q52 38 50 58 Z" fill="#c9c9d4"/>');
      parts.push('<rect x="71" y="8" width="8" height="22" rx="4" fill="#e85d2a"/>');
    }
    if (s.hat) {
      parts.push('<path d="M75 4 L102 52 L48 52 Z" fill="' + s.dark + '"/><ellipse cx="75" cy="54" rx="44" ry="8" fill="' + s.dark + '"/>');
    }
    // eyes
    if (s.eyes === 1) {
      parts.push('<circle cx="75" cy="76" r="13" fill="#ffe76b"/><circle cx="75" cy="76" r="6" fill="#1a0c04"/>');
    } else {
      parts.push('<circle cx="58" cy="74" r="7" fill="#ffe76b"/><circle cx="92" cy="74" r="7" fill="#ffe76b"/>' +
                 '<circle cx="58" cy="74" r="3" fill="#1a0c04"/><circle cx="92" cy="74" r="3" fill="#1a0c04"/>');
    }
    // mouth
    if (s.mouth === 'grin') {
      parts.push('<path d="M56 98 Q75 114 94 98" stroke="#1a0c04" stroke-width="4" fill="none" stroke-linecap="round"/>');
    } else if (s.mouth === 'fangs') {
      parts.push('<path d="M54 96 L96 96 L88 110 L78 98 L68 110 L60 98 Z" fill="#f3e2cf"/>');
    } else {
      parts.push('<path d="M60 102 L90 102" stroke="#1a0c04" stroke-width="4" stroke-linecap="round"/>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  function spireArt() {
    return '<svg width="190" height="210" viewBox="0 0 190 210" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="spire" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#6b3418"/><stop offset="100%" stop-color="#241008"/></linearGradient></defs>' +
      '<path d="M95 6 L128 200 L62 200 Z" fill="url(#spire)" stroke="#c97b3a" stroke-width="2"/>' +
      '<path d="M95 6 L112 200 L78 200 Z" fill="rgba(255,140,50,.14)"/>' +
      [38, 74, 110, 146, 176].map(function (y, i) {
        var spread = 8 + i * 5;
        return '<rect x="' + (95 - spread) + '" y="' + y + '" width="' + (spread * 2) + '" height="5" rx="2" fill="#ffb36b" opacity=".85"/>';
      }).join('') +
      '<circle cx="95" cy="26" r="9" fill="#ffe76b"/>' +
      '<path d="M30 200 Q95 182 160 200 L160 210 L30 210 Z" fill="#180b04"/></svg>';
  }

  /* ---------- cards ---------- */
  function cardIcon(def) {
    if (def.type === 'power') return '✦';
    if (def.burn && !def.dmg) return '♨';
    if (def.type === 'attack') return '⚔';
    if (def.block) return '⛨';
    if (def.heal) return '♥';
    return '◆';
  }
  function cardHtml(inst, opts) {
    opts = opts || {};
    var def = E.cardDef(inst);
    var cls = 'card ' + def.type + (def.rarity === 'rare' ? ' rare' : '') +
      (opts.cls ? ' ' + opts.cls : '');
    return '<div class="' + cls + '" data-uid="' + inst.uid + '">' +
      '<div class="cost">' + def.cost + '</div>' +
      '<div class="cname">' + esc(def.name) + (inst.up ? '+' : '') + '</div>' +
      '<div class="ctype">' + def.type + '</div>' +
      '<div class="cart">' + cardIcon(def) + '</div>' +
      '<div class="ctext">' + esc(E.cardText(inst)) + '</div>' +
      '<div class="rarity">' + def.rarity + '</div>' +
      (opts.key ? '<div class="key">' + opts.key + '</div>' : '') +
      '</div>';
  }

  /* ---------- HUD ---------- */
  function renderHud() {
    var hud = document.getElementById('hud');
    var run = G.run;
    var muteLabel = EF.audio && EF.audio.isMuted() ? 'Sound: Off' : 'Sound: On';
    if (!run) {
      hud.innerHTML = '<div class="brand">EMBERFALL SPIRE</div><div class="spacer"></div>' +
        '<button class="ghost" id="hud-help">How to Play</button>' +
        '<button class="ghost" id="hud-mute">' + muteLabel + '</button>';
    } else {
      var pct = Math.max(0, Math.round(run.hp / run.maxHp * 100));
      var relics = run.relics.map(function (id) {
        var r = D.relics.filter(function (x) { return x.id === id; })[0];
        return '<div class="relic-icon" title="' + esc(r.name + ' - ' + r.text) + '">' + r.icon + '</div>';
      }).join('');
      hud.innerHTML =
        '<div class="brand">EMBERFALL SPIRE</div>' +
        '<div class="hud-item">♥ <div class="hpbar"><div style="width:' + pct + '%"></div>' +
          '<span>' + run.hp + ' / ' + run.maxHp + '</span></div></div>' +
        '<div class="hud-item" title="Gold">◉ <b>' + run.gold + '</b></div>' +
        '<div class="hud-item" title="Floor">Floor <b>' + Math.max(1, run.row + 1) + ' / 15</b></div>' +
        '<div class="relic-icons">' + relics + '</div>' +
        '<div class="spacer"></div>' +
        '<button class="ghost" id="hud-deck">Deck (' + run.deck.length + ')</button>' +
        '<button class="ghost" id="hud-help">Help</button>' +
        '<button class="ghost" id="hud-mute">' + muteLabel + '</button>' +
        '<button class="ghost" id="hud-pause">Pause</button>';
    }
    bindHud();
  }
  function bindHud() {
    var help = document.getElementById('hud-help');
    if (help) help.onclick = function () { openOverlay('help'); };
    var mute = document.getElementById('hud-mute');
    if (mute) mute.onclick = function () { EF.audio.toggleMute(); renderHud(); };
    var deck = document.getElementById('hud-deck');
    if (deck) deck.onclick = function () { openOverlay('deck'); };
    var pause = document.getElementById('hud-pause');
    if (pause) pause.onclick = function () { openOverlay('pause'); };
  }

  /* ---------- overlays ---------- */
  function openOverlay(kind) {
    ui.overlay = kind;
    var ov = document.getElementById('overlay');
    var html = '';
    if (kind === 'help') {
      html = '<div class="panel"><h2>How to Play</h2>' +
        '<p>Climb the burning spire, floor by floor, and slay <b>THE FURNACE HEART</b> at the top.</p><ul>' +
        '<li>Pick a glowing node on the map: battle, elite, rest, shop, treasure, boss.</li>' +
        '<li>In combat you have <b>3 Energy</b> and draw <b>5 cards</b> each turn. Click a card to play it; ' +
        'cards that need a target ask you to click an enemy. Keys <b>1-9</b> play cards, <b>E</b> ends the turn.</li>' +
        '<li>Enemy <b>intent</b> badges show what they will do next. Block absorbs damage and fades each turn.</li>' +
        '<li><b>Burn</b> ticks at the start of the enemy turn. <b>Vulnerable</b> takes +50% damage. ' +
        '<b>Weak</b> deals -25% damage. <b>Strength</b> adds to every hit.</li>' +
        '<li>After each battle, add 1 of 3 cards to your deck. Rest to heal or upgrade a card. ' +
        'Spend gold in shops on cards, relics, or removing weak cards.</li>' +
        '<li>Elites and treasure grant <b>relics</b> with permanent effects. Death is final - build well.</li></ul>' +
        '<div class="row"><button id="ov-close" class="big">Climb!</button></div></div>';
    } else if (kind === 'pause') {
      html = '<div class="panel"><h2>Paused</h2><p>The embers wait for no one... except now.</p>' +
        '<div class="row"><button id="ov-close">Resume</button>' +
        '<button id="ov-restart">Restart Run</button>' +
        '<button id="ov-quit">Abandon Run</button></div></div>';
    } else if (kind === 'deck') {
      var cards = G.run.deck.slice()
        .sort(function (a, b) { return E.cardDef(a).name.localeCompare(E.cardDef(b).name); })
        .map(function (inst) { return cardHtml(inst); }).join('');
      html = '<div class="panel" style="width:min(1020px,97vw)"><h2>Your Deck (' + G.run.deck.length + ')</h2>' +
        '<div class="deck-grid">' + cards + '</div>' +
        '<div class="row"><button id="ov-close">Close</button></div></div>';
    }
    ov.innerHTML = html;
    ov.classList.add('open');
    var close = document.getElementById('ov-close');
    if (close) close.onclick = closeOverlay;
    var restart = document.getElementById('ov-restart');
    if (restart) restart.onclick = function () { closeOverlay(); E.newRun(); render(); };
    var quit = document.getElementById('ov-quit');
    if (quit) quit.onclick = function () {
      closeOverlay(); G.run = null; G.combat = null; G.screen = 'title'; render();
    };
    ov.onclick = function (ev) { if (ev.target === ov) closeOverlay(); };
  }
  function closeOverlay() {
    ui.overlay = null;
    var ov = document.getElementById('overlay');
    ov.classList.remove('open');
    ov.innerHTML = '';
  }
  EF.openOverlay = openOverlay;
  EF.closeOverlay = closeOverlay;

  /* ---------- floaters ---------- */
  function playFx() {
    var layer = document.getElementById('fx-layer');
    var queue = G.fx.splice(0, G.fx.length);
    queue.forEach(function (item, i) {
      var target = document.querySelector('[data-fx="' + item.target + '"]');
      var x = window.innerWidth / 2, y = window.innerHeight / 2;
      if (target) {
        var r = target.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + Math.min(70, r.height / 2);
      }
      var f = el('<div class="floater ' + item.cls + '">' + esc(item.text) + '</div>');
      f.style.left = x + 'px';
      f.style.top = y + 'px';
      f.style.animationDelay = (i * 0.09) + 's';
      layer.appendChild(f);
      setTimeout(function () { f.remove(); }, 1300 + i * 90);
    });
  }

  /* ---------- screens ---------- */
  function renderTitle(stage) {
    stage.innerHTML =
      '<div class="screen">' +
      '<h1 class="title">EMBERFALL<br>SPIRE</h1>' +
      '<div class="subtitle">A roguelike deckbuilder. Climb the burning tower.<br>Build your deck. Slay the Furnace Heart.</div>' +
      '<div class="title-spire">' + spireArt() + '</div>' +
      '<div style="margin-top:22px;display:flex;gap:14px">' +
      '<button class="big" id="btn-start">Begin the Climb</button>' +
      '<button class="big ghost" id="btn-help">How to Play</button></div>' +
      '<div class="hint">15 floors &middot; 29 cards &middot; 8 relics &middot; elites, shops, treasure &amp; one very angry heart<br>' +
      'Mouse or keys 1-9 to play cards, E to end turn, Esc to pause, M to mute<br>' +
      'Best runs: <span id="best-runs">no climbs yet</span></div></div>';
    document.getElementById('btn-start').onclick = function () {
      EF.audio.unlock(); EF.audio.play('power');
      E.newRun(); render();
    };
    document.getElementById('btn-help').onclick = function () { openOverlay('help'); };
    try {
      var best = JSON.parse(window.localStorage.getItem('emberfall-best') || 'null');
      if (best) {
        document.getElementById('best-runs').textContent =
          'best floor ' + best.floor + '/15, ' + best.wins + ' victory' + (best.wins === 1 ? '' : 'ies') +
          ' in ' + best.runs + ' climb' + (best.runs === 1 ? '' : 's');
      }
    } catch (e) { /* storage optional */ }
  }

  var NODE_ICON = { battle: '⚔', elite: '★', rest: '♥', shop: '◉', chest: '⬟', boss: '♛' };
  var NODE_NAME = { battle: 'Battle', elite: 'Elite', rest: 'Rest', shop: 'Shop', chest: 'Treasure', boss: 'BOSS' };
  function renderMap(stage) {
    var run = G.run;
    var available = {};
    E.availableNodes().forEach(function (n) { available[n.id] = true; });
    var rows = run.map.rows;
    function pos(node) {
      var x = node.width === 1 ? 50 : 14 + node.col * (72 / (node.width - 1));
      var y = 96 - node.row * (92 / 14);
      return { x: x, y: y };
    }
    var lines = '';
    rows.forEach(function (row) {
      row.forEach(function (node) {
        var a = pos(node);
        node.next.forEach(function (nid) {
          var b = pos(run.map.byId[nid]);
          var lit = node.visited && run.map.byId[nid].visited;
          lines += '<line x1="' + a.x + '%" y1="' + a.y + '%" x2="' + b.x + '%" y2="' + b.y + '%" ' +
            'stroke="' + (lit ? '#ffb36b' : '#5a3418') + '" stroke-width="' + (lit ? 3 : 2) + '" stroke-dasharray="5 5"/>';
        });
      });
    });
    var nodes = '';
    rows.forEach(function (row) {
      row.forEach(function (node) {
        var p = pos(node);
        var cls = 'map-node ' + node.type +
          (node.visited ? ' visited' : '') +
          (run.currentNode === node.id ? ' current' : '') +
          (available[node.id] ? ' available' : '');
        nodes += '<div class="' + cls + '" data-node="' + node.id + '" title="' + NODE_NAME[node.type] +
          ' - Floor ' + (node.row + 1) + '" style="left:' + p.x + '%;top:' + p.y + '%">' +
          NODE_ICON[node.type] + '</div>';
      });
    });
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title">Choose Your Path</h2>' +
      '<div class="screen-sub">' + (run.currentNode === null
        ? 'The spire looms. Pick a glowing node to begin the climb.'
        : 'Floor ' + (run.row + 1) + ' cleared. The heat rises - choose the next node.') + '</div>' +
      '<div id="map-wrap"><svg id="map-svg">' + lines + '</svg>' + nodes + '</div>' +
      '<div class="legend"><span>⚔ Battle</span><span>★ Elite (relic)</span><span>♥ Rest / upgrade</span>' +
      '<span>◉ Shop</span><span>⬟ Treasure</span><span>♛ Boss</span></div></div>';
    stage.querySelectorAll('.map-node.available').forEach(function (nodeEl) {
      nodeEl.onclick = function () {
        if (ui.busy) return;
        EF.audio.unlock();
        E.enterNode(parseInt(nodeEl.getAttribute('data-node'), 10));
        ui.selectedUid = null;
        render();
      };
    });
  }

  function intentText(intent) {
    if (!intent) return '';
    var parts = [];
    if (intent.dmg) parts.push('⚔ ' + intent.dmg + (intent.hits > 1 ? '×' + intent.hits : ''));
    if (intent.block) parts.push('⛨ ' + intent.block);
    if (intent.str) parts.push('↑ Str +' + intent.str);
    if (intent.weakP) parts.push('Weak ' + intent.weakP);
    if (intent.vulnP) parts.push('Vuln ' + intent.vulnP);
    return parts.join(' · ');
  }
  function badgesHtml(e) {
    var out = [];
    if (e.block > 0) out.push('<span class="badge block">⛨ ' + e.block + '</span>');
    if (e.burn > 0) out.push('<span class="badge burn">♨ Burn ' + e.burn + '</span>');
    if (e.vuln > 0) out.push('<span class="badge debuff">Vulnerable ' + e.vuln + '</span>');
    if (e.weak > 0) out.push('<span class="badge debuff">Weak ' + e.weak + '</span>');
    if (e.str > 0) out.push('<span class="badge buff">Strength +' + e.str + '</span>');
    return out.join('');
  }

  function afterAction() {
    render();
    var c = G.combat;
    if (c && c.over && !ui.busy) {
      ui.busy = true;
      setTimeout(function () {
        ui.busy = false;
        ui.selectedUid = null;
        E.finishCombat();
        render();
      }, 800);
    }
  }

  function tryPlayCard(uid) {
    var c = G.combat;
    if (!c || c.over || ui.busy) return;
    var inst = c.hand.filter(function (x) { return x.uid === uid; })[0];
    if (!inst) return;
    var def = E.cardDef(inst);
    if (def.cost > c.energy) { EF.audio.play('click'); return; }
    if (def.target === 'enemy') {
      var living = c.enemies.map(function (e, i) { return i; })
        .filter(function (i) { return !c.enemies[i].dead; });
      if (living.length === 1) {
        ui.selectedUid = null;
        E.playCard(uid, living[0]);
        afterAction();
        return;
      }
      ui.selectedUid = ui.selectedUid === uid ? null : uid;
      EF.audio.play('click');
      render();
      return;
    }
    ui.selectedUid = null;
    E.playCard(uid, undefined);
    afterAction();
  }
  EF.tryPlayCard = tryPlayCard;

  function renderCombat(stage) {
    var c = G.combat;
    var run = G.run;
    var targeting = ui.selectedUid !== null;
    var enemies = c.enemies.map(function (e, i) {
      var pct = Math.max(0, Math.round(e.hp / e.maxHp * 100));
      var cls = 'enemy' + (e.dead ? ' dead' : '') + (targeting && !e.dead ? ' targetable' : '');
      return '<div class="' + cls + '" data-enemy="' + i + '" data-fx="enemy' + i + '">' +
        '<div class="intent" title="Intent">' + (e.dead ? 'Slain' : intentText(e.intent)) + '</div>' +
        '<div class="enemy-art">' + enemyArt(e.glyph, e.tier === 'boss' ? 190 : 150) + '</div>' +
        '<div class="enemy-name">' + esc(e.name) + '</div>' +
        '<div class="hpbar"><div style="width:' + pct + '%"></div><span>' + e.hp + ' / ' + e.maxHp + '</span></div>' +
        '<div class="badges">' + badgesHtml(e) + '</div></div>';
    }).join('');

    var playerBadges = [];
    if (c.playerBlock > 0) playerBadges.push('<span class="badge block">⛨ Block ' + c.playerBlock + '</span>');
    if (c.playerStr > 0) playerBadges.push('<span class="badge buff">Strength +' + c.playerStr + '</span>');
    if (c.playerWeak > 0) playerBadges.push('<span class="badge debuff">Weak ' + c.playerWeak + '</span>');
    if (c.playerVuln > 0) playerBadges.push('<span class="badge debuff">Vulnerable ' + c.playerVuln + '</span>');
    Object.keys(c.powers).forEach(function (k) {
      playerBadges.push('<span class="badge buff">✦ ' + k + ' ' + c.powers[k] + '</span>');
    });

    var hand = c.hand.map(function (inst, i) {
      var def = E.cardDef(inst);
      var playable = def.cost <= c.energy && !c.over;
      return cardHtml(inst, {
        key: i < 9 ? String(i + 1) : '',
        cls: (playable ? 'playable' : 'unplayable') + (ui.selectedUid === inst.uid ? ' selected' : '')
      });
    }).join('');

    var logLines = G.log.slice(-2).join('<br>');
    stage.innerHTML =
      '<div class="screen" id="combat">' +
      '<div id="enemies">' + enemies + '</div>' +
      '<div id="player-bar" data-fx="player">' +
      '<div class="energy-orb" title="Energy">' + c.energy + '/' + c.maxEnergy + '</div>' +
      '<div><div style="font-weight:800">You · Turn ' + c.turn + '</div>' +
      '<div class="badges" style="justify-content:flex-start">' + playerBadges.join('') + '</div></div>' +
      '<div id="combat-log">' + logLines + '</div>' +
      '<div class="pile-counts">Draw ' + c.drawPile.length + ' · Discard ' + c.discard.length +
      '<br>Exhaust ' + c.exhausted.length + ' · Deck ' + run.deck.length + '</div>' +
      '<button id="btn-end" class="big" ' + (c.over ? 'disabled' : '') + '>End Turn (E)</button></div>' +
      '<div id="hand">' + hand + '</div>' +
      (targeting ? '<div class="hint">Choose a target enemy (click the card again to cancel).</div>' : '') +
      '</div>';

    stage.querySelectorAll('#hand .card').forEach(function (cardEl) {
      cardEl.onclick = function () { tryPlayCard(parseInt(cardEl.getAttribute('data-uid'), 10)); };
    });
    stage.querySelectorAll('.enemy.targetable').forEach(function (enemyEl) {
      enemyEl.onclick = function () {
        if (ui.selectedUid === null || ui.busy) return;
        var uid = ui.selectedUid;
        ui.selectedUid = null;
        E.playCard(uid, parseInt(enemyEl.getAttribute('data-enemy'), 10));
        afterAction();
      };
    });
    var endBtn = document.getElementById('btn-end');
    if (endBtn) endBtn.onclick = function () {
      if (ui.busy || !G.combat || G.combat.over) return;
      ui.selectedUid = null;
      E.endTurn();
      afterAction();
    };
  }

  function renderReward(stage) {
    var p = G.pending;
    var relicNote = '';
    if (p.relic) {
      var r = D.relics.filter(function (x) { return x.id === p.relic; })[0];
      relicNote = '<div class="screen-sub">Relic claimed: <b>' + r.icon + ' ' + esc(r.name) + '</b> - ' + esc(r.text) + '</div>';
    }
    var cards = p.cards.map(function (id) {
      return cardHtml({ uid: 0, id: id, up: false }, { cls: 'playable reward-card' });
    }).join('');
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title">' + (p.boss ? 'THE HEART IS SLAIN!' : 'Victory!') + '</h2>' +
      '<div class="screen-sub">You gain <b style="color:#ffd76b">◉ ' + p.gold + ' gold</b>. Choose a card to add to your deck:</div>' +
      relicNote +
      '<div class="choice-row">' + cards + '</div>' +
      '<button id="btn-skip" class="ghost">Skip - take no card</button></div>';
    stage.querySelectorAll('.reward-card').forEach(function (cardEl, i) {
      cardEl.onclick = function () { EF.audio.play('play'); E.claimRewardCard(p.cards[i]); render(); };
    });
    document.getElementById('btn-skip').onclick = function () { E.claimRewardCard(null); render(); };
  }

  function renderRest(stage) {
    var run = G.run;
    var healAmt = Math.round(run.maxHp * 0.3);
    var upgradable = run.deck.filter(function (c) { return !c.up; });
    var cards = upgradable.map(function (inst) {
      return cardHtml(inst, { cls: 'clickable upgrade-card' });
    }).join('');
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title">Rest Site</h2>' +
      '<div class="screen-sub">A quiet ledge above the flames. Choose one:</div>' +
      '<div style="display:flex;gap:14px;margin-bottom:20px">' +
      '<button class="big" id="btn-heal">Rest - Heal ' + healAmt + ' HP</button>' +
      '<button class="big ghost" id="btn-leave-rest">Leave</button></div>' +
      '<div class="screen-sub">...or upgrade a card (click it):</div>' +
      '<div class="deck-grid">' + (cards || '<p>Every card is already upgraded.</p>') + '</div></div>';
    document.getElementById('btn-heal').onclick = function () { E.restHeal(); render(); };
    document.getElementById('btn-leave-rest').onclick = function () { G.screen = 'map'; render(); };
    stage.querySelectorAll('.upgrade-card').forEach(function (cardEl) {
      cardEl.onclick = function () {
        E.restUpgrade(parseInt(cardEl.getAttribute('data-uid'), 10));
        render();
      };
    });
  }

  function renderShop(stage) {
    var p = G.pending;
    var run = G.run;
    var cards = p.cards.map(function (item, i) {
      return '<div class="shop-item' + (item.sold ? ' sold' : '') + '" data-shop-card="' + i + '">' +
        cardHtml({ uid: 0, id: item.id, up: false }, { cls: 'playable' }) +
        '<div class="price">◉ ' + item.price + (item.sold ? ' - SOLD' : '') + '</div></div>';
    }).join('');
    var relics = p.relics.map(function (item, i) {
      var r = D.relics.filter(function (x) { return x.id === item.id; })[0];
      return '<div class="relic-choice' + (item.sold ? ' sold' : '') + '" data-shop-relic="' + i + '">' +
        '<div class="ricon">' + r.icon + '</div><div class="rname">' + esc(r.name) + '</div>' +
        '<div class="rtext">' + esc(r.text) + '</div>' +
        '<div class="price">◉ ' + item.price + (item.sold ? ' - SOLD' : '') + '</div></div>';
    }).join('');
    var deckCards = run.deck.map(function (inst) {
      return cardHtml(inst, { cls: 'clickable remove-card' });
    }).join('');
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title">Ember Merchant</h2>' +
      '<div class="screen-sub">"Fine wares, climber." You have <b style="color:#ffd76b">◉ ' + run.gold + '</b> gold.</div>' +
      '<div class="shop-section"><h3>Cards</h3><div class="choice-row" style="margin:6px 0">' + cards + '</div></div>' +
      (relics ? '<div class="shop-section"><h3>Relics</h3><div class="choice-row" style="margin:6px 0">' + relics + '</div></div>' : '') +
      '<div class="shop-section"><h3>Remove a card - ◉ ' + p.removePrice + ' (click a card in your deck)</h3>' +
      '<div class="deck-grid">' + deckCards + '</div></div>' +
      '<button class="big" id="btn-leave-shop" style="margin:18px 0">Leave Shop</button></div>';
    stage.querySelectorAll('[data-shop-card]').forEach(function (itemEl) {
      itemEl.onclick = function () {
        if (E.shopBuyCard(parseInt(itemEl.getAttribute('data-shop-card'), 10))) render();
        else EF.audio.play('click');
      };
    });
    stage.querySelectorAll('[data-shop-relic]').forEach(function (itemEl) {
      itemEl.onclick = function () {
        if (E.shopBuyRelic(parseInt(itemEl.getAttribute('data-shop-relic'), 10))) render();
        else EF.audio.play('click');
      };
    });
    stage.querySelectorAll('.remove-card').forEach(function (cardEl) {
      cardEl.onclick = function () {
        if (E.shopRemove(parseInt(cardEl.getAttribute('data-uid'), 10))) render();
        else EF.audio.play('click');
      };
    });
    document.getElementById('btn-leave-shop').onclick = function () { E.leaveShop(); render(); };
  }

  function renderChest(stage) {
    var p = G.pending;
    var relics = p.relics.map(function (id) {
      var r = D.relics.filter(function (x) { return x.id === id; })[0];
      return '<div class="relic-choice" data-chest-relic="' + id + '">' +
        '<div class="ricon">' + r.icon + '</div><div class="rname">' + esc(r.name) + '</div>' +
        '<div class="rtext">' + esc(r.text) + '</div></div>';
    }).join('');
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title">Treasure!</h2>' +
      '<div class="screen-sub">The chest holds <b style="color:#ffd76b">◉ ' + p.gold + ' gold</b>' +
      (relics ? ' and a choice of relics:' : '.') + '</div>' +
      '<div class="choice-row">' + relics + '</div>' +
      '<button id="btn-chest-skip" class="ghost">' + (relics ? 'Take only the gold' : 'Continue') + '</button></div>';
    stage.querySelectorAll('[data-chest-relic]').forEach(function (itemEl) {
      itemEl.onclick = function () {
        EF.audio.play('power');
        E.claimChestRelic(itemEl.getAttribute('data-chest-relic'));
        render();
      };
    });
    document.getElementById('btn-chest-skip').onclick = function () { E.claimChestRelic(null); render(); };
  }

  function renderOver(stage) {
    var run = G.run;
    var won = run.hp > 0;
    stage.innerHTML =
      '<div class="screen"><h2 class="screen-title" style="font-size:52px">' +
      (won ? 'THE SPIRE IS YOURS' : 'THE EMBERS CLAIM YOU') + '</h2>' +
      '<div class="screen-sub">' + (won
        ? 'The Furnace Heart cracks, cools, and goes dark. Dawn breaks over Emberfall.'
        : 'Your climb ends on floor ' + Math.max(1, run.row + 1) + '. The spire keeps your ashes.') + '</div>' +
      '<div class="title-spire">' + spireArt() + '</div>' +
      '<div class="stats-table">' +
      'Floors climbed <b>' + Math.max(1, run.row + 1) + ' / 15</b> &middot; Enemies slain <b>' + run.stats.kills + '</b><br>' +
      'Cards played <b>' + run.stats.cardsPlayed + '</b> &middot; Turns taken <b>' + run.stats.turns + '</b><br>' +
      'Deck size <b>' + run.deck.length + '</b> &middot; Relics <b>' + run.relics.length + '</b> &middot; Gold earned <b>' + run.stats.goldEarned + '</b>' +
      '</div>' +
      '<button class="big" id="btn-again">Climb Again</button></div>';
    document.getElementById('btn-again').onclick = function () { E.newRun(); render(); };
    if (!run.recorded) {
      run.recorded = true;
      try {
        var best = JSON.parse(window.localStorage.getItem('emberfall-best') || '{"floor":0,"wins":0,"runs":0}');
        best.floor = Math.max(best.floor, Math.max(1, run.row + 1));
        best.wins += won ? 1 : 0;
        best.runs += 1;
        window.localStorage.setItem('emberfall-best', JSON.stringify(best));
      } catch (e) { /* storage optional */ }
    }
  }

  /* ---------- dispatch ---------- */
  function render() {
    renderHud();
    var stage = document.getElementById('stage');
    if (G.screen === 'title') renderTitle(stage);
    else if (G.screen === 'map') renderMap(stage);
    else if (G.screen === 'combat') renderCombat(stage);
    else if (G.screen === 'reward') renderReward(stage);
    else if (G.screen === 'rest') renderRest(stage);
    else if (G.screen === 'shop') renderShop(stage);
    else if (G.screen === 'chest') renderChest(stage);
    else if (G.screen === 'over') renderOver(stage);
    playFx();
  }
  EF.render = render;
})();
