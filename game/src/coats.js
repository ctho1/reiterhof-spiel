// Körperbau und Fellfarben aller Pferde.
// points = dunkle Beine und Maul (Brauner), blaze = Blesse, socks = weiße Beine
export const HORSE = {};
export const PONY = { legH: 0.55, bodyR: 0.3, bodyL: 0.3, neckL: 0.50, headL: 0.36, thick: 1.12, girth: 1.08, maneFluff: 1.6, legR: 0.98, tailL: 0.85, earL: 0.8, feather: true, dish: 0.014 };
export const FOAL = { legH: 0.8, bodyR: 0.21, bodyL: 0.26, neckL: 0.46, headL: 0.31, thick: 0.92, maneFluff: 0.55, legR: 0.80, eyeScale: 1.2, tailL: 0.55, earL: 1.15, dish: 0.012, jaw: 0.92 };

export const COATS = {
  Blitz: [{ body: 0x6c3417, mane: 0x17100c, points: 0x1a110d, blaze: true, socks: [{ leg: 'FL' }, { leg: 'HR', h: 0.35 }] }, {}],
  Luna: [{ body: 0x4a2917, points: 0x120d0b, mane: 0x151010, blaze: 'star', socks: [{ leg: 'HL', h: 0.25 }] }, {}],
  Domino: [{ body: 0xf4f1ea, mane: 0x2a2420, muzzle: 0x504540 }, { pattern: 1, patColor: 0x231d1a, patScale: 2.2 }],
  Rabe: [{ body: 0x221e20, mane: 0x111012, muzzle: 0x2a2426 }, {}],
  Tupfen: [{ body: 0xefe9df, mane: 0x3a3230, muzzle: 0x6a5c58 }, { pattern: 2, patColor: 0x231a16, patScale: 9 }],
  Sternchen: [{ body: 0xb9b8bd, mane: 0xeeeeee, muzzle: 0x4a4648 }, { pattern: 3, patColor: 0x7d7c84, patScale: 9 }],
  Whity: [{ body: 0xf3f0ea, mane: 0xf7f4ee, muzzle: 0xb7aaa6, hoof: 0x6a625a }, {}],
  Twin: [{ body: 0x7a4526, mane: 0xece6da }, { pattern: 1, patColor: 0xf4f0e8, patScale: 2.6 }],
  Sunny: [{ body: 0xc98a3f, mane: 0xf3e6c6, blaze: true, socks: [{ leg: 'FR', h: 0.22 }] }, {}],
  Schoko: [{ body: 0x3e2418, mane: 0xd8c7a8, muzzle: 0x2e1c14 }, {}],
  Flocke: [{ body: 0xe8e4de, mane: 0xd0ccc6 }, { pattern: 2, patColor: 0x7a5a48, patScale: 22 }],
  Wolke: [{ body: 0xf0ede6, mane: 0xe9e4dc }, { pattern: 3, patColor: 0xcfcac2, patScale: 5 }],
  Paula: [{ body: 0xd6a95c, mane: 0xf6efdc, blaze: true, socks: [{ leg: 'FL', h: 0.2 }, { leg: 'FR', h: 0.2 }] }, {}],
  Shetty: [{ body: 0xd9c4a0, mane: 0xf3ecdc, muzzle: 0xb8a588 }, {}],
  Rosi: [{ body: 0xa0522d, mane: 0xe9d2a6, blaze: true }, {}],
  'Pünktchen': [{ body: 0xf0eae0, mane: 0xd8d0c4 }, { pattern: 2, patColor: 0x5a3a28, patScale: 11 }],
  'Hüpfer': [{ body: 0x6b3e22, points: 0x1c120d, mane: 0x1a120e, blaze: true, socks: [{ leg: 'FL', h: 0.25 }] }, {}],
  Bonbon: [{ body: 0xe0b878, mane: 0xfaf1de }, {}],
  // Einhorn mit Regenbogenmähne und goldenen Hufen
  Funkel: [{ body: 0xfdfbf8, mane: 0xffb3d9, maneRainbow: [0xff9ecb, 0xffc08a, 0xfff08a, 0x9fe8a8, 0x8fd3ff, 0xc6a8ff], muzzle: 0xf4dde3, hoof: 0xe8b84a }, { sheen: 0.4 }],
  Karamell: [{ body: 0xb8742f, mane: 0xf2e2bf, blaze: true, socks: [{ leg: 'HL', h: 0.3 }, { leg: 'HR', h: 0.3 }] }, {}],
  Nebel: [{ body: 0xc9c7c9, mane: 0x58565a, muzzle: 0x3e3c3e }, { pattern: 3, patColor: 0x8a888c, patScale: 7 }],
};
