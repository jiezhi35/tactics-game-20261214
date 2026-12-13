// The three campaign maps. Each is 11x8 terrain rows plus deployment lists.
// Terrain letters are defined in config.js; spawns are [classId, x, y, name?].
export const MAPS = [
  {
    id: 'ford',
    title: 'I · The Ember Ford',
    objective: 'Defeat every raider. Hold the bridge and the highland.',
    intro: 'Raiders have seized the ford. Your banner of five must take it back before dusk.',
    rows: [
      '..F....F...',
      '.F..H...F..',
      '....W..#...',
      '.R..W.F....',
      '.RR.BB..F..',
      '....W...H..',
      '.F..W..F...',
      '..S.W....F.',
    ],
    player: [
      ['knight', 1, 4, 'Bram'], ['archer', 0, 3, 'Wren'], ['mage', 0, 5, 'Sella'],
      ['cleric', 1, 6, 'Odile'], ['rogue', 2, 3, 'Pike'],
    ],
    enemy: [
      ['brute', 8, 4], ['archer', 10, 2], ['spear', 7, 3], ['spear', 7, 5],
      ['hexer', 9, 6], ['wolf', 8, 1],
    ],
  },
  {
    id: 'pinewatch',
    title: 'II · Pinewatch Ruins',
    objective: 'Break the ambush. The shrine mends whoever ends a turn on it.',
    intro: 'The old watchtower road is an ambush of pines and fallen stone. Watch the flanks.',
    rows: [
      'F..#...F..F',
      '.F....F....',
      '..F.H..#F..',
      '...F..S....',
      '.#...F..F..',
      '....F...#..',
      '.F..H.F....',
      '..F....F.F.',
    ],
    player: [
      ['knight', 1, 4, 'Bram'], ['archer', 0, 2, 'Wren'], ['mage', 0, 5, 'Sella'],
      ['cleric', 1, 6, 'Odile'], ['rogue', 2, 3, 'Pike'],
    ],
    enemy: [
      ['brute', 8, 3], ['archer', 10, 1], ['archer', 9, 6], ['spear', 7, 4],
      ['hexer', 10, 4], ['wolf', 6, 1], ['wolf', 6, 6],
    ],
  },
  {
    id: 'bannerfall',
    title: 'III · Bannerfall Keep',
    objective: 'Slay Captain Vess. Her guard will not break while she stands.',
    intro: 'Captain Vess holds the keep yard. End her banner, and the valley is yours.',
    rows: [
      '..#..RR..#.',
      '.F..RRR..F.',
      '....R#R....',
      '.H..RRR..H.',
      '....RSR....',
      '.F..RRR..F.',
      '....R#R....',
      '..#..RR..#.',
    ],
    player: [
      ['knight', 4, 6, 'Bram'], ['archer', 3, 7, 'Wren'], ['mage', 7, 7, 'Sella'],
      ['cleric', 5, 7, 'Odile'], ['rogue', 6, 6, 'Pike'],
    ],
    enemy: [
      ['captain', 5, 1, 'Captain Vess'], ['brute', 4, 2], ['brute', 6, 2],
      ['archer', 2, 1], ['archer', 8, 1], ['hexer', 5, 0], ['spear', 3, 3], ['spear', 7, 3],
    ],
  },
];
