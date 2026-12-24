/* Skyline — accordeur à mémoire graphique */
'use strict';
(() => {
const $ = s => document.querySelector(s);
const cv = $('#trace'), ctx = cv.getContext('2d');

/* ================= Réglages ================= */
const DEF = { instr:'Bb', notation:'fr', acc:'mixte', a4:440, gate:-55, hold:true, smooth:true, grid:false, rail:true, lead:15, tune:true, tol:5, inertia:0.35, scale:'', tonic:'c', muteMic:true, gridW:1, traceW:3, vibAmp:3, vibDur:0.7, degOn:{ d1:true }, adjust:{}, colors:{},
              ranges:{ C:[48,84], Bb:[52,86], Eb:[56,92] },
              expFormat:'wide', expTheme:'dark', expGrid:true, expLabels:true };
let S = Object.assign({}, DEF);
try { Object.assign(S, JSON.parse(localStorage.getItem('skyline.settings') || localStorage.getItem('traceHauteur.settings') || '{}')); } catch (e) {}
S.ranges = Object.assign({}, DEF.ranges, S.ranges || {});
delete S.vspan;
const save = () => { try { localStorage.setItem('skyline.settings', JSON.stringify(S)); } catch (e) {} };

/* ================= Couleurs ================= */
// clé, nom affiché, valeur par défaut — chaque clé est aussi une variable CSS (--clé)
const COLORS = [
  ['Tracé', [['bg', 'Fond', '#2b2b2b'], ['fill', 'Surface sous le tracé', '#a3a3a3'], ['line', 'Ligne du tracé', '#111111'],
             ['sel', 'Sélection', '#ffffff'], ['grid', 'Lignes de notes', '#ffffff'], ['gridTxt', 'Noms sur les lignes', '#777777'], ['scaleLn', 'Lignes de la gamme', '#2b8cff']]],
  // degrés : clé d1 à d7 ; « x » = second son portant le même numéro (gammes de plus de 7 notes)
  ['Degrés de la gamme', [['d1', 'Tonique', null], ['d2', '2e degré', '#f5e04b'], ['d3', '3e degré', '#3ddc84'], ['d4', '4e degré', '#b18cff'],
              ['d5', '5e degré', '#ff5d6c'], ['d6', '6e degré', '#2fd6d0'], ['d7', '7e degré', '#ff7ad9'],
              ['d1x', '', '#c98a4b', 1], ['d2x', '', '#c5e06a', 1], ['d3x', '', '#8fe3b0', 1], ['d4x', '', '#8a6be0', 1],
              ['d5x', '', '#ff9a8f', 1], ['d6x', '', '#8fd9e6', 1], ['d7x', '', '#d6a0c8', 1]]],
  ['Accordeur', [['note', 'Nom de la note', '#ffffff'], ['inScale', 'Note dans la gamme', '#4da3ff'], ['tuned', 'Note juste', '#35d04f'], ['needle', 'Aiguille', '#ffffff'], ['gauge', 'Graduations', '#a0a0a0']]],
  ['Textes', [['txt', 'Valeurs (cents, Hz)', '#ffffff'], ['mute', 'Textes discrets', '#9a9a9a'], ['bub', 'Fond des messages', '#000000'],
              ['bubTxt', 'Texte des messages', '#ffffff'], ['warn', 'Alerte (écart en cents, Effacer)', '#ff8a80']]],
  ['Boutons', [['btn', 'Fond', '#3c3c3c'], ['btnB', 'Contour', '#4a4a4a'], ['btnTxt', 'Icône et texte', '#eeeeee'], ['on', 'Actif : fond', '#e8e8e8'],
               ['onTxt', 'Actif : texte', '#111111'], ['rec', 'Micro en écoute', '#c8322d']]],
  ['Échelle de hauteur', [['bar', 'Barre', '#e8e8e8'], ['track', 'Rail', '#1b1b1b']]],
  ['Fenêtres de réglages', [['dlg', 'Fond', '#333333'], ['dlgTxt', 'Texte', '#eeeeee'], ['accent', 'Curseurs et cases', '#0075ff'], ['meter', 'Niveau du micro', '#7bc47f']]]
];
const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const isHex = v => /^#[0-9a-f]{6}$/i.test(v);
const COL = {};                                // couleurs en vigueur (après ajustements)
// ajustements d'ensemble, de -100 à 100 (0 = neutre), appliqués à toutes les couleurs, export compris
const ADJUST = [['exposure', 'Exposition'], ['brilliance', 'Brillance'], ['highlights', 'Hautes lumières'], ['shadows', 'Ombres'],
  ['contrast', 'Contraste'], ['brightness', 'Luminosité'], ['black', 'Point noir'], ['saturation', 'Saturation'],
  ['vibrance', 'Vibrance'], ['warmth', 'Chaleur'], ['hue', 'Teinte']];
S.adjust = Object.assign({}, S.adjust);
function adjustColor(hex) {
  const a = k => Math.max(-1, Math.min(1, (+S.adjust[k] || 0) / 100));
  if (ADJUST.every(([k]) => !a(k))) return hex;
  const clip = v => Math.max(0, Math.min(1, v)), lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let c = rgb(hex).map(v => v / 255);
  const each = f => { c = c.map(v => clip(f(v))); };
  each(v => v * Math.pow(2, a('exposure')));
  each(v => Math.pow(v, Math.pow(2, -a('brilliance'))));                       // agit surtout sur les tons moyens
  let L = lum(c); each(v => v + 0.4 * a('highlights') * L * L);                // tons clairs
  L = lum(c); each(v => v + 0.4 * a('shadows') * (1 - L) * (1 - L));           // tons sombres
  const k = a('contrast'); each(v => (v - 0.5) * (k > 0 ? 1 + 1.5 * k : 1 + 0.85 * k) + 0.5);
  each(v => v + 0.35 * a('brightness'));
  const b = 0.4 * a('black'); each(v => b > 0 ? (v - b) / (1 - b) : v * (1 + b) - b);   // + : noirs plus profonds, − : noirs délavés
  const w = a('warmth'); c = [clip(c[0] * (1 + 0.3 * w)), c[1], clip(c[2] * (1 - 0.3 * w))];
  const h = a('hue') * Math.PI, cs = Math.cos(h), sn = Math.sin(h);
  if (h) {                                      // rotation de la teinte à luminosité constante
    const [r, g, bl] = c;
    c = [r * (.213 + cs * .787 - sn * .213) + g * (.715 - cs * .715 - sn * .715) + bl * (.072 - cs * .072 + sn * .928),
         r * (.213 - cs * .213 + sn * .143) + g * (.715 + cs * .285 + sn * .14) + bl * (.072 - cs * .072 - sn * .283),
         r * (.213 - cs * .213 - sn * .787) + g * (.715 - cs * .715 + sn * .715) + bl * (.072 + cs * .928 + sn * .072)].map(clip);
  }
  const mx = Math.max(...c), sat = mx ? (mx - Math.min(...c)) / mx : 0;
  const sa = a('saturation'), f = (sa > 0 ? 1 + 2 * sa : 1 + sa) * (1 + a('vibrance') * (1 - sat));   // vibrance : surtout les couleurs ternes
  L = lum(c); each(v => L + (v - L) * f);
  return '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
S.colors = Object.assign({}, S.colors);        // seules les couleurs modifiées sont mémorisées
// couleur complémentaire (teinte opposée, même clarté)
const complement = h => { const c = rgb(h), m = Math.max(...c) + Math.min(...c); return '#' + c.map(v => (m - v).toString(16).padStart(2, '0')).join(''); };
// couleur d'origine d'une clé ; la tonique suit la couleur des lignes de la gamme tant qu'elle n'a pas été choisie
function defColor(k) {
  if (k === 'd1') return complement(baseColor('scaleLn'));
  for (const [, list] of COLORS) for (const c of list) if (c[0] === k) return c[2];
}
const baseColor = k => isHex(S.colors[k]) ? S.colors[k] : defColor(k);   // avant ajustements d'ensemble
function applyColors() {
  for (const [, list] of COLORS) for (const [k] of list) {
    COL[k] = adjustColor(baseColor(k));
    document.documentElement.style.setProperty('--' + k, COL[k]);
  }
  document.querySelector('meta[name=theme-color]').content = COL.bg;
}
applyColors();
const alphaCol = (h, a) => `rgba(${rgb(h)},${a})`;
const mixCol = (h1, h2, f) => { const a = rgb(h1), b = rgb(h2); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f))})`; };

const TRANSP = { C:0, Bb:2, Eb:9 };            // note écrite = note réelle + TRANSP
const INSTR_LABEL = { C:'Ut', Bb:'Si♭', Eb:'Mi♭' };
const NAMES = {
  fr:{ sharp:['Do','Do♯','Ré','Ré♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'],
       flat:['Do','Ré♭','Ré','Mi♭','Mi','Fa','Sol♭','Sol','La♭','La','Si♭','Si'],
       mixte:['Do','Do♯','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'] },
  en:{ sharp:['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'],
       flat:['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'],
       mixte:['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'] }
};
const tr = () => TRANSP[S.instr] || 0;
const pc = n => ((n % 12) + 12) % 12;

/* ================= Gammes et modes (données : gammes.js) ================= */
const TONICS = ['c', 'c#', 'db', 'd', 'd#', 'eb', 'e', 'f', 'f#', 'gb', 'g', 'g#', 'ab', 'a', 'a#', 'bb', 'b'];
const NAT = [0, 2, 4, 5, 7, 9, 11];            // demi-tons de Do Ré Mi Fa Sol La Si
const LETTERS = { fr: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], en: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] };
const ACC = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯' };
const spelled = x => LETTERS[S.notation][x.letter] + (ACC[x.diff] || '');
function tonicObj(t) {
  const letter = 'cdefgab'.indexOf(t[0]), diff = t[1] === '#' ? 1 : t[1] === 'b' ? -1 : 0;
  return { letter, diff, pc: pc(NAT[letter] + diff) };
}
const CHROM = { sharp: [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], flat: [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] };   // lettre de chaque demi-ton
S.degOn = Object.assign({}, S.degOn);
let scale = null;                              // { name, tonic, notes:[{pc, letter, diff}], map } ou null
function buildScale() {
  scale = null;
  if (!TONICS.includes(S.tonic)) S.tonic = 'c';
  let g = null;
  for (const [, list] of GAMMES) g = g || list.find(x => x[0] === S.scale);
  if (!g) { S.scale = ''; return; }
  const tonic = tonicObj(S.tonic);
  const at = (l, p) => { l = ((l % 7) + 7) % 7; return { pc: p, letter: l, diff: pc(p - NAT[l] + 6) - 6 }; };
  const notes = g[2].map((iv, i) => {          // la lettre vient du degré ; lettre voisine au-delà du double dièse/bémol
    const p = pc(tonic.pc + iv);
    if (CHROM[g[3]]) return at(i ? CHROM[g[3]][p] : tonic.letter, p);
    const l = tonic.letter + (g[3] ? g[3][i] : i);
    let best = at(l, p);
    if (Math.abs(best.diff) > 2) for (const sh of [1, -1, 2, -2]) { const alt = at(l + sh, p); if (Math.abs(alt.diff) < Math.abs(best.diff)) best = alt; }
    return best;
  });
  // degré de chaque note : numéro (1 à 7) et altération par rapport à la gamme majeure
  const CD = { sharp: [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], flat: [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] }[g[3]];
  g[2].forEach((iv, i) => {
    const d = (CD ? CD[iv] : g[3] ? g[3][i] : i) % 7, alt = pc(iv - NAT[d] + 6) - 6;
    Object.assign(notes[i], { deg: d + 1, alt, label: (alt < 0 ? '♭'.repeat(-alt) : '♯'.repeat(alt)) + (d + 1) });
  });
  for (let d = 1; d <= 7; d++) notes.filter(x => x.deg === d).sort((a, b) => (d === 1 ? a !== notes[0] : 0) - (d === 1 ? b !== notes[0] : 0) || Math.abs(a.alt) - Math.abs(b.alt))
    .forEach((x, i) => { x.key = 'd' + d + (i ? 'x' : ''); });
  scale = { name: g[1], desc: g[3] === 'flat', tonic, notes, map: new Map(notes.map(x => [x.pc, x])) };
}
// couleur propre du degré de la note n si elle est activée, sinon null
const degCol = n => { const x = scale.map.get(pc(n)); return x && S.degOn[x.key] ? COL[x.key] : null; };
const inScale = n => !!scale && scale.map.has(pc(n));
const scaleTitle = () => scale ? spelled(scale.tonic) + ' ' + scale.name : '';
buildScale();

// une note de la gamme choisie s'écrit comme dans cette gamme (Ré♭ ou Do♯ selon le cas)
const noteName = n => inScale(n) ? spelled(scale.map.get(pc(n))) : NAMES[S.notation][S.acc][pc(n)];
// Do3 = do central en notation française, C4 en notation anglo-saxonne
const octave = n => Math.floor(n / 12) - (S.notation === 'fr' ? 2 : 1);
const fullName = n => noteName(n) + octave(n - (inScale(n) ? scale.map.get(pc(n)).diff : 0));

/* ================= Données ================= */
let cap = 1 << 16, T = new Float32Array(cap), M = new Float32Array(cap), N = 0;
function push(t, m) {
  if (N >= cap) {
    cap *= 2;
    const t2 = new Float32Array(cap); t2.set(T); T = t2;
    const m2 = new Float32Array(cap); m2.set(M); M = m2;
  }
  T[N] = t; M[N] = m; N++;
}
function lowerBound(t) { let lo = 0, hi = N; while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] < t) lo = mid + 1; else hi = mid; } return lo; }

/* ================= Audio / détection (YIN) ================= */
let actx = null, analyser = null, buf = null, stream = null;
let listening = false, recording = false, levelDb = -100;
const dArr = new Float32Array(2048);
let stable = NaN, cand = [], silence = 0;
const CONFIRM = 4;          // ≈ 55 ms à confirmer avant d'accepter un saut ou une attaque

async function startMic() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
  stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } });
  actx = new (window.AudioContext || window.webkitAudioContext)();
  const src = actx.createMediaStreamSource(stream);
  analyser = actx.createAnalyser();
  analyser.fftSize = 2048;
  src.connect(analyser);
  buf = new Float32Array(analyser.fftSize);
  listening = true;
}

function detect() {
  analyser.getFloatTimeDomainData(buf);
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  levelDb = 20 * Math.log10(rms + 1e-9);
  if (levelDb < S.gate) return NaN;
  const sr = actx.sampleRate, Wn = 1024;
  const tauMax = Math.min(Math.floor(sr / 45), buf.length - Wn - 1);
  const tauMin = Math.max(2, Math.floor(sr / 2200));
  dArr[0] = 1; let run = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < Wn; i++) { const v = buf[i] - buf[i + tau]; s += v * v; }
    run += s;
    dArr[tau] = run > 0 ? s * tau / run : 1;
  }
  let tau = -1;
  for (let t = tauMin; t < tauMax; t++) {
    if (dArr[t] < 0.15) { while (t + 1 < tauMax && dArr[t + 1] < dArr[t]) t++; tau = t; break; }
  }
  if (tau < 0) return NaN;
  // Erreur classique « octave trop basse » : si un creux presque aussi bon existe
  // à tau/2 ou tau/3, c'est lui le vrai fondamental.
  for (const k of [3, 2]) {
    const c0 = Math.round(tau / k);
    if (c0 - 2 < tauMin) continue;
    let best = c0;
    for (let t = c0 - 2; t <= c0 + 2; t++) if (dArr[t] < dArr[best]) best = t;
    if (dArr[best] < Math.max(0.2, dArr[tau] * 2.5)) { tau = best; break; }
  }
  if (tau < 2 || tau >= tauMax) return NaN;
  if (dArr[tau] > 0.12) return NaN;   // son trop peu périodique (souffle, attaque, chute)
  const a = dArr[tau - 1], b = dArr[tau], c = dArr[tau + 1];
  const den = a + c - 2 * b;
  const sh = den ? (a - c) / (2 * den) : 0;
  const f = sr / (tau + sh);
  if (!(f > 30 && f < 2500)) return NaN;
  return 69 + 12 * Math.log2(f / S.a4);
}
function filt(m) {
  if (!S.smooth) return m;
  if (m !== m) {                       // silence / son non périodique
    cand.length = 0;
    if (++silence >= 6) stable = NaN;  // ~85 ms de silence : la prochaine note devra être confirmée
    return NaN;
  }
  silence = 0;
  if (stable === stable && Math.abs(m - stable) < 0.9) { stable = m; cand.length = 0; return m; } // suite continue (vibrato, glissando)
  // valeur nouvelle ou isolée : on attend qu'elle se confirme
  if (cand.length && Math.abs(m - cand[cand.length - 1]) > 0.6) cand.length = 0;
  cand.push(m);
  if (cand.length >= CONFIRM) { stable = m; cand.length = 0; return m; }
  return NaN;                           // pas encore confirmée : on n'affiche rien (le tracé tient la note précédente)
}

/* ================= Guitare nylon (échantillons : guitare.js) ================= */
const OUT_GAIN = 0.7;                         // marge pour que les accords ne saturent pas
let pctx = null, gOut = null, gBufs = null, gReady = null;
const voices = [];                             // notes de guitare en cours : { n, t0, t1, src, g }
let playing = false;                           // lecture de la gamme entière
// décodage à l'avance, sans attendre le premier clic
async function loadGuitar() {
  if (gBufs || !window.GUITARE) return;
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  gBufs = Promise.all(GUITARE.map(async ([midi, cents, vol, b64]) => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const buf = await new Promise((ok, ko) => off.decodeAudioData(u8.buffer, ok, ko));
    // début réel du son : selon le navigateur, le décodage mp3 laisse un silence de quelques dizaines de ms
    const d = buf.getChannelData(0), n = Math.min(d.length, buf.sampleRate * 0.3);
    let peak = 0, on = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    while (on < n && Math.abs(d[on]) < peak * 0.05) on++;
    return { pitch: midi + cents / 100, vol, buf, skip: Math.max(0, on / buf.sampleRate - 0.001) };
  }));
  gBufs.then(b => { gReady = b; }, () => { gBufs = null; });
}
function wakeAudio() {                          // crée ou réveille la sortie son ; renvoie une promesse si elle dormait
  if (!pctx) {
    if (!listening) try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    pctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    // écrêtage doux sans retard (un compresseur ajouterait environ 6 ms) : linéaire, puis arrondi près du maximum
    gOut = pctx.createGain(); gOut.gain.value = OUT_GAIN;
    const lim = pctx.createWaveShaper(), curve = new Float32Array(4097), knee = 0.55;
    for (let i = 0; i <= 4096; i++) {
      const x = (i / 2048 - 1) * 4, a = Math.abs(x);        // entrée de -4 à 4
      curve[i] = Math.sign(x) * (a < knee ? a : knee + (0.97 - knee) * Math.tanh((a - knee) / (0.97 - knee)));
    }
    const pre = pctx.createGain(); pre.gain.value = 0.25; lim.curve = curve;
    gOut.connect(pre).connect(lim).connect(pctx.destination);
  }
  loadGuitar();
  return pctx.state !== 'running' ? pctx.resume() : null;
}
// iOS n'autorise le son qu'après un toucher complet : on le réveille au premier, pour que la harpe sonne ensuite
for (const t of ['touchend', 'click']) window.addEventListener(t, () => { if (scale && (!pctx || pctx.state !== 'running')) { const p = wakeAudio(); if (p) p.catch(() => {}); } });

function addVoice(n, t0, len, vol) {
  const m = n - tr() + 12 * Math.log2(S.a4 / 440);       // son réel de l'instrument, accordé sur le La de référence
  const s = gReady.reduce((a, b) => Math.abs(b.pitch - m) < Math.abs(a.pitch - m) ? b : a);
  const src = pctx.createBufferSource(), g = pctx.createGain(), t1 = t0 + len, v = s.vol * vol;
  src.buffer = s.buf; src.playbackRate.value = Math.pow(2, (m - s.pitch) / 12);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.001); g.gain.setValueAtTime(v, t1 - 0.3); g.gain.linearRampToValueAtTime(0, t1);
  src.connect(g).connect(gOut); src.start(t0, s.skip); src.stop(t1 + 0.02);
  voices.push({ n, t0, t1, src, g });
}
function damp(v) {                             // étouffe une note
  const t = pctx.currentTime;
  v.g.gain.cancelScheduledValues(t);
  if (v.t0 <= t) v.g.gain.setTargetAtTime(0, t, 0.02);
  try { v.src.stop(v.t0 <= t ? t + 0.15 : 0); } catch (e) {}
}

/* Cordes qui vibrent à l'écran : note -> { at : instant du pincement (ms), p : endroit pincé, 0 à 1 } */
const strings = new Map();
// une corde pincée (clic ou harpe) ; les autres continuent de résonner
function pluck(n, p, delay = 0, len = 1.8, vol = 1) {
  if (playing) stopGuitar();
  strings.set(n, { at: performance.now() + delay * 1000, p: Math.max(0.05, Math.min(0.95, p)) });
  const waking = wakeAudio();
  const go = () => {
    if (!gReady || pctx.state !== 'running') return;
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i].n === n || i < voices.length - 13) damp(voices.splice(i, 1)[0]);
    addVoice(n, pctx.currentTime + delay, len, vol);
  };
  if (!waking && gReady) go();
  else {                                        // tout premier son : attendre, mais ne pas jouer trop tard
    const t = performance.now();
    Promise.all([waking, gBufs]).then(() => { if (performance.now() - t < 1500) go(); }).catch(() => toast('Son de guitare indisponible'));
  }
}

async function guitar(notes, step, len) {      // notes écrites ; step : écart entre deux notes, len : durée de chacune (s)
  const resumed = wakeAudio();                 // dans le geste, exigé par iOS
  stopGuitar();
  const id = ++gId;
  const bufs = await gBufs; await resumed;
  if (!bufs || id !== gId) return false;
  const start = pctx.currentTime + 0.03;
  notes.forEach((n, i) => {
    addVoice(n, start + i * step, len, 1);
    strings.set(n, { at: performance.now() + (0.03 + i * step) * 1000, p: 0.3 });
  });
  return true;
}
let gId = 0;
function stopGuitar() {
  gId++; playing = false;
  if (!pctx) return;
  for (const v of voices.splice(0)) damp(v);
  strings.clear();
}
// note de guitare qui sonne (la dernière attaquée), ou null ; appelé à chaque image
function guitarNow() {
  if (!pctx || !voices.length) return null;
  const t = pctx.currentTime;
  for (let i = voices.length - 1; i >= 0; i--) if (voices[i].t1 + 0.15 < t) voices.splice(i, 1);
  if (!voices.length) { playing = false; return null; }
  let n = null;
  for (const v of voices) if (v.t0 <= t && t < v.t1) n = v.n;
  return n;
}
/* Une octave (montante, sauf la chromatique descendante), tonique comprise, au milieu de l'échelle affichée */
function mediumScale() {
  const [lo, hi] = S.ranges[S.instr];
  let base = Math.round((lo + hi) / 2 - 6);
  while (pc(base) !== scale.tonic.pc) base++;
  if (base - ((lo + hi) / 2 - 6) > 6) base -= 12;
  const ns = scale.notes.map(x => base + pc(x.pc - scale.tonic.pc));
  ns.push(base + 12);
  return scale.desc ? ns.reverse() : ns;
}
async function playScale() {
  if (playing) { stopGuitar(); return; }
  if (!scale) return;
  const p = guitar(mediumScale(), 0.42, 1.3); playing = true;
  try { if (!await p && !voices.length) playing = false; } catch (e) { playing = false; toast('Son de guitare indisponible'); }
}

/* ================= Vue ================= */
const appEl = $('#app');
let W = 0, H = 0, DPR = 1;
const px = e => e.clientX - appEl.getBoundingClientRect().left;   // abscisse dans le tracé (panneau ouvert ou non)
let recT = 0;                // temps enregistré (s), le chrono s'arrête en pause
let span = 10;               // secondes visibles
let follow = true, viewEnd = 0;
let sel = null, selMode = false;
let curM = NaN, lastM = NaN, needleC = 0, alphaNote = 0;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = appEl.clientWidth; H = appEl.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

// marge à droite du point où le tracé se crée (réglable, en % de la largeur)
const leadFrac = () => Math.max(0, Math.min(0.5, S.lead / 100 || 0));
const liveEnd = () => recT + leadFrac() * span;   // bord droit de l'écran quand on suit le direct
const maxSpan = () => Math.max(60, (recT * 1.05 + 2) / (1 - leadFrac()));
const viewRange = () => { const e = follow ? liveEnd() : viewEnd; return [e - span, e]; };

/* Construit le tracé (valeurs écrites) entre t0 et t1, échantillonné en `ncol` colonnes.
   Retourne des segments [x0,v0,x1,v1,...] avec x en fraction 0..1. */
function buildSegments(t0, t1, ncol, hold) {
  const segs = []; let mn = Infinity, mx = -Infinity;
  if (N === 0 || t1 <= t0) return { segs, mn, mx };
  const k = tr(), dur = t1 - t0;
  let i = lowerBound(t0);
  let carry = NaN;
  if (hold) for (let j = i - 1, lim = Math.max(0, i - 400000); j >= lim; j--) if (M[j] === M[j]) { carry = M[j] + k; break; }
  let cur = null, lastV = NaN;
  if (carry === carry && i < N) { cur = [0, carry]; lastV = carry; mn = mx = carry; }
  let col = -1, cF = NaN, cL = NaN, cMn = 0, cMx = 0, cX0 = 0, cX1 = 0, cn = 0, gapPending = false;
  const flush = () => {
    if (cn === 0) return;
    if (!cur) cur = [];
    else if (gapPending && hold && lastV === lastV) cur.push(cX0, lastV);   // marche après un silence
    gapPending = false;
    cur.push(cX0, cF);
    if (cn > 1) {
      const xm = (cX0 + cX1) / 2;
      if (cMx !== cF || cMn !== cF) { cur.push(xm, cMx, xm, cMn); }
      cur.push(cX1, cL);
    }
    lastV = cL; cn = 0;
  };
  let lastT = t0;
  for (; i < N && T[i] <= t1; i++) {
    lastT = T[i];
    const m = M[i];
    if (m !== m) {
      if (!hold) { flush(); if (cur && cur.length > 2) segs.push(cur); cur = null; }
      else { flush(); gapPending = true; }
      col = -1;
      continue;
    }
    const v = m + k, x = (T[i] - t0) / dur, c = Math.floor(x * ncol);
    if (v < mn) mn = v; if (v > mx) mx = v;
    if (c !== col) { flush(); col = c; cF = cL = cMn = cMx = v; cX0 = cX1 = x; cn = 1; }
    else { cL = v; cX1 = x; if (v < cMn) cMn = v; if (v > cMx) cMx = v; cn++; }
  }
  flush();
  if (cur) {
    if (hold && lastV === lastV) cur.push((lastT - t0) / dur, lastV);
    if (cur.length >= 2) segs.push(cur);
  }
  return { segs, mn, mx };
}

function drawTrace(g, segs, x0, w, yOf, bottom, fill, line, lw) {
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const s of segs) {
    if (s.length < 4) continue;
    g.beginPath();
    g.moveTo(x0 + s[0] * w, yOf(s[1]));
    for (let i = 2; i < s.length; i += 2) g.lineTo(x0 + s[i] * w, yOf(s[i + 1]));
    g.lineTo(x0 + s[s.length - 2] * w, bottom);
    g.lineTo(x0 + s[0] * w, bottom);
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.beginPath();
    g.moveTo(x0 + s[0] * w, yOf(s[1]));
    for (let i = 2; i < s.length; i += 2) g.lineTo(x0 + s[i] * w, yOf(s[i + 1]));
    g.strokeStyle = line; g.lineWidth = lw; g.stroke();
  }
}

function drawGauge(cents, alpha, note, noteCol) {
  const R = Math.max(70, Math.min(210, Math.min(W, H) * 0.2));
  const cx = W / 2, cy = Math.max(R + 70, H * 0.3);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'butt';
  for (let k = -5; k <= 5; k++) {
    const a = k * 20 * Math.PI / 180;
    const end = Math.abs(k) === 5, mid = k === 0;
    const r0 = R * (mid ? 0.98 : 1.0), len = R * (mid ? 0.17 : end ? 0.16 : 0.09);
    ctx.strokeStyle = alphaCol(COL.gauge, mid || end ? 1 : 0.82);
    ctx.lineWidth = mid ? 4 : end ? 5 : 2;
    const sx = Math.sin(a), sy = -Math.cos(a);
    ctx.beginPath(); ctx.moveTo(sx * r0, sy * r0); ctx.lineTo(sx * (r0 + len), sy * (r0 + len)); ctx.stroke();
  }
  // aiguille
  const a = Math.max(-52, Math.min(52, cents)) * 2 * Math.PI / 180;
  ctx.save();
  ctx.rotate(a);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COL.needle;
  const nw = R * 0.075, nh = R * 0.16, nr = R * 0.83;
  roundRect(ctx, -nw / 2, -nr - nh / 2, nw, nh, nw * 0.25); ctx.fill();
  ctx.restore();
  // nom de note
  if (note !== null) {
    ctx.globalAlpha = 0.35 + 0.65 * alpha;
    const name = noteName(note);
    const base = name.replace(/[♯♭]+/, ''), acc = name.match(/[♯♭]+/);
    const na = acc ? acc[0].length : 0;      // un ou deux signes d'altération
    let fs = R * 0.78;
    ctx.font = `600 ${fs}px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Helvetica,Arial,sans-serif`;
    let wb = ctx.measureText(base).width;
    const maxW = R * 1.45;
    if (wb + na * fs * 0.35 > maxW) { fs *= maxW / (wb + na * fs * 0.35); ctx.font = ctx.font.replace(/[\d.]+px/, fs + 'px'); wb = ctx.measureText(base).width; }
    const accW = na * fs * 0.38;
    const x0 = -(wb + accW) / 2;
    ctx.fillStyle = noteCol; ctx.textBaseline = 'alphabetic';
    ctx.fillText(base, x0, fs * 0.36);
    if (acc) {
      ctx.font = ctx.font.replace(/[\d.]+px/, (fs * 0.55) + 'px');
      ctx.fillText(acc[0], x0 + wb + fs * 0.02, -fs * 0.12);
    }
  }
  ctx.restore();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

const plotBox = () => { const top = H * 0.1, bot = H - 74; return { top, bot, ph: bot - top }; };

/* Aiguille : une masse freinée (amortissement critique), qui rejoint la hauteur sans trembler ni dépasser.
   S.inertia = temps (s) pour faire 90 % du chemin. */
let shownNote = null, needleV = 0, needleT = 0, needleWm = NaN, needleN = null;
// près du quart de ton, garde la note affichée jusqu'à 55 cents pour ne pas osciller entre deux noms
const heldNote = wm => (shownNote === null || Math.abs(wm - shownNote) > 0.55) ? (shownNote = Math.round(wm)) : shownNote;
function moveNeedle(voiced, wm, note, cents) {
  const now = performance.now(), dt = Math.min(0.1, (now - needleT) / 1000); needleT = now;
  if (!voiced) { needleV = 0; needleWm = NaN; return; }          // silence : l'aiguille reste où elle est
  // la hauteur a glissé vers la note voisine : même hauteur, donc l'aiguille passe de l'autre côté du cadran
  if (needleN !== null && note !== needleN && Math.abs(wm - needleWm) < 0.6) needleC -= (note - needleN) * 100;
  needleWm = wm; needleN = note;
  const w = 3.9 / S.inertia, x = needleC - cents, k = needleV + w * x, e = Math.exp(-w * dt);
  needleC = cents + (x + k * dt) * e;
  needleV = (needleV - w * k * dt) * e;
}

/* Justesse : 0 = loin de la note, 1 = juste (couleur pleine) */
const TUNE_FAR = 45;                            // la couleur commence à apparaître sous 45 cents d'écart
let tuneAmt = 0, inTune = false, tuneNote = null;
const tuneLevel = (c, was) => {
  const a = Math.abs(c);
  return a <= S.tol + (was ? 2 : 0) ? 1 : Math.max(0, (TUNE_FAR - a) / (TUNE_FAR - S.tol)) * 0.85;
};
// hors gamme : couleur normale ; dans la gamme : bleu, puis vert à mesure qu'elle devient juste
const noteColor = (f, blue, outside) => {
  const base = blue ? COL.inScale : COL.note;
  return S.tune && !outside ? mixCol(base, COL.tuned, f) : base;
};
function updateTune(voiced, note, cents) {
  if (!voiced) return;                          // silence : la dernière couleur reste, estompée
  const lvl = tuneLevel(cents, inTune && note === tuneNote);   // petite marge pour ne pas clignoter à la limite
  inTune = lvl === 1; tuneNote = note;
  tuneAmt += (lvl - tuneAmt) * 0.25;
  if (Math.abs(lvl - tuneAmt) < 0.01) tuneAmt = lvl;
}

function vScale() {
  const { bot, ph } = plotBox(), [lo, hi] = S.ranges[S.instr], vLo = lo - 0.5, vSpan = hi - lo + 1;
  return { vLo, vSpan, yOf: v => bot - (v - vLo) / vSpan * ph };
}
// ligne de la gamme sous le pointeur (note écrite), ou null
function lineAt(y, tol) {
  if (!scale) return null;
  const { yOf } = vScale(), top = plotBox().top - 40;
  let best = null, d = tol;
  for (let n = 0; n <= 130; n++) {
    if (!inScale(n)) continue;
    const yn = yOf(n), e = Math.abs(yn - y);
    if (yn >= top && yn <= H && e <= d) { d = e; best = n; }
  }
  return best;
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
  const [t0, t1] = viewRange();
  const { segs, mn, mx } = buildSegments(t0, t1, Math.round(W * 1.5), S.hold);

  // échelle verticale FIXE (réglable par instrument) : aucun changement d'échelle pendant le défilement
  const { top: plotTop, bot: plotBot, ph } = plotBox();
  const { vLo, vSpan, yOf } = vScale();

  // pendant un réglage de l'échelle, les notes s'affichent même si les lignes sont désactivées
  // avec une gamme, les autres notes n'apparaissent que si le bouton « Lignes de notes » est activé
  if (S.grid || !scale && (vsDrag || performance.now() < vsUntil || colorsOpen())) drawGrid(ctx, railRight(), W, plotTop - 40, H, yOf, vLo - 2, vLo + vSpan * (H / ph) + 2, ph / vSpan, alphaCol(COL.grid, .13), alphaCol(COL.grid, .28), COL.gridTxt, 11, !scale);

  drawTrace(ctx, segs, 0, W, yOf, H + 4, COL.fill, COL.line, S.traceW);

  guitarNow();                                  // retire les notes terminées
  if (scale) drawScaleLines(ctx, railRight(), W, plotTop - 40, H, yOf, curM === curM ? Math.round(curM + tr()) : null);

  // sélection
  if (sel) {
    const a = Math.min(sel.a, sel.b), b = Math.max(sel.a, sel.b);
    const xa = (a - t0) / (t1 - t0) * W, xb = (b - t0) / (t1 - t0) * W;
    if (xb > 0 && xa < W) {
      ctx.fillStyle = alphaCol(COL.sel, .16); ctx.fillRect(xa, 0, xb - xa, H);
      ctx.fillStyle = alphaCol(COL.sel, .75); ctx.fillRect(xa - 1, 0, 2, H); ctx.fillRect(xb - 1, 0, 2, H);
    }
  }

  // jauge + note
  const voiced = curM === curM;
  const wm = (voiced ? curM : lastM) + tr();
  let note = null, cents = 0;
  if (wm === wm) { note = heldNote(wm); cents = (wm - note) * 100; }
  moveNeedle(voiced, wm, note, cents);
  alphaNote += ((voiced ? 1 : 0) - alphaNote) * 0.15;
  updateTune(voiced, note, cents);
  if (colorsOpen() && !voiced && !recording) {                     // aperçu animé pendant le choix des couleurs
    const dc = 45 * Math.sin(performance.now() / 1300);
    drawGauge(dc, 1, note === null ? 69 + tr() : note, noteColor(tuneLevel(dc, false), Math.floor(performance.now() / 8168) % 2 === 1));
  } else drawGauge(needleC, 0.25 + 0.75 * alphaNote, note, noteColor(tuneAmt, inScale(note), !!scale && !inScale(note)));

  // lectures
  if (voiced) {
    const c = Math.round(cents);
    roCents.textContent = (c >= 0 ? '+' : '-') + String(Math.abs(c)).padStart(2, '0');
    roHz.textContent = (S.a4 * Math.pow(2, (curM - 69) / 12)).toFixed(1);
  } else if (!listening || !recording) { roCents.textContent = '–'; roHz.textContent = '–'; }

  // repère temps quand on n'est pas en direct
  if (!follow && recT > 0) {
    ctx.fillStyle = alphaCol(COL.bub, .55);
    const txt = fmtTime(t0) + ' → ' + fmtTime(t1);
    ctx.font = '12px -apple-system,Helvetica,Arial,sans-serif';
    const tw = ctx.measureText(txt).width;
    roundRect(ctx, W / 2 - tw / 2 - 10, plotBot - 30, tw + 20, 22, 11); ctx.fill();
    ctx.fillStyle = COL.bubTxt; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, W / 2, plotBot - 19); ctx.textAlign = 'left';
  }
}

/* Gamme choisie : seulement les lignes de ses notes, par-dessus le tracé ; tonique plus marquée, note jouée en couleur */
/* Corde vibrante : somme des premiers modes d'une corde pincée au point p, qui s'amortissent.
   Renvoie false quand elle est (presque) immobile. */
const STILL = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
function drawString(g, x0, x1, y, s, amp, width) {
  const t = (performance.now() - s.at) / 1000;
  if (t < 0 || STILL || !amp) return false;
  const r = 3 / S.vibDur;                       // amortissement : il reste 5 % de l'amplitude au bout de la durée réglée
  const K = [1, 2, 3, 4], w = K.map(k => Math.sin(k * Math.PI * s.p) / (k * k));
  const norm = amp / Math.max(...[.1, .2, .3, .4, .5, .6, .7, .8, .9].map(u => Math.abs(K.reduce((a, k, i) => a + w[i] * Math.sin(k * Math.PI * u), 0))));
  const c = K.map((k, i) => norm * w[i] * Math.cos(2 * Math.PI * 6.5 * k * t) * Math.exp(-t * r * (0.6 + 0.4 * k)));
  const env = amp * 0.85 * Math.exp(-t * r), L = x1 - x0, N = Math.max(24, Math.round(L / 14));
  // halo : la zone balayée par la corde, comme le flou d'une vraie corde
  g.globalAlpha = 0.22; g.beginPath(); g.moveTo(x0, y);
  for (let i = 1; i <= N; i++) g.lineTo(x0 + L * i / N, y - env * Math.sin(Math.PI * i / N));
  for (let i = N - 1; i > 0; i--) g.lineTo(x0 + L * i / N, y + env * Math.sin(Math.PI * i / N));
  g.closePath(); g.fillStyle = g.strokeStyle; g.fill(); g.globalAlpha = 1;
  g.lineWidth = width; g.beginPath(); g.moveTo(x0, y);
  for (let i = 1; i <= N; i++) { let d = 0; for (let k = 0; k < 4; k++) d += c[k] * Math.sin((k + 1) * Math.PI * i / N); g.lineTo(x0 + L * i / N, y - d); }
  g.stroke();
  return true;
}

function drawScaleLines(g, x0, x1, yTop, yBot, yOf, cur) {
  g.save();
  const now = performance.now(), amp = S.vibAmp;
  for (const [n, s] of strings) if (now - s.at > S.vibDur * 1100) strings.delete(n);
  g.font = '600 11px -apple-system,Helvetica,Arial,sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let lastY = Infinity; const names = [];
  const line = n => {
    const y = yOf(n), on = n === cur, tonic = pc(n) === scale.tonic.pc, w = S.gridW * (tonic ? 2.5 : 1.25);
    const s = strings.get(n), ring = s && performance.now() >= s.at;
    const own = degCol(n);                     // un degré coloré garde sa couleur, même joué ou pincé
    g.strokeStyle = own || (on || ring ? COL.inScale : COL.scaleLn);
    if (!(ring && drawString(g, x0, x1, y, s, amp, w + (on ? 3 : 1)))) {
      g.lineWidth = w + (on || ring ? 3 : 0);
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    }
    if (!on && lastY - y < 13) return;         // pas de noms superposés
    lastY = y;
    names.push([tonic ? fullName(n) : noteName(n), y, own || (on || ring ? COL.inScale : COL.scaleLn)]);
  };
  for (let n = 0; n <= 130; n++) { const y = yOf(n); if (inScale(n) && y >= yTop && y <= yBot) line(n); }
  for (const [txt, y, col] of names) {          // noms sur une pastille, lisibles même avec des lignes épaisses
    g.fillStyle = COL.bg; roundRect(g, x0 + 2, y - 7, g.measureText(txt).width + 8, 14, 3); g.fill();
    g.fillStyle = col; g.fillText(txt, x0 + 6, y + 0.5);
  }
  g.restore();
}

function drawGrid(g, x0, x1, yTop, yBot, yOf, lo, hi, pxPerSemi, cLine, cStrong, cText, fs, labels = true, lwScale = 1) {
  g.save();
  g.font = `${fs}px -apple-system,Helvetica,Arial,sans-serif`;
  g.textBaseline = 'middle';
  const every = pxPerSemi >= 13 ? 1 : pxPerSemi >= 5 ? 0 : -1; // 1: tous, 0: naturelles, -1: seulement les Do
  for (let n = Math.ceil(lo); n <= Math.floor(hi); n++) {
    const p = pc(n), natural = [0, 2, 4, 5, 7, 9, 11].includes(p);
    if (every === 0 && !natural) continue;
    if (every === -1 && p !== 0) continue;
    const y = yOf(n);
    if (y < yTop || y > yBot) continue;
    g.strokeStyle = p === 0 ? cStrong : cLine;
    g.lineWidth = (p === 0 ? 1.5 : 1) * S.gridW * (labels ? 1 : lwScale);
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    if (labels && (pxPerSemi >= 9 || natural || p === 0)) {
      g.fillStyle = cText;
      g.fillText(p === 0 || every <= 0 ? fullName(n) : noteName(n), x0 + 6, y - fs * 0.55);
    }
  }
  g.restore();
}

function fmtTime(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), r = s - m * 60;
  return m ? `${m}:${r.toFixed(0).padStart(2, '0')}` : `${r.toFixed(1)} s`;
}
function fmtSpan(s) {
  if (s < 10) return s.toFixed(1) + ' s';
  if (s < 60) return Math.round(s) + ' s';
  const m = Math.floor(s / 60), r = Math.round(s - m * 60);
  return r ? `${m} min ${String(r).padStart(2, '0')}` : `${m} min`;
}

/* ================= Page immobile (iPad, iPhone) =================
   Touchers rapprochés, pincement ou clavier qui se referme : iOS peut décaler ou zoomer la page entière. */
{
  const noPassive = { passive: false };
  // sur le tracé et l'échelle, l'appli gère tous les gestes elle-même (les « pointer events » arrivent quand même)
  for (const el of [cv, $('#vscale')]) el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, noPassive);
  // ailleurs : laisser défiler seulement ce qui en a besoin
  document.addEventListener('touchmove', e => {
    if (e.target.type === 'range') return;
    let el = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) { if (e.touches.length === 1) return; break; }
      el = el.parentElement;
    }
    if (e.cancelable) e.preventDefault();
  }, noPassive);
  for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), noPassive);
  // si la page a quand même bougé, la remettre en place (sauf pendant la saisie au clavier)
  const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT' && /search|text|number/.test(a.type); };
  const home = () => {
    if (typing()) return;
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    for (const el of [document.documentElement, document.body, appEl]) if (el.scrollTop || el.scrollLeft) el.scrollTop = el.scrollLeft = 0;
  };
  document.addEventListener('scroll', home, true);
  document.addEventListener('focusout', () => { setTimeout(home, 50); setTimeout(home, 400); });
  for (const t of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(t, () => setTimeout(home, 100));
  if (window.visualViewport) visualViewport.addEventListener('scroll', home);
}

/* ================= Boucle ================= */
const roCents = $('#roCents'), roHz = $('#roHz'), zoomLbl = $('#zoomLbl');
let lastNow = performance.now(), lastAn = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
  if (listening) {
    if (recording) recT += dt;
    if (now - lastAn >= 14) {
      lastAn = now;
      let m = detect();
      if (recording) {
        if (S.muteMic && voices.some(v => pctx.currentTime >= v.t0)) m = NaN;   // ne pas tracer la guitare de l'appli
        m = filt(m);
        push(recT, m);
        curM = m; if (m === m) lastM = m;
      } else curM = NaN;
    }
  }
  if (appEl.clientWidth !== W || appEl.clientHeight !== H) resize();   // panneau ouvert, replié ou en mouvement
  updateUI();
  render();
  requestAnimationFrame(frame);
}

let uiCache = '';
function updateUI() {
  const key = [span.toFixed(2), follow, selMode, recording, S.instr, !!sel, S.ranges[S.instr], S.notation, S.acc, S.rail, S.scale, S.tonic, playing, S.grid].join('|');
  if (key === uiCache) return; uiCache = key;
  zoomLbl.textContent = fmtSpan(span);
  $('#btnLive').hidden = follow;
  updateRail(); if (dS.open) fillRange();
  $('#btnLines').classList.toggle('on', S.grid); $('#btnLines').setAttribute('aria-pressed', S.grid);
  $('#btnLines').title = (S.grid ? 'Masquer' : 'Afficher') + (scale ? ' les lignes des autres notes' : ' les lignes de notes');
  $('#btnScale').textContent = scaleTitle() || 'Gamme…';
  $('#btnScale').classList.toggle('on', !!scale); $('#btnScale').title = scaleTitle() || 'Choisir une gamme ou un mode';
  $('#btnDeg').hidden = !scale; if (!degPop.hidden) { if (scale) fillDeg(); else showDeg(false); }
  $('#btnPlay').hidden = !scale; $('#btnPlay').classList.toggle('playing', playing);
  $('#btnPlay').title = playing ? 'Arrêter' : 'Écouter la gamme (guitare)';
  $('#btnSel').classList.toggle('on', selMode);
  document.body.classList.toggle('selmode', selMode);
  $('#btnRec').classList.toggle('rec', recording);
  document.querySelectorAll('.instr button').forEach(b => b.classList.toggle('on', b.dataset.instr === S.instr));
}

/* ================= Interactions ================= */
function setSpan(ns, anchorFrac) {
  ns = Math.max(1, Math.min(maxSpan(), ns));
  if (follow) { span = ns; return; }
  const [t0] = viewRange();
  const ta = t0 + anchorFrac * span;
  span = ns;
  viewEnd = ta + (1 - anchorFrac) * span;
  clampView();
}
function clampView() {
  if (follow) return;
  if (viewEnd >= liveEnd()) { viewEnd = liveEnd(); if (recording) follow = true; }
  viewEnd = Math.max(viewEnd, Math.min(recT, span * 0.1));
}
function unfollow() { if (follow) { viewEnd = liveEnd(); follow = false; } }
const timeAtX = x => { const [t0, t1] = viewRange(); return Math.max(0, Math.min(recT, t0 + x / W * (t1 - t0))); };

// ancre des zooms : la fin du tracé si elle est visible, sinon le bord droit
const tipFrac = () => { const [t0] = viewRange(); return Math.max(0, Math.min(1, (recT - t0) / span)); };
$('#btnZoomIn').onclick = () => setSpan(span / 1.6, tipFrac());
$('#btnZoomOut').onclick = () => setSpan(span * 1.6, tipFrac());
$('#btnAll').onclick = () => { span = Math.max(2, recording ? recT / (1 - leadFrac()) : recT); follow = !recording ? false : true; viewEnd = recT; };
$('#btnLive').onclick = () => { follow = true; };
$('#btnSel').onclick = () => {
  selMode = !selMode;
  if (selMode) { unfollow(); toast('Glissez sur le tracé pour choisir un passage'); }
};
document.querySelectorAll('.instr button').forEach(b => b.onclick = () => { stopGuitar(); S.instr = b.dataset.instr; save(); if (dS.open) fillRange(); });

$('#btnRec').onclick = async () => {
  try {
    if (!listening) { await startMic(); recording = true; follow = true; requestWake(); }
    else { recording = !recording; if (actx.state === 'suspended') await actx.resume(); if (recording) { follow = follow || true; requestWake(); } }
    $('#hint').classList.add('gone');
  } catch (e) {
    toast('Micro inaccessible : ' + (e.message || e.name));
  }
};

// harpe : pince chaque corde franchie entre l'ancienne et la nouvelle position, dans l'ordre et au bon moment
function harpTo(g, e) {
  const { yOf } = vScale(), y0 = g.y, y1 = e.clientY, top = plotBox().top - 40;
  if (y1 === y0) return;
  const p = (px(e) - railRight()) / (W - railRight()), dt = Math.min(0.012, Math.max(0, e.timeStamp - g.ts) / 1000), hit = [];
  for (let n = 0; n <= 130; n++) {
    if (!inScale(n) || n === g.first) continue;
    const y = yOf(n);
    if (y >= top && y <= H && (y1 > y0 ? y > y0 && y <= y1 : y < y0 && y >= y1)) hit.push([(y - y0) / (y1 - y0), n]);
  }
  for (const [f, n] of hit.sort((a, b) => a[0] - b[0])) pluck(n, p, f * dt, 2.4, 0.6);
  if (g.first !== null && Math.abs(yOf(g.first) - y1) > g.tol) g.first = null;   // la première corde peut être repincée
  g.y = y1; g.ts = e.timeStamp;
}

// pointeurs : glisser = parcourir (ou jouer de la harpe, en travers des lignes d'une gamme), pincer = zoomer, mode sélection = choisir un passage
const ptrs = new Map(); let gesture = null;
/* Accords (iPhone, iPad) : avec une gamme, chaque doigt pince sa corde, et peut glisser comme sur une harpe.
   Deux doigts qui s'écartent ou se rapprochent à l'horizontale restent un zoom. */
const TOUCH_TOL = 22;
function strike(p, len = 2.4, vol = 0.85) {
  if (p.played) return;
  p.played = true;
  const n = lineAt(p.sy, TOUCH_TOL);
  if (n === null) return;
  for (const q of ptrs.values()) if (q !== p && q.n === n && performance.now() - q.at < 80) return;   // deux doigts sur la même corde
  p.n = n; p.at = performance.now();
  pluck(n, (p.x - appEl.getBoundingClientRect().left - railRight()) / (W - railRight()), 0, len, vol);
}
function hush(p) {                             // le geste n'était pas une note : l'étouffer
  if (p.n === null) return;
  for (let i = voices.length - 1; i >= 0; i--) if (voices[i].n === p.n) damp(voices.splice(i, 1)[0]);
  strings.delete(p.n); p.n = null;
}
function startPinch() {
  const [p, q] = [...ptrs.values()];
  unfollow();
  gesture = { type: 'pinch', d: Math.hypot(p.x - q.x, p.y - q.y), span, mid: (p.x + q.x) / 2 - appEl.getBoundingClientRect().left, end: viewEnd };
}
function chordMove(p, e) {
  const two = [...ptrs.values()];
  if (two.length === 2 && !two[0].harp && !two[1].harp) {
    const [a, b] = two, dx = Math.abs(Math.abs(a.x - b.x) - Math.abs(a.sx - b.sx)), dy = Math.abs(a.y - a.sy) + Math.abs(b.y - b.sy);
    if (dx > 26 && dx > 1.5 * dy) {             // c'était un zoom : étouffer les deux notes
      two.forEach(hush);
      startPinch(); return;
    }
  }
  if (!p.harp && Math.abs(e.clientY - p.sy) > 12 && Math.abs(e.clientY - p.sy) > Math.abs(e.clientX - p.sx)) p.harp = { y: p.sy, ts: p.ts, first: p.n, tol: 12 };
  if (p.harp) harpTo(p.harp, e);
}
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, ts: e.timeStamp, n: null, at: 0, played: false, harp: null };
  ptrs.set(e.pointerId, p);
  if (ptrs.size === 1) {
    if (selMode) { const t = timeAtX(px(e)); sel = { a: t, b: t }; gesture = { type: 'sel' }; }
    else gesture = { type: 'tap', x: e.clientX, y: e.clientY, ts: e.timeStamp, p };     // devient défilement ou harpe dès que le doigt bouge
    // au doigt, la corde sonne dès le contact ; si le geste devient un défilement, elle est étouffée
    if (scale && gesture.type === 'tap' && e.pointerType === 'touch') strike(p);
  } else if (scale && gesture && ['tap', 'harp', 'chord'].includes(gesture.type)) {
    if (gesture.type === 'tap') strike(gesture.p);
    else if (gesture.type === 'harp') for (const q of ptrs.values()) if (q !== p) { q.harp = gesture; q.played = true; }
    if (gesture.type !== 'chord') gesture = { type: 'chord' };
    strike(p);
  } else if (ptrs.size === 2) startPinch();
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) {                // survol à la souris : la main signale une ligne jouable
    if (e.pointerType === 'mouse') document.body.classList.toggle('online', !selMode && lineAt(e.clientY, 7) !== null);
    return;
  }
  const p = ptrs.get(e.pointerId); p.x = e.clientX; p.y = e.clientY;
  if (!gesture) return;
  if (gesture.type === 'chord') { chordMove(p, e); return; }
  if (gesture.type === 'tap') {
    const dx = Math.abs(e.clientX - gesture.x), dy = Math.abs(e.clientY - gesture.y);
    if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 5 : scale ? 12 : 9)) return;
    if (scale && dy > dx) {                     // départ vertical : harpe jusqu'au relâchement
      const tol = e.pointerType === 'mouse' ? 7 : 12, first = p.played ? p.n : lineAt(gesture.y, tol);
      if (first !== null && !p.played) pluck(first, (px(e) - railRight()) / (W - railRight()), 0, 2.4, 0.6);
      gesture = { type: 'harp', y: gesture.y, ts: gesture.ts, first, tol }; document.body.classList.add('harp');
    } else { hush(p); unfollow(); gesture = { type: 'pan', x: e.clientX, end: viewEnd }; document.body.classList.add('panning'); }
  }
  if (gesture.type === 'harp') { harpTo(gesture, e); return; }
  if (gesture.type === 'sel') sel.b = timeAtX(px(e));
  else if (gesture.type === 'pan') { viewEnd = gesture.end - (e.clientX - gesture.x) * span / W; clampView(); }
  else if (gesture.type === 'pinch' && ptrs.size >= 2) {
    const [p, q] = [...ptrs.values()];
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    const f = gesture.mid / W;
    const ta = gesture.end - gesture.span + f * gesture.span;
    span = Math.max(1, Math.min(maxSpan(), gesture.span * gesture.d / Math.max(10, d)));
    viewEnd = ta + (1 - f) * span; clampView();
  }
});
const endPtr = e => {
  ptrs.delete(e.pointerId);
  if (gesture && gesture.type === 'tap' && e.type === 'pointerup') {
    const touch = e.pointerType !== 'mouse', n = touch ? null : lineAt(gesture.y, 7);
    if (touch) strike(gesture.p);
    if (n !== null) pluck(n, (px(e) - railRight()) / (W - railRight()));
  }
  document.body.classList.remove('panning', 'harp');
  if (gesture && gesture.type === 'sel') {
    if (Math.abs(sel.b - sel.a) < 0.05) sel = null;
    else { selMode = false; toast('Passage sélectionné : ' + fmtSpan(Math.abs(sel.b - sel.a)) + ' — Exporter pour en faire une carte'); }
  }
  if (ptrs.size === 0) gesture = null;
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);

// ⌘ + molette : échelle de hauteur, centrée sur la note sous le pointeur
let vsUntil = 0, vsWheel = null, vsSaveT = 0, lastCmdWheel = -1e9;
function wheelRange(e) {
  const now = performance.now(), { bot, ph } = plotBox(), r = S.ranges[S.instr];
  if (!vsWheel || vsWheel.r !== r || now - vsWheel.at > 500) vsWheel = { a: r[0] - 0.5, b: r[1] + 0.5 };
  const w = vsWheel, h0 = w.b - w.a;
  const f = Math.max(0, Math.min(1, (bot - e.clientY) / ph)), v = w.a + f * h0;
  const dy = (e.deltaY || e.deltaX) * (e.deltaMode ? 16 : 1);
  const h = Math.max(V_GAP + 1, Math.min(V_MAX - V_MIN + 1, h0 * Math.exp(Math.max(-120, Math.min(120, dy)) * 0.0025)));
  w.a = Math.max(V_MIN - 0.5, Math.min(V_MAX + 0.5 - h, v - f * h)); w.b = w.a + h;
  const lo = Math.min(V_MAX - V_GAP, Math.round(w.a + 0.5)), hi = Math.min(V_MAX, Math.max(lo + V_GAP, Math.round(w.b - 0.5)));
  w.r = S.ranges[S.instr] = [lo, hi]; w.at = now;
  vsUntil = now + 900;                       // noms des notes affichés le temps du réglage
  clearTimeout(vsSaveT); vsSaveT = setTimeout(save, 300);
}
function cmdWheel(e) {
  const now = performance.now();
  if (e.metaKey) { lastCmdWheel = now; if (!vsDrag) wheelRange(e); return true; }
  if (now - lastCmdWheel < 150) { lastCmdWheel = now; return true; }   // élan du trackpad après avoir relâché ⌘
  return false;
}
$('#vscale').addEventListener('wheel', e => { e.preventDefault(); cmdWheel(e); }, { passive: false });

cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (cmdWheel(e)) return;
  const ax = px(e) / W;
  if (e.ctrlKey) setSpan(span * Math.exp(e.deltaY * 0.01), follow ? 1 : ax);
  else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { unfollow(); viewEnd += e.deltaX * span / W; clampView(); }
  else setSpan(span * Math.exp(e.deltaY * 0.0025), follow ? 1 : ax);
}, { passive: false });

document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape' && !degPop.hidden) { showDeg(false); return; }
  if (e.key === 'Escape' && dS.open) { dS.close(); return; }
  if (e.target.closest && e.target.closest('#side,#degPop')) return;
  if (e.key === ' ') { e.preventDefault(); $('#btnRec').click(); }
  else if (e.key === '+' || e.key === '=') setSpan(span / 1.6, tipFrac());
  else if (e.key === '-' || e.key === '_') setSpan(span * 1.6, tipFrac());
  else if (e.key === 'ArrowLeft') { unfollow(); viewEnd -= span * 0.2; clampView(); }
  else if (e.key === 'ArrowRight') { unfollow(); viewEnd += span * 0.2; clampView(); }
  else if (e.key === 'a' || e.key === 'A') $('#btnAll').click();
  else if (e.key === 's' || e.key === 'S') $('#btnSel').click();
  else if (e.key === 'Escape') { sel = null; selMode = false; }
  else if (e.key === 'l' || e.key === 'L') follow = true;
});

/* ================= Échelle de hauteur à l'écran =================
   Deux poignées (note la plus aiguë / la plus grave) ; la barre entre les deux décale l'ensemble. */
const V_MIN = 30, V_MAX = 100, V_GAP = 6;      // étendue réglable et écart minimal, en demi-tons
const vsEl = $('#vscale'), vsBar = $('#vsBar'), vsHi = $('#vsHi'), vsLo = $('#vsLo');
let vsDrag = null;
const railRight = () => S.rail ? vsEl.getBoundingClientRect().right - appEl.getBoundingClientRect().left : 0;
function updateRail() {
  vsEl.hidden = !S.rail;
  const [lo, hi] = S.ranges[S.instr], pct = n => (V_MAX - n) / (V_MAX - V_MIN) * 100;
  vsBar.style.top = pct(hi) + '%'; vsBar.style.height = (pct(lo) - pct(hi)) + '%';
  for (const [el, n, a, b] of [[vsHi, hi, lo + V_GAP, V_MAX], [vsLo, lo, V_MIN, hi - V_GAP]]) {
    el.style.top = pct(n) + '%'; el.firstElementChild.textContent = fullName(n);
    el.setAttribute('aria-valuemin', a); el.setAttribute('aria-valuemax', b);
    el.setAttribute('aria-valuenow', n); el.setAttribute('aria-valuetext', fullName(n));
  }
}
function moveRange(part, lo, hi, d) {          // d : déplacement en demi-tons à partir de [lo, hi]
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  if (part === 'hi') hi = lim(hi + d, lo + V_GAP, V_MAX);
  else if (part === 'lo') lo = lim(lo + d, V_MIN, hi - V_GAP);
  else { d = lim(d, V_MIN - lo, V_MAX - hi); lo += d; hi += d; }
  S.ranges[S.instr] = [lo, hi];
}
for (const [el, part] of [[vsHi, 'hi'], [vsLo, 'lo'], [vsBar, 'bar']]) {
  el.addEventListener('pointerdown', e => {
    if (vsDrag || e.button > 0) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const [lo, hi] = S.ranges[S.instr];
    vsDrag = { id: e.pointerId, y: e.clientY, lo, hi };
    el.classList.add('drag'); vsEl.classList.add('drag');
  });
  el.addEventListener('pointermove', e => {
    if (!vsDrag || vsDrag.id !== e.pointerId) return;
    moveRange(part, vsDrag.lo, vsDrag.hi, Math.round((vsDrag.y - e.clientY) / vsEl.clientHeight * (V_MAX - V_MIN)));
  });
  const end = e => {
    if (!vsDrag || vsDrag.id !== e.pointerId) return;
    vsDrag = null; el.classList.remove('drag'); vsEl.classList.remove('drag'); save();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  if (part !== 'bar') el.addEventListener('keydown', e => {
    const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); moveRange(part, ...S.ranges[S.instr], d); save();
  });
}

/* ================= Réglages (dialogue) ================= */
// panneau latéral : l'appli reste visible et utilisable à côté
const sideEl = $('#side');
const setSide = o => {
  document.body.classList.toggle('side-open', o); sideEl.inert = !o;
  $('#btnSettings').setAttribute('aria-expanded', o);
  if (!o && sideEl.contains(document.activeElement)) document.activeElement.blur();
};
const dS = { get open() { return document.body.classList.contains('side-open'); }, close() { setSide(false); } };
const closeIfNarrow = () => { if (window.innerWidth < 700) dS.close(); };   // sur téléphone, le panneau couvre l'écran
const colorsOpen = () => dS.open && $('#secColors').open;
// téléphone : pendant qu'un curseur bouge, le panneau s'efface pour montrer le résultat
let peekRow = null;
const endPeek = () => { if (peekRow) { peekRow.classList.remove('peek-row'); sideEl.classList.remove('peek'); peekRow = null; } };
sideEl.addEventListener('input', e => {
  if (e.target.type !== 'range' || e.target.id === 'setGate' || window.innerWidth >= 700 || peekRow) return;
  peekRow = e.target.closest('.row'); peekRow.classList.add('peek-row'); sideEl.classList.add('peek');
});
sideEl.addEventListener('change', endPeek);
for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) window.addEventListener(t, endPeek);
$('#btnSideClose').onclick = () => dS.close();
$('#btnSettings').onclick = () => {
  if (dS.open) { dS.close(); return; }
  $('#setNotation').value = S.notation; $('#setAcc').value = S.acc; $('#setA4').value = S.a4;
  stable = NaN; $('#setGate').value = S.gate; $('#setGateVal').textContent = S.gate + ' dB';
  fillRange();
  $('#setHold').checked = S.hold; $('#setSmooth').checked = S.smooth; $('#setRail').checked = S.rail;
  $('#setLead').value = S.lead; showLead();
  $('#setTune').checked = S.tune; $('#setTol').value = S.tol; $('#setMute').checked = S.muteMic;
  for (const f of showWidths) f(true);
  fillColors(); fillAdjust();
  setSide(true); meterLoop();
};
$('#setNotation').onchange = e => { S.notation = e.target.value; save(); fillRange(); };
$('#setAcc').onchange = e => { S.acc = e.target.value; save(); fillRange(); };
$('#setA4').onchange = e => { const v = parseFloat(e.target.value); if (v >= 400 && v <= 480) { S.a4 = v; save(); } };
$('#setGate').oninput = e => { S.gate = +e.target.value; $('#setGateVal').textContent = S.gate + ' dB'; save(); };
function fillRange() {
  const [lo, hi] = S.ranges[S.instr];
  $('#rangeInstr').textContent = INSTR_LABEL[S.instr];
  for (const [id, v] of [['#setLo', lo], ['#setHi', hi]]) {
    const el = $(id); el.innerHTML = '';
    for (let n = 30; n <= 100; n++) { const o = document.createElement('option'); o.value = n; o.textContent = fullName(n); el.appendChild(o); }
    el.value = v;
  }
}
function setRange(lo, hi) {
  lo = Math.round(lo); hi = Math.round(hi);
  lo = Math.min(lo, V_MAX - V_GAP);
  if (hi - lo < V_GAP) hi = lo + V_GAP;
  S.ranges[S.instr] = [Math.max(30, lo), Math.min(100, hi)]; save(); fillRange();
}
$('#setLo').onchange = e => setRange(+e.target.value, S.ranges[S.instr][1]);
$('#setHi').onchange = e => setRange(S.ranges[S.instr][0], +e.target.value);
$('#btnFit').onclick = () => {
  const { mn, mx } = buildSegments(0, recT, 2000, false);
  if (!(mn <= mx)) { toast('Pas encore de notes jouées'); return; }
  setRange(Math.floor(mn) - 2, Math.ceil(mx) + 2);
};
$('#btnRangeDef').onclick = () => { const d = DEF.ranges[S.instr]; setRange(d[0], d[1]); };
// aperçu muet pendant le réglage : les toniques vibrent
function showVib() {
  if (scale) for (let n = scale.tonic.pc; n <= 130; n += 12) strings.set(n, { at: performance.now(), p: 0.3 });
}
// épaisseurs des traits et vibration des cordes
const showWidths = [['#setGridW', 'gridW', ' px'], ['#setTraceW', 'traceW', ' px'], ['#setVibAmp', 'vibAmp', ' px'], ['#setVibDur', 'vibDur', ' s'], ['#setInertia', 'inertia', ' s']].map(([id, k, unit]) => {
  const show = init => { if (init) $(id).value = S[k]; $(id + 'Val').textContent = String(S[k]).replace('.', ',') + unit; };
  $(id).oninput = e => { S[k] = +e.target.value; show(); save(); if (k.startsWith('vib')) showVib(); };
  return show;
});
$('#setHold').onchange = e => { S.hold = e.target.checked; save(); };
$('#setSmooth').onchange = e => { S.smooth = e.target.checked; save(); };
const showLead = () => { $('#setLeadVal').textContent = S.lead ? S.lead + ' % avant le bord droit' : 'au bord droit'; };
$('#setLead').oninput = e => {
  const live = !follow && Math.abs(viewEnd - liveEnd()) < 1e-6;
  S.lead = +e.target.value; if (live) viewEnd = liveEnd();
  showLead(); save();
};
$('#setMute').onchange = e => { S.muteMic = e.target.checked; save(); };
$('#setRail').onchange = e => { S.rail = e.target.checked; save(); };
$('#setTune').onchange = e => { S.tune = e.target.checked; save(); };
$('#setTol').onchange = e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 30) { S.tol = v; save(); } else e.target.value = S.tol; };

/* Choix de la gamme */
const dG = $('#dlgScale');
function fillScale() {
  const st = $('#setTonic');
  $('#scaleSearch').value = ''; filterScales();
  st.innerHTML = '';
  for (const t of TONICS) st.add(new Option(spelled(tonicObj(t)), t));
  showScale();
}
// recherche sans tenir compte des accents ni des majuscules ; b = ♭, # = ♯ ; tous les mots doivent être trouvés
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[’']/g, ' ');
function filterScales() {
  const words = plain($('#scaleSearch').value).split(/\s+/).filter(Boolean), box = $('#scaleList');
  box.innerHTML = '';
  for (const [group, list] of GAMMES) {
    const found = list.filter(([, name]) => { const t = plain(name + ' ' + group); return words.every(w => t.includes(w)); });
    if (!found.length) continue;
    const h = document.createElement('div'); h.className = 'grp'; h.textContent = group; box.appendChild(h);
    for (const [k, name] of found) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.k = k;
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', k === S.scale);
      b.onclick = () => setScale(k, S.tonic);
      box.appendChild(b);
    }
  }
  if (!box.children.length) { const d = document.createElement('div'); d.className = 'none'; d.textContent = 'Aucune gamme trouvée'; box.appendChild(d); }
  box.scrollTop = 0;
}
$('#scaleSearch').oninput = filterScales;
$('#dlgScale').addEventListener('keydown', e => {
  const bs = [...document.querySelectorAll('#scaleList button')], i = bs.indexOf(document.activeElement), inSearch = e.target.id === 'scaleSearch';
  if (e.key === 'Enter' && inSearch) {          // Entrée : prend le premier résultat et ferme
    e.preventDefault();
    if (e.isComposing) return;
    if (e.target.value.trim()) { if (!bs.length) return; setScale(bs[0].dataset.k, S.tonic); }
    $('#dlgScale').close();
  } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (inSearch || i >= 0)) {
    e.preventDefault();
    const n = i + (e.key === 'ArrowDown' ? 1 : -1);
    if (n < 0) $('#scaleSearch').focus(); else if (bs[n]) bs[n].focus();
  }
});
function showScale() {
  document.querySelectorAll('#scaleList button').forEach(b => b.setAttribute('aria-selected', b.dataset.k === S.scale));
  $('#setTonic').value = S.tonic;
  $('#scaleNotes').textContent = scale ? (scale.desc ? [scale.notes[0], ...scale.notes.slice(1).reverse()] : scale.notes).map(spelled).join('  ') : '—';
  $('#scaleInstr').textContent = INSTR_LABEL[S.instr];
}
function setScale(k, t) { stopGuitar(); if (k && !scale) S.grid = false; if (k) loadGuitar(); S.scale = k; S.tonic = t; buildScale(); save(); showScale(); }
$('#btnLines').onclick = () => { S.grid = !S.grid; save(); };
/* Degrés en couleur : petite fenêtre sous la barre */
const degPop = $('#degPop');
function fillDeg() {
  const box = $('#degList'); box.innerHTML = '';
  for (const x of scale.notes) {
    const row = document.createElement('div'); row.className = 'deg-row';
    const lb = document.createElement('label'), chk = document.createElement('input'), num = document.createElement('b');
    chk.type = 'checkbox'; chk.checked = !!S.degOn[x.key]; num.textContent = x.label;
    lb.append(chk, num, spelled(x) + (x === scale.notes[0] ? ' (tonique)' : ''));
    chk.onchange = () => { S.degOn[x.key] = chk.checked; save(); };
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = baseColor(x.key); inp.setAttribute('aria-label', 'Couleur du degré ' + x.label);
    const rst = document.createElement('button'); rst.type = 'button'; rst.textContent = '↺'; rst.title = "Couleur d'origine"; rst.className = S.colors[x.key] ? '' : 'off';
    const upd = () => { applyColors(); save(); rst.classList.toggle('off', !S.colors[x.key]); inp.value = baseColor(x.key); if (dS.open) fillColors(); };
    inp.oninput = () => { S.colors[x.key] = inp.value; if (!chk.checked) { chk.checked = true; S.degOn[x.key] = true; } upd(); };   // choisir une couleur active le degré
    rst.onclick = () => { delete S.colors[x.key]; upd(); };
    row.append(lb, rst, inp); box.appendChild(row);
  }
}
function showDeg(o) {
  if (o) fillDeg();
  degPop.hidden = !o; $('#btnDeg').setAttribute('aria-expanded', o);
}
$('#btnDeg').onclick = () => showDeg(degPop.hidden);
$('#btnDegClose').onclick = () => showDeg(false);
$('#btnDegAll').onclick = () => { for (const x of scale.notes) S.degOn[x.key] = true; save(); fillDeg(); };
$('#btnDegTonic').onclick = () => { S.degOn = { d1: true }; save(); fillDeg(); };
$('#btnPlay').onclick = playScale;
$('#btnScale').onclick = () => {
  fillScale(); dG.showModal();
  // au doigt, ne pas ouvrir le clavier d'office
  if (matchMedia('(pointer:coarse)').matches) $('#scaleList').focus(); else $('#scaleSearch').focus();
  const cur = document.querySelector('#scaleList [aria-selected=true]');
  if (cur) $('#scaleList').scrollTop = cur.offsetTop - $('#scaleList').offsetTop - 90;
};
$('#setTonic').onchange = e => setScale(S.scale, e.target.value);
$('#btnNoScale').onclick = () => setScale('', S.tonic);

/* Ajustements d'ensemble des couleurs */
function fillAdjust() {
  const box = $('#adjList'); box.innerHTML = '';
  for (const [k, label] of ADJUST) {
    const row = document.createElement('div'); row.className = 'row';
    const lb = document.createElement('label'); lb.textContent = label; lb.htmlFor = 'adj-' + k;
    const out = document.createElement('output');
    const rst = document.createElement('button'); rst.type = 'button'; rst.textContent = '↺';
    rst.title = 'Remettre à 0'; rst.setAttribute('aria-label', label + ' : remettre à 0');
    const inp = document.createElement('input'); inp.type = 'range'; inp.id = 'adj-' + k; inp.min = -100; inp.max = 100; inp.step = 1;
    const show = () => { const v = +S.adjust[k] || 0; inp.value = v; out.textContent = (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); rst.classList.toggle('off', !v); };
    const set = v => { if (v) S.adjust[k] = v; else delete S.adjust[k]; applyColors(); save(); show(); };
    inp.oninput = () => set(+inp.value); rst.onclick = () => set(0);
    show(); row.append(lb, out, rst, inp); box.appendChild(row);
  }
}
$('#btnAdjDef').onclick = () => { S.adjust = {}; applyColors(); save(); fillAdjust(); };

/* Palette de couleurs */
function fillColors() {
  const box = $('#colorList'), opened = new Set([...box.querySelectorAll('details[open] > summary')].map(x => x.textContent)); box.innerHTML = '';
  for (const [group, list] of COLORS) {
    const fs = document.createElement('details'), lg = document.createElement('summary');
    fs.className = 'sub'; fs.open = opened.has(group); lg.textContent = group; fs.appendChild(lg);
    for (const [k, label, , hidden] of list) {
      if (hidden) continue;                      // réglable seulement dans la fenêtre des degrés
      const row = document.createElement('div'); row.className = 'row';
      const lb = document.createElement('label'); lb.textContent = label; lb.htmlFor = 'col-' + k;
      const right = document.createElement('span');
      const rst = document.createElement('button'); rst.type = 'button'; rst.textContent = '↺';
      rst.title = 'Couleur par défaut'; rst.setAttribute('aria-label', label + ' : couleur par défaut');
      const inp = document.createElement('input'); inp.type = 'color'; inp.id = 'col-' + k; inp.value = baseColor(k);
      const upd = () => { applyColors(); rst.classList.toggle('off', !S.colors[k]); save();
        const t = $('#col-d1'); if (k === 'scaleLn' && t) t.value = baseColor('d1');   // la tonique suit, sauf si elle a été choisie
        if (!degPop.hidden) fillDeg(); };
      inp.oninput = () => { if (inp.value === defColor(k)) delete S.colors[k]; else S.colors[k] = inp.value; upd(); };
      rst.onclick = () => { delete S.colors[k]; inp.value = defColor(k); upd(); };
      rst.classList.toggle('off', !S.colors[k]);
      right.append(rst, inp); row.append(lb, right); fs.appendChild(row);
    }
    box.appendChild(fs);
  }
}
$('#btnColorsDef').onclick = () => { if (confirm('Remettre toutes les couleurs et tous les ajustements par défaut ?')) { S.colors = {}; S.adjust = {}; fillAdjust(); applyColors(); save(); fillColors(); if (!degPop.hidden) fillDeg(); } };

function meterLoop() {
  if (!dS.open) return;
  const pct = v => Math.max(0, Math.min(100, (v + 80) / 60 * 100));
  $('#meterBar').style.width = pct(listening ? levelDb : -100) + '%';
  $('#meterGate').style.left = pct(S.gate) + '%';
  requestAnimationFrame(meterLoop);
}
function resetSession() {                      // efface le tracé ; les réglages et l'écoute du micro sont conservés
  if (N && !confirm('Remettre la séance à zéro ? Tout le tracé sera effacé.')) return false;
  N = 0; recT = 0; sel = null; selMode = false; follow = true; viewEnd = 0; span = 10;
  curM = lastM = stable = NaN; cand.length = 0; silence = 0;
  needleC = 0; needleV = 0; needleN = null; shownNote = null; alphaNote = 0; tuneAmt = 0; inTune = false; tuneNote = null;
  $('#expTitle').value = '';
  toast('Séance remise à zéro');
  return true;
}
$('#btnReset').onclick = resetSession;
$('#btnClear').onclick = () => { if (resetSession()) closeIfNarrow(); };
$('#btnOpen').onclick = () => $('#fileOpen').click();
$('#fileOpen').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.t) || !Array.isArray(d.m) || d.t.length !== d.m.length) throw new Error('format');
    recording = false;
    cap = Math.max(1 << 16, 1 << Math.ceil(Math.log2(d.t.length + 1)));
    T = new Float32Array(cap); M = new Float32Array(cap); N = d.t.length;
    for (let i = 0; i < N; i++) { T[i] = d.t[i]; M[i] = d.m[i] === null ? NaN : d.m[i]; }
    recT = N ? T[N - 1] : 0;
    if (d.instr && TRANSP[d.instr] !== undefined) S.instr = d.instr;
    if (d.a4) S.a4 = d.a4;
    if (d.title) $('#expTitle').value = d.title;
    save();
    span = Math.max(2, recT); follow = false; viewEnd = recT; sel = null;
    lastM = NaN; for (let i = N - 1; i >= 0; i--) if (M[i] === M[i]) { lastM = M[i]; break; }
    closeIfNarrow(); toast('Séance ouverte : ' + fmtSpan(recT));
  } catch (err) { toast('Fichier non reconnu'); }
};

/* ================= Export ================= */
const dE = $('#dlgExport');
$('#btnExport').onclick = () => {
  if (!N) { toast('Rien à exporter pour l\u2019instant'); return; }
  const hasSel = !!sel;
  $('#scopeSel').disabled = !hasSel;
  $('#selInfo').textContent = hasSel ? '(' + fmtSpan(Math.abs(sel.b - sel.a)) + ')' : '(aucune)';
  dE.querySelector(`input[name=scope][value=${hasSel ? 'sel' : 'view'}]`).checked = true;
  $('#expFormat').value = S.expFormat; $('#expTheme').value = S.expTheme;
  $('#expGrid').checked = S.expGrid; $('#expLabels').checked = S.expLabels;
  dE.showModal();
};
$('#btnDoExport').onclick = () => {
  S.expFormat = $('#expFormat').value; S.expTheme = $('#expTheme').value;
  S.expGrid = $('#expGrid').checked; S.expLabels = $('#expLabels').checked; save();
  const scope = dE.querySelector('input[name=scope]:checked').value;
  let t0, t1;
  if (scope === 'sel' && sel) { t0 = Math.min(sel.a, sel.b); t1 = Math.max(sel.a, sel.b); }
  else if (scope === 'all') { t0 = 0; t1 = recT; }
  else { [t0, t1] = viewRange(); t0 = Math.max(0, t0); t1 = Math.min(recT, t1); }
  const title = $('#expTitle').value.trim() || 'Séquence';
  const c = renderMap(t0, t1, { format: S.expFormat, theme: S.expTheme, grid: S.expGrid, labels: S.expLabels, title });
  c.toBlob(b => { deliver(b, fileBase(title) + '.png'); dE.close(); }, 'image/png');
};
$('#btnSaveJson').onclick = () => {
  const t = new Array(N), m = new Array(N);
  for (let i = 0; i < N; i++) { t[i] = +T[i].toFixed(3); m[i] = M[i] === M[i] ? +M[i].toFixed(2) : null; }
  const title = $('#expTitle').value.trim() || 'Séquence';
  const data = { app: 'skyline', v: 1, title, date: new Date().toISOString(), instr: S.instr, a4: S.a4, t, m };
  deliver(new Blob([JSON.stringify(data)], { type: 'application/json' }), fileBase(title) + '.json');
};
function fileBase(title) {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'sequence';
  return `${slug}_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h${p(d.getMinutes())}`;
}
async function deliver(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  const touch = matchMedia('(pointer:coarse)').matches;
  if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Enregistré : ' + name);
}

/* Notes tenues (pour les étiquettes de la carte) */
function noteRuns(t0, t1) {
  const k = tr(); let raw = [], cur = null;
  const close = () => { if (cur) { raw.push(cur); cur = null; } };
  for (let i = lowerBound(t0); i < N && T[i] <= t1; i++) {
    const m = M[i];
    if (m !== m) { close(); continue; }
    const v = m + k, n = Math.round(v);
    if (cur && cur.n === n) { cur.te = T[i]; cur.sum += (v - n) * 100; cur.cnt++; }
    else { close(); cur = { n, ts: T[i], te: T[i], sum: (v - n) * 100, cnt: 1 }; }
  }
  close();
  raw = raw.filter(r => r.te - r.ts >= 0.06);
  const merged = [];
  for (const r of raw) {
    const p = merged[merged.length - 1];
    if (p && p.n === r.n && r.ts - p.te < 0.25) { p.te = r.te; p.sum += r.sum; p.cnt += r.cnt; }
    else merged.push({ ...r });
  }
  return merged.filter(r => r.te - r.ts >= 0.18);
}

function renderMap(t0, t1, o) {
  const dur = Math.max(0.1, t1 - t0);
  let Wx, Hx;
  if (o.format === 'a4') { Wx = 3508; Hx = 2480; }
  else if (o.format === 'long') { Hx = 1200; Wx = Math.round(Math.min(16000, Math.max(2400, dur * 110 + 300))); }
  else { Wx = 3000; Hx = 1200; }
  const sc = Hx / 1200;
  const th = o.theme === 'light'
    ? { bg: '#ffffff', fill: '#d6d6d6', line: '#111', text: '#111', mute: '#666', grid: 'rgba(0,0,0,.10)', strong: 'rgba(0,0,0,.28)', lbl: '#111', warn: '#c0392b' }
    : { bg: COL.bg, fill: COL.fill, line: COL.line, text: COL.txt, mute: COL.mute, grid: alphaCol(COL.grid, .08), strong: alphaCol(COL.grid, .22), lbl: COL.note, warn: COL.warn };
  const c = document.createElement('canvas'); c.width = Wx; c.height = Hx;
  const g = c.getContext('2d');
  const F = '-apple-system,BlinkMacSystemFont,"Helvetica Neue",Helvetica,Arial,sans-serif';
  g.fillStyle = th.bg; g.fillRect(0, 0, Wx, Hx);

  const mL = (o.grid ? 120 : 40) * sc, mR = 40 * sc, mT = 150 * sc, mB = 80 * sc;
  const px0 = mL, pw = Wx - mL - mR, py0 = mT, ph = Hx - mT - mB;

  // en-tête
  g.fillStyle = th.text; g.font = `700 ${46 * sc}px ${F}`; g.textBaseline = 'alphabetic';
  g.fillText(o.title, px0, 70 * sc);
  const d = new Date();
  const sub = `Skyline · Instrument en ${INSTR_LABEL[S.instr]} (notes écrites)${scale ? ' · ' + scaleTitle() : ''} · La = ${S.a4} Hz · durée ${fmtSpan(dur)} · ${d.toLocaleDateString('fr-FR')}`;
  g.fillStyle = th.mute; g.font = `${24 * sc}px ${F}`; g.fillText(sub, px0, 110 * sc);

  // tracé
  const { segs, mn, mx } = buildSegments(t0, t1, Math.round(pw), S.hold);
  let lo = 55, hi = 79;
  if (mn <= mx) { lo = mn - 2; hi = mx + 3; if (hi - lo < 12) { const cM = (hi + lo) / 2; lo = cM - 6; hi = cM + 6; } }
  const yOf = v => py0 + ph - (v - lo) / (hi - lo) * ph;

  g.save(); g.beginPath(); g.rect(px0, py0 - 10 * sc, pw, ph + 10 * sc); g.clip();
  if (o.grid && scale) for (let n = Math.ceil(lo); n <= Math.floor(hi); n++) {
    if (!inScale(n)) continue;
    const tonic = pc(n) === scale.tonic.pc;
    g.strokeStyle = (o.theme !== 'light' && degCol(n)) || (tonic ? th.strong : th.grid); g.lineWidth = (tonic ? 2.5 : 1.5) * S.gridW * sc;
    g.beginPath(); g.moveTo(px0, yOf(n)); g.lineTo(px0 + pw, yOf(n)); g.stroke();
  }
  else if (o.grid) drawGrid(g, px0, px0 + pw, py0, py0 + ph, yOf, lo, hi, ph / (hi - lo), th.grid, th.strong, th.mute, 0, false, sc);
  drawTrace(g, segs, px0, pw, yOf, py0 + ph + 2, th.fill, th.line, 4 / 3 * S.traceW * sc);
  g.restore();

  // noms des notes à gauche
  if (o.grid) {
    const pps = ph / (hi - lo);
    g.font = `${Math.min(22, Math.max(13, pps * 0.8)) * sc}px ${F}`; g.textBaseline = 'middle'; g.textAlign = 'right';
    for (let n = Math.ceil(lo); n <= Math.floor(hi); n++) {
      const p = pc(n), natural = [0, 2, 4, 5, 7, 9, 11].includes(p);
      if (scale ? !inScale(n) : pps < 13 * sc && !natural) continue;
      if (pps < 5 * sc && p !== (scale ? scale.tonic.pc : 0)) continue;
      g.fillStyle = p === (scale ? scale.tonic.pc : 0) ? th.text : th.mute;
      g.fillText(fullName(n), px0 - 12 * sc, yOf(n));
    }
    g.textAlign = 'left';
  }

  // axe du temps
  const steps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];
  const step = steps.find(s => s / dur * pw >= 120 * sc) || 3600;
  g.strokeStyle = th.mute; g.fillStyle = th.mute; g.lineWidth = 1.5 * sc;
  g.font = `${18 * sc}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'top';
  g.beginPath(); g.moveTo(px0, py0 + ph + 1); g.lineTo(px0 + pw, py0 + ph + 1); g.stroke();
  for (let s = Math.ceil(t0 / step) * step; s <= t1 + 1e-6; s += step) {
    const x = px0 + (s - t0) / dur * pw;
    g.beginPath(); g.moveTo(x, py0 + ph); g.lineTo(x, py0 + ph + 10 * sc); g.stroke();
    g.fillText(fmtTime(s - t0).replace('.0 s', ' s'), x, py0 + ph + 16 * sc);
  }
  g.textAlign = 'left';

  // étiquettes des notes tenues
  if (o.labels) {
    const runs = noteRuns(t0, t1);
    let lastRight = -1e9;
    const fN = 24 * sc, fC = 16 * sc;
    for (const r of runs) {
      const xm = px0 + ((r.ts + r.te) / 2 - t0) / dur * pw;
      const name = noteName(r.n);
      const cAvg = Math.round(r.sum / r.cnt);
      const cTxt = (cAvg > 0 ? '+' : cAvg < 0 ? '−' : '±') + Math.abs(cAvg);
      g.font = `600 ${fN}px ${F}`;
      const wN = g.measureText(name).width;
      g.font = `${fC}px ${F}`;
      const wC = g.measureText(cTxt).width;
      const wTot = Math.max(wN, wC);
      if (xm - wTot / 2 < lastRight + 8 * sc) continue;
      const y = yOf(r.n + cAvg / 100) - 16 * sc;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.lineJoin = 'round'; g.strokeStyle = th.bg; g.lineWidth = 6 * sc;
      g.font = `600 ${fN}px ${F}`; g.strokeText(name, xm, y - fC - 4 * sc);
      g.font = `${fC}px ${F}`; g.strokeText(cTxt, xm, y);
      g.fillStyle = th.lbl; g.font = `600 ${fN}px ${F}`; g.fillText(name, xm, y - fC - 4 * sc);
      g.fillStyle = Math.abs(cAvg) > 15 ? th.warn : th.mute;
      g.font = `${fC}px ${F}`; g.fillText(cTxt, xm, y);
      lastRight = xm + wTot / 2;
    }
    g.textAlign = 'left';
  }
  return c;
}

/* ================= Divers ================= */
let toastT = 0;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}
let wake = null;
async function requestWake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && recording) requestWake(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// accès de test (vérifications automatisées)
window.__trace = { push, get N() { return N; }, set recT(v) { recT = v; }, get recT() { return recT; },
  set span(v) { span = v; }, get span() { return span; }, set cur(v) { curM = v; if (v === v) lastM = v; }, get tune() { return tuneAmt; }, get needle() { return needleC; }, get shown() { return shownNote; }, get voices() { return voices.map(v => [v.n, +(v.t0 - voices[0].t0).toFixed(2), +v.src.playbackRate.value.toFixed(4)]); },
  get playing() { return playing; }, get follow() { return follow; }, vScale, guitarNow, strings, tap(f) { f(pctx, gOut); }, viewRange, setSel(a, b) { sel = { a, b }; }, renderMap, S, setFollow(v) { follow = v; viewEnd = recT; } };

if (scale) setTimeout(loadGuitar, 300);
requestAnimationFrame(frame);
})();
