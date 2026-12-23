'use strict';
// Native interactive scenes for "High-Weight Cosets of Generalized and Extended Reed--Solomon Codes".
function createPlateControls($, element) {
  const scenes = {
    carrier:
      '<p>Delete points of <i>A</i> ⊆ ℙ¹(𝔽<sub><i>q</i></sub>) to test when the binary Lucas carrier syndrome <i>e</i><sub>3</sub> keeps a split squarefree locator in <i>W</i><sub><i>e</i><sub>3</sub></sub> avoiding <i>A</i> (Proposition 6.1, Section 6).</p>' +
      '<div class="figure-controls">' +
      '<div id="field-pick" role="group" aria-label="Finite field">' +
      '<button data-q="16">𝔽<sub>16</sub> (<i>m</i> = 4, even)</button>' +
      '<button data-q="8">𝔽<sub>8</sub> (<i>m</i> = 3, odd)</button>' +
      '</div>' +
      '<div id="red-pick" role="group" aria-label="Redundancy">' +
      '<button data-r="6"><i>r</i> = 6</button>' +
      '<button data-r="7"><i>r</i> = 7</button>' +
      '</div>' +
      '</div>' +
      '<div id="preset-pick" class="hwg-row" role="group" aria-label="Deletion presets"></div>' +
      '<div id="pt-board"></div>' +
      '<p id="witness" class="hwg-row"></p>' +
      '<p id="result" class="figure-result" role="status"></p>' +
      '<details><summary>Exact counts and paper benchmarks</summary>' +
      '<table><thead><tr><th>Quantity</th><th>Value</th><th>Paper reference</th></tr></thead>' +
      '<tbody id="bench-rows"></tbody></table>' +
      '</details>',
    shells:
      '<p>Evaluate the uniform thresholds <i>Q</i>*<sub><i>r</i>,<i>s</i></sub> and <i>Q</i><sup>(2)</sup><sub><i>r</i>,<i>s</i></sub>, covering radius, and exact projective shell counts <i>N</i><sub><i>r</i></sub>, <i>N</i><sub><i>r</i>−1</sub> of Theorem 1.1 and Corollary 6.2.</p>' +
      '<div class="figure-controls">' +
      '<div id="sr-pick" role="group" aria-label="Redundancy r">' +
      '<button data-r="6"><i>r</i> = 6</button>' +
      '<button data-r="7"><i>r</i> = 7</button>' +
      '<button data-r="8"><i>r</i> = 8</button>' +
      '</div>' +
      '<div id="ss-pick" role="group" aria-label="Deleted points s">' +
      '<button data-s="0"><i>s</i> = 0</button>' +
      '<button data-s="1"><i>s</i> = 1</button>' +
      '<button data-s="2"><i>s</i> = 2</button>' +
      '<button data-s="3"><i>s</i> = 3</button>' +
      '</div>' +
      '</div>' +
      '<div id="sq-pick" class="hwg-row" role="group" aria-label="Field size q">' +
      '<button data-q="29"><i>q</i> = 29 (odd)</button>' +
      '<button data-q="32"><i>q</i> = 32 (2⁵, odd <i>m</i>)</button>' +
      '<button data-q="37"><i>q</i> = 37 (odd)</button>' +
      '<button data-q="64"><i>q</i> = 64 (2⁶, even <i>m</i>)</button>' +
      '</div>' +
      '<p id="shell-result" class="figure-result" role="status"></p>' +
      '<table><thead><tr><th>Quantity</th><th>Formula / status</th><th>Exact value</th></tr></thead>' +
      '<tbody id="shell-rows"></tbody></table>',
  };

  // Exact F_16 = F_2[α]/(α^4 + α + 1) arithmetic.
  function mul16(a, b) {
    let r = 0;
    for (let i = 0; i < 4; i++) {
      if (b & 1) r ^= a;
      const hi = a & 8;
      a = (a << 1) & 15;
      if (hi) a ^= 3;
      b >>= 1;
    }
    return r;
  }
  function pow16(a, e) {
    let r = 1;
    for (let i = 0; i < e; i++) r = mul16(r, a);
    return r;
  }

  // Exact F_8 = F_2[α]/(α^3 + α + 1) arithmetic and exact span test for d_S(e_3).
  function mul8(a, b) {
    let r = 0;
    for (let i = 0; i < 3; i++) {
      if (b & 1) r ^= a;
      const hi = a & 4;
      a = (a << 1) & 7;
      if (hi) a ^= 3;
      b >>= 1;
    }
    return r;
  }
  function pow8(a, e) {
    let r = 1;
    for (let i = 0; i < e; i++) r = mul8(r, a);
    return r;
  }
  const INV8 = [0, 1, 5, 6, 7, 2, 3, 4];
  function f8Col(p, r) {
    const v = new Array(r).fill(0);
    if (p === 8) { v[r - 1] = 1; return v; }
    for (let i = 0; i < r; i++) v[i] = pow8(p, i);
    return v;
  }
  function f8InSpan(cols, vec) {
    const r = vec.length, n = cols.length;
    const mat = Array.from({ length: r }, (_, i) => cols.map(c => c[i]).concat([vec[i]]));
    let piv = 0;
    for (let c = 0; c < n && piv < r; c++) {
      let found = -1;
      for (let i = piv; i < r; i++) if (mat[i][c]) { found = i; break; }
      if (found < 0) continue;
      if (found !== piv) { const tmp = mat[piv]; mat[piv] = mat[found]; mat[found] = tmp; }
      const iv = INV8[mat[piv][c]];
      for (let j = c; j <= n; j++) mat[piv][j] = mul8(mat[piv][j], iv);
      for (let i = 0; i < r; i++) {
        if (i !== piv && mat[i][c]) {
          const f = mat[i][c];
          for (let j = c; j <= n; j++) mat[i][j] ^= mul8(f, mat[piv][j]);
        }
      }
      piv++;
    }
    for (let i = piv; i < r; i++) if (mat[i][n]) return false;
    return true;
  }
  function f8ExactDistanceE3(r, deleted) {
    const S = [];
    for (let p = 0; p < 9; p++) if (!deleted.has(p)) S.push(p);
    if (S.length < r) return null;
    const e3 = new Array(r).fill(0);
    e3[3] = 1;
    const cols = S.map(p => f8Col(p, r));
    const need = r - 1;
    let found = false;
    const chosen = [];
    function search(start) {
      if (found) return;
      if (chosen.length === need) {
        if (f8InSpan(chosen, e3)) found = true;
        return;
      }
      for (let i = start; i <= cols.length - (need - chosen.length); i++) {
        chosen.push(cols[i]);
        search(i + 1);
        chosen.pop();
        if (found) return;
      }
    }
    search(0);
    return found ? r - 1 : r;
  }

  const F16_NAME = [
    '0', '1', 'α', 'α+1', 'α²', 'α²+1', 'α²+α', 'α²+α+1',
    'α³', 'α³+1', 'α³+α', 'α³+α+1', 'α³+α²', 'α³+α²+1', 'α³+α²+α', 'α³+α²+α+1',
  ];
  const F8_NAME = ['0', '1', 'α', 'α+1', 'α²', 'α²+1', 'α²+α', 'α²+α+1'];
  // Cosets c + F_4 in F_16, where F_4 = {0, 1, α²+α, α²+α+1} = {0, 1, 6, 7}.
  const F16_COSETS = [
    { label: '0 + 𝔽₄', b: '0', pts: [0, 1, 6, 7] },
    { label: 'α + 𝔽₄', b: 'α²+α', pts: [2, 3, 4, 5] },
    { label: 'α³ + 𝔽₄', b: 'α²+α+1', pts: [8, 9, 14, 15] },
    { label: 'α³+α + 𝔽₄', b: '1', pts: [10, 11, 12, 13] },
  ];

  // Precompute exact split squarefree locators in W_{e_3} over F_16.
  const INF16 = 16;
  const LOC16_R6 = [];
  for (let a = 1; a < 16; a++) {
    for (let b = 0; b < 16; b++) {
      const roots = [];
      for (let t = 0; t < 16; t++) {
        if ((pow16(t, 4) ^ mul16(a, t) ^ b) === 0) roots.push(t);
      }
      if (roots.length === 4) {
        LOC16_R6.push({ poly: fmtPoly4(a, b), roots, isCoset: a === 1 });
      }
    }
  }
  const LOC16_R7 = LOC16_R6.map(loc => ({
    poly: loc.poly + ' (root ∞)',
    roots: loc.roots.concat([INF16]),
    isCoset: loc.isCoset,
  }));
  for (let c4 = 0; c4 < 16; c4++) {
    for (let c1 = 0; c1 < 16; c1++) {
      for (let c0 = 0; c0 < 16; c0++) {
        const roots = [];
        for (let t = 0; t < 16; t++) {
          if ((pow16(t, 5) ^ mul16(c4, pow16(t, 4)) ^ mul16(c1, t) ^ c0) === 0) roots.push(t);
        }
        if (roots.length === 5) {
          LOC16_R7.push({ poly: fmtPoly5(c4, c1, c0), roots, isCoset: false });
        }
      }
    }
  }

  function termStr(c, varPart) {
    if (c === 0) return '';
    if (!varPart) return F16_NAME[c];
    if (c === 1) return varPart;
    const n = F16_NAME[c];
    return (n.includes('+') ? '(' + n + ')' : n) + varPart;
  }
  function fmtPoly4(a, b) {
    const parts = ['t⁴'];
    if (a) parts.push(termStr(a, 't'));
    if (b) parts.push(termStr(b, ''));
    return parts.join(' + ');
  }
  function fmtPoly5(c4, c1, c0) {
    const parts = ['t⁵'];
    if (c4) parts.push(termStr(c4, 't⁴'));
    if (c1) parts.push(termStr(c1, 't'));
    if (c0) parts.push(termStr(c0, ''));
    return parts.join(' + ');
  }

  function findHitSet(locs, nPts) {
    const chosen = [];
    let rem = locs.slice();
    while (rem.length > 0) {
      let best = -1, bestCount = -1;
      for (let p = 0; p < nPts; p++) {
        if (chosen.includes(p)) continue;
        let cnt = 0;
        for (const l of rem) if (l.roots.includes(p)) cnt++;
        if (cnt > bestCount) { bestCount = cnt; best = p; }
      }
      chosen.push(best);
      rem = rem.filter(l => !l.roots.includes(best));
    }
    return chosen;
  }
  const HIT_R6 = findHitSet(LOC16_R6, 17);
  const HIT_R7 = findHitSet(LOC16_R7, 17);

  let current;

  function show(scene) {
    if (!scene || !scenes[scene]) return;
    const host = element('div', '', 'figure-body hwg');
    host.innerHTML = scenes[scene];
    $('model').replaceChildren(host);
    $('figtitle').textContent = 'Interactive figure';
    $('kind').textContent = '';
    const el = name => host.querySelector('#' + name);

    function markGroup(groupEl, attr, value) {
      for (const b of groupEl.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value)));
      }
    }

    function runCarrier() {
      let q = 16, r = 6, deleted = new Set([0, 2, 8]);
      let presetKey = '';

      function renderPresets() {
        const nextKey = q + ':' + r;
        if (nextKey === presetKey) return;
        presetKey = nextKey;
        const box = el('preset-pick');
        if (q === 16) {
          const minSize = r === 6 ? HIT_R6.length : HIT_R7.length;
          box.innerHTML =
            '<button data-preset="empty"><i>A</i> = ∅ (<i>s</i> = 0)</button>' +
            '<button data-preset="s3"><i>s</i> = 3 (&lt; <i>q</i>/4)</button>' +
            '<button data-preset="hit4">Hit all 4 cosets (<i>s</i> = 4)</button>' +
            '<button data-preset="kill6">Minimum hitting set (<i>s</i> = ' + minSize + ')</button>';
        } else {
          box.innerHTML =
            '<button data-preset="empty"><i>A</i> = ∅ (<i>s</i> = 0)</button>' +
            '<button data-preset="a0"><i>A</i> = {0} (<i>s</i> = 1)</button>' +
            '<button data-preset="ainf"><i>A</i> = {∞} (<i>s</i> = 1)</button>' +
            '<button data-preset="s2"><i>A</i> = {0, ∞} (<i>s</i> = 2)</button>';
        }
        for (const b of box.querySelectorAll('button')) {
          b.onclick = () => {
            const mode = b.dataset.preset;
            if (mode === 'empty') deleted = new Set();
            else if (mode === 's3') deleted = new Set([0, 2, 8]);
            else if (mode === 'hit4') deleted = new Set([0, 2, 8, 10]);
            else if (mode === 'kill6') deleted = new Set(r === 6 ? HIT_R6 : HIT_R7);
            else if (mode === 'a0') deleted = new Set([0]);
            else if (mode === 'ainf') deleted = new Set([8]);
            else if (mode === 's2') deleted = new Set([0, 8]);
            draw();
          };
        }
      }

      function draw(focusPt) {
        markGroup(el('field-pick'), 'q', q);
        markGroup(el('red-pick'), 'r', r);
        renderPresets();
        const s = deleted.size;
        const board = el('pt-board');
        const witnessEl = el('witness');
        const resultEl = el('result');
        const rowsEl = el('bench-rows');

        if (q === 16) {
          const locs = r === 6 ? LOC16_R6 : LOC16_R7;
          const surviving = locs.filter(l => l.roots.every(x => !deleted.has(x)));
          const infDel = deleted.has(INF16);
          const freeCosets = F16_COSETS.filter(c => c.pts.every(x => !deleted.has(x)) && (r === 6 || !infDel));
          const chosen = surviving.find(l => l.isCoset) || surviving[0] || null;
          const witnessSet = new Set(chosen ? chosen.roots : []);

          let html = '<div class="hwg-grid">';
          for (const cos of F16_COSETS) {
            const hit = cos.pts.some(x => deleted.has(x)) || (r === 7 && infDel);
            html += '<div class="hwg-coset ' + (hit ? 'is-hit' : 'is-free') + '">' +
              '<p class="hwg-coset-head">' + cos.label + (hit ? ' (hit)' : ' (free)') + '</p>' +
              '<div class="hwg-pts">';
            for (const p of cos.pts) {
              const del = deleted.has(p);
              const wit = !del && witnessSet.has(p);
              html += '<button type="button" data-pt="' + p + '" aria-pressed="' + del + '"' +
                (wit ? ' class="is-witness"' : '') + '>' + F16_NAME[p] + '</button>';
            }
            html += '</div></div>';
          }
          html += '</div>';
          const infWit = !infDel && witnessSet.has(INF16);
          html += '<div class="hwg-inf"><span>Point at infinity:</span>' +
            '<button type="button" data-pt="' + INF16 + '" aria-pressed="' + infDel + '"' +
            (infWit ? ' class="is-witness"' : '') + '>∞</button>' +
            '<span>|<i>A</i>| = <i>s</i> = ' + s + ', |<i>S</i>| = ' + (17 - s) + '</span></div>';
          board.innerHTML = html;

          if (chosen) {
            const rootNames = chosen.roots.map(p => p === INF16 ? '∞' : F16_NAME[p]).join(', ');
            witnessEl.innerHTML = 'Witness locator in <i>W</i><sub><i>e</i><sub>3</sub></sub>: ' + chosen.poly +
              ' with roots {' + rootNames + '} ⊆ <i>S</i> (outlined in blue).';
            resultEl.classList.add('figure-cool');
            resultEl.classList.remove('figure-warm');
            let boundNote;
            if (r === 7 && infDel) {
              boundNote = 'Deleting ∞ eliminates all four coset locators (Proposition 6.1(b) first moves a point of <i>S</i> to ∞); here ' +
                surviving.length + ' affine-only degree-5 locator(s) in <i>W</i><sub><i>e</i><sub>3</sub></sub> still avoid <i>A</i>.';
            } else if (s < 4) {
              boundNote = 'Pigeonhole bound <i>s</i> &lt; <i>q</i>/4 = 4 holds (' + freeCosets.length + ' of 4 coset locators free).';
            } else {
              boundNote = 'Pigeonhole bound <i>s</i> &lt; <i>q</i>/4 = 4 is exceeded (' + freeCosets.length + ' of 4 coset locators free), yet ' +
                surviving.length + ' split squarefree locator(s) still avoid <i>A</i>.';
            }
            resultEl.innerHTML = '<i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) ≤ ' + (r - 2) + ' (' + surviving.length + ' of ' + locs.length +
              ' split squarefree locators survive). ' + boundNote;
          } else {
            witnessEl.innerHTML = 'No split squarefree member of <i>W</i><sub><i>e</i><sub>3</sub></sub> avoids <i>A</i>.';
            resultEl.classList.add('figure-warm');
            resultEl.classList.remove('figure-cool');
            resultEl.innerHTML = 'All ' + locs.length + ' split squarefree locators in <i>W</i><sub><i>e</i><sub>3</sub></sub> meet <i>A</i> (<i>s</i> = ' + s +
              '), so <i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) ≥ ' + (r - 1) + '.';
          }

          const certMin = r === 6 ? 7 : 8;
          rowsEl.innerHTML =
            '<tr><td>Field and redundancy</td><td>𝔽<sub>16</sub> (<i>m</i> = 4, even), <i>r</i> = ' + r + '</td><td>Proposition 6.1(b)</td></tr>' +
            '<tr><td>Coset locators <i>c</i> + 𝔽<sub>4</sub> free of <i>A</i></td><td>' + freeCosets.length + ' / 4' + (r === 7 ? ' (each includes ∞)' : '') + '</td><td>Section 6 (proof of 6.1(b))</td></tr>' +
            '<tr><td>Surviving split squarefree locators</td><td>' + surviving.length + ' / ' + locs.length + '</td><td><i>W</i><sub><i>e</i><sub>3</sub></sub> = ⟨1, <i>t</i>, <i>t</i>⁴' + (r === 7 ? ', <i>t</i>⁵' : '') + '⟩</td></tr>' +
            '<tr><td>Minimum hitting set over 𝔽<sub>16</sub></td><td><i>s</i> = ' + certMin + ' (<i>s</i> ≤ 3 is sufficient, not sharp)</td><td>Certificate BC (Section 6)</td></tr>';
        } else {
          const INF8 = 8;
          const maxS = 9 - r;
          let html = '<div class="hwg-row"><div class="hwg-pts">';
          for (let p = 0; p < 8; p++) {
            const del = deleted.has(p);
            html += '<button type="button" data-pt="' + p + '" aria-pressed="' + del + '">' + F8_NAME[p] + '</button>';
          }
          html += '<button type="button" data-pt="' + INF8 + '" aria-pressed="' + deleted.has(INF8) + '">∞</button>';
          html += '</div></div><p class="hwg-row">|<i>A</i>| = <i>s</i> = ' + s + ', |<i>S</i>| = ' + (9 - s) +
            ' (code requires <i>r</i> ≤ 9 − <i>s</i>, so <i>s</i> ≤ ' + maxS + ').</p>';
          board.innerHTML = html;

          witnessEl.innerHTML = 'Over 𝔽<sub>8</sub> (<i>m</i> = 3, odd), 𝔽<sub>4</sub> ⊄ 𝔽<sub>8</sub> and <i>W</i><sub><i>e</i><sub>3</sub></sub> has 0 split squarefree members of degree ' + (r - 2) + '.';
          const rangeMin = 2 * (r + s) - 4;
          const inRange = 8 >= rangeMin && s <= maxS;
          const exactDist = f8ExactDistanceE3(r, deleted);

          if (exactDist === null) {
            resultEl.classList.add('figure-warm');
            resultEl.classList.remove('figure-cool');
            resultEl.innerHTML = '|<i>S</i>| = ' + (9 - s) + ' &lt; <i>r</i> = ' + r + ': the redundancy-' + r + ' code requires <i>s</i> ≤ ' + maxS + '.';
          } else if (inRange) {
            resultEl.classList.add('figure-cool');
            resultEl.classList.remove('figure-warm');
            resultEl.innerHTML = '<i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) = ' + exactDist + ' = <i>r</i> − 1 (exact over 𝔽<sub>8</sub>). ' +
              'Here <i>q</i> = 8 ≥ 2(<i>r</i>+<i>s</i>)−4 = ' + rangeMin + ', so Proposition 6.1(a) applies.';
          } else {
            resultEl.classList.add('figure-warm');
            resultEl.classList.remove('figure-cool');
            if (r === 7) {
              resultEl.innerHTML = '<i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) = ' + exactDist + ' = <i>r</i> (exact over 𝔽<sub>8</sub>). ' +
                'Here <i>q</i> = 8 &lt; 2(<i>r</i>+<i>s</i>)−4 = ' + rangeMin + '; Certificate BC gives <i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) = 7 for every <i>A</i> with <i>s</i> ≤ 2.';
            } else {
              const why = deleted.has(INF8)
                ? '∞ ∈ <i>A</i> is fixed by the PGL<sub>2</sub>(8)-stabilizer of [<i>e</i><sub>3</sub>], raising the weight to 6.'
                : '∞ ∉ <i>A</i>, so [<i>e</i><sub>3</sub>] keeps weight 5 (the <i>s</i> weight-6 carrier points are those whose stabilizers fix a point of <i>A</i>).';
              resultEl.innerHTML = '<i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>) = ' + exactDist + ' (exact over 𝔽<sub>8</sub>; <i>q</i> = 8 &lt; 2(<i>r</i>+<i>s</i>)−4 = ' + rangeMin + '). ' + why;
            }
          }
          rowsEl.innerHTML =
            '<tr><td>Field and redundancy</td><td>𝔽<sub>8</sub> (<i>m</i> = 3, odd), <i>r</i> = ' + r + '</td><td>Proposition 6.1(a)</td></tr>' +
            '<tr><td>Split squarefree locators in <i>W</i><sub><i>e</i><sub>3</sub></sub></td><td>0</td><td>Propositions B.6 and B.12</td></tr>' +
            '<tr><td>Proposition 6.1(a) bound 2(<i>r</i>+<i>s</i>)−4</td><td>' + rangeMin + (8 >= rangeMin ? ' (<i>q</i> = 8 is in range)' : ' (<i>q</i> = 8 is below range)') + '</td><td>Section 6</td></tr>' +
            '<tr><td>Exact weight <i>d</i><sub><i>S</i></sub>(<i>e</i><sub>3</sub>)</td><td>' + (exactDist === null ? 'n/a (<i>s</i> &gt; ' + maxS + ')' : String(exactDist)) + '</td><td>Exact 𝔽<sub>8</sub> span &amp; Certificate BC</td></tr>';
        }

        for (const b of board.querySelectorAll('button[data-pt]')) {
          b.onclick = () => {
            const p = Number(b.dataset.pt);
            if (deleted.has(p)) deleted.delete(p);
            else deleted.add(p);
            draw(p);
          };
        }
        if (focusPt !== undefined) {
          board.querySelector('button[data-pt="' + focusPt + '"]')?.focus();
        }
      }

      for (const b of el('field-pick').querySelectorAll('button')) {
        b.onclick = () => {
          const nextQ = Number(b.dataset.q);
          if (nextQ !== q) {
            q = nextQ;
            deleted = q === 16 ? new Set([0, 2, 8]) : new Set();
          }
          draw();
        };
      }
      for (const b of el('red-pick').querySelectorAll('button')) {
        b.onclick = () => { r = Number(b.dataset.r); draw(); };
      }

      current = {
        save: () => ({ scene, q, r, deleted: [...deleted] }),
        restore: st => { q = st.q; r = st.r; deleted = new Set(st.deleted); draw(); },
      };
      draw();
    }

    function runShells() {
      let r = 6, s = 1, q = 32;

      function draw() {
        markGroup(el('sr-pick'), 'r', r);
        markGroup(el('ss-pick'), 's', s);
        markGroup(el('sq-pick'), 'q', q);

        const isBin = (q & (q - 1)) === 0;
        const m = isBin ? Math.round(Math.log2(q)) : 0;
        const oddBin = isBin && (m % 2 === 1);
        const qStar = 6 * (r + s) - 16 + Math.floor(2 * Math.sqrt(6 * (r + s) - 18));
        const qTwo = 6 * (r + s) - 22 + Math.floor(2 * Math.sqrt(6 * (r + s) - 24));
        const thresh = isBin ? qTwo : qStar;
        const inRange = q >= thresh && r <= q + 1 - s;
        const eps = oddBin && r === 6 ? q + 1 : oddBin && r === 7 ? 1 : 0;
        const nr = s;
        const nrMinus1 = (q * (q + 1) * (q + 1)) / 2 + ((q - 1) * s * (2 * q + 1 - s)) / 2 + eps;
        const radius = s === 0 ? r - 1 : r;

        const res = el('shell-result');
        if (inRange) {
          res.classList.add('figure-cool');
          res.classList.remove('figure-warm');
          res.innerHTML = 'Theorem 1.1 applies (<i>q</i> = ' + q + ' ≥ ' + thresh + '): radius ' + radius +
            ', <i>N</i><sub><i>r</i></sub> = ' + nr + ' MDS direction(s), <i>N</i><sub><i>r</i>−1</sub> = ' + nrMinus1.toLocaleString('en-US') + ' NMDS direction(s).';
        } else {
          res.classList.add('figure-warm');
          res.classList.remove('figure-cool');
          res.innerHTML = 'Below the uniform bound of Theorem 1.1 (<i>q</i> = ' + q + ' &lt; ' + thresh +
            '): the formulas below apply once <i>q</i> reaches ' + thresh + '.';
        }

        el('shell-rows').innerHTML =
          '<tr><td>Uniform threshold</td><td>' + (isBin ? '<i>Q</i><sup>(2)</sup><sub><i>r</i>,<i>s</i></sub> (char 2)' : '<i>Q</i>*<sub><i>r</i>,<i>s</i></sub> (general)') + '</td><td>' + thresh + '</td></tr>' +
          '<tr><td>Covering radius</td><td>' + (s === 0 ? '<i>r</i> − 1 (full projective line)' : '<i>r</i> (<i>s</i> ≥ 1 deleted points)') + '</td><td>' + radius + '</td></tr>' +
          '<tr><td>Weight-<i>r</i> shell <i>N</i><sub><i>r</i></sub> (MDS extensions)</td><td><i>s</i> (omitted curve points)</td><td>' + nr + '</td></tr>' +
          '<tr><td>Odd-binary Lucas increment <i>ε</i><sub><i>r</i>,<i>q</i></sub></td><td>' + (eps ? (r === 6 ? '<i>q</i> + 1 (binary <i>r</i> = 6, odd <i>m</i>)' : '1 (binary <i>r</i> = 7, odd <i>m</i>)') : '0') + '</td><td>' + eps + '</td></tr>' +
          '<tr><td>Weight-(<i>r</i>−1) shell <i>N</i><sub><i>r</i>−1</sub> (NMDS)</td><td><i>q</i>(<i>q</i>+1)²/2 + (<i>q</i>−1)<i>s</i>(2<i>q</i>+1−<i>s</i>)/2 + <i>ε</i><sub><i>r</i>,<i>q</i></sub></td><td>' + nrMinus1.toLocaleString('en-US') + '</td></tr>';
      }

      for (const b of el('sr-pick').querySelectorAll('button')) b.onclick = () => { r = Number(b.dataset.r); draw(); };
      for (const b of el('ss-pick').querySelectorAll('button')) b.onclick = () => { s = Number(b.dataset.s); draw(); };
      for (const b of el('sq-pick').querySelectorAll('button')) b.onclick = () => { q = Number(b.dataset.q); draw(); };

      current = {
        save: () => ({ scene, r, s, q }),
        restore: st => { r = st.r; s = st.s; q = st.q; draw(); },
      };
      draw();
    }

    if (scene === 'shells') runShells();
    else runCarrier();
  }

  return {
    show,
    save: () => current?.save(),
    restore(scene, s) { if (s && s.scene === scene) current?.restore(s); },
  };
}
