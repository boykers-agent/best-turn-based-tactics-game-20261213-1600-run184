// LUMEN DEEP — data: terrain, divers, abyssal creatures, missions.
// The trench is dark: light is a weapon. Vents and diver lamps push the
// dark back; in unlit water ranged shots go astray and lurkers strike true.

export const W = 13, H = 9;

export const TERRAIN = {
  '.': { name: 'Trench floor', cost: 1, def: 0, hit: 0, desc: 'Open silt. No cover.' },
  'c': { name: 'Glow coral', cost: 2, def: 2, hit: -10, light: 1, desc: '+2 DEF, −10% to be hit, costs 2 to enter. Glows.' },
  'k': { name: 'Kelp forest', cost: 2, def: 1, hit: -15, desc: '+1 DEF, −15% to be hit, costs 2 to enter.' },
  'v': { name: 'Thermal vent', cost: 1, def: 0, hit: 0, heal: 5, light: 2, desc: 'Restores 5 HP at activation start. Lights the dark.' },
  'w': { name: 'Sunken wreck', cost: 1, def: 3, hit: -5, desc: '+3 DEF behind rusted hull plating.' },
  '#': { name: 'Basalt spire', cost: 99, def: 0, hit: 0, block: true, desc: 'Impassable rock.' },
  'd': { name: 'The dark', cost: 1, def: 0, hit: 0, dark: true, desc: 'Unlit trench. Ranged hit −20% into it; lurkers +crit.' },
  '>': { name: 'East current', cost: 1, def: 0, hit: 0, current: [1, 0], desc: 'Current pushes you east at activation end.' },
  '<': { name: 'West current', cost: 1, def: 0, hit: 0, current: [-1, 0], desc: 'Current pushes you west at activation end.' },
  '^': { name: 'North current', cost: 1, def: 0, hit: 0, current: [0, -1], desc: 'Current pushes you north at activation end.' },
  'R': { name: 'Relay beacon', cost: 1, def: 1, hit: 0, light: 2, relay: true, desc: 'Hold this beacon. +1 DEF, bright light.' },
  'b': { name: 'Whale fall', cost: 1, def: 2, hit: -5, desc: '+2 DEF among the great ribs.' },
};

export const DIVERS = [
  { id: 'kaia', name: 'Kaia', role: 'Warden', color: '#ffb454', suit: '#c2571b', hp: 42, atk: 13, def: 5, move: 4, range: [1, 1], speed: 6, crit: 10,
    ability: { name: 'Anchor Slam', cd: 3, desc: 'Slam the anchor: 9 dmg to ALL adjacent foes and stun them (skip next activation).' },
    bio: 'Harpoon warden. The anchor is not a metaphor.' },
  { id: 'ren', name: 'Ren', role: 'Railgunner', color: '#7ee8fa', suit: '#146b7a', hp: 30, atk: 14, def: 2, move: 4, range: [2, 4], speed: 8, crit: 18,
    ability: { name: 'Piercing Rail', cd: 3, desc: 'Range 2–4 shot that ignores all DEF and deals +5 dmg. Cannot counter.' },
    bio: 'Rail harpoon, 4-tile reach. Dead zone up close.' },
  { id: 'ilya', name: 'Ilya', role: 'Engineer', color: '#a7f3a1', suit: '#2e7d46', hp: 32, atk: 9, def: 3, move: 4, range: [1, 2], speed: 7, crit: 5,
    ability: { name: 'Field Repair', cd: 2, desc: 'Restore 15 HP to an ally within 3 tiles (or yourself) and clear stun/mark.' },
    bio: 'Keeps suits sealed and divers breathing.' },
  { id: 'sana', name: 'Sana', role: 'Sonarist', color: '#e3a7ff', suit: '#6d3a9e', hp: 28, atk: 11, def: 2, move: 4, range: [1, 3], speed: 9, crit: 12,
    ability: { name: 'Sonar Pulse', cd: 3, desc: 'Ping: 5 dmg to every foe within 3 and MARK them (+25% to be hit, 2 rounds).' },
    bio: 'Hears the trench breathe. Marks what hides.' },
  { id: 'milo', name: 'Milo', role: 'Skimmer', color: '#ffe66d', suit: '#a8841a', hp: 34, atk: 12, def: 3, move: 6, range: [1, 1], speed: 11, crit: 22,
    ability: { name: 'Riptide', cd: 3, desc: 'Surge: move again this activation and your next attack deals +6 dmg.' },
    bio: 'Fastest fins in the trench. Crits like weather.' },
];

export const ABYSSAL = {
  gnasher: { name: 'Gnasher', hp: 26, atk: 11, def: 2, move: 5, range: [1, 1], speed: 8, crit: 10, desc: 'Shark-thing. Fast, hungry, honest.' },
  lurker:  { name: 'Lurker', hp: 22, atk: 13, def: 1, move: 5, range: [1, 1], speed: 10, crit: 25, desc: 'Eel in the dark. +crit from unlit tiles.' },
  spitter: { name: 'Spitter', hp: 20, atk: 11, def: 1, move: 3, range: [2, 3], speed: 6, crit: 8, desc: 'Acid sacs, range 2–3, splashes neighbours.' },
  crab:    { name: 'Siege Crab', hp: 46, atk: 13, def: 6, move: 3, range: [1, 1], speed: 4, crit: 5, desc: 'A walking bulkhead. Crack it with rails/sonar.' },
  siren:   { name: 'Siren', hp: 24, atk: 10, def: 2, move: 4, range: [1, 3], speed: 9, crit: 10, desc: 'Jelly song: pulls its target 1 tile closer.' },
  mother:  { name: 'Broodmother', hp: 78, atk: 16, def: 5, move: 3, range: [1, 2], speed: 5, crit: 12, boss: true, desc: 'Angler matriarch. Her eggs hatch gnashers — break them.' },
  egg:     { name: 'Brood Egg', hp: 12, atk: 0, def: 0, move: 0, range: [0, 0], speed: 1, crit: 0, egg: true, desc: 'Hatches a gnasher in 3 rounds unless broken.' },
};

export const MISSIONS = [
  {
    id: 1, name: 'Vent Fields', par: 11, objective: 'Rout the abyssal pack',
    brief: 'First descent. The vents light the field — fight in the glow, not the dark.',
    map: [
      '....c...d....',
      '..k...v..d.c.',
      '.>>..##...k..',
      '...c.##..v...',
      '.v....>>...d.',
      '...k....c....',
      '..>>..w...k..',
      '.c....v...d..',
      '....k....c...',
    ],
    divers: [[1, 4], [1, 2], [0, 4], [1, 6], [2, 4]],
    foes: [['gnasher', 9, 2], ['gnasher', 10, 5], ['lurker', 11, 4], ['spitter', 11, 1],
           ['gnasher', 8, 7], ['lurker', 12, 7], ['spitter', 10, 8], ['gnasher', 9, 4],
           ['lurker', 12, 2], ['crab', 11, 5]],
  },
  {
    id: 2, name: 'The Sunken Relay', par: 8, objective: 'Hold the relay beacon for 3 rounds — or rout them',
    brief: 'The relay still sings. Stand on the beacon at each round\u2019s end, three times. The current wants you gone.',
    map: [
      '..d...#...d..',
      '.k...c#c...k.',
      '...>>.R.<<...',
      '..c...#...c..',
      '.v..k...k..v.',
      '...<<...>>...',
      '..w...c...w..',
      '.k..d...d..k.',
      '..c...v...c..',
    ],
    divers: [[1, 4], [2, 2], [0, 4], [2, 6], [1, 7]],
    foes: [['gnasher', 9, 3], ['crab', 8, 2], ['siren', 10, 5], ['spitter', 11, 1],
           ['lurker', 11, 8], ['gnasher', 9, 1], ['siren', 10, 7], ['lurker', 10, 0],
           ['crab', 9, 6], ['gnasher', 11, 4]],
    hold: 3,
  },
  {
    id: 3, name: 'Broodmother\u2019s Nest', par: 12, objective: 'Slay the Broodmother — break her eggs before they hatch',
    brief: 'Her lure is the brightest light in the trench. It is not a lamp. Eggs hatch every 3 rounds.',
    map: [
      '.d..b...b..d.',
      '..k..###..k..',
      '.c...#.#...c.',
      '...v.....v...',
      '.>>..bbb..<<.',
      '...k.....k...',
      '..c..w.w..c..',
      '.d...v.v...d.',
      '....k...k....',
    ],
    divers: [[1, 4], [1, 2], [0, 4], [1, 6], [2, 4]],
    foes: [['mother', 10, 4], ['crab', 9, 3], ['siren', 11, 2], ['spitter', 11, 6],
           ['gnasher', 8, 6], ['lurker', 12, 4], ['egg', 11, 3], ['egg', 11, 5], ['egg', 12, 6]],
    boss: true,
  },
];
