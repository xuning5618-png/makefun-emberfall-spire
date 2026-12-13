'use strict';
/* Emberfall Spire - static game data: cards, enemies, relics.
   Everything is plain data; the engine interprets the effect fields.
   Card effect fields (all optional):
     dmg, hits, block, draw, energy, str, vuln, weak, burn, heal,
     pierce (ignore block), exhaust, execute (bonus vs low hp),
     shieldBash (damage equals current block), power (ongoing effect id)
   `up` holds the upgraded overrides for the same fields. */
(function () {
  var EF = window.EF = window.EF || {};

  var CARDS = [
    { id: 'strike', name: 'Strike', cost: 1, type: 'attack', rarity: 'starter', target: 'enemy',
      dmg: 6, up: { dmg: 9 }, text: 'Deal {dmg} damage.' },
    { id: 'defend', name: 'Defend', cost: 1, type: 'skill', rarity: 'starter', target: 'self',
      block: 5, up: { block: 8 }, text: 'Gain {block} Block.' },
    { id: 'kindle', name: 'Kindle', cost: 1, type: 'skill', rarity: 'starter', target: 'enemy',
      burn: 2, up: { burn: 3 }, text: 'Apply {burn} Burn.' },
    { id: 'cleave', name: 'Cleave', cost: 1, type: 'attack', rarity: 'common', target: 'all',
      dmg: 8, up: { dmg: 11 }, text: 'Deal {dmg} damage to ALL enemies.' },
    { id: 'twin_fangs', name: 'Twin Fangs', cost: 1, type: 'attack', rarity: 'common', target: 'enemy',
      dmg: 4, hits: 2, up: { dmg: 6 }, text: 'Deal {dmg} damage twice.' },
    { id: 'heavy_swing', name: 'Heavy Swing', cost: 2, type: 'attack', rarity: 'common', target: 'enemy',
      dmg: 14, up: { dmg: 19 }, text: 'Deal {dmg} damage.' },
    { id: 'guard_wall', name: 'Guard Wall', cost: 2, type: 'skill', rarity: 'common', target: 'self',
      block: 11, up: { block: 15 }, text: 'Gain {block} Block.' },
    { id: 'surge', name: 'Surge', cost: 1, type: 'skill', rarity: 'common', target: 'self',
      draw: 2, up: { draw: 3 }, text: 'Draw {draw} cards.' },
    { id: 'ignite', name: 'Ignite', cost: 1, type: 'skill', rarity: 'common', target: 'enemy',
      burn: 4, up: { burn: 6 }, text: 'Apply {burn} Burn.' },
    { id: 'kindling_strike', name: 'Kindling Strike', cost: 1, type: 'attack', rarity: 'common', target: 'enemy',
      dmg: 5, burn: 1, up: { dmg: 7, burn: 2 }, text: 'Deal {dmg} damage. Apply {burn} Burn.' },
    { id: 'weaken', name: 'Sapping Hex', cost: 1, type: 'skill', rarity: 'common', target: 'enemy',
      weak: 2, vuln: 1, up: { weak: 3, vuln: 2 }, text: 'Apply {weak} Weak and {vuln} Vulnerable.' },
    { id: 'flame_wave', name: 'Flame Wave', cost: 2, type: 'attack', rarity: 'uncommon', target: 'all',
      dmg: 7, burn: 1, up: { dmg: 9, burn: 2 },
      text: 'Deal {dmg} damage and apply {burn} Burn to ALL enemies.' },
    { id: 'siphon', name: 'Ember Siphon', cost: 1, type: 'attack', rarity: 'uncommon', target: 'enemy',
      dmg: 6, heal: 3, up: { dmg: 8, heal: 5 }, text: 'Deal {dmg} damage. Heal {heal} HP.' },
    { id: 'piercing', name: 'Piercing Lance', cost: 1, type: 'attack', rarity: 'uncommon', target: 'enemy',
      dmg: 9, pierce: true, up: { dmg: 13 }, text: 'Deal {dmg} damage. Ignores Block.' },
    { id: 'rally', name: 'Rally', cost: 0, type: 'skill', rarity: 'uncommon', target: 'self',
      energy: 1, draw: 1, exhaust: true, up: { draw: 2 },
      text: 'Gain {energy} Energy. Draw {draw} card. Exhaust.' },
    { id: 'might', name: 'Forge Might', cost: 1, type: 'power', rarity: 'uncommon', target: 'self',
      power: 'might', str: 2, up: { str: 3 }, text: 'Gain {str} Strength.' },
    { id: 'execution', name: 'Execution', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy',
      dmg: 10, execute: 12, up: { dmg: 13, execute: 16 },
      text: 'Deal {dmg} damage. If the enemy is below half HP, deal {execute} more.' },
    { id: 'shield_bash', name: 'Shield Bash', cost: 1, type: 'attack', rarity: 'uncommon', target: 'enemy',
      shieldBash: true, up: { bonus: 4 }, text: 'Deal damage equal to your Block.' },
    { id: 'barrage', name: 'Cinder Barrage', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy',
      dmg: 3, hits: 3, up: { hits: 4 }, text: 'Deal {dmg} damage {hits} times.' },
    { id: 'mend', name: 'Mend', cost: 1, type: 'skill', rarity: 'uncommon', target: 'self',
      heal: 6, exhaust: true, up: { heal: 10 }, text: 'Heal {heal} HP. Exhaust.' },
    { id: 'molten_armor', name: 'Molten Armor', cost: 2, type: 'skill', rarity: 'uncommon', target: 'self',
      block: 10, str: 1, up: { block: 13, str: 2 }, text: 'Gain {block} Block and {str} Strength.' },
    { id: 'uppercut', name: 'Uppercut', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy',
      dmg: 8, weak: 1, vuln: 1, up: { dmg: 11, weak: 2, vuln: 2 },
      text: 'Deal {dmg} damage. Apply {weak} Weak and {vuln} Vulnerable.' },
    { id: 'wildfire', name: 'Wildfire', cost: 1, type: 'skill', rarity: 'rare', target: 'all',
      burn: 3, up: { burn: 5 }, text: 'Apply {burn} Burn to ALL enemies.' },
    { id: 'adrenaline', name: 'Adrenaline', cost: 0, type: 'skill', rarity: 'rare', target: 'self',
      energy: 2, exhaust: true, up: { draw: 1 }, text: 'Gain {energy} Energy. Exhaust.' },
    { id: 'ember_heart', name: 'Ember Heart', cost: 2, type: 'power', rarity: 'rare', target: 'self',
      power: 'emberHeart', burn: 1, up: { cost: 1 },
      text: 'At the start of your turn, apply {burn} Burn to ALL enemies.' },
    { id: 'stone_form', name: 'Stone Form', cost: 2, type: 'power', rarity: 'rare', target: 'self',
      power: 'stoneForm', block: 3, up: { block: 4 },
      text: 'At the start of your turn, gain {block} Block.' },
    { id: 'phoenix_prayer', name: 'Phoenix Prayer', cost: 1, type: 'power', rarity: 'rare', target: 'self',
      power: 'phoenix', heal: 2, up: { heal: 3 },
      text: 'At the start of your turn, heal {heal} HP.' },
    { id: 'focus', name: 'Deep Focus', cost: 1, type: 'skill', rarity: 'rare', target: 'self',
      draw: 3, up: { cost: 0 }, text: 'Draw {draw} cards.' },
    { id: 'immolate', name: 'Immolate', cost: 2, type: 'attack', rarity: 'rare', target: 'all',
      dmg: 13, burn: 2, up: { dmg: 16, burn: 3 },
      text: 'Deal {dmg} damage and apply {burn} Burn to ALL enemies.' }
  ];

  var byId = {};
  CARDS.forEach(function (c) { byId[c.id] = c; });

  /* Enemy moves: {kind:'attack', dmg, hits} | {kind:'block', block} |
     {kind:'buff', str} | {kind:'hex', weakP, vulnP} | {kind:'mixed', dmg, block} */
  var ENEMIES = [
    { id: 'cinder_imp', name: 'Cinder Imp', tier: 'normal', hp: [24, 30], glyph: 'imp',
      moves: [ { kind: 'attack', dmg: 6 }, { kind: 'attack', dmg: 4, hits: 2 }, { kind: 'buff', str: 1 } ] },
    { id: 'ash_hound', name: 'Ash Hound', tier: 'normal', hp: [30, 38], glyph: 'hound',
      moves: [ { kind: 'attack', dmg: 8 }, { kind: 'attack', dmg: 5 }, { kind: 'attack', dmg: 3, hits: 3 } ] },
    { id: 'soot_acolyte', name: 'Soot Acolyte', tier: 'normal', hp: [28, 36], glyph: 'acolyte',
      moves: [ { kind: 'hex', weakP: 1 }, { kind: 'attack', dmg: 7 }, { kind: 'block', block: 8 }, { kind: 'buff', str: 2 } ] },
    { id: 'slag_brute', name: 'Slag Brute', tier: 'normal', hp: [44, 54], glyph: 'brute',
      moves: [ { kind: 'attack', dmg: 11 }, { kind: 'mixed', dmg: 6, block: 6 }, { kind: 'attack', dmg: 14 } ] },
    { id: 'furnace_knight', name: 'Furnace Knight', tier: 'elite', hp: [82, 92], glyph: 'knight',
      moves: [ { kind: 'attack', dmg: 12 }, { kind: 'block', block: 14 }, { kind: 'attack', dmg: 6, hits: 2 }, { kind: 'buff', str: 2 } ] },
    { id: 'pyre_witch', name: 'Pyre Witch', tier: 'elite', hp: [72, 82], glyph: 'witch',
      moves: [ { kind: 'hex', weakP: 2, vulnP: 1 }, { kind: 'attack', dmg: 10 }, { kind: 'attack', dmg: 4, hits: 3 } ] },
    { id: 'obsidian_golem', name: 'Obsidian Golem', tier: 'elite', hp: [105, 118], glyph: 'golem',
      moves: [ { kind: 'mixed', dmg: 8, block: 10 }, { kind: 'attack', dmg: 16 }, { kind: 'buff', str: 3 } ] },
    { id: 'furnace_heart', name: 'THE FURNACE HEART', tier: 'boss', hp: [190, 190], glyph: 'heart',
      moves: [ { kind: 'attack', dmg: 14 }, { kind: 'attack', dmg: 6, hits: 3 },
               { kind: 'hex', weakP: 1, vulnP: 2 }, { kind: 'mixed', dmg: 10, block: 12 },
               { kind: 'buff', str: 2 } ] }
  ];

  var RELICS = [
    { id: 'ember_charm', name: 'Ember Charm', icon: '◆', text: 'Start each combat with 1 extra Energy.' },
    { id: 'iron_heart', name: 'Iron Heart', icon: '♥', text: 'Gain 12 Max HP and heal 12.' },
    { id: 'whetstone', name: 'Whetstone', icon: '▲', text: 'Start each combat with 1 Strength.' },
    { id: 'ash_cloak', name: 'Ash Cloak', icon: '●', text: 'Start each combat with 5 Block.' },
    { id: 'coin_purse', name: 'Coin Purse', icon: '◉', text: 'Gain 30% more Gold from battles.' },
    { id: 'phoenix_feather', name: 'Phoenix Feather', icon: '✦', text: 'Once, when you would die, revive at 30% HP.' },
    { id: 'scholar_lens', name: 'Scholar Lens', icon: '◎', text: 'Draw 1 extra card on the first turn of each combat.' },
    { id: 'blood_vial', name: 'Blood Vial', icon: '⬟', text: 'Heal 3 HP after each battle.' }
  ];

  EF.data = {
    cards: CARDS,
    cardById: byId,
    enemies: ENEMIES,
    relics: RELICS,
    starterDeck: ['strike', 'strike', 'strike', 'strike', 'strike',
                  'defend', 'defend', 'defend', 'defend', 'kindle'],
    rewardPool: CARDS.filter(function (c) { return c.rarity !== 'starter'; })
                     .map(function (c) { return c.id; })
  };
})();
