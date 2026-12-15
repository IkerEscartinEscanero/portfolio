// Disposición de las constelaciones (puro, sin Three.js ni DOM): posiciones en pantalla (NDC, x e y en -1..1) tal como se ven desde la cámara
// de la parada «cielo» (tour.js: cieloPose + skyWorld las lleva al cielo). `n` = cuántas estrellas destacadas (clicables) van primero, en el
// orden de SKILLS; el resto son tenues, solo dan forma al dibujo. Dos tablas: panorámica y vertical (otro reparto, no solo más estrecho).
// Los tests de tests/sky.test.mjs mandan: separación ≥ 44 px entre destacadas, dentro de pantalla y fuera del menú y la cabecera.
const WIDE = [
  { id: 'personas', n: 3, stars: [[-.68, .50], [-.44, .34], [-.72, .18], [-.52, .64], [-.28, .50]], lines: [[3, 0], [0, 1], [1, 2], [1, 4]] },
  { id: 'metodo', n: 3, stars: [[-.02, .52], [.22, .40], [-.06, .24], [-.24, .44], [.38, .62]], lines: [[3, 0], [0, 1], [1, 2], [1, 4]] },
  { id: 'curiosidad', n: 2, stars: [[.60, .32], [.74, .52], [.46, .52], [.66, .10]], lines: [[2, 1], [2, 0], [0, 3]] },
  { id: 'idiomas', n: 2, stars: [[-.30, .04], [-.06, -.04], [-.46, .14], [.14, .08]], lines: [[2, 0], [0, 1], [1, 3]] },
];
const TALL = [
  { id: 'personas', n: 3, stars: [[-.70, .62], [-.30, .50], [-.62, .34], [-.48, .76], [-.02, .66]], lines: [[3, 0], [0, 1], [1, 2], [1, 4]] },
  { id: 'metodo', n: 3, stars: [[-.30, .22], [-.05, .10], [-.58, .04], [-.08, .30], [.36, .02]], lines: [[3, 0], [0, 1], [1, 4], [0, 2]] },
  { id: 'curiosidad', n: 2, stars: [[.38, 0], [.30, .18], [.12, .44], [.50, -.16]], lines: [[2, 1], [1, 0], [1, 3]] },
  { id: 'idiomas', n: 2, stars: [[-.45, -.12], [-.05, -.14], [-.70, -.20], [.28, -.08]], lines: [[2, 0], [0, 1], [1, 3]] },
];

// → [{ id, stars: [{x, y, skill: índice en SKILLS[i].skills | null}], lines: [[a, b]] }]
export function starsLayout(aspect) {
  return (aspect < 1.1 ? TALL : WIDE).map(({ id, n, stars, lines }) =>
    ({ id, stars: stars.map(([x, y], i) => ({ x, y, skill: i < n ? i : null })), lines }));
}
