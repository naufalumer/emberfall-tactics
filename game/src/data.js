// Emberfall Tactics: unit roster, terrain table and the three missions.
// Pure data only; rules live in logic.js, painting in art.js.

export const COLS = 11;
export const ROWS = 8;

// Terrain glyphs used by the mission maps below.
// . plain   f forest (cover)   ^ high ground   # stone wall (blocks)
// ~ river (impassable)         * ember vent (hazard)   B beacon
export const TERRAIN = {
  '.': { name: 'Ash plain', cover: 0, moveCost: 1, blocksSight: false, passable: true },
  f: { name: 'Charwood', cover: 3, moveCost: 2, blocksSight: false, passable: true },
  '^': { name: 'High ground', cover: 1, moveCost: 2, blocksSight: false, passable: true, high: true },
  '#': { name: 'Stone wall', cover: 0, moveCost: 99, blocksSight: true, passable: false },
  '~': { name: 'River', cover: 0, moveCost: 99, blocksSight: false, passable: false },
  '*': { name: 'Ember vent', cover: 0, moveCost: 1, blocksSight: false, passable: true, hazard: 3 },
  B: { name: 'Beacon', cover: 1, moveCost: 1, blocksSight: false, passable: true, beacon: true },
};

export const HEROES = [
  {
    id: 'warden', name: 'Bram', role: 'Warden', hp: 30, move: 4, range: 1, damage: 9,
    color: '#e8b34b', cloak: '#7a4a21', glyph: 'shield',
    ability: { id: 'shieldwall', name: 'Shield Wall', cooldown: 3,
      text: 'Bram and adjacent allies gain +4 cover until next turn.' },
    blurb: 'Melee anchor. Flanks hit hard, walls of cover harder.',
  },
  {
    id: 'ranger', name: 'Sella', role: 'Ranger', hp: 20, move: 4, range: 5, damage: 7,
    color: '#7fd08c', cloak: '#2e5d3a', glyph: 'bow',
    ability: { id: 'volley', name: 'Split Volley', cooldown: 3,
      text: 'Shoot two different enemies in range for 5 each.' },
    blurb: 'Long bow. High ground stretches her range and damage.',
  },
  {
    id: 'pyre', name: 'Odile', role: 'Pyre Adept', hp: 18, move: 3, range: 4, damage: 8,
    color: '#ff7a59', cloak: '#6e2b3a', glyph: 'flame',
    ability: { id: 'nova', name: 'Ember Nova', cooldown: 4,
      text: 'Blast a 3x3 area in range for 6, ignoring cover.' },
    blurb: 'Area fire that ignores cover. Fragile, keep her back.',
  },
  {
    id: 'medic', name: 'Tomas', role: 'Field Medic', hp: 22, move: 4, range: 3, damage: 5,
    color: '#7fc4d0', cloak: '#2b4a6e', glyph: 'cross',
    ability: { id: 'mend', name: 'Mend', cooldown: 2,
      text: 'Restore 10 HP to an ally in range 4.' },
    blurb: 'Heals and plinks. A fallen hero is gone for the mission.',
  },
];

export const ENEMIES = {
  husk: { name: 'Ash Husk', hp: 15, move: 4, range: 1, damage: 5, color: '#b8a6c9', glyph: 'claw',
    blurb: 'Shambles in and claws. Hunts the weakest hero.' },
  spitter: { name: 'Cinder Spitter', hp: 12, move: 3, range: 4, damage: 5, color: '#d08a4b', glyph: 'spit',
    blurb: 'Lobs cinders from cover. Punishes heroes in the open.' },
  brute: { name: 'Ember Brute', hp: 32, move: 3, range: 1, damage: 9, color: '#c94f4f', glyph: 'horn',
    blurb: 'Slow wall of muscle. Do not trade blows fairly.' },
  wraith: { name: 'Smoke Wraith', hp: 13, move: 5, range: 2, damage: 6, color: '#8fd0d8', glyph: 'wraith',
    blurb: 'Fast flanker. Slides around cover to strike the back line.' },
};

export const MISSIONS = [
  {
    id: 'crossing', name: '1 · The Charwood Crossing',
    objective: 'Defeat every enemy.',
    intro: 'Ash husks hold the river crossing. Use the charwood for cover, flank for bonus damage, and keep Odile behind Bram.',
    map: [
      '....f...f..',
      '.f....#....',
      '...~~..f.^.',
      '.^..~~.....',
      '....~~..#..',
      '.f..~~..f..',
      '....~~.....',
      '..f....^.f.',
    ],
    heroes: [[1, 6], [0, 7], [1, 7], [0, 6]],
    enemies: [
      ['husk', 8, 2], ['husk', 9, 5], ['spitter', 9, 1], ['spitter', 10, 6], ['husk', 7, 4],
    ],
  },
  {
    id: 'beacon', name: '2 · Light the Beacon',
    objective: 'Stand a hero on the beacon, or defeat every enemy.',
    intro: 'The beacon on the far ridge must burn again. Sprint a hero onto it under fire, or clear the ridge the slow way.',
    map: [
      '....f..#..B',
      '.#......f..',
      '..f..^^....',
      '.....^^..#.',
      '.f....*....',
      '....#...f..',
      '..^....#...',
      '.f...f.....',
    ],
    heroes: [[0, 7], [1, 7], [0, 6], [1, 6]],
    enemies: [
      ['husk', 7, 3], ['wraith', 8, 5], ['spitter', 9, 2], ['husk', 6, 1],
      ['spitter', 10, 4], ['wraith', 5, 0],
    ],
  },
  {
    id: 'brute', name: '3 · The Ember Brute',
    objective: 'Bring down the Ember Brute and its pack.',
    intro: 'Something huge nests in the vent field. Vents burn anyone who ends a turn on them. Kite it, flank it, nova it.',
    map: [
      '..f....f...',
      '....##.....',
      '.^..#..*...',
      '.....*..f..',
      '..f....##..',
      '....*......',
      '.#....f..^.',
      '....f......',
    ],
    heroes: [[0, 7], [1, 7], [0, 6], [2, 7]],
    enemies: [
      ['brute', 8, 3], ['husk', 7, 1], ['husk', 7, 6], ['spitter', 10, 2],
      ['wraith', 9, 5], ['spitter', 10, 6],
    ],
  },
];
