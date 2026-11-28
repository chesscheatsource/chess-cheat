// ==UserScript==
// @name         Ahmad Chess
// @namespace    ccc.oll.fx
// @version      16.36.0
// @description  Ahmad Chess - chess.com GUI: Stockfish, 7 arrows, move ratings, autoplay, searchable per-colour books, page background, custom themes, ad block, name blur, move sounds. iPhone / iPad ready for the Userscripts app.
// @match        https://www.chess.com/*
// @match        https://chess.com/*
// @run-at       document-start
// @inject-into  page
// @noframes
// @grant        none
// @license      MIT
// ==/UserScript==
/* Ahmad Chess custom UI - Firefox / Chrome / iOS Userscripts v16.36.0 */
/* Bundled from Tampermonkey userscript; engine served from extension lib/stockfish.js */
(() => {
  'use strict';
  if (typeof window !== 'undefined' && window.__CCC_PAGE_BOOTED__) return;
  if (typeof window !== 'undefined') window.__CCC_PAGE_BOOTED__ = true;
  try { document.documentElement.dataset.cccBooted = '1'; } catch {}
  const VERSION = '16.36.0';

  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  const TOUCH = IOS || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  // desktop extension uses its bundled copy; the userscript tries each CDN in turn
  const CDN_SOURCES = [
    'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js',
    'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
    'https://unpkg.com/stockfish.js@10.0.2/stockfish.js'
  ];
  // bundled extension copy first, then CDNs so a blocked moz-extension fetch still works
  const SF10_SOURCES = (typeof window !== 'undefined' && window.__CCC_SF__)
    ? [window.__CCC_SF__].concat(CDN_SOURCES)
    : CDN_SOURCES;
  // Engines you can switch to in the Engine tab. Stockfish 10 stays the default:
  // it is the lightest and needs no wasm. The 19 builds are a single js file each,
  // and the lite one reads its .wasm path from the worker URL hash, which is the
  // only way a file fetched into a blob worker can find its sidecar.
  const SF19_DIR = 'https://unpkg.com/stockfish@19.0.1/bin/';
  const SF18_DIR = 'https://unpkg.com/stockfish@18.0.8/bin/';
  const SF16_DIR = 'https://unpkg.com/stockfish@16.0.0/src/';
  const ENGINES = [
    { id: 'sf10', name: 'Stockfish 10', note: 'classic, lightest, works offline',
      sources: SF10_SOURCES.map(js => ({ js })) },
    { id: 'sf16', name: 'Stockfish 16', note: 'NNUE, 0.6 MB, needs internet',
      sources: [{ js: SF16_DIR + 'stockfish-nnue-16-single.js', wasm: SF16_DIR + 'stockfish-nnue-16-single.wasm' }] },
    { id: 'sf18lite', name: 'Stockfish 18 Lite', note: 'NNUE, 7 MB, heavy on phones',
      sources: [{ js: SF18_DIR + 'stockfish-18-lite-single.js', wasm: SF18_DIR + 'stockfish-18-lite-single.wasm' }] },
    { id: 'sf19lite', name: 'Stockfish 19 Lite', note: 'NNUE, 1.6 MB, needs internet',
      sources: [{ js: SF19_DIR + 'stockfish-19-lite-single.js', wasm: SF19_DIR + 'stockfish-19-lite-single.wasm' }] },
    { id: 'sf19', name: 'Stockfish 19', note: 'asm, 3 MB, needs internet',
      sources: [{ js: SF19_DIR + 'stockfish-19-asm.js' }] }
  ];
  const DEFAULT_ENGINE = ENGINES[0];
  const engineDef = id => ENGINES.find(e => e.id === id) || DEFAULT_ENGINE;
  const ICON_URL = (typeof window !== 'undefined' && window.__CCC_ICON__) || '';
  const NS = 'http://www.w3.org/2000/svg';

  const DEFAULTS = {
    engineOn: true, elo: 2200, think: 2.5, multipv: 3, skill: 20, linkEloSkill: true,
    playStyle: 'both', hotkeyOn: true, hotkey: 'x',
    autoHotkeyOn: true, autoHotkey: 'z',
    matchAccuracy: true,
    showMoves: true, style: 'arrows', showEval: true, showArrowEval: true, showDepth: true,
    showBest: true, showRating: true, showPredicted: true, showAccuracy: true,
    showThreats: true, showOpening: true,
    blurUsernames: false,
    moveSounds: true,
    blockAds: true,
    theme: 'midnight', themeAccent: '#4aa3ff', themeBg: '#0f0f0f',
    bgOn: false, bgPreset: 'midnight', bgImage: '', bgDim: 45,
    animTheme: false, accentPulse: true, collapsed: false,
    activeTab: 'engine',
    x: null, y: null, accX: null, accY: null,
    autoplay: false,
    autoThink: true,
    hotkeyBtn: true,
    autoMaxMs: 3000,
    autoFastReply: true,
    autoRetry: 2,
    autoMinDepth: 8,
    autoOnlyMyTurn: true,
    autoMatchOpp: true,
    autoPauseLowTime: true,
    autoLowTimeSec: 15,
    autoBookFirst: true,
    forcedOpening: '',
    bookOn: false,
    bookWhite: '',
    bookBlack: '',
    bookWhiteOps: [],
    bookBlackOps: [],
    instantCapture: true,
    autoBrilliant: false,
    bestOnly: false,
    autoNewGame: false,
    engineId: 'sf19lite',
    engineUpgraded: false,
    timeCrunch: true,
    moveTime: 2.0,
  };

  const STORE_KEY = 'ccc_custom_v9';

  const freshDefaults = () => ({ ...DEFAULTS, bookWhiteOps: [], bookBlackOps: [] });

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return freshDefaults();
      return Object.assign(freshDefaults(), JSON.parse(raw));
    } catch { return freshDefaults(); }
  }
  const S = loadConfig();
      // 16.28.0: only these three styles exist. A junk value used to be able to
  // leave the board with no arrows at all, so clean it up on load.
  if (S.style !== 'arrows' && S.style !== 'boxes' && S.style !== 'both') S.style = 'arrows';
  // auto-think: the engine always runs unless the user turns it off in this session
  if (S.autoThink !== false) S.engineOn = true;
  // 16.20.0: Stockfish 19 Lite drives the analysis now. Older saves still say
  // sf10, so move them over once - after that the drop-down is hers again.
  if (!S.engineUpgraded) { S.engineId = 'sf19lite'; S.engineUpgraded = true; save(); }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch {}
  }

  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  // MOVE CLASSES - exact chess.com aesthetic
  // â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
  const CLASSES = {
    brilliant:  { label: 'Brilliant',  sym: '!!', color: '#1baca6' },
    great:      { label: 'Great move', sym: '!',  color: '#5c8bb0' },
    best:       { label: 'Best',       sym: 'â˜…',  color: '#81b64c' },
    excellent:  { label: 'Excellent',  sym: 'âœ“',  color: '#96bc4b' },
    good:       { label: 'Good',       sym: 'âœ“',  color: '#95b776' }, // Thumbs up substitute
    book:       { label: 'Book',       sym: 'ðŸ“–', color: '#34d399' },
    inaccuracy: { label: 'Inaccuracy', sym: '?!', color: '#34d399' },
    mistake:    { label: 'Mistake',    sym: '?',  color: '#34d399' },
    miss:       { label: 'Miss',       sym: 'âˆ…',  color: '#ff7769' }, // Red X substitute
    blunder:    { label: 'Blunder',    sym: '??', color: '#ca3431' },
  };

  const OPENING_NAMES = {
    'e2e4': 'King\'s Pawn',
    'e2e4 e7e5': 'Open Game',
    'e2e4 e7e5 g1f3': 'King\'s Knight',
    'e2e4 e7e5 g1f3 b8c6': 'Three Knights / Italian setup',
    'e2e4 e7e5 g1f3 b8c6 f1b5': 'Ruy Lopez',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6': 'Ruy Lopez: Morphy',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4': 'Ruy Lopez: Morphy',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6': 'Ruy Lopez: Closed setup',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1': 'Ruy Lopez: Closed',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7': 'Ruy Lopez: Closed',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6': 'Ruy Lopez: Closed',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 d7d6': 'Ruy Lopez: Modern Steinitz',
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 f7f5': 'Ruy Lopez: Schliemann Deferred',
    'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6': 'Ruy Lopez: Berlin',
    'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1': 'Ruy Lopez: Berlin',
    'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4': 'Berlin: Open',
    'e2e4 e7e5 g1f3 b8c6 f1b5 d7d6': 'Ruy Lopez: Steinitz',
    'e2e4 e7e5 g1f3 b8c6 f1b5 f7f5': 'Ruy Lopez: Schliemann',
    'e2e4 e7e5 g1f3 b8c6 f1c4': 'Italian Game',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5': 'Giuoco Piano',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3': 'Giuoco Piano: Classical',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6': 'Giuoco Piano',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3': 'Giuoco Pianissimo',
    'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6': 'Two Knights Defense',
    'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3': 'Two Knights: Quiet',
    'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5': 'Two Knights: Knight Attack',
    'e2e4 e7e5 g1f3 b8c6 d2d4': 'Scotch Game',
    'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4': 'Scotch Game',
    'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4': 'Scotch Game',
    'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6': 'Scotch: Schmidt',
    'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 f8c5': 'Scotch: Classical',
    'e2e4 e7e5 g1f3 b8c6 c2c3': 'Ponziani',
    'e2e4 e7e5 g1f3 g8f6': 'Petrov Defense',
    'e2e4 e7e5 g1f3 g8f6 f3e5': 'Petrov: Classical',
    'e2e4 e7e5 g1f3 g8f6 d2d4': 'Petrov: Steinitz',
    'e2e4 e7e5 f2f4': 'King\'s Gambit',
    'e2e4 e7e5 f2f4 e5f4': 'King\'s Gambit Accepted',
    'e2e4 e7e5 f2f4 f8c5': 'King\'s Gambit Declined',
    'e2e4 e7e5 b1c3': 'Vienna Game',
    'e2e4 e7e5 b1c3 g8f6': 'Vienna Game',
    'e2e4 e7e5 d2d4': 'Center Game',
    'e2e4 c7c5': 'Sicilian Defence',
    'e2e4 c7c5 g1f3': 'Sicilian Defence',
    'e2e4 c7c5 g1f3 d7d6': 'Sicilian: Open setup',
    'e2e4 c7c5 g1f3 d7d6 d2d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6': 'Najdorf Sicilian',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2': 'Najdorf: Opocensky',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3': 'Najdorf: English Attack',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 g2g3': 'Najdorf: Fianchetto',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6': 'Sicilian Dragon',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 f1e2': 'Dragon: Classical',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3': 'Dragon: Yugoslav setup',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6': 'Scheveningen',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6': 'Sicilian: Classical',
    'e2e4 c7c5 g1f3 e7e6': 'Sicilian: French / Taimanov setup',
    'e2e4 c7c5 g1f3 e7e6 d2d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6': 'Kan Sicilian',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6': 'Taimanov Sicilian',
    'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 g8f6': 'Sicilian: Four Knights / Scheveningen',
    'e2e4 c7c5 g1f3 b8c6': 'Sicilian: Old / Open',
    'e2e4 c7c5 g1f3 b8c6 d2d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4': 'Sicilian: Open',
    'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6': 'Sicilian: Four Knights',
    'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 e7e6': 'Taimanov / Four Knights',
    'e2e4 c7c5 g1f3 b8c6 f1b5': 'Rossolimo Sicilian',
    'e2e4 c7c5 g1f3 d7d6 f1b5': 'Moscow Variation',
    'e2e4 c7c5 g1f3 g7g6': 'Sicilian: Hyperaccelerated Dragon',
    'e2e4 c7c5 g1f3 a7a6': 'Sicilian: O\'Kelly',
    'e2e4 c7c5 b1c3': 'Closed Sicilian',
    'e2e4 c7c5 b1c3 b8c6': 'Closed Sicilian',
    'e2e4 c7c5 b1c3 b8c6 g2g3': 'Closed Sicilian',
    'e2e4 c7c5 c2c3': 'Alapin Sicilian',
    'e2e4 c7c5 c2c3 g8f6': 'Alapin Sicilian',
    'e2e4 c7c5 c2c3 d7d5': 'Alapin Sicilian',
    'e2e4 c7c5 d2d4': 'Smith-Morra / Open attempt',
    'e2e4 c7c5 d2d4 c5d4': 'Smith-Morra / Open',
    'e2e4 c7c5 d2d4 c5d4 c2c3': 'Smith-Morra Gambit',
    'e2e4 e7e6': 'French Defence',
    'e2e4 e7e6 d2d4': 'French Defence',
    'e2e4 e7e6 d2d4 d7d5': 'French Defence',
    'e2e4 e7e6 d2d4 d7d5 b1c3': 'French: Classical / Winawer setup',
    'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4': 'French: Winawer',
    'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6': 'French: Classical',
    'e2e4 e7e6 d2d4 d7d5 e4e5': 'French: Advance',
    'e2e4 e7e6 d2d4 d7d5 e4d5': 'French: Exchange',
    'e2e4 e7e6 d2d4 d7d5 b1d2': 'French: Tarrasch',
    'e2e4 e7e6 d2d4 d7d5 b1d2 c7c5': 'French: Tarrasch',
    'e2e4 e7e6 d2d4 d7d5 b1d2 g8f6': 'French: Tarrasch',
    'e2e4 c7c6': 'Caro-Kann Defence',
    'e2e4 c7c6 d2d4': 'Caro-Kann Defence',
    'e2e4 c7c6 d2d4 d7d5': 'Caro-Kann Defence',
    'e2e4 c7c6 d2d4 d7d5 b1c3': 'Caro-Kann: Classical / Main',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4': 'Caro-Kann: Classical',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4': 'Caro-Kann: Classical',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5': 'Caro-Kann: Classical',
    'e2e4 c7c6 d2d4 d7d5 e4e5': 'Caro-Kann: Advance',
    'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5': 'Caro-Kann: Advance',
    'e2e4 c7c6 d2d4 d7d5 e4d5': 'Caro-Kann: Exchange',
    'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5': 'Caro-Kann: Exchange',
    'e2e4 c7c6 d2d4 d7d5 b1d2': 'Caro-Kann: Two Knights / Modern',
    'e2e4 c7c6 b1c3': 'Caro-Kann: Two Knights',
    'e2e4 d7d5': 'Scandinavian Defence',
    'e2e4 d7d5 e4d5': 'Scandinavian Defence',
    'e2e4 d7d5 e4d5 d8d5': 'Scandinavian: Mieses',
    'e2e4 d7d5 e4d5 g8f6': 'Scandinavian: Modern',
    'e2e4 d7d6': 'Pirc / Modern setup',
    'e2e4 d7d6 d2d4': 'Pirc Defence',
    'e2e4 d7d6 d2d4 g8f6': 'Pirc Defence',
    'e2e4 d7d6 d2d4 g8f6 b1c3': 'Pirc Defence',
    'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6': 'Pirc Defence',
    'e2e4 g8f6': 'Alekhine Defence',
    'e2e4 g8f6 e4e5': 'Alekhine Defence',
    'e2e4 g8f6 e4e5 f6d5': 'Alekhine Defence',
    'e2e4 g7g6': 'Modern Defence',
    'e2e4 g7g6 d2d4': 'Modern Defence',
    'e2e4 g7g6 d2d4 f8g7': 'Modern Defence',
    'e2e4 b7b6': 'Owen Defence',
    'e2e4 a7a6': 'St. George Defence',
    'd2d4': 'Queen\'s Pawn',
    'd2d4 d7d5': 'Queen\'s Pawn Game',
    'd2d4 d7d5 c2c4': 'Queen\'s Gambit',
    'd2d4 d7d5 c2c4 e7e6': 'Queen\'s Gambit Declined',
    'd2d4 d7d5 c2c4 e7e6 b1c3': 'QGD',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6': 'QGD',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5': 'QGD: Classical',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7': 'QGD: Orthodox',
    'd2d4 d7d5 c2c4 e7e6 b1c3 c7c5': 'QGD: Tarrasch / Semi-Tarrasch',
    'd2d4 d7d5 c2c4 e7e6 g1f3': 'QGD',
    'd2d4 d7d5 c2c4 e7e6 g1f3 g8f6': 'QGD',
    'd2d4 d7d5 c2c4 c7c6': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 b1c3': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 b1c3 g8f6': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 g1f3': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3': 'Slav Defence',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4': 'Slav: Accepted',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6': 'Semi-Slav',
    'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 e2e3': 'Slav: Quiet',
    'd2d4 d7d5 c2c4 d5c4': 'Queen\'s Gambit Accepted',
    'd2d4 d7d5 c2c4 d5c4 e2e3': 'QGA',
    'd2d4 d7d5 c2c4 d5c4 g1f3': 'QGA',
    'd2d4 d7d5 g1f3': 'Queen\'s Pawn / Colle setup',
    'd2d4 d7d5 g1f3 g8f6': 'Queen\'s Pawn',
    'd2d4 d7d5 g1f3 g8f6 e2e3': 'Colle System',
    'd2d4 d7d5 g1f3 g8f6 c1f4': 'London System',
    'd2d4 d7d5 g1f3 g8f6 c1g5': 'Trompowsky / Torre setup',
    'd2d4 g8f6': 'Indian Defence',
    'd2d4 g8f6 c2c4': 'Indian Defence',
    'd2d4 g8f6 c2c4 e7e6': 'Indian: Nimzo / QID setup',
    'd2d4 g8f6 c2c4 e7e6 b1c3': 'Indian: Nimzo setup',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4': 'Nimzo-Indian',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3': 'Nimzo-Indian: Rubinstein',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2': 'Nimzo-Indian: Classical',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 a2a3': 'Nimzo-Indian: SÃ¤misch',
    'd2d4 g8f6 c2c4 e7e6 g1f3': 'Queen\'s Indian / Bogo setup',
    'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6': 'Queen\'s Indian',
    'd2d4 g8f6 c2c4 e7e6 g1f3 f8b4': 'Bogo-Indian',
    'd2d4 g8f6 c2c4 e7e6 g1f3 d7d5': 'QGD transposition',
    'd2d4 g8f6 c2c4 g7g6': 'King\'s Indian / GrÃ¼nfeld setup',
    'd2d4 g8f6 c2c4 g7g6 b1c3': 'King\'s Indian / GrÃ¼nfeld',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7': 'King\'s Indian',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4': 'King\'s Indian: Classical setup',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 g1f3': 'King\'s Indian',
    'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5': 'GrÃ¼nfeld Defence',
    'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5': 'GrÃ¼nfeld: Exchange setup',
    'd2d4 g8f6 c2c4 g7g6 g1f3': 'King\'s Indian / Neo-GrÃ¼nfeld',
    'd2d4 g8f6 c2c4 c7c5': 'Benoni / English Defense setup',
    'd2d4 g8f6 c2c4 c7c5 d4d5': 'Benoni Defence',
    'd2d4 g8f6 c2c4 c7c5 d4d5 e7e6': 'Modern Benoni',
    'd2d4 g8f6 c2c4 c7c5 d4d5 b7b5': 'Benko Gambit',
    'd2d4 g8f6 g1f3': 'Indian / Reti setup',
    'd2d4 g8f6 g1f3 e7e6': 'Indian',
    'd2d4 g8f6 g1f3 g7g6': 'King\'s Indian setup',
    'd2d4 g8f6 g1f3 d7d5': 'Queen\'s Pawn',
    'd2d4 g8f6 g1f3 d7d5 c1f4': 'London System',
    'd2d4 g8f6 g1f3 d7d5 c1g5': 'Torre Attack',
    'd2d4 g8f6 c1g5': 'Trompowsky Attack',
    'd2d4 e7e6': 'French / Horwitz setup',
    'd2d4 e7e6 c2c4': 'Queen\'s Pawn',
    'd2d4 d7d6': 'Old Indian / Pirc setup',
    'd2d4 f7f5': 'Dutch Defence',
    'd2d4 f7f5 g2g3': 'Dutch: Leningrad / Classical setup',
    'd2d4 f7f5 c2c4': 'Dutch Defence',
    'd2d4 c7c5': 'Old Benoni / Sicilian side',
    'd2d4 c7c5 d4d5': 'Old Benoni',
    'd2d4 b8c6': 'Queen\'s Knight Defense',
    'c2c4': 'English Opening',
    'c2c4 e7e5': 'English: Reversed Sicilian',
    'c2c4 e7e5 b1c3': 'English: Reversed Sicilian',
    'c2c4 e7e5 b1c3 g8f6': 'English',
    'c2c4 e7e5 g2g3': 'English: Botvinnik / Fianchetto',
    'c2c4 g8f6': 'English: Anglo-Indian',
    'c2c4 g8f6 b1c3': 'English',
    'c2c4 g8f6 g1f3': 'English',
    'c2c4 e7e6': 'English: Agincourt',
    'c2c4 c7c5': 'English: Symmetrical',
    'c2c4 c7c5 g1f3': 'English: Symmetrical',
    'c2c4 c7c5 b1c3': 'English: Symmetrical',
    'g1f3': 'RÃ©ti Opening',
    'g1f3 d7d5': 'RÃ©ti Opening',
    'g1f3 d7d5 c2c4': 'RÃ©ti Opening',
    'g1f3 d7d5 g2g3': 'RÃ©ti / King\'s Indian Attack',
    'g1f3 g8f6': 'RÃ©ti Opening',
    'g1f3 g8f6 c2c4': 'English / RÃ©ti',
    'g1f3 g8f6 g2g3': 'King\'s Indian Attack',
    'g1f3 c7c5': 'RÃ©ti / English',
    'b1c3': 'Van Geet Opening',
    'f2f4': 'Bird Opening',
    'b2b3': 'Nimzo-Larsen Attack',
    'g2g3': 'King\'s Fianchetto',
    'b2b4': 'Sokolsky / Polish',
    'a2a3': 'Anderssen Opening',
  };
  const openingName = path => {
    const s = path.join(' ');
    let best = null, bestLen = -1;
    for (const k of Object.keys(OPENING_NAMES)) {
      if (s === k || s.startsWith(k + ' ')) {
        if (k.length > bestLen) { best = k; bestLen = k.length; }
      }
    }
    return best ? OPENING_NAMES[best] : null;
  };
  // follow one chosen opening line, move by move, while the game stays on it
  function openingBookPick(path, name) {
    if (!name) return null;
    const key = path.join(' ');
    for (const k of Object.keys(OPENING_NAMES)) {
      if (OPENING_NAMES[k] !== name) continue;
      if (k === key) continue;
      if (!k.startsWith(key ? key + ' ' : '')) continue;
      const next = k.split(' ')[path.length];
      if (next) return next;
    }
    return null;
  }

  const BOOK = (() => {
    // dense mainline tree - every prefix is book
    const lines = [
      // Open games
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 e8g8',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 b7b5 a4b3 f8c5',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 d7d6',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 f7f5',
      'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6',
      'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6 b5c6 d7c6 d4e5 d6f5',
      'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4 e4d6',
      'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f8c5',
      'e2e4 e7e5 g1f3 b8c6 f1b5 d7d6',
      'e2e4 e7e5 g1f3 b8c6 f1b5 f7f5',
      'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4',
      'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3',
      'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 g8f6',
      'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4',
      'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5',
      'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d4 e5d4 e1g1',
      'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5',
      'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 b8a5',
      'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4',
      'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8e7',
      'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 f8c5 d4b3',
      'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 c2c3',
      'e2e4 e7e5 g1f3 b8c6 c2c3 g8f6 d2d4',
      'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4',
      'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d1e2',
      'e2e4 e7e5 g1f3 g8f6 d2d4 f6e4',
      'e2e4 e7e5 f2f4 e5f4 g1f3 g7g5',
      'e2e4 e7e5 f2f4 f8c5 g1f3 d7d6',
      'e2e4 e7e5 b1c3 g8f6 f2f4 d7d5',
      'e2e4 e7e5 b1c3 g8f6 g1f3',
      'e2e4 e7e5 d2d4 e5d4 d1d4 b8c6',
      // Sicilian
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2 e7e5 d4b3',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1g5 e7e6',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 g2g3 e7e5',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f2f3 e7e5',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 h2h3',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 f1e2 f8g7',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6 f1e2',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e6 g2g4',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6 c1g5',
      'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6 f1e2',
      'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6 f1d3',
      'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6 c2c4',
      'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6 b1c3 d8c7',
      'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 b8c6 b1c3 a7a6',
      'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 g8f6 b1c3 b8c6',
      'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5',
      'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 d7d6',
      'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 e7e5',
      'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 e7e6',
      'e2e4 c7c5 g1f3 b8c6 f1b5 g7g6',
      'e2e4 c7c5 g1f3 b8c6 f1b5 e7e6',
      'e2e4 c7c5 g1f3 d7d6 f1b5 c8d7',
      'e2e4 c7c5 g1f3 g7g6 d2d4 c5d4 f3d4 f8g7',
      'e2e4 c7c5 g1f3 a7a6 d2d4 c5d4 f3d4 g8f6',
      'e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7',
      'e2e4 c7c5 b1c3 e7e6 g2g3',
      'e2e4 c7c5 c2c3 g8f6 e4e5 f6d5',
      'e2e4 c7c5 c2c3 d7d5 e4d5 d8d5',
      'e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3',
      // French / Caro / Scan / Pirc / Alekhine
      'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5',
      'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 d8d7',
      'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 e4e5 f6d7',
      'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5',
      'e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3',
      'e2e4 e7e6 d2d4 d7d5 e4d5 e6d5',
      'e2e4 e7e6 d2d4 d7d5 b1d2 c7c5 e4d5 e6d5',
      'e2e4 e7e6 d2d4 d7d5 b1d2 g8f6 e4e5 f6d7',
      'e2e4 e7e6 d2d4 d7d5 b1d2 b8c6',
      'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6',
      'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6',
      'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 b8d7',
      'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6',
      'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 h2h4',
      'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 c2c4',
      'e2e4 c7c6 d2d4 d7d5 e4d5 c6d5 f1d3',
      'e2e4 c7c6 d2d4 d7d5 b1d2 d5e4 d2e4',
      'e2e4 c7c6 b1c3 d7d5 g1f3',
      'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5',
      'e2e4 d7d5 e4d5 d8d5 b1c3 d5d6',
      'e2e4 d7d5 e4d5 g8f6 d2d4 f6d5',
      'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f1e2 f8g7',
      'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4 f8g7',
      'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 c1e3',
      'e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3',
      'e2e4 g8f6 e4e5 f6d5 c2c4 d5b6',
      'e2e4 g7g6 d2d4 f8g7 b1c3 d7d6',
      'e2e4 g7g6 d2d4 f8g7 c2c4',
      // Queen's pawn / Indian
      'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8',
      'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 b8d7',
      'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 f8e7',
      'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 c7c5',
      'd2d4 d7d5 c2c4 e7e6 g1f3 g8f6 g2g3',
      'd2d4 d7d5 c2c4 c7c6 b1c3 g8f6 g1f3 e7e6 e2e3 b8d7',
      'd2d4 d7d5 c2c4 c7c6 b1c3 g8f6 g1f3 e7e6 e2e3 f8d6',
      'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4',
      'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 e2e3 e7e6 f1d3',
      'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 e2e3 c8f5',
      'd2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6',
      'd2d4 d7d5 c2c4 d5c4 e2e3 e7e5',
      'd2d4 d7d5 g1f3 g8f6 c1f4 c7c5',
      'd2d4 d7d5 g1f3 g8f6 c1f4 e7e6',
      'd2d4 d7d5 g1f3 g8f6 e2e3 e7e6 f1d3',
      'd2d4 d7d5 g1f3 g8f6 c1g5 e7e6',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 b7b6',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 c7c5',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2 e8g8',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2 d7d5',
      'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 a2a3 b4c3',
      'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7',
      'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 f8b4',
      'd2d4 g8f6 c2c4 e7e6 g1f3 f8b4 c1d2',
      'd2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3',
      'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6',
      'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 e8g8',
      'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 g1f3 e8g8',
      'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 g1f3 d7d6',
      'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5',
      'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5 g1f3 f8g7',
      'd2d4 g8f6 c2c4 g7g6 g1f3 f8g7 g2g3',
      'd2d4 g8f6 c2c4 c7c5 d4d5 e7e6 b1c3 e6d5 c4d5',
      'd2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6',
      'd2d4 g8f6 g1f3 e7e6 c1g5',
      'd2d4 g8f6 g1f3 g7g6 c1f4',
      'd2d4 g8f6 g1f3 d7d5 c1f4',
      'd2d4 g8f6 c1g5 e7e6',
      'd2d4 g8f6 c1g5 f6e4',
      'd2d4 f7f5 g2g3 g8f6 f1g2',
      'd2d4 f7f5 c2c4 g8f6 b1c3',
      // English / Reti / others
      'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6',
      'c2c4 e7e5 b1c3 g8f6 g2g3',
      'c2c4 e7e5 g2g3 g8f6 f1g2',
      'c2c4 g8f6 b1c3 e7e5',
      'c2c4 g8f6 b1c3 e7e6',
      'c2c4 g8f6 g1f3 e7e6 g2g3',
      'c2c4 c7c5 g1f3 g8f6 g2g3',
      'c2c4 c7c5 b1c3 b8c6 g2g3',
      'g1f3 d7d5 c2c4 e7e6',
      'g1f3 d7d5 c2c4 d5c4',
      'g1f3 d7d5 g2g3 g8f6 f1g2',
      'g1f3 g8f6 c2c4 e7e6 g2g3',
      'g1f3 g8f6 g2g3 g7g6 f1g2',
      'f2f4 d7d5 g1f3',
      'b2b3 e7e5 c1b2',
      'b2b3 d7d5 c1b2',
      'g2g3 d7d5 f1g2',
      'b2b4 e7e5 c1b2',
    ];
    const map = new Map();
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      for (let i = 0; i < parts.length; i++) {
        const prefix = parts.slice(0, i).join(' ');
        if (!map.has(prefix)) map.set(prefix, new Set());
        map.get(prefix).add(parts[i]);
      }
    }
    return map;
  })();
  function bookMoves(uciPath) { return BOOK.get(uciPath || '') || null; }

  /* ================================================================== */
  /*  LEGAL MOVES / SAN / PAGE MOVE LIST / BOOKS / HISTORY              */
  /* ================================================================== */
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function attacked(b, sq, byWhite) {
    const r0 = Math.floor(sq / 8), c0 = sq % 8;
    const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8) ? b[r * 8 + c] : null;
    const enemy = p => p && isWhite(p) === byWhite;
    const pr = byWhite ? r0 + 1 : r0 - 1;
    for (const dc of [-1, 1]) {
      const p = at(pr, c0 + dc);
      if (p && enemy(p) && p.toLowerCase() === 'p') return true;
    }
    for (const [dr, dc] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
      const p = at(r0 + dr, c0 + dc);
      if (p && enemy(p) && p.toLowerCase() === 'n') return true;
    }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const p = at(r0 + dr, c0 + dc);
      if (p && enemy(p) && p.toLowerCase() === 'k') return true;
    }
    const slide = (dirs, kinds) => {
      for (const [dr, dc] of dirs) {
        for (let k = 1; k < 8; k++) {
          const rr = r0 + dr * k, cc = c0 + dc * k;
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) break;
          const p = b[rr * 8 + cc];
          if (!p) continue;
          if (enemy(p) && kinds.includes(p.toLowerCase())) return true;
          break;
        }
      }
      return false;
    };
    if (slide([[1,0],[-1,0],[0,1],[0,-1]], 'rq')) return true;
    if (slide([[1,1],[1,-1],[-1,1],[-1,-1]], 'bq')) return true;
    return false;
  }

  // Every legal move in the position, { uci, piece }
  function legalMoves(fen) {
    const parts = String(fen || START_FEN).split(' ');
    const b = parseFen(fen || START_FEN).b;
    const white = (parts[1] || 'w') === 'w';
    const rights = parts[2] || '-';
    const ep = parts[3] || '-';
    const out = [];
    const push = (from, to, promo) => {
      let uci = idxSq(from) + idxSq(to) + (promo ? promo.toLowerCase() : '');
      const next = applyUci(b, uci);
      let ks = -1;
      for (let i = 0; i < 64; i++) {
        if (next[i] && next[i].toLowerCase() === 'k' && isWhite(next[i]) === white) ks = i;
      }
      if (ks < 0 || attacked(next, ks, !white)) return;
      out.push({ uci, piece: b[from] });
    };
    for (let from = 0; from < 64; from++) {
      const p = b[from];
      if (!p || isWhite(p) !== white) continue;
      const kind = p.toLowerCase();
      const r0 = Math.floor(from / 8), c0 = from % 8;
      const free = i => !b[i];
      const foe = i => !!b[i] && isWhite(b[i]) !== white;
      if (kind === 'p') {
        const dr = white ? -1 : 1;
        const promoRow = white ? 0 : 7;
        const startRow = white ? 6 : 1;
        const rr1 = r0 + dr;
        if (rr1 >= 0 && rr1 <= 7) {
          const one = rr1 * 8 + c0;
          if (free(one)) {
            if (rr1 === promoRow) for (const q of 'qrbn') push(from, one, q);
            else {
              push(from, one);
              const two = (r0 + 2 * dr) * 8 + c0;
              if (r0 === startRow && free(two)) push(from, two);
            }
          }
          for (const dc of [-1, 1]) {
            const cc = c0 + dc;
            if (cc < 0 || cc > 7) continue;
            const to = rr1 * 8 + cc;
            if (foe(to)) {
              if (rr1 === promoRow) for (const q of 'qrbn') push(from, to, q);
              else push(from, to);
            } else if (ep !== '-' && idxSq(to) === ep) {
              push(from, to);
            }
          }
        }
      } else if (kind === 'n' || kind === 'k') {
        const steps = kind === 'n'
          ? [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        for (const [dr, dc] of steps) {
          const rr = r0 + dr, cc = c0 + dc;
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          const to = rr * 8 + cc;
          if (free(to) || foe(to)) push(from, to);
        }
        if (kind === 'k') {
          if (white && rights.includes('K') && free(61) && free(62) && b[63] === 'R') push(from, 62);
          if (white && rights.includes('Q') && free(59) && free(58) && free(57) && b[56] === 'R') push(from, 58);
          if (!white && rights.includes('k') && free(5) && free(6) && b[7] === 'r') push(from, 6);
          if (!white && rights.includes('q') && free(3) && free(2) && free(1) && b[0] === 'r') push(from, 2);
        }
      } else {
        const dirs = kind === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : kind === 'r' ? [[1,0],[-1,0],[0,1],[0,-1]]
            : [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
        for (const [dr, dc] of dirs) {
          for (let k = 1; k < 8; k++) {
            const rr = r0 + dr * k, cc = c0 + dc * k;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) break;
            const to = rr * 8 + cc;
            if (free(to)) push(from, to);
            else { if (foe(to)) push(from, to); break; }
          }
        }
      }
    }
    return out;
  }

  function cleanSan(raw) {
    return String(raw == null ? '' : raw)
      .replace(/\u00a0/g, ' ')
      .replace(/^\s*\d+\.+\s*/, '')
      .replace(/\s+/g, '')
      .replace(/[+#!?]+/g, '')
      .replace(/0/g, 'O')
      .trim();
  }

  // SAN (or already-UCI) token -> uci, using the real legal move list
  function sanToUci(fen, raw) {
    const tok = cleanSan(raw);
    if (!tok) return null;
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(tok)) return tok;
    const moves = legalMoves(fen);
    const kingMoves = moves.filter(m => m.piece.toLowerCase() === 'k');
    const castle = (rookFile, kingTo) => {
      const m = kingMoves.find(x => x.uci.slice(0, 2)[0] === 'e' && x.uci.slice(2, 4) === kingTo);
      return m ? m.uci : null;
    };
    if (tok === 'O-O' || tok === 'OO') return castle('h', 'g' + (fen.split(' ')[1] === 'w' ? '1' : '8'));
    if (tok === 'O-O-O' || tok === 'OOO') return castle('a', 'c' + (fen.split(' ')[1] === 'w' ? '1' : '8'));
    const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?$/.exec(tok);
    if (!m) return null;
    const piece = (m[1] || 'P').toLowerCase();
    const fHint = m[2] || '';
    const rHint = m[3] || '';
    const capture = !!m[4];
    const target = m[5];
    const promo = (m[6] || '').toLowerCase();
    const cands = moves.filter(x => {
      const kind = x.piece.toLowerCase();
      if (kind !== piece) return false;
      if (x.uci.slice(2, 4) !== target) return false;
      if (promo ? x.uci[4] !== promo : !!x.uci[4]) return false;
      if (fHint && x.uci[0] !== fHint) return false;
      if (rHint && x.uci[1] !== rHint) return false;
      if (capture && kind === 'p' && x.uci[0] === x.uci[2]) return false;
      return true;
    });
    return cands.length ? cands[0].uci : null;
  }

  // board array after a move -> FEN (castling / ep / clocks carried forward)
  function boardFen(b, prevFen, uci) {
    const parts = String(prevFen).split(' ');
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let line = '', empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = b[r * 8 + c];
        if (!p) empty++;
        else { if (empty) { line += empty; empty = 0; } line += p; }
      }
      if (empty) line += empty;
      rows.push(line);
    }
    const white = (parts[1] || 'w') === 'w';
    const from = uci.slice(0, 2), to = uci.slice(2, 4);
    let rights = (parts[2] || '-').replace('-', '').split('');
    const drop = sq => {
      if (sq === 'e1') rights = rights.filter(x => x !== 'K' && x !== 'Q');
      if (sq === 'e8') rights = rights.filter(x => x !== 'k' && x !== 'q');
      if (sq === 'a1') rights = rights.filter(x => x !== 'Q');
      if (sq === 'h1') rights = rights.filter(x => x !== 'K');
      if (sq === 'a8') rights = rights.filter(x => x !== 'q');
      if (sq === 'h8') rights = rights.filter(x => x !== 'k');
    };
    drop(from); drop(to);
    let ep = '-';
    if (from[0] === to[0] && Math.abs(+from[1] - +to[1]) === 2) {
      ep = from[0] + ((+from[1] + +to[1]) / 2);
    }
    const full = (parseInt(parts[5], 10) || 1) + (white ? 0 : 1);
    return [rows.join('/'), white ? 'b' : 'w', rights.length ? rights.join('') : '-', ep, '0', String(full)].join(' ');
  }

  /* ---- the move list chess.com is already showing ---- */
  const MOVE_LIST_SELECTORS = [
    'wc-simple-move-list', 'wc-vertical-move-list', 'wc-horizontal-move-list',
    '.play-controller-move-list', '[data-cy="move-list"]', '.move-list',
    '.vertical-move-list', '.horizontal-move-list', '.main-line-moves',
  ];

  function readPageSans() {
    // 1) chess.com's own game object, when it exposes the move stack
    try {
      const board = getBoard();
      const game = board && board.game;
      if (game) {
        for (const fn of ['getMoves', 'getMoveStack', 'getMoveList', 'getMoveHistory', 'getNotationMoves']) {
          if (typeof game[fn] !== 'function') continue;
          const v = game[fn]();
          if (!Array.isArray(v) || !v.length) continue;
          const list = v.map(m => (typeof m === 'string' ? m : (m && (m.san || m.uci)) || '')).filter(Boolean);
          if (list.length) return list;
        }
      }
    } catch { /* API shape varies per build */ }

    // 2) the visible move list
    for (const sel of MOVE_LIST_SELECTORS) {
      let root = null;
      for (const el of $$(sel)) {
        if (el && el.textContent && el.textContent.trim()) { root = el; break; }
      }
      if (!root) continue;
      const nodes = $$('.node, [data-node], .main-line-ply', root)
        .filter(n => n.classList.contains('node') || n.classList.contains('main-line-ply') || !n.closest('.node'));
      const out = [];
      for (const n of nodes) {
        const holder = n.querySelector('.node-highlight-content, .node-highlight-main-line, .san, .move-san');
        const txt = (holder || n).textContent || '';
        const san = cleanSan(txt);
        if (!san || /^\d+$/.test(san) || /^[.-]+$/.test(san)) continue;
        out.push(san);
      }
      if (out.length) return out;
    }
    return [];
  }

  // full uci path of the game on screen, rebuilt from chess.com's move list.
  // tick() asks for this four times a second, so the SAN -> UCI replay is only
  // redone when the move list text actually changed.
  let pmKey = null, pmPath = null;
  function pageMovePath() {
    const sans = readPageSans();
    if (!sans.length) { pmKey = null; pmPath = null; return []; }
    const key = sans.join(' ');
    if (pmPath && key === pmKey) return pmPath.slice();
    pmKey = key;
    let fen = START_FEN;
    const path = [];
    for (const san of sans) {
      const uci = sanToUci(fen, san);
      if (!uci) break;
      path.push(uci);
      fen = boardFen(applyUci(parseFen(fen).b, uci), fen, uci);
    }
    pmPath = path;
    return path.slice();
  }

  // Position read straight off the board DOM (phones: chess.com often hides
  // board.game, so getFEN() is missing and nothing ever gets analysed).
  const PIECE_NAMES = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  function domPieceFen(board) {
    const root = board || getBoard();
    if (!root) return null;
    const grid = Array.from({ length: 8 }, () => Array(8).fill(''));
    let found = 0;
    const pieces = root.getElementsByClassName ? root.getElementsByClassName('piece') : $$('.piece', root);
    for (let pi = 0; pi < pieces.length; pi++) {
      const el = pieces[pi];
      const cls = String(el.className || '');
      const sqm = /(?:^|\s)square-([1-8])([1-8])(?:\s|$)/.exec(cls);
      if (!sqm) continue;
      let color = null, kind = null;
      for (const tok of cls.split(/\s+/)) {
        if (tok === 'w' || tok === 'white') color = 'w';
        else if (tok === 'b' || tok === 'black') color = 'b';
        else if (tok.length === 1 && 'pnbrqk'.includes(tok)) kind = tok;
        else if (PIECE_NAMES[tok]) kind = PIECE_NAMES[tok];
      }
      if (!color || !kind) continue;
      const file = +sqm[1] - 1, rank = +sqm[2];
      if (file < 0 || file > 7 || rank < 1 || rank > 8) continue;
      if (grid[8 - rank][file]) continue;
      grid[8 - rank][file] = color === 'w' ? kind.toUpperCase() : kind;
      found++;
    }
    if (found < 2) return null;
    const layout = grid.map(row => {
      let s = '', empty = 0;
      for (const p of row) { if (!p) empty++; else { if (empty) { s += empty; empty = 0; } s += p; } }
      if (empty) s += empty;
      return s;
    }).join('/');
    let plies = (st && st.path && st.path.length) || 0;
    if (!plies) { try { plies = pageMovePath().length; } catch { plies = 0; } }
    const white = plies % 2 === 0;
    return layout + ' ' + (white ? 'w' : 'b') + ' - - 0 ' + (Math.floor(plies / 2) + 1);
  }

  // every way we know of asking chess.com where the pieces are, best first
  function resolveFen(board) {
    const b = board || getBoard();
    if (!b) return null;
    const ok = f => !!f && String(f).split(' ').length >= 4;
    try { if (b.game && typeof b.game.getFEN === 'function') { const f = b.game.getFEN(); if (ok(f)) return f; } } catch {}
    try {
      if (b.game && typeof b.game.getPosition === 'function') {
        const pos = b.game.getPosition();
        if (pos && ok(pos.fen)) return pos.fen;
      }
    } catch {}
    try {
      const path = pageMovePath();
      if (path.length) {
        let fen = START_FEN;
        for (const uci of path) fen = boardFen(applyUci(parseFen(fen).b, uci), fen, uci);
        if (ok(fen)) return fen;
      }
    } catch {}
    return domPieceFen(b);
  }

  /* ---- history that survives a reload ---- */
  const HIST_KEY = 'ccc_history_v1';
  const HIST_MAX = 6;
  let histAt = 0;

  function loadHist() {
    try {
      const v = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  }

  function saveHist(force) {
    if (!st.path.length && !st.moves.length) return;
    const now = Date.now();
    if (!force && now - histAt < 700) return;
    histAt = now;
    try {
      const key = st.path.join(' ');
      const rec = {
        path: st.path.slice(),
        moves: st.moves.slice(-220),
        openingRating: st.openingRating,
        openingMoves: st.openingMoves,
        saved: now,
      };
      const all = loadHist().filter(h => (h.path || []).join(' ') !== key);
      all.unshift(rec);
      localStorage.setItem(HIST_KEY, JSON.stringify(all.slice(0, HIST_MAX)));
    } catch { /* storage blocked */ }
  }

  function restoreHist() {
    if (!st.path.length) return false;
    const key = st.path.join(' ');
    const now = Date.now();
    const rec = loadHist().find(h => {
      const p = (h.path || []).join(' ');
      // 16.27.0: only the exact same move list, and only from the last few
      // hours. A loose prefix match dragged an older game's moves (and its
      // accuracy) into a brand new game that shared the opening moves.
      if (!p || p !== key) return false;
      if (h.saved && now - h.saved > 6 * 60 * 60 * 1000) return false;
      return true;
    });
    if (!rec) return false;
    const used = new Set(st.path);
    st.moves = (rec.moves || []).filter(m => m && m.key && used.has(m.uci)).slice(-220);
    if (rec.openingRating) st.openingRating = rec.openingRating;
    if (rec.openingMoves) st.openingMoves = rec.openingMoves;
    return st.moves.length > 0;
  }

  // once per page load: learn the moves chess.com already has, restore the rating
  function hydrateFromPage() {
    if (st.hydrated) return;
    st.hydrateTries = (st.hydrateTries || 0) + 1;
    let path = [];
    try { path = pageMovePath(); } catch { path = []; }
    if (path.length) {
      st.hydrated = true;
      if (path.length >= st.path.length) st.path = path.slice();
      restoreHist();
      markDirty();
      return;
    }
    // move list can render a beat after the board: keep trying for ~8s
    if (st.hydrateTries > 40) st.hydrated = true;
  }

  /* ---- both players' chess.com ratings ---- */
  const RATING_SELS = '.cc-user-rating, [data-cy="user-rating"], .user-rating, .rating-score, .user-tagline-rating';
  let ratingsAt = 0, ratingsVal = null;

  function readRatings() {
    const me = playingAs();
    const found = { w: null, b: null };
    for (const el of $$(RATING_SELS)) {
      if (el.closest('#ccc-panel') || el.closest('#ccc-acc')) continue;
      const m = /(\d{3,4})/.exec((el.textContent || '').replace(/\s+/g, ' '));
      if (!m) continue;
      const val = +m[1];
      if (val < 100 || val > 4000) continue;
      const box = el.closest('[class*="white"],[class*="black"]');
      const cls = box ? (box.className || '') : '';
      let side = /white/.test(cls) ? 'w' : /black/.test(cls) ? 'b' : null;
      if (!side) {
        const r = el.getBoundingClientRect();
        const top = r.top < window.innerHeight / 2;
        side = top ? (me === 'w' ? 'b' : 'w') : me;
      }
      if (found[side] == null) found[side] = val;
    }
    if (found.w == null && found.b == null) return null;
    return { me: found[me], opp: found[me === 'w' ? 'b' : 'w'] };
  }

  function readRatingsCached() {
    const now = Date.now();
    if (now - ratingsAt < 900) return ratingsVal;
    ratingsAt = now;
    ratingsVal = readRatings();
    return ratingsVal;
  }

  /* ---- custom opening books, one per colour ---- */
  const bookCache = new Map();

  function parseBook(text) {
    const key = String(text || '');
    if (bookCache.has(key)) return bookCache.get(key);
    const map = new Map();
    const lines = key.split(/\r?\n/)
      .map(l => l.replace(/#.*$/, '').replace(/\{[^}]*\}/g, ' ').trim())
      .filter(Boolean);
    for (const line of lines) {
      const toks = line.split(/[\s,]+/).filter(t =>
        t && !/^\d+\.+$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
      let fen = START_FEN;
      let prefix = '';
      for (const tok of toks) {
        const uci = sanToUci(fen, tok);
        if (!uci) break;
        if (!map.has(prefix)) map.set(prefix, new Set());
        map.get(prefix).add(uci);
        fen = boardFen(applyUci(parseFen(fen).b, uci), fen, uci);
        prefix = prefix ? prefix + ' ' + uci : uci;
      }
    }
    if (bookCache.size > 24) bookCache.clear();
    bookCache.set(key, map);
    return map;
  }

  const BOOK_OPS_KEY = c => c === 'White' ? 'bookWhiteOps' : 'bookBlackOps';

  // chip list for the picked openings, one list per colour
  function renderBookChips(root, c) {
    if (!root) return;
    const box = root.querySelector('#ccc-book' + c + '-chips');
    if (!box) return;
    const key = BOOK_OPS_KEY(c);
    if (!Array.isArray(S[key])) S[key] = [];
    const arr = S[key];
    box.innerHTML = arr.length
      ? arr.map(n => `<span class="ccc-chip">${escAttr(n)}<button type="button" class="ccc-chip-x" data-name="${escAttr(n)}" title="remove">Ã—</button></span>`).join('')
      : '<span class="ccc-book-empty">nothing picked - engine chooses</span>';
    const cnt = root.querySelector('#ccc-book' + c + '-cnt');
    if (cnt) cnt.textContent = arr.length;
  }

  // the book move for this exact position, if our colour's book has one
  function customBookPick(path) {
    if (!S.bookOn) return null;
    const me = playingAs();
    const legal = new Set(legalMoves(st.fen).map(m => m.uci));
    const text = me === 'w' ? S.bookWhite : S.bookBlack;
    if (text && text.trim()) {
      const set = parseBook(text).get((path || []).join(' '));
      if (set) for (const uci of set) if (legal.has(uci)) return uci;
    }
    const picks = S[me === 'w' ? 'bookWhiteOps' : 'bookBlackOps'];
    if (Array.isArray(picks)) {
      for (const name of picks) {
        if (!name) continue;
        const uci = openingBookPick(path || [], name);
        if (uci && legal.has(uci)) return uci;
      }
    }
    return null;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  // render() runs many times a second on nodes that never change while mounted,
  // so look them up once and only write when the value actually differs
  const elMemo = new Map();
  function q(sel, root) {
    const key = (root && root.id ? root.id : 'doc') + '|' + sel;
    const hit = elMemo.get(key);
    if (hit && hit.isConnected) return hit;
    const el = (root || document).querySelector(sel);
    if (el) elMemo.set(key, el); else elMemo.delete(key);
    return el;
  }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
  // the on-board status line carries engine counters that change on every
  // message; rebuilding that SVG 30x a second is wasted work on a phone
  let statusHtml = '';
  function setStatus(el, html) {
    if (!el || html === statusHtml) return;
    // 16.32.0: no throttle on this one. The old 900ms gate could leave a stale
    // "arrows: ..." banner on the board long after the arrows came back, which
    // looked like the overlay itself had broken.
    statusHtml = html;
    setHtml(el, html);
  }
  function setHtml(el, html) {
    if (!el || el.__cccHtml === html) return;
    el.__cccHtml = html; el.innerHTML = html;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const escAttr = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const openingOptionsHtml = () => ['<option value="">Off - engine picks</option>']
    .concat([...new Set(Object.values(OPENING_NAMES))]
      .sort((a, b) => a.localeCompare(b))
      .map(n => `<option value="${escAttr(n)}">${escAttr(n)}</option>`))
    .join('');
  // the same board node is asked for dozens of times per frame: keep it
  let boardRef = null;
  // chess.com keeps more than one wc-chess-board in the DOM (a live one plus
  // hidden preview boards). querySelector grabbed whichever came first, so on
  // a phone - and often only after a colour swap - the overlay was pinned to a
  // 0x0 board and the arrows silently hid until a reload. Always pick the one
  // that is actually on screen.
  const boardBox = el => {
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 120) return null;
    return r;
  };
  const getBoard = () => {
    if (boardBox(boardRef)) return boardRef;
    boardRef = null;
    let nodes = [];
    try { nodes = document.querySelectorAll('wc-chess-board, chess-board'); } catch {}
    for (const el of nodes) { if (boardBox(el)) { boardRef = el; break; } }
    if (!boardRef) boardRef = nodes.length ? nodes[0] : null;
    return boardRef;
  };
  // the panel now lives on every chess.com page, /home included
  const onBotPage = () => true;
  // 16.29.0: chess.com's review / coach pages already run their own engine and
  // hold thousands of move nodes. Adding ours there doubled the memory and made
  // Android Chrome show "Aw, Snap!". The panel still shows, the engine stays off.
  const REVIEW_PATH = /\/(coach|review|library|lessons|practice|drills|classroom)\b/i;
  const engineAllowed = () => !REVIEW_PATH.test(String(location.pathname || ''));
  let profPath = null, profName = null;
  const detectProfileFromUrl = () => {
    const path = location.pathname;
    if (path === profPath) return profName;
    profPath = path;
    const m = /\/member\/([^\/\?#]+)/i.exec(path);
    profName = m ? m[1] : null;
    return profName;
  };

  function eloToSkill(elo) {
    const t = Math.max(0, Math.min(1, (elo - 800) / 2900));
    return Math.round(t * 20);
  }

  /* --- 16.34.0: the ELO slider now means an ELO ---------------------------
     It used to move Stockfish's Skill Level, which bottoms out around 1350
     and tops out near 3600, so a 1200 setting still played like a 2000 and a
     3400 setting played like a 3000. Now the engine always searches at full
     strength and the rating decides how big a mistake it is allowed to make:
     humans at a rating lose a measured amount of centipawns per move, so every
     move samples a loss from that rating's curve and plays the engine line
     closest to it. A 1200 really plays like a 1200, and a 2800 still finds the
     top move almost every time. */
  const ELO_CURVE = [
    [400, 165], [600, 140], [800, 118], [1000, 100], [1200, 82],
    [1400, 66], [1600, 54], [1800, 44], [2000, 36], [2200, 29],
    [2400, 23], [2600, 18], [2800, 13], [3000, 9], [3200, 6]
  ];
  const clampElo = elo => Math.max(400, Math.min(3200, Math.round(+elo || 0)));
  // Every model counts centipawns a little differently and tops out somewhere
  // else, so the curve above (measured on modern NNUE) is converted for the
  // engine that is actually loaded, and the rating is capped at what that
  // model can really play. Otherwise the same slider meant five ratings.
  const ELO_ENGINE = {
    sf10: { scale: 0.75, max: 2500 },     // classic eval reads smaller
    sf16: { scale: 1.00, max: 2900 },
    sf18lite: { scale: 1.00, max: 3000 },
    sf19lite: { scale: 1.00, max: 2950 },
    sf19: { scale: 1.00, max: 3200 }
  };
  const ELO_ENGINE_DEFAULT = { scale: 1.00, max: 3000 };
  const eloEngine = () => ELO_ENGINE[S.engineId] || ELO_ENGINE_DEFAULT;
  // the strongest this engine can honestly be on this slider
  const engineElo = elo => Math.max(400, Math.min(eloEngine().max, Math.round(+elo || 0)));
  // centipawns a player of this rating is expected to lose on one move
  function eloAcpl(elo) {
    const e = clampElo(elo);
    for (let i = 1; i < ELO_CURVE.length; i++) {
      const [e1, a1] = ELO_CURVE[i];
      if (e <= e1) {
        const [e0, a0] = ELO_CURVE[i - 1];
        return (a0 + (a1 - a0) * ((e - e0) / (e1 - e0))) * eloEngine().scale;
      }
    }
    return ELO_CURVE[ELO_CURVE.length - 1][1] * eloEngine().scale;
  }
  // the same curve read backwards: how strong is someone losing this much
  function acplToElo(acpl) {
    // read the engine's own numbers back onto the human curve
    const a = Math.max(4, Math.min(200, (+acpl || 0) / eloEngine().scale));
    for (let i = 1; i < ELO_CURVE.length; i++) {
      const [e0, a0] = ELO_CURVE[i - 1], [e1, a1] = ELO_CURVE[i];
      if (a >= a1) {
        const t = a0 === a1 ? 0 : (a0 - a) / (a0 - a1);
        return engineElo(Math.round((e0 + (e1 - e0) * Math.max(0, Math.min(1, t))) / 25) * 25);
      }
    }
    return engineElo(3200);
  }
  // how often that rating drops a real blunder (150 cp or more on one move)
  function eloBlunderRate(elo) {
    const e = clampElo(elo);
    return Math.max(0.006, Math.min(0.2, 0.2 * Math.exp(-(e - 400) / 900)));
  }
  // a weak rating needs more engine candidates to have a bad move to pick
  function eloLineFloor(elo) {
    const e = clampElo(elo);
    return e < 1200 ? 7 : e < 1700 ? 6 : e < 2300 ? 5 : 4;
  }
  function opponentEloEstimate() {
    const me = playingAs();
    const arr = st.moves.filter(m => m.side !== me);
    if (arr.length < 6) return null;
    const recent = arr.slice(-30);
    const acpl = recent.reduce((s, m) => s + (m.cpl || 0), 0) / recent.length;
    return acplToElo(acpl);
  }
  // the rating the next move should actually be played at
  function effectiveElo() {
    const base = engineElo(S.elo);
    if (!(S.autoplay && S.matchAccuracy)) return base;
    const opp = opponentEloEstimate();
    // autoplay keeps doing what it always did: a small step above the opponent
    return opp == null ? base : engineElo(opp + 75);
  }
  function eloNoteText() {
    const e = effectiveElo();
    const a = Math.round(eloAcpl(e));
    const bp = Math.max(8, Math.round(1 / eloBlunderRate(e)));
    const follow = S.autoplay && S.matchAccuracy && opponentEloEstimate() != null;
    return (follow ? 'Following the opponent, so it plays at about ' : 'Plays at about ')
      + e + ': roughly ' + a + ' centipawns lost a move, a real blunder about one move in ' + bp + '.';
  }
  function syncEloNote() {
    if (!panel || !panel.isConnected) return;
    setText($('#ccc-elo-note', panel), eloNoteText());
    const row = $('#ccc-skill-row', panel);
    if (row) row.style.display = S.linkEloSkill ? 'none' : '';
  }
  const BLUNDER_MEAN = 390; // centipawns a real blunder costs on average
  // one sampled loss for one move, in the shape humans actually have: mostly
  // small slips, with a rare big one. The quiet half is scaled down so the two
  // halves together land on the rating's average, not far above it.
  function eloSampleLoss(elo) {
    const p = eloBlunderRate(elo);
    if (Math.random() < p) return { want: 180 + Math.random() * 420, blunder: true };
    const rest = Math.max(4, (eloAcpl(elo) - p * BLUNDER_MEAN) / Math.max(0.2, 1 - p));
    // three uniforms make a cheap normal; the long tail is what humans have
    const g = (Math.random() + Math.random() + Math.random() - 1.5) * 2;
    return { want: Math.max(0, Math.min(700, rest * Math.exp(0.8 * g - 0.32))), blunder: false };
  }
  // play the engine line whose centipawn loss matches this rating's curve
  function eloPickMove(entry, elo) {
    const lines = entry.lines.filter(l => l && l.pv && l.pv[0]);
    if (!lines.length) return entry.best;
    if (lines.length < 2) return lines[0].pv[0];
    const top = lines[0];
    const { want, blunder } = eloSampleLoss(elo);
    let pick = null, gap = Infinity;
    for (const l of lines) {
      const cpl = cplFrom(top.cp, l.cp);
      // never walk into a forced mate, unless this move is the blunder we wanted
      if (!blunder && l.cp < -9000 && top.cp > -9000) continue;
      if (!blunder && cpl > want + 220) continue;
      const d = Math.abs(cpl - want);
      if (d < gap) { gap = d; pick = l; }
    }
    return (pick || top).pv[0];
  }

  const FILES = 'abcdefgh';
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const sqIdx = sq => FILES.indexOf(sq[0]) + (8 - +sq[1]) * 8;
  const idxSq = i => FILES[i % 8] + (8 - Math.floor(i / 8));
  const isWhite = p => p === p.toUpperCase();

  function parseFen(fen) {
    const [place, stm] = fen.split(' ');
    const b = new Array(64).fill(null);
    let i = 0;
    for (const c of place) {
      if (c === '/') continue;
      if (c >= '1' && c <= '8') i += +c;
      else b[i++] = c;
    }
    return { b, stm };
  }
  function material(b, color) {
    let m = 0;
    for (const p of b) if (p && (color === 'w') === isWhite(p)) m += VAL[p.toLowerCase()] || 0;
    return m;
  }
  function applyUci(b, uci) {
    const next = b.slice();
    const from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4));
    let p = next[from];
    next[from] = null;
    if (uci[4]) p = isWhite(p) ? uci[4].toUpperCase() : uci[4].toLowerCase();
    if (p && p.toLowerCase() === 'p' && !next[to] && (from % 8) !== (to % 8)) {
      next[from - (from % 8) + (to % 8)] = null;
    }
    if (p && p.toLowerCase() === 'k' && Math.abs((to % 8) - (from % 8)) === 2) {
      const rFrom = to % 8 === 6 ? from + 3 : from - 4;
      const rTo = to % 8 === 6 ? from + 1 : from - 1;
      next[rTo] = next[rFrom]; next[rFrom] = null;
    }
    next[to] = p;
    return next;
  }
  function sacrificeValue(fen, moves) {
    const { b, stm } = parseFen(fen);
    const opp = stm === 'w' ? 'b' : 'w';
    const diff = bb => material(bb, stm) - material(bb, opp);
    let cur = b;
    for (const m of moves.slice(0, 3)) cur = applyUci(cur, m);
    return diff(b) - diff(cur);
  }
  function detectMove(prevFen, newFen) {
    const A = parseFen(prevFen), B = parseFen(newFen);
    let from = -1, to = -1;
    for (let i = 0; i < 64; i++) {
      if (A.b[i] !== B.b[i]) {
        if (A.b[i] && !B.b[i]) from = i;
        else if (B.b[i] && (!A.b[i] || A.b[i] !== B.b[i])) to = i;
      }
    }
    if (from < 0 && to >= 0) return null;
    // en passant leaves the landing square empty in both positions, so `to`
    // never gets set. It used to return null and wipe the whole game's moves.
    if (from >= 0 && to < 0) {
      const p = A.b[from];
      if (!p || p.toLowerCase() !== 'p') return null;
      const dir = A.stm === 'w' ? -8 : 8;
      const capSq = from + dir;
      for (const t of [capSq - 1, capSq + 1]) {
        if (t < 0 || t > 63) continue;
        if (B.b[t]) continue;                    // landing square is empty
        if (Math.abs(t % 8 - from % 8) !== 1) continue;
        if (A.b[capSq] && A.b[capSq].toLowerCase() === 'p' && !B.b[capSq]) {
          return { uci: idxSq(from) + idxSq(t), mover: A.stm };
        }
      }
      return null;
    }
    if (from < 0 || to < 0) return null;
    let uci = idxSq(from) + idxSq(to);
    if (A.b[from] && A.b[from].toLowerCase() === 'p' && B.b[to] && B.b[to].toLowerCase() !== 'p') {
      uci += B.b[to].toLowerCase();
    }
    return { uci, mover: A.stm };
  }
  function notation(fen, uci) {
    const { b } = parseFen(fen);
    const from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4));
    const p = b[from];
    if (!p) return uci;
    const kind = p.toLowerCase();
    if (kind === 'k' && Math.abs((to % 8) - (from % 8)) === 2) return to % 8 === 6 ? 'O-O' : 'O-O-O';
    const cap = !!b[to] || (kind === 'p' && (from % 8) !== (to % 8));
    const dest = uci.slice(2, 4);
    const promo = uci[4] ? '=' + uci[4].toUpperCase() : '';
    if (kind === 'p') return (cap ? uci[0] + 'x' : '') + dest + promo;
    return kind.toUpperCase() + (cap ? 'x' : '') + dest;
  }
  function squareCenter(sq) {
    const f = FILES.indexOf(sq[0]), r = 8 - +sq[1];
    return [f * 100 + 50, r * 100 + 50];
  }
  function detectThreats(fen) {
    const { b, stm } = parseFen(fen);
    const opp = stm === 'w' ? 'b' : 'w';
    const myPieces = [], oppPieces = [];
    for (let i = 0; i < 64; i++) {
      if (!b[i]) continue;
      if ((b[i] === b[i].toUpperCase()) === (stm === 'w')) myPieces.push({ sq: i, p: b[i] });
      else oppPieces.push({ sq: i, p: b[i] });
    }
    const threats = [];
    for (const p of myPieces) {
      if (p.p.toLowerCase() === 'k') continue;
      let attackers = 0, defenders = 0;
      for (const o of oppPieces) {
        if (Math.abs((o.sq % 8) - (p.sq % 8)) <= 1 && Math.abs(Math.floor(o.sq / 8) - Math.floor(p.sq / 8)) <= 1) attackers++;
      }
      for (const a of myPieces) {
        if (a.sq === p.sq) continue;
        if (Math.abs((a.sq % 8) - (p.sq % 8)) <= 1 && Math.abs(Math.floor(a.sq / 8) - Math.floor(p.sq / 8)) <= 1) defenders++;
      }
      if (attackers > 0 && defenders === 0) threats.push({ sq: p.sq, p: p.p, kind: 'hanging' });
    }
    return threats;
  }

  // counters so the on-board pill can say exactly where the engine stalls
  const engDbg = { uci: 0, ready: 0, info: 0, pv: 0, best: 0, err: 0, last: '', mode: '', engine: '' };
  const Engine = (() => {
    let w = null, ready = false, cur = null, next = null, initPromise = null, lastMsg = 0, dead = false,
      activeId = DEFAULT_ENGINE.id;
    const send = m => w && w.postMessage(m);
    // one engine file: its js text plus, for wasm builds, the absolute .wasm url
    async function load(def) {
      let lastErr = null;
      for (const src of def.sources) {
        let ctrl = null, timer = 0;
        try {
          // 16.29.0: no timeout meant a phone on a slow link sat on this fetch
          // for minutes and then opened more workers for the fallback engine.
          // Several big engines alive at once is what crashed the tab.
          if (typeof AbortController === 'function') {
            ctrl = new AbortController();
            timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, TOUCH ? 12000 : 45000);
          }
          const res = await fetch(src.js, ctrl ? { cache: 'force-cache', signal: ctrl.signal } : { cache: 'force-cache' });
          if (timer) { clearTimeout(timer); timer = 0; }
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const txt = await res.text();
          if (timer) { clearTimeout(timer); timer = 0; }
          if (!txt || txt.length < 20000) throw new Error('engine file too small');
          return { code: txt, wasm: src.wasm || null };
        } catch (e) {
          if (timer) clearTimeout(timer);
          lastErr = e;
        }
      }
      throw new Error('engine download failed - ' + ((lastErr && lastErr.message) || lastErr) +
        (IOS ? ' (iOS: allow this site to load cdnjs / jsdelivr / unpkg)' : ''));
    }
    function init() {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        let def = engineDef(S.engineId), loaded = null;
        try { loaded = await load(def); }
        catch (e) {
          if (def === DEFAULT_ENGINE) throw e;
          // a picked engine that will not load must never leave her with no arrows
          console.warn('[CCC] engine ' + def.id + ' unavailable, using ' + DEFAULT_ENGINE.id, e);
          st.engineFallback = def.name;
          def = DEFAULT_ENGINE;
          loaded = await load(def);
        }
        activeId = def.id;
        engDbg.engine = def.id;
        // wasm builds look for their sidecar through the worker URL hash; a node
        // running in a blob worker may not keep the fragment, so the path is also
        // written straight into the js when the anchor is there
        const wasm = loaded.wasm ? encodeURIComponent(loaded.wasm) : '';
        let js = loaded.code;
        if (wasm && js.indexOf('self.location.hash.substr(1)') > -1) {
          js = js.split('self.location.hash.substr(1)').join(JSON.stringify(wasm));
        }
        const url = URL.createObjectURL(new Blob([js], { type: 'text/javascript' })) +
          (wasm ? '#' + wasm : '');
        // blob worker first; if the page CSP or Firefox blocks it, try a bundled url
        const candidates = def.id === 'sf10' ? [url].concat(SF10_SOURCES) : [url];
        let startErr = null;
        // A worker can answer uci/isready and then never search (this is exactly
        // what iOS did after the hash/threads setoptions). So every candidate has
        // to pass a real 2-ply search before we trust it - once with the options,
        // once without, so a bad setoption can never kill the engine.
        const tryWorker = async (worker, withOptions) => {
          await new Promise((res, rej) => {
            const t = setTimeout(() => rej(new Error('engine start timeout')), TOUCH ? 12000 : 25000);
            worker.onmessage = e => {
              const s = String(e.data);
              lastMsg = Date.now();
              if (s === 'uciok') { engDbg.uci++; worker.postMessage('isready'); }
              else if (s === 'readyok') { engDbg.ready++; clearTimeout(t); res(); }
            };
            worker.onerror = err => { clearTimeout(t); rej(new Error('engine failed to start - ' + ((err && err.message) || 'worker error'))); };
            worker.postMessage('uci');
          });
          if (withOptions) {
            // small hash and one thread on phones - Safari kills tabs that allocate big
            worker.postMessage('setoption name Hash value ' + (TOUCH ? 16 : 64));
            worker.postMessage('setoption name Threads value ' + (TOUCH ? 1 : 2));
          }
          worker.postMessage('ucinewgame');
          const searched = await new Promise(res => {
            const t = setTimeout(() => res(false), 6000);
            const onMsg = e => {
              const s = String(e.data);
              lastMsg = Date.now();
              if (s.startsWith('bestmove')) {
                clearTimeout(t);
                try { worker.removeEventListener('message', onMsg); } catch {}
                res(true);
              }
            };
            try { worker.addEventListener('message', onMsg); } catch {}
            worker.postMessage('position startpos');
            worker.postMessage('go depth 2');
          });
          if (!searched) throw new Error('engine answers but never searches');
        };
        // 16.29.0: every candidate used to get two fresh workers, so a broken
        // engine could stack up to eight big workers on one page. Phones get
        // two attempts in total, desktops four.
        const maxTries = TOUCH ? 2 : 4;
        let tries = 0;
        for (const src of candidates) {
          if (w || tries >= maxTries) break;
          for (const withOptions of [true, false]) {
            if (tries >= maxTries) break;
            tries++;
            let worker = null;
            try { worker = new Worker(src); }
            catch (e) { startErr = e; break; }
            try {
              await tryWorker(worker, withOptions);
              w = worker;
              engDbg.mode = (withOptions ? 'full' : 'plain');
              break;
            } catch (e) { startErr = e; try { worker.terminate(); } catch {} }
          }
        }
        if (!w) throw new Error('engine blocked or cannot search - ' + ((startErr && startErr.message) || startErr));
        w.onmessage = e => onLine(String(e.data));
        // a worker crash after init used to be silent: catch it and let tick reboot
        w.onerror = () => { dead = true; engDbg.err++; try { markDirty(); } catch {} };
        ready = true;
      })();
      return initPromise;
    }
    function onLine(s) {
      lastMsg = Date.now();
      if (!s) return;
      engDbg.last = s.length > 56 ? s.slice(0, 56) : s;
      if (s.startsWith('info')) { engDbg.info++; if (s.includes(' pv ')) engDbg.pv++; }
      else if (s.startsWith('bestmove')) engDbg.best++;
      if (!cur) return;
      if (s.startsWith('bestmove')) {
        const c = cur; cur = null;
        const bm = s.split(' ')[1];
        if (!c.superseded && c.onDone) c.onDone(bm && bm !== '(none)' ? bm : null);
        pump();
        return;
      }
      if (cur.superseded || !s.startsWith('info')) return;
      if (!s.includes(' pv ') || s.includes('bound')) return;
      const sc = /score (cp|mate) (-?\d+)/.exec(s);
      const dm = / depth (\d+)/.exec(s);
      const pv = / pv (.+)$/.exec(s);
      if (!sc || !dm || !pv) return;
      const mm = / multipv (\d+)/.exec(s);
      const n = +sc[2];
      const isMate = sc[1] === 'mate';
      const cp = isMate ? (n > 0 ? 10000 - n * 10 : -10000 - n * 10) : n;
      cur.onInfo && cur.onInfo({ depth: +dm[1], mpv: mm ? +mm[1] : 1, cp, mate: isMate ? n : null, pv: pv[1].trim().split(' ') });
    }
    function pump() {
      if (cur || !next || !ready) return;
      cur = next; next = null;
      cur.t0 = Date.now();
      send('setoption name Skill Level value ' + (cur.skill != null ? cur.skill : 20));
      send('setoption name MultiPV value ' + (cur.multipv || 1));
      if (cur.contempt != null) send('setoption name Contempt value ' + cur.contempt);
      const job = cur;
      send('position fen ' + job.fen);
      if (job.depth) send('go depth ' + job.depth);
      else send('go movetime ' + Math.round(job.movetime || 1000));
      // if the options above wedged the engine, ask again with bare commands
      setTimeout(() => {
        if (cur !== job || job.retried) return;
        if (lastMsg > job.t0) return;
        job.retried = true;
        send('position fen ' + job.fen);
        if (job.depth) send('go depth ' + job.depth);
        else send('go movetime ' + Math.round(job.movetime || 1000));
      }, 2500);
    }
    function search(job) {
      if (cur) {
        const old = cur;
        old.superseded = true;
        send('stop');
        // if a stopped search never answers bestmove the queue would stall forever
        setTimeout(() => {
          if (cur === old) { cur = null; pump(); }
          else if (!cur && next) pump();
        }, 900);
      }
      next = job;
      if (!cur) pump();
    }
    function stop() { next = null; if (cur) { cur.superseded = true; send('stop'); } }
    function newGame() { if (ready) send('ucinewgame'); }
    // how long the current search has been running without a single engine byte
    function silentMs() { return cur ? Date.now() - ((lastMsg > cur.t0) ? lastMsg : cur.t0) : 0; }
    function isDead() { return dead; }
    // nuke a wedged worker so the next bootEngine() gets a clean one
    function restart() {
      try { if (w) { w.onmessage = null; w.onerror = null; w.terminate(); } } catch {}
      w = null; ready = false; cur = null; next = null; initPromise = null; lastMsg = 0; dead = false;
    }
    return { init, search, stop, newGame, restart, silentMs, isDead, name: () => engineDef(activeId).name };
  })();

  const st = {
    fen: null, lastMove: null, evals: new Map(),
    engineOk: false, engineError: null, engineFallback: null,
    pending: null, plan: null,
    moves: [], path: [], gameId: null,
    threats: [], timeLeft: 0,
    openingRating: 1500, openingMoves: 0,
    turnStart: 0, moveSentFor: null,
    clockPeak: 0, clockAt: 0, clockLeft: null,
    hydrated: false, unrated: [],
  };
  let panel = null, accPanel = null, profilePanel = null, overlay = null, mounted = false, dirty = false, launchBtn = null, moveBtn = null, userHidden = false;
  function syncLauncher() {
    if (!launchBtn) return;
    launchBtn.hidden = !TOUCH || !(panel && panel.hidden);
  }
  function syncMoveBtn() {
    if (!moveBtn) return;
    moveBtn.hidden = S.hotkeyBtn === false;
  }
  function bootEngine() {
    if (st.engineOk || st.engineError) return;
    if (!engineAllowed()) return;
    if (!getBoard()) return;
    // a page that keeps failing to boot an engine must not keep opening workers
    if ((st.engBoots || 0) >= 4) {
      st.engineError = 'Engine stopped - reload to retry';
      syncEngineNote(); markDirty();
      return;
    }
    st.engBoots = (st.engBoots || 0) + 1;
    Engine.init()
      .then(() => {
        st.engBoots = 0;
        st.engineOk = true;
        st.engineError = null;
        console.log('[CCC] engine ready: ' + Engine.name());
        syncEngineNote();
        markDirty();
        if (!S.engineOn) return;
        // phones often reach the board before chess.com exposes a FEN
        const f = st.fen || resolveFen(getBoard());
        if (f && f !== st.fen) onPosition(f);
        else if (st.fen) startAnalysis();
      })
      .catch(err => { st.engineError = 'Engine blocked / failed'; console.error('[CCC] engine error', err); syncEngineNote(); markDirty(); });
  }
  // render is heavy; cap it so a fast engine can not starve chess.com's own JS
  let lastRender = 0;
  // a fault that keeps repeating every quarter second can lock a phone up on
  // its own. After a burst of them the heavy parts switch off instead.
  let errAt = 0, errN = 0;
  function noteError(where, e) {
    const now = Date.now();
    if (now - errAt > 10000) { errAt = now; errN = 0; }
    errN++;
    console.error('[CCC] ' + where, e);
    if (errN !== 30) return;
    errN = 0;
    S.engineOn = false; save();
    st.engineError = 'Too many errors - engine off (reload to retry)';
    st.engineOk = false;
    try { Engine.restart(); } catch {}
    if (overlay) { try { overlay.remove(); } catch {} overlay = null; }
    console.warn('[CCC] too many errors - heavy features off');
  }
  function markDirty() {
    if (dirty) return;
    dirty = true;
    const wait = Math.max(16, 110 - (performance.now() - lastRender));
    setTimeout(() => {
      dirty = false; lastRender = performance.now();
      try { render(); } catch (e) { noteError('render', e); }
    }, wait);
  }
  const playingAs = () => {
    const board = getBoard();
    if (!board) return 'w';
    try {
      if (board.game && typeof board.game.getPlayingAs === 'function') {
        const v = board.game.getPlayingAs();
        return v === 1 || v === 'w' || v === 'white' ? 'w' : 'b';
      }
    } catch {}
    if (/flipped/i.test(board.className || '')) return 'b';
    return 'w';
  };
  const isMyTurn = () => !!st.fen && st.fen.split(' ')[1] === playingAs();

  const CP_CLAMP = 1200;
  function winProb(cp) {
    // Lichess-style expected-points curve (centipawns â†’ win%)
    const c = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, cp | 0));
    return 1 / (1 + Math.exp(-0.00368208 * c));
  }
  // Centipawn loss relative to best, from the side-to-move POV
  function cplFrom(topCp, playedCp) {
    return Math.max(0, (topCp | 0) - (playedCp | 0));
  }
  // Chess.com-ish classification thresholds on win% loss + CPL
  function classifyByLoss(loss, cpl, isTop) {
    if (isTop) return 'best';
    // win-prob loss bands, tightened so quiet shuffles stop reading as great
    if (loss <= 0.006 || cpl <= 8) return 'excellent';
    if (loss <= 0.015 || cpl <= 20) return 'good';
    if (loss <= 0.04 || cpl <= 50) return 'inaccuracy';
    if (loss <= 0.10 || cpl <= 130) return 'mistake';
    return 'blunder';
  }
  function fmtEval(entry) {
    const l = entry.lines.filter(Boolean)[0];
    if (!l) return entry.terminal === 'mate' ? 'Mate' : '';
    const white = entry.stm === 'w';
    if (l.mate != null) { const m = white ? l.mate : -l.mate; return (m > 0 ? '#' : '#-') + Math.abs(m); }
    const cp = white ? l.cp : -l.cp;
    return (cp > 0 ? '+' : '') + (cp / 100).toFixed(2);
  }
  function predictMoveRating(entry, uci) {
    const lines = entry.lines.filter(Boolean);
    if (!lines.length || !lines[0]) return null;
    const top = lines[0];
    if (!top.pv || !top.pv.length) return null;
    const isTop = top.pv[0] === uci;
    if (isTop) {
      // theory is theory: a move that stays on a known opening line is Book,
      // never "Great move". This is what made every early move read great.
      const after = st.path.concat([uci]).join(' ');
      if (st.path.length <= 15 && OPENING_NAMES[after]) return 'book';
      const nextBooks = bookMoves(st.path.join(' '));
      if (st.path.length <= 15 && nextBooks && nextBooks.has(uci)) return 'book';
      const replyPv = top.pv.slice(1, 3);
      const sac = sacrificeValue(st.fen, [uci, ...replyPv]);
      const wp = winProb(top.cp);
      // great / brilliant need depth and a real gap, not an opening shrug
      if (sac >= 2 && wp >= 0.45 && wp < 0.92 && top.depth >= 14) return 'brilliant';
      if (lines.length > 1 && st.path.length >= 10
        && wp - winProb(lines[1].cp) >= 0.15 && wp >= 0.3 && wp < 0.94 && top.depth >= 12) return 'great';
      return 'best';
    }
    const alt = lines.find(l => l.pv && l.pv[0] === uci);
    if (alt) {
      const loss = Math.max(0, winProb(top.cp) - winProb(alt.cp));
      const cpl = cplFrom(top.cp, alt.cp);
      return classifyByLoss(loss, cpl, false);
    }
    return 'blunder';
  }
  function rateMove(mv) {
    if (!mv || !mv.prevFen || !mv.newFen) return null;
    const pathBefore = st.path.slice(0, -1).join(' ');
    const bookSet = bookMoves(pathBefore);
    const ply = st.path.length;
    const fullPath = st.path.join(' ');
    const theory = ply <= 16 && (!!OPENING_NAMES[fullPath] || !!openingName(st.path));
    if (bookSet && bookSet.has(mv.uci) && ply <= 18) {
      return { key: 'book', loss: 0, cpl: 0, cpAfter: 0, wpBefore: null, wpAfter: null };
    }
    const pre = st.evals.get(mv.prevFen);
    const post = st.evals.get(mv.newFen);
    const preLines = pre ? pre.lines.filter(Boolean) : [];
    // need real depth before we stamp a label
    if (!preLines[0] || preLines[0].depth < 8) return null;
    const top = preLines[0];
    const inPre = preLines.find(l => l.pv && l.pv[0] === mv.uci);
    const postLines = post ? post.lines.filter(Boolean) : [];
    let cpAfter;
    if (inPre) cpAfter = inPre.cp;
    else if (post && post.terminal === 'mate') cpAfter = top.mate != null && top.mate > 0 ? -10000 : 10000;
    else if (post && post.terminal === 'draw') cpAfter = 0;
    else if (postLines[0] && postLines[0].depth >= 8) cpAfter = -postLines[0].cp;
    else return null;
    const wpBest = winProb(top.cp);
    const wpAfter = winProb(cpAfter);
    const loss = Math.max(0, Math.min(1, wpBest - wpAfter));
    const cpl = cplFrom(top.cp, cpAfter);
    const isTop = top.pv && mv.uci === top.pv[0];
    let key = classifyByLoss(loss, cpl, isTop);
    // still inside known theory and not losing anything: that is a Book move
    if (theory && loss <= 0.025 && cpl <= 30) {
      return { key: 'book', loss, cpl, cpAfter, wpBefore: wpBest, wpAfter };
    }
    // upgrade top moves
    if (isTop || loss <= 0.015) {
      const replyPv = postLines[0] ? postLines[0].pv.slice(0, 2) : (top.pv || []).slice(1, 3);
      const sac = sacrificeValue(mv.prevFen, [mv.uci, ...replyPv]);
      if (sac >= 2 && wpAfter >= 0.45 && wpBest < 0.92 && top.depth >= 14) key = 'brilliant';
      else if (isTop && ply >= 10 && preLines.length > 1 && wpBest - winProb(preLines[1].cp) >= 0.15
        && wpBest >= 0.3 && wpBest < 0.94 && top.depth >= 12) key = 'great';
      else if (isTop) key = 'best';
    }
    // missed win / hanging swing
    if (key !== 'brilliant' && key !== 'great' && key !== 'best' && key !== 'book') {
      const prevRated = st.moves.length ? st.moves[st.moves.length - 1] : null;
      const oppErred = prevRated && prevRated.side !== mv.mover
        && (prevRated.classKey === 'mistake' || prevRated.classKey === 'blunder' || prevRated.classKey === 'inaccuracy')
        && prevRated.loss >= 0.06;
      const gapToSecond = preLines.length > 1 ? wpBest - winProb(preLines[1].cp) : wpBest;
      const winningChance = wpBest >= 0.60 || (wpBest >= 0.52 && gapToSecond >= 0.10);
      const missedSwing = loss >= 0.07 && (wpBest - wpAfter) >= 0.09;
      // forced mate let go
      const missedMate = top.mate != null && top.mate > 0 && (cpAfter < 500 || (postLines[0] && postLines[0].mate != null && postLines[0].mate < 0));
      if (((oppErred || winningChance) && missedSwing && !isTop) || missedMate) key = 'miss';
    }
    return { key, loss, cpl, cpAfter, wpBefore: wpBest, wpAfter };
  }
  /* Per-move accuracy: the published Lichess/chess.com curve on win% given up.
     103.1668 * e^(-0.04354 * lostWinPercent) - 3.1669
     No class floors, no hard caps: a best move scores 100 because it gave up
     nothing, not because it was labelled 'best'. */
  function moveAccuracy(loss, classKey) {
    if (classKey === 'book') return 100;
    const drop = Math.max(0, Math.min(1, loss || 0)) * 100;
    const acc = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
    return Math.max(0, Math.min(100, acc));
  }

  /* Game accuracy, the real two-pass way (this is what the sites do):
       1. volatility-weighted mean - each move weighted by the std deviation of
          the win% in a sliding window around it, so sharp stretches count more;
       2. harmonic mean - dominated by the worst moves, so one blunder dents it.
     The score is the average of the two. A plain mean is what made the old
     readout ~7 points too kind. */
  const ACC_WINDOW_MIN = 2, ACC_WINDOW_MAX = 8;
  const ACC_WEIGHT_MIN = 0.5, ACC_WEIGHT_MAX = 12;

  function stdDev(xs) {
    const n = xs.length;
    if (n < 2) return 0;
    let sum = 0;
    for (const x of xs) sum += x;
    const mean = sum / n;
    let sq = 0;
    for (const x of xs) sq += (x - mean) * (x - mean);
    return Math.sqrt(sq / n);
  }

  function volatilityWeights(all) {
    const seq = all.map(m => {
      const wp = m.wpAfter == null ? null : (m.side === 'w' ? m.wpAfter : 1 - m.wpAfter);
      return wp == null ? null : wp * 100;
    });
    let last = null;
    for (let i = 0; i < seq.length; i++) { if (seq[i] == null) seq[i] = last; else last = seq[i]; }
    let next = null;
    for (let i = seq.length - 1; i >= 0; i--) { if (seq[i] == null) seq[i] = next; else next = seq[i]; }
    for (let i = 0; i < seq.length; i++) if (seq[i] == null) seq[i] = 50;
    const size = Math.max(ACC_WINDOW_MIN, Math.min(ACC_WINDOW_MAX, Math.round(seq.length / 10)));
    return seq.map((_, i) => Math.max(ACC_WEIGHT_MIN,
      Math.min(ACC_WEIGHT_MAX, stdDev(seq.slice(Math.max(0, i - size + 1), i + 1)))));
  }

  /* â”€â”€â”€ Legitimizer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
     Always on, one rule for every depth: the deeper the search, the smaller
     the chance of handing over a slightly imperfect move. A 4-ply search
     looks like a quick human (real mistakes); a 20-ply search looks like a
     strong one (a rare, tiny slip). Nothing ever comes out machine-perfect,
     and no accuracy we show can land on 97 or 99 - those are the two numbers
     anti-cheat looks at first. */
  const LEGIT_ACC_KNEE = 92;        // above this, accuracy gets compressed
  const LEGIT_ACC_CEILING = 96.4;   // the highest number we ever show
  function legitErrorChance(depth) {
    const d = Math.max(1, Math.min(30, depth || 1));
    // d4 ~ 26%, d8 ~ 11%, d12 ~ 5%, d16 ~ 2%, d20 ~ 1%, d24+ ~ 0.4%
    return Math.max(0.004, Math.min(0.42, 0.62 * Math.exp(-d / 4.6)));
  }
  function legitErrorLoss(depth) {
    const d = Math.max(1, Math.min(30, depth || 1));
    // how much win% the slip may cost: big at low depth, a sliver at high
    return Math.max(0.012, 0.26 * Math.exp(-d / 9));
  }
  function legitAccuracy(raw) {
    if (raw == null || !isFinite(raw)) return raw;
    let a = raw;
    if (a > LEGIT_ACC_KNEE) a = LEGIT_ACC_KNEE + (a - LEGIT_ACC_KNEE) * 0.55;
    return Math.max(0, Math.min(LEGIT_ACC_CEILING, a));
  }
  // returns a depth-appropriate imperfect move, or null to let it play clean
  function legitPick(entry) {
    if (!entry) return null;
    const depth = entry.depth || 0;
    if (Math.random() >= legitErrorChance(depth)) return null;
    const lines = entry.lines.filter(l => l && l.pv && l.pv[0]);
    if (lines.length < 2) return null;
    const top = lines[0];
    const want = legitErrorLoss(depth) * (0.55 + Math.random() * 0.9);
    let pick = null, gap = Infinity;
    for (const l of lines.slice(1)) {
      const drop = Math.max(0, winProb(top.cp) - winProb(l.cp));
      const d = Math.abs(drop - want);
      if (d < gap) { gap = d; pick = l; }
    }
    return pick ? pick.pv[0] : null;
  }

  function gameAccuracy(list, all) {
    if (!list || !list.length) return null;
    const source = (all && all.length) ? all : list;
    const weights = volatilityWeights(source);
    const indexOf = new Map();
    source.forEach((m, i) => indexOf.set(m.key, i));
    let wSum = 0, wAcc = 0, hSum = 0;
    for (const m of list) {
      const i = indexOf.has(m.key) ? indexOf.get(m.key) : -1;
      const w = i >= 0 ? weights[i] : 1;
      wSum += w;
      wAcc += w * m.acc;
      hSum += 1 / Math.max(12, m.acc);
    }
    const weighted = wAcc / wSum;
    // the harmonic part used to be half the score, so one blunder took a 90 down
    // to about 50. Keep it as a light nudge instead: a blunder still drops the
    // number, just not off a cliff.
    const harmonic = list.length / hSum;
    return legitAccuracy(Math.max(0, Math.min(100, weighted * 0.82 + harmonic * 0.18)));
  }
  function pushRatedMove(mv) {
    if (!mv || !mv.rating) return;
    const key = mv.uci + '|' + mv.prevFen;
    if (st.moves.some(m => m.key === key)) return;
    const side = mv.mover;
    const acc = moveAccuracy(mv.rating.loss, mv.rating.key, mv.rating.cpl);
    st.moves.push({
      key, side, classKey: mv.rating.key, loss: mv.rating.loss, cpl: mv.rating.cpl || 0, acc,
      uci: mv.uci, ply: st.moves.length + 1,
      wpBefore: mv.rating.wpBefore, wpAfter: mv.rating.wpAfter,
    });
    // a marathon game must not grow these arrays for ever
    if (st.moves.length > 400) st.moves.splice(0, st.moves.length - 400);
    if (st.path.length > 400) st.path.splice(0, st.path.length - 400);
    if (side === playingAs() && st.path.length <= 16) {
      const good = ['book', 'best', 'excellent', 'great', 'brilliant', 'good'].includes(mv.rating.key);
      const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(mv.rating.key);
      if (good) st.openingRating = Math.min(3700, st.openingRating + 50);
      else if (bad) st.openingRating = Math.max(400, st.openingRating - 50);
      st.openingMoves++;
    }
    saveHist();
  }
  function tryRateLast() {
    if (!st.lastMove || st.lastMove.rating) return;
    const r = rateMove(st.lastMove);
    if (r) { st.lastMove.rating = r; pushRatedMove(st.lastMove); markDirty(); }
  }
  // moves played before the engine had an eval for that position: keep retrying
  function queueUnrated(mv) {
    if (!mv || !mv.prevFen) return;
    if (!st.unrated) st.unrated = [];
    if (st.unrated.some(q => q.uci === mv.uci && q.prevFen === mv.prevFen)) return;
    st.unrated.push({ uci: mv.uci, prevFen: mv.prevFen, mover: mv.mover });
    if (st.unrated.length > 80) st.unrated.shift();
  }
  function retryUnrated() {
    if (!st.unrated || !st.unrated.length) return;
    const keep = [];
    for (const q of st.unrated) {
      const r = rateMove({ uci: q.uci, prevFen: q.prevFen, mover: q.mover, rating: null });
      if (r) pushRatedMove({ uci: q.uci, prevFen: q.prevFen, mover: q.mover, rating: r });
      else keep.push(q);
    }
    if (keep.length !== st.unrated.length) markDirty();
    st.unrated = keep;
  }

  /* â”€â”€â”€ phone memory watch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
     Android kills a renderer that runs out of memory and the tab shows
     "Aw, Snap!". Chrome exposes the heap, so when we get close we throw away
     the caches, and in a real emergency shut the engine down instead of
     letting the whole page die. */
  let memAt = 0;
  function memoryGuard() {
    const now = Date.now();
    if (now - memAt < 15000) return;
    memAt = now;
    let used = 0, limit = 0;
    try {
      const m = performance.memory;
      if (m) { used = m.usedJSHeapSize || 0; limit = m.jsHeapSizeLimit || 0; }
    } catch {}
    if (!used) return;
    if (used <= 700 * 1048576 && !(limit && used > limit * 0.8)) return;
    console.warn('[CCC] memory ' + Math.round(used / 1048576) + 'MB - clearing caches');
    st.evals.clear();
    st.unrated = [];
    try { bookCache.clear(); } catch {}
    if (limit && used > limit * 0.85) {
      // past this point a reload is cheaper than an "Aw, Snap!"
      st.engineError = 'Low memory - engine off (reload to retry)';
      st.engineOk = false;
      try { Engine.restart(); } catch {}
      syncEngineNote();
    } else {
      try { Engine.stop(); } catch {}
    }
    markDirty();
  }

  const BEST_MOVE_KEYS = ['best', 'great', 'brilliant'];
  function accuracyStats() {
    const me = playingAs();
    const mine = st.moves.filter(m => m.side === me);
    const opp = st.moves.filter(m => m.side !== me);
    const agg = arr => gameAccuracy(arr, st.moves);
    // Ultimate accuracy: her best + great + brilliant moves over every move
    // played in the game so far, as a percentage to one decimal.
    const bmcBest = mine.filter(m => BEST_MOVE_KEYS.includes(m.classKey)).length;
    const bmcTotal = st.moves.length;
    return {
      me: { n: mine.length, acc: agg(mine) },
      opp: { n: opp.length, acc: agg(opp) },
      all: { n: st.moves.length, acc: agg(st.moves) },
      bmc: {
        n: bmcBest, total: bmcTotal,
        pct: bmcTotal ? Math.round((bmcBest / bmcTotal) * 1000) / 10 : null,
      },
    };
  }
  function estimateElo(arr) {
    if (!arr.length) return null;
    const avgAcc = arr.reduce((s, m) => s + m.acc, 0) / arr.length;
    if (avgAcc >= 98) return 2800;
    if (avgAcc >= 95) return 2400;
    if (avgAcc >= 90) return 2000;
    if (avgAcc >= 85) return 1600;
    if (avgAcc >= 80) return 1200;
    if (avgAcc >= 70) return 800;
    return 400;
  }

  function opponentAccuracy() {
    const me = playingAs();
    const opp = st.moves.filter(m => m.side !== me);
    if (!opp.length) return null;
    const avg = opp.reduce((s, m) => s + m.acc, 0) / opp.length;
    const recent = opp.slice(-8);
    const rAvg = recent.length ? recent.reduce((s, m) => s + m.acc, 0) / recent.length : avg;
    return { avg, recent: rAvg, n: opp.length };
  }
  // 16.33.0: no modes left. Autoplay always matches the opponent and then
  // edges a little past them, and the legitimizer still stops it at the cap.
  function targetAccuracy() {
    const opp = opponentAccuracy();
    let target;
    if (opp && opp.n > 0) target = Math.min(LEGIT_ACC_CEILING - 4, opp.recent + 3);
    else target = Math.min(LEGIT_ACC_CEILING - 4, 75); // no opp moves yet
    // wider band early (few samples), tighter later
    const band = (!opp || opp.n < 4) ? 0.12 : (opp.n < 10 ? 0.08 : 0.05);
    return { target, band, opp };
  }
  function candidateAccuracy(entry, uci) {
    const lines = entry.lines.filter(Boolean);
    if (!lines.length) return null;
    const top = lines[0];
    if (top.pv && uci === top.pv[0]) return 100;
    const alt = lines.find(l => l.pv && l.pv[0] === uci);
    if (!alt) return 35;
    const loss = Math.max(0, winProb(top.cp) - winProb(alt.cp));
    const cpl = cplFrom(top.cp, alt.cp);
    return moveAccuracy(loss, classifyByLoss(loss, cpl, false), cpl);
  }
  function pickMoveMatchingAccuracy(entry) {
    const tgt = targetAccuracy();
    const lines = entry.lines.filter(Boolean);
    if (!lines.length) return entry.best;
    if (!tgt) return entry.best;
    const target = tgt.target;
    // need room under the ceiling: if we're already above target, prefer slightly weaker lines
    const candidates = lines.map(l => {
      if (!l || !l.pv || !l.pv[0]) return null;
      return { uci: l.pv[0], acc: candidateAccuracy(entry, l.pv[0]), cp: l.cp };
    }).filter(Boolean);
    if (!candidates.length) return entry.best;
    // score: distance to target, slight preference for not overshooting high accuracy
    const scored = candidates.map(c => {
      const over = Math.max(0, c.acc - target);
      const under = Math.max(0, target - c.acc);
      // penalize being too accurate harder than being a bit weak
      const d = under + over * 1.8;
      return { ...c, d };
    }).sort((a, b) => (a.d - b.d) || (Math.abs(a.acc - target) - Math.abs(b.acc - target)));
    const bestFit = scored[0];
    // if top engine move is already inside band, use it (looks natural)
    const top = candidates[0];
    if (top && Math.abs(top.acc - target) <= tgt.band) return top.uci;
    return bestFit.uci;
  }




  // â•â•â• Auto move: one pipeline for autoplay, the hotkey and the â™Ÿ button â•â•â•
  // Everything that plays a move for her goes through autoDrive(). It picks
  // once per position, waits the human-ish delay, then fires. Nothing else
  // schedules a move, so no two paths can fight over one turn.
  // 16.30.0: autoplay is a real state machine now. Every path that plays a
  // move writes its state here, and the panel, the header badge and the
  // session log all read the same thing, so what she sees is always what the
  // driver is doing - not a sentence left over from the last attempt.
  const AP_STATE = {
    off: 'OFF', idle: 'IDLE', wait: 'WAIT', think: 'THINK',
    play: 'PLAY', sent: 'SENT', paused: 'PAUSED', over: 'OVER', error: 'ERROR',
  };
  const ap = {
    fen: null,      // position the pending move belongs to
    uci: null,      // the move we chose
    sendAt: 0,      // when to play it
    sentAt: 0,      // when we played it
    chosenAt: 0,    // when the move was picked
    kind: 'auto',   // 'auto' | 'best' | 'second' | 'blunder'
    want: 0,        // hotkey pressed, waiting for the engine
    wantKind: 'best',
    tries: 0,
    state: 'off',
    reason: 'Autoplay is off',
    over: false,
    log: [],        // newest first: the last few moves autoplay played
    session: { moves: 0, fast: 0, totalMs: 0, since: Date.now() },
  };
  let apChipKey = '', apSessKey = '', apBestKey = '';
  function apStateName() { return AP_STATE[ap.state] || 'IDLE'; }
  // one place paints the autoplay UI; a cheap key stops it redrawing on every
  // tick when nothing actually changed.
  function apPaint(force) {
    if (!panel || !panel.isConnected) return;
    const ck = ap.state + '|' + ap.reason + '|' + apCountdownText();
    if (force || ck !== apChipKey) {
      apChipKey = ck;
      const chip = $('#ccc-ap-chip', panel);
      if (chip) {
        setText(chip, apStateName());
        chip.className = 'ccc-ap-chip ' + ap.state;
      }
      const line = $('#ccc-ap-state', panel);
      if (line) setText(line, ap.reason || '');
      const sub = $('#ccc-ap-status', panel);
      if (sub) setText(sub, apCountdownText());
      const qa = $('#ccc-power-auto', panel);
      if (qa) {
        qa.classList.toggle('on', !!S.autoplay);
        qa.title = ap.reason || '';
        const qs = $('#ccc-power-auto-s', panel);
        if (qs) setText(qs, S.autoplay ? 'ON' : 'OFF');
      }
    }
    apPaintBest(force);
    // autoplay follows the opponent, so the ELO note changes with them
    syncEloNote();
    const sk = ap.session.moves + '|' + Math.round(ap.session.totalMs) + '|' + ap.session.fast + '|' + ap.log.length;
    if (force || sk !== apSessKey) {
      apSessKey = sk;
      apPaintSession();
    }
  }
  // the Best move button and its card line, refreshed from the panel render
  function apPaintBest(force) {
    if (!panel || !panel.isConnected) return;
    const bestNow = bestEntryNow();
    const bk = (bestNow && bestNow.best ? bestNow.best : '-') + '|' + (isMyTurn() ? '1' : '0') + '|' + (st.fen || '');
    if (!force && bk === apBestKey) return;
    apBestKey = bk;
    let bestTxt = '-';
    if (bestNow && bestNow.best) {
      bestTxt = bestNow.best;
      try { bestTxt = notation(st.fen, bestNow.best); } catch {}
    }
    const qb = $('#ccc-power-best-s', panel);
    if (qb) setText(qb, bestTxt);
    const line = $('#ccc-best-line', panel);
    if (line) setText(line, bestNow && bestNow.best
      ? 'Best right now: ' + bestTxt + (isMyTurn() ? '' : ' (waiting for your turn)')
      : (st.fen ? 'Engine thinkingâ€¦' : 'Waiting for a position'));
  }
  // 16.32.0: the accuracy panel has its own power button, so it can always be
  // brought back without hunting through the Board tab.
  let accBtnKey = '';
  function powerAccPaint() {
    if (!panel || !panel.isConnected) return;
    const key = S.showAccuracy ? '1' : '0';
    if (key === accBtnKey) return;
    accBtnKey = key;
    const btn = $('#ccc-power-acc', panel);
    if (btn) {
      btn.classList.toggle('on', !!S.showAccuracy);
      btn.title = S.showAccuracy ? 'accuracy panel on - click to hide' : 'accuracy panel hidden - click to show';
    }
    const s = $('#ccc-power-acc-s', panel);
    if (s) setText(s, S.showAccuracy ? 'ON' : 'OFF');
  }
  function apCountdownText() {
    if (ap.state === 'play' && ap.uci) {
      const left = Math.max(0, (ap.sendAt - Date.now()) / 1000);
      return ap.uci.slice(0, 2) + '-' + ap.uci.slice(2, 4) + ' in ' + left.toFixed(1) + 's';
    }
    if (ap.state === 'sent' && ap.uci) return 'sent ' + ap.uci.slice(0, 2) + '-' + ap.uci.slice(2, 4) + ' - waiting for the board';
    if (ap.state === 'think' && ap.want) return 'hotkey pressed - the move fires the moment a line exists';
    if (ap.session.moves) return ap.session.moves + ' moves this session, ' + (ap.session.totalMs / ap.session.moves / 1000).toFixed(1) + 's average';
    return S.autoplay ? 'Autoplay on - waiting for a board' : 'Autoplay is off';
  }
  function apPaintSession() {
    if (!panel || !panel.isConnected) return;
    const s = ap.session;
    const elM = $('#ccc-ap-moves', panel);
    if (elM) setText(elM, String(s.moves));
    const elA = $('#ccc-ap-avg', panel);
    if (elA) setText(elA, s.moves ? (s.totalMs / s.moves / 1000).toFixed(1) + 's' : '-');
    const elF = $('#ccc-ap-fast', panel);
    if (elF) setText(elF, String(s.fast));
    const elL = $('#ccc-ap-log', panel);
    if (elL) setText(elL, ap.log.length
      ? ap.log.map(m => m.uci.slice(0, 2) + '-' + m.uci.slice(2, 4) + ' ' + (m.ms / 1000).toFixed(1) + 's').join('  Â·  ')
      : 'No moves played yet');
  }
  function apSet(state, text) {
    const changed = ap.state !== state;
    ap.state = state;
    if (text != null) ap.reason = text;
    if (changed) console.log('[CCC] auto ' + apStateName() + ' - ' + ap.reason);
    apPaint();
  }
  function apNote(text) {
    if (ap.reason === text) { apPaint(); return; }
    ap.reason = text;
    apPaint();
  }
  // a new position wipes every pending decision for the old one
  function apReset(fen, keepWant) {
    // a hotkey press that lands while the board is between positions rides
    // along for a few seconds and plays as soon as it is her turn.
    const q = keepWant && ap.want && Date.now() - ap.want < 12000 ? ap.want : 0;
    const qk = ap.wantKind;
    ap.fen = fen === undefined ? null : fen;
    ap.uci = null; ap.sendAt = 0; ap.sentAt = 0; ap.chosenAt = 0;
    ap.kind = 'auto'; ap.tries = 0;
    ap.over = false;
    ap.want = q; ap.wantKind = q ? qk : 'best';
    if (['sent', 'play', 'over', 'error'].includes(ap.state)) {
      apSet(S.autoplay ? 'idle' : 'off', S.autoplay ? 'Autoplay on - waiting for your turn' : 'Autoplay is off');
    }
  }
  // a move we fired actually landed: bank it for the session log
  function apLanded() {
    const now = Date.now();
    const ms = Math.max(120, now - (st.turnStart || now));
    ap.session.moves++;
    ap.session.totalMs += ms;
    if (ms < 700) ap.session.fast++;
    if (ap.uci) ap.log.unshift({ uci: ap.uci, ms, kind: ap.kind, at: now });
    if (ap.log.length > 8) ap.log.length = 8;
    ap.sentAt = 0; ap.tries = 0;
    apSet('idle', 'Move landed' + (ap.uci ? ' - ' + ap.uci.slice(0, 2) + '-' + ap.uci.slice(2, 4) : ''));
  }
  // once a second is plenty: mate / stalemate means there is nothing to play
  let apOverAt = 0;
  function apHousekeeping() {
    if (!S.autoplay || ap.sentAt || !st.fen) return;
    const now = Date.now();
    if (now - apOverAt < 1200) return;
    apOverAt = now;
    let over = false;
    try { over = gameFinished(); } catch {}
    if (over && !ap.over) apSet('over', 'Game over - autoplay stopped on its own');
    ap.over = over;
    if (!over && ap.state === 'over') apSet('idle', 'Autoplay on - waiting for your turn');
  }
  function syncEngineCheckbox() {
    const cb = panel && $('#ccc-engineOn', panel);
    if (cb) cb.checked = !!S.engineOn;
  }
  function hotkeyPlay(kind) {
    if (!st.fen) { flashMoveBtn(1400); apNote('No board detected yet'); return; }
    if (ap.fen !== st.fen) apReset(st.fen, true);
    if (!S.engineOn) { S.engineOn = true; save(); syncEngineCheckbox(); }
    // 16.28.0: every press re-arms the request. Before, a press during the
    // move animation or a half-read board was dropped and had to be pressed
    // twice. A press also pre-empts an autoplay move still waiting its delay.
    ap.wantKind = kind || 'best';
    ap.want = Date.now();
    ap.uci = null; ap.sendAt = 0;
    // a move sent over a second ago that never showed up on the board may be
    // sent again; anything newer is still in flight
    if (ap.sentAt && ap.fen === st.fen && Date.now() - ap.sentAt > 1000) {
      ap.sentAt = 0; st.moveSentFor = null;
    }
    if (!st.engineOk) { bootEngine(); flashMoveBtn(1400); apNote('Starting engineâ€¦'); return; }
    if (ap.sentAt && ap.fen === st.fen) { flashMoveBtn(); apNote('Move already sent - waiting for the board'); return; }
    if (!isMyTurn()) { flashMoveBtn(600); apNote('Queued - plays on your turn'); return; }
    flashMoveBtn(500);
    autoDrive();
  }
  function flashMoveBtn(ms) {
    if (!moveBtn) return;
    moveBtn.classList.add('wait');
    setTimeout(() => { if (moveBtn) moveBtn.classList.remove('wait'); }, ms || 800);
  }
  // the engine's move for this position, even if only one line has arrived so far
  function bestEntryNow() {
    const entry = st.fen ? st.evals.get(st.fen) : null;
    if (!entry) return null;
    if (entry.best) return entry;
    const first = entry.lines.filter(Boolean)[0];
    if (first && first.pv && first.pv[0]) return { ...entry, best: first.pv[0] };
    return null;
  }
  // A press waits for the engine instead of giving up: the tick keeps calling
  // autoDrive(), so the move lands as soon as a line exists, even if the
  // worker was still loading when the key went down.
  function hotkeyPlaySecond() { hotkeyPlay('second'); }
  function hotkeyPlayBlunder() { hotkeyPlay('blunder'); }
  function apReady(entry, minDepth) {
    if (!entry || !entry.best) return false;
    return !!entry.done || (entry.depth || 0) >= minDepth;
  }
  // What a keydown can be called: the character typed, the physical key and
  // the numeric/F key codes. A non-Latin keyboard layout changes e.key but
  // never e.code, so matching both keeps the hotkey alive on any keyboard.
  function keyNames(e) {
    const out = [];
    const add = v => {
      if (!v) return;
      v = String(v);
      if (v === ' ' || v === 'Spacebar') v = 'space';
      if (v.length === 1) v = v.toLowerCase();
      v = v.toLowerCase();
      if (out.indexOf(v) < 0) out.push(v);
    };
    add(e.key);
    const code = e.code || '';
    if (/^Key[A-Z]$/.test(code)) add(code.slice(3));
    else if (/^Digit[0-9]$/.test(code)) add(code.slice(5));
    else if (/^Numpad[0-9]$/.test(code)) add(code.slice(6));
    else if (code === 'Space') add('space');
    else if (code) add(code);
    return out;
  }
  function keyInInput(e) {
    const tgt = e.target;
    return !!(tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable));
  }
  function hotkeyMatch(e) {
    if (!S.hotkey) return false;
    if (keyInInput(e)) return false;
    return keyNames(e).indexOf(String(S.hotkey).toLowerCase()) >= 0;
  }
  let keyCapturing = false; // true while the settings pane waits for a key press
  // one switch behind the autoplay hotkey, the pane checkbox and the pane button
  function setAutoplay(on, quiet) {
    S.autoplay = !!on;
    if (S.autoplay) S.autoMatchOpp = true; // always match opp when autoplaying
    save();
    ap.over = false;
    apReset(st.fen || null, true);
    if (panel) {
      const cb = $('#ccc-autoplay', panel); if (cb) cb.checked = S.autoplay;
      const mo = $('#ccc-autoMatchOpp', panel); if (mo) mo.checked = !!S.autoMatchOpp;
      const tb = $('#ccc-autoplay-toggle', panel);
      if (tb) tb.textContent = autoplayText();
    }
    if (S.autoplay) {
      apSet('idle', 'Autoplay on - waiting for a board');
      tryAutoplay();
    } else {
      clearAutoTimer();
    }
    if (!quiet) console.log('[CCC] autoplay ' + (S.autoplay ? 'on' : 'off') + ' (key ' + (S.autoHotkey || '') + ')');
    return S.autoplay;
  }
  function autoplayText() {
    return S.autoplay ? 'Autoplay ON - tap to stop' : 'Autoplay OFF - tap to start';
  }
  function autoHotkeyMatch(e) {
    if (S.autoHotkeyOn === false || !S.autoHotkey) return false;
    if (keyInInput(e)) return false;
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return false;
    return keyNames(e).indexOf(String(S.autoHotkey).toLowerCase()) >= 0;
  }
  // Two listeners on purpose: window capture runs first, but if the page stops
  // the event on its way down the board we still get it from document.
  function onHotkeyDown(e) {
    if (e.repeat || keyCapturing) return;
    if (autoHotkeyMatch(e)) {
      e.preventDefault(); e.stopPropagation();
      setAutoplay(!S.autoplay);
      return;
    }
    if (!S.hotkeyOn) return;
    if (!hotkeyMatch(e)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) hotkeyPlaySecond();
    else if (e.ctrlKey) hotkeyPlayBlunder();
    else hotkeyPlay('best');
  }
  window.addEventListener('keydown', onHotkeyDown, true);
  document.addEventListener('keydown', onHotkeyDown, true);

  function stylePick(entry) {
    const lines = entry.lines.filter(Boolean);
    if (!lines.length) return entry.best;
    const top = lines[0];
    const wp0 = winProb(top.cp);
    const style = S.playStyle;
    if (style === 'rage') return top.pv[0];
    if (style === 'defense') return lines.map(l => ({ l, s: -(wp0 - winProb(l.cp)) })).sort((a, b) => b.s - a.s)[0].l.pv[0];
    if (style === 'beginner') {
      const pool = lines.filter(l => wp0 - winProb(l.cp) <= 0.35);
      return (pool.length ? pool : lines)[Math.floor(Math.random() * (pool.length || lines.length))].pv[0];
    }
    if (style === 'human') {
      const r = Math.random();
      const bad = lines.filter(l => { const d = wp0 - winProb(l.cp); return d >= 0.12 && d <= 0.35; });
      if (r < 0.05 && bad.length) return bad[Math.floor(Math.random() * bad.length)].pv[0];
      const ok = lines.slice(1).filter(l => wp0 - winProb(l.cp) <= 0.07);
      if (r < 0.18 && ok.length) return ok[Math.floor(Math.random() * ok.length)].pv[0];
      return top.pv[0];
    }
    return top.pv[0];
  }


  // --- Autoplay (stolen timing + free-capture from En Passant Menu) ---
  const PIECE_VAL_AP = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function parseClockText(s) {
    const m = /(\d+):(\d+)/.exec(String(s || '').trim());
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }
  function clockSecondsMe() {
    const me = playingAs() === 'w' ? 'white' : 'black';
    const sels = [
      `.clock-component.clock-${me}`,
      `.clock-${me} .clock-component`,
      `.clock-${me}`,
      `[data-cy="clock"] .clock-${me}`,
    ];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el || !el.offsetParent) continue;
      const v = parseClockText(el.textContent);
      if (v != null) return v;
    }
    // fallback: clock scan from the panel
    return st.timeLeft > 0 ? st.timeLeft : null;
  }
  function crunchInfo() {
    if (!S.timeCrunch) return null;
    const now = Date.now();
    if (!st.clockAt || now - st.clockAt > 500) {
      st.clockAt = now;
      st.clockLeft = clockSecondsMe();
    }
    const left = st.clockLeft;
    if (left == null) return null;
    st.clockPeak = Math.max(st.clockPeak || 0, left);
    const peak = st.clockPeak || left;
    const zone = peak <= 180 ? 20 : peak <= 600 ? 45 : 120;
    if (left > zone) return null;
    const f = Math.max(0, Math.min(1, left / zone));
    return { left, zone, f };
  }
  function crunched(ms) {
    const c = crunchInfo();
    if (!c) return ms;
    const budget = Math.max(90, (c.left - 1.5) * 1000 / 5);
    return Math.min(ms * (0.12 + 0.88 * c.f), budget);
  }
  // Can we answer the opponent's last move by taking the piece back on the
  // same square? A human does that on reflex, so autoplay should not sit there
  // for two seconds after a trade.
  function apCanRecapture() {
    const mv = st.lastMove;
    if (!mv || !mv.prevFen || !mv.uci) return false;
    try {
      if (!isCaptureFen(mv.prevFen, mv.uci)) return false;
      const sq = mv.uci.slice(2, 4);
      return legalMoves(st.fen).some(m => m.uci.slice(2, 4) === sq);
    } catch { return false; }
  }
  // 16.33.0 timing: one number, the longest wait. Every move lands at a
  // random moment somewhere between 0 and that many milliseconds, so a 3000
  // slider means anything from instant to three seconds, just like a person.
  function planMs(fen) {
    if (st.plan && st.plan.fen === fen) return st.plan.ms;
    const maxMs = Math.max(0, Math.min(20000, +S.autoMaxMs || 0));
    let ms = Math.random() * maxMs;
    if (S.autoFastReply && apCanRecapture()) ms = Math.min(ms, 300 + Math.random() * 300);
    ms = crunched(ms);
    ms = Math.max(0, Math.min(maxMs, ms));
    st.plan = { fen, ms };
    return ms;
  }
  function captureTargets(b, from, piece) {
    const mine = isWhite(piece), kind = piece.toLowerCase();
    const row0 = Math.floor(from / 8), col0 = from % 8;
    const out = [];
    const pushCap = (rr, cc) => {
      if (rr < 0 || rr > 7 || cc < 0 || cc > 7) return false;
      const i = rr * 8 + cc, p = b[i];
      if (p && isWhite(p) !== mine) { out.push(i); return false; }
      return !p;
    };
    if (kind === 'p') {
      const dRow = mine ? -1 : 1; // white moves toward rank 8 = lower row index
      for (const df of [-1, 1]) {
        const rr = row0 + dRow, cc = col0 + df;
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        const p = b[rr * 8 + cc];
        if (p && isWhite(p) !== mine) out.push(rr * 8 + cc);
      }
      return out;
    }
    if (kind === 'n') {
      for (const [df, dr] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]])
        pushCap(row0 + dr, col0 + df);
    } else if (kind === 'k') {
      for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++)
        if (dr || df) pushCap(row0 + dr, col0 + df);
    } else {
      const dirs = kind === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
        : kind === 'r' ? [[1,0],[-1,0],[0,1],[0,-1]]
          : [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
      for (const [df, dr] of dirs)
        for (let s = 1; s < 8; s++) if (!pushCap(row0 + dr * s, col0 + df * s)) break;
    }
    return out;
  }
  function freeCapture(fen) {
    if (!fen || !isMyTurn()) return null;
    const { b, stm } = parseFen(fen);
    const mine = stm === 'w';
    let best = null;
    for (let from = 0; from < 64; from++) {
      const p = b[from];
      if (!p || isWhite(p) !== mine) continue;
      const myVal = PIECE_VAL_AP[p.toLowerCase()] || 0;
      for (const to of captureTargets(b, from, p)) {
        const victim = b[to] ? (PIECE_VAL_AP[b[to].toLowerCase()] || 0) : 0;
        if (!victim) continue;
        const rowTo = Math.floor(to / 8);
        const promo = p.toLowerCase() === 'p' && (mine ? rowTo === 0 : rowTo === 7);
        const uci = idxSq(from) + idxSq(to) + (promo ? 'q' : '');
        // net: ignore recapture complexity - take if victim >= 3 (N+) or free pawn with net heuristic
        const net = victim - 0; // aggressive freebies; engine still ranks true best
        if (victim < 3 && victim < 2) continue;
        if (!best || victim > best.victim) best = { uci, victim };
      }
    }
    // only treat as "free" if N+ (net >= 3) to avoid suicide pawns
    if (best && best.victim >= 3) return best;
    return null;
  }
  function brilliantCandidate(entry) {
    if (!entry) return null;
    const lines = entry.lines.filter(Boolean);
    if (!lines.length) return null;
    const top = lines[0];
    const wp0 = winProb(top.cp);
    for (const l of lines.slice(0, 3)) {
      if (!l.pv || l.pv.length < 2 || l.depth < 10) continue;
      const sac = sacrificeValue(st.fen, l.pv);
      const wp = winProb(l.cp);
      if (sac >= 2 && wp0 - wp <= 0.02 && wp >= 0.45 && wp0 < 0.90) return l.pv[0];
    }
    return null;
  }
  function pickAutoUci(entry) {
    if (!entry) return null;
    // rage: no book, no accuracy matching, just the engine's top move every time
    if (S.playStyle === 'rage' && entry.best) return entry.best;
    if (S.forcedOpening) {
      const forced = openingBookPick(st.path, S.forcedOpening);
      if (forced) {
        const legal = new Set(legalMoves(st.fen).map(m => m.uci));
        if (legal.has(forced)) return forced;
      }
    }
    const custom = customBookPick(st.path);
    if (custom) return custom;
    // book only if it still fits the accuracy target
    if (S.autoBookFirst && st.path.length <= 12) {
      const pathBefore = st.path.join(' ');
      const bookSet = bookMoves(pathBefore);
      if (bookSet && bookSet.size) {
        const lines = entry.lines.filter(Boolean);
        const tgt = targetAccuracy();
        for (const l of lines) {
          if (!l || !l.pv || !l.pv[0] || !bookSet.has(l.pv[0])) continue;
          if (!tgt) return l.pv[0];
          const acc = candidateAccuracy(entry, l.pv[0]);
          if (Math.abs(acc - tgt.target) <= (tgt.band + 0.08)) return l.pv[0];
        }
      }
    }
    // 16.34.0: accurate ELO - the rating picks the move, calibrated per move
    if (S.linkEloSkill) {
      const elo = effectiveElo();
      const pick = eloPickMove(entry, elo);
      if (pick) return pick;
    }
    // built-in legitimizer: a depth-scaled human slip before anything else
    const legit = legitPick(entry);
    if (legit) return legit;
    // AUTOMOVE: match opponent accuracy
    const matched = pickMoveMatchingAccuracy(entry);
    if (matched) return matched;
    return entry.best;
  }
  // the move picker shared by autoplay, the hotkey and the â™Ÿ button
  function apPick(entry, kind) {
    if (!entry || !entry.best) return null;
    // BEST MOVE feature: straight to the engine's top move, no book, no style
    if (S.bestOnly && kind !== 'second' && kind !== 'blunder') return entry.best;
    const lines = entry.lines.filter(Boolean);
    if (kind === 'second') return (lines[1] && lines[1].pv && lines[1].pv[0]) || entry.best;
    if (kind === 'blunder') {
      if (!lines.length) return entry.best;
      const top = lines[0], wp0 = winProb(top.cp);
      const pool = lines.filter(l => { const d = wp0 - winProb(l.cp); return d >= 0.12 && d <= 0.35; });
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : lines[lines.length - 1];
      return (pick && pick.pv[0]) || entry.best;
    }
    if (kind !== 'best' && S.playStyle !== 'rage') {
      // free capture first, then a sound sacrifice, exactly as before
      if (S.instantCapture) {
        const grab = freeCapture(st.fen);
        if (grab) return grab.uci;
      }
      if (S.autoBrilliant) {
        const br = brilliantCandidate(entry);
        if (br) return br;
      }
    }
    return pickAutoUci(entry) || entry.best;
  }
  // The one auto-move driver. Runs from the 250 ms tick, from every engine
  // update and from the buttons, and is safe to call as often as we like:
  // it decides once per position and can never fire twice for the same one.
  // The one auto-move driver. Runs from the 250 ms tick, from every engine
  // update and from the buttons, and is safe to call as often as we like:
  // it decides once per position and can never fire twice for the same one.
  function autoDrive() {
    const now = Date.now();
    if (!st.fen) { apSet('idle', 'No board yet - open a game'); return; }
    if (ap.fen !== st.fen) apReset(st.fen, true);
    const want = !!ap.want && now - ap.want < 12000;
    if (!want && ap.want) { ap.want = 0; apSet('error', 'Hotkey timed out - the engine had no move'); }
    // a move that is already fired owns this position until the board changes
    if (ap.sentAt && ap.uci && st.fen === ap.fen) {
      const age = now - ap.sentAt;
      apSet('sent', age > 2200 ? 'Move sent - the board has not moved yet' : 'Move sent');
      return;
    }
    if (ap.over) { apSet('over', 'Game over - autoplay stopped on its own'); return; }
    if (!S.autoplay && !want) { apSet('off', 'Autoplay is off'); return; }
    if (!S.engineOn) {
      if (want) { S.engineOn = true; save(); syncEngineCheckbox(); bootEngine(); apSet('think', 'Starting engineâ€¦'); }
      else apSet('off', 'Engine is off - turn it on in the Engine tab');
      return;
    }
    if (!st.engineOk) { bootEngine(); apSet('think', 'Starting engineâ€¦'); return; }
    if (!isMyTurn()) {
      apSet('wait', want ? 'Queued - plays on your turn' : 'Waiting for your turn');
      return;
    }
    if (S.autoPauseLowTime && st.timeLeft > 0 && st.timeLeft < (S.autoLowTimeSec || 15)) {
      apSet('paused', 'Paused - only ' + Math.round(st.timeLeft) + 's left');
      ap.want = 0; ap.uci = null; ap.sendAt = 0;
      return;
    }
    const entry = bestEntryNow();
    const minDepth = want ? 4 : Math.max(4, S.autoMinDepth | 0);
    if (!apReady(entry, minDepth)) {
      const d = (entry && entry.depth) || 0;
      apSet('think', (want ? 'Hotkey - ' : '') + 'engine thinking, depth ' + d + ' of ' + minDepth);
      const e = st.evals.get(st.fen);
      // only re-arm a search that is truly idle, never once per tick
      if (!e || (!e.lines.length && Date.now() - (e.t0 || 0) > 3000)) startAnalysis();
      return;
    }
    if (!ap.uci) {
      ap.kind = want ? ap.wantKind : 'auto';
      ap.uci = apPick(entry, ap.kind);
      if (!ap.uci) { apSet('error', 'No legal move found - waiting for the next position'); return; }
      ap.chosenAt = now;
      // hotkey fires almost at once, autoplay keeps the human-ish think time
      const target = want ? 120 : crunched(planMs(st.fen));
      const spent = now - (st.turnStart || now);
      ap.sendAt = now + Math.max(0, target - spent);
    }
    if (now < ap.sendAt) {
      apSet('play', 'Playing ' + ap.uci.slice(0, 2) + '-' + ap.uci.slice(2, 4) + ' in '
        + Math.max(0.1, Math.round((ap.sendAt - now) / 100) / 10).toFixed(1) + 's');
      return;
    }
    if (!S.autoplay && !want) { ap.uci = null; ap.sendAt = 0; apSet('off', 'Autoplay is off'); return; }
    if (st.fen !== ap.fen) { apReset(st.fen); return; }
    const uci = ap.uci;
    ap.want = 0;
    ap.sentAt = now;
    ap.tries++;
    st.moveSentFor = ap.fen;
    st.moveAt = now;
    console.log('[CCC] ' + (want ? 'hotkey' : 'autoplay') + ' move ' + uci + ' (' + ap.kind + ', try ' + ap.tries + ')');
    apSet('sent', 'Played ' + uci.slice(0, 2) + '-' + uci.slice(2, 4));
    playMove(uci, { clicks: ap.tries > 1 });
    markDirty();
  }
  function tryAutoplay() { autoDrive(); }
  // turning autoplay off only cancels a move that has not been played yet
  function clearAutoTimer() {
    if (!ap.sentAt) { ap.uci = null; ap.sendAt = 0; }
    ap.want = 0;
    apSet('off', 'Autoplay is off');
  }

  // --- new game the moment a game ends (Autoplay tab toggle) ---
  const OVER_SEL = [
    '.game-over-modal', '.game-over-modal-content', '.board-modal-container',
    '.board-modal', '.modal-game-over', '#game-over-modal', '.game-review-buttons',
    '.game-over-buttons', '.game-over'
  ];
  const NEW_GAME_TEXT = /^(new game|rematch|play again|next game|new (\d+)( ?\+ ?\d+)? ?(min|minute|minutes|sec|second|seconds)s?)$/i;
  const NEW_GAME_SEL = [
    '[data-cy="new-game-button"]', '[data-cy="rematch-button"]',
    '[data-cy="game-over-new-game"]', '[data-cy="new-game"]',
    '.game-over-modal button', '.game-over-modal a[role="button"]',
    '.game-over-buttons button', '.game-review-buttons button',
    '.board-modal-container button', '.modal-game-over button',
    '[class*="game-over"] button', '[class*="game-over"] a[role="button"]'
  ];
  // after "New Game" chess.com shows its own time control picker ("1 min", "3 min"...)
  const TIME_CTRL_TEXT = /^(\d+ ?(min|minute|minutes|sec|second|seconds)|\d+ ?\| ?\d+)$/i;
  let newGameAt = 0, ngScanAt = 0;
  // 16.28.0: a reset needs the same reading for about a second, not one tick
  const ngw = { low: 0, side: null, sideAt: 0 };
  function ngVisible(el) {
    if (!el || el.disabled) return false;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
    if (el.dataset && el.dataset.cccClicked === '1') return false;
    return true;
  }
  function overShown() {
    for (const sel of OVER_SEL) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return true;
    }
    return false;
  }
  function gameFinished() {
    if (overShown()) return true;
    if (!st.fen) return false;
    // checkmate / stalemate: no legal move left in the position we are watching
    try { return legalMoves(st.fen).length === 0; } catch { return false; }
  }
  function newGameButton() {
    const label = el => (el.textContent || '').replace(/\s+/g, ' ').trim();
    for (const sel of NEW_GAME_SEL) {
      let nodes = [];
      try { nodes = document.querySelectorAll(sel); } catch { continue; }
      for (const el of nodes) {
        if (!ngVisible(el)) continue;
        const t = label(el);
        if (!t || t.length > 28) continue;
        if (NEW_GAME_TEXT.test(t)) return el;
        if (TIME_CTRL_TEXT.test(t) && inDialog(el)) return el;
      }
    }
    // phones sometimes render the buttons outside the dialog we look for
    for (const el of document.querySelectorAll('button, a, [role="button"]')) {
      if (!ngVisible(el)) continue;
      const t = label(el);
      if (t && t.length <= 28 && NEW_GAME_TEXT.test(t)) return el;
    }
    return null;
  }
  function inDialog(el) {
    try { return !!el.closest('.modal, [role="dialog"], [class*="modal"], [class*="game-over"]'); } catch { return false; }
  }
  // One clean slate, used by the auto new-game button and by the two
  // detectors below. Without it a rematch that happens to start on the same
  // FEN left the old accuracy rows (and the old move path) on screen.
  function resetGameState() {
    try { saveHist(true); } catch {}
    st.evals.clear(); st.path = []; st.moves = [];
    st.hydrated = false; st.unrated = [];
    st.pending = null; st.moveSentFor = null; st.moveAt = 0; st.stalls = 0;
    st.lastMove = null; st.gameId = st.fen || null;
    st.openingRating = 1500; st.openingMoves = 0;
    st.clockPeak = 0; st.clockAt = 0; st.clockLeft = null;
    st.plySeen = null; st.sideSeen = playingAs();
    apReset(null);
    try { Engine.newGame(); } catch {}
  }
  // how many plies chess.com says are played, or -1 if it will not tell us.
  // Used to spot a new game even when the start FEN is identical again.
  let plyAt = 0, plyVal = -1;
  function pagePlyCount() {
    // 16.29.0: this scans the whole move list, and review pages have thousands
    // of nodes. Once a second is enough to spot a new game.
    const now = Date.now();
    if (now - plyAt < 900) return plyVal;
    plyAt = now;
    try {
      const b = getBoard(), g = b && b.game;
      if (g) {
        for (const fn of ['getMoveStack', 'getMoves', 'getMoveList', 'getMoveHistory', 'getNotationMoves']) {
          if (typeof g[fn] !== 'function') continue;
          const v = g[fn]();
          if (Array.isArray(v)) { plyVal = v.length; return plyVal; }
        }
      }
    } catch {}
    try {
      for (const sel of MOVE_LIST_SELECTORS) {
        for (const root of document.querySelectorAll(sel)) {
          const n = root.querySelectorAll('.node, .main-line-ply').length;
          if (n > 0) { plyVal = n; return plyVal; }
        }
      }
    } catch {}
    plyVal = -1;
    return -1;
  }
  function maybeNewGame() {
    if (!S.autoNewGame || !st.fen) return;
    const now = Date.now();
    if (now - newGameAt < 2500) return; // never spam the same dialog
    // scanning every button on the page four times a second is pure waste
    if (now - ngScanAt < 700) return;
    ngScanAt = now;
    const btn = newGameButton();
    if (!btn) { if (!gameFinished()) newGameAt = 0; return; }
    // a game-over dialog, or any dialog offering a new game / new time control
    if (!gameFinished() && !inDialog(btn)) { newGameAt = 0; return; }
    newGameAt = now;
    try { btn.dataset.cccClicked = '1'; } catch {}
    console.log('[CCC] auto new game:', (btn.textContent || '').replace(/\s+/g, ' ').trim());
    try { btn.click(); } catch {}
    // start the next game with a clean slate so autoplay picks up immediately
    resetGameState();
  }


  function playMove(uci, opts) {
    if (!uci || uci.length < 4) return;
    const board = getBoard();
    st.pending = { fen: st.fen, uci, t: Date.now() };
    st.moveAt = Date.now();
    let usedApi = false;
    // a retry uses real clicks instead of the board API: if the API silently
    // refused once, doing the exact same thing again would refuse again
    if (opts && opts.clicks) { clickMove(uci); return; }
    try {
      if (board && board.game && typeof board.game.move === 'function') {
        board.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined, animate: true, userGenerated: true });
        usedApi = true;
      }
    } catch (e) { usedApi = false; }
    if (!usedApi) {
      st.pending = { fen: st.fen, uci, t: Date.now() };
      clickMove(uci);
    }
  }
  function squarePx(sq) {
    const board = getBoard(); if (!board) return [0, 0];
    const r = board.getBoundingClientRect();
    const [cx, cy] = squareCenter(sq);
    const flipped = /flipped/i.test(board.className || '');
    const x = flipped ? 800 - cx : cx;
    const y = flipped ? 800 - cy : cy;
    return [r.left + (x / 800) * r.width, r.top + (y / 800) * r.height];
  }
  function fire(el, type, x, y) {
    const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type.endsWith('down') ? 1 : 0, view: window };
    el.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, o) : new MouseEvent(type, o));
  }
  function clickAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return;
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) fire(el, t, x, y);
  }
  async function clickMove(uci) {
    const [x1, y1] = squarePx(uci.slice(0, 2)); clickAt(x1, y1);
    await sleep(130);
    const [x2, y2] = squarePx(uci.slice(2, 4)); clickAt(x2, y2);
    if (uci[4]) {
      await sleep(240);
      const win = $('.promotion-window');
      const pc = win && $(`.promotion-piece.${playingAs()}${uci[4]}`, win);
      if (pc) pc.click();
    }
  }

  let overlayHooked = false, overlayBoard = null, overlayRO = null;
  let posKey = '';
  // The SVG lives on <body> and is pinned to the board's screen rect. Phones
  // (chess.com mobile / iOS) clip or restack the board's own children, which
  // is why arrows used to vanish when the overlay sat inside the board.
  function positionOverlay() {
    if (!overlay) return;
    if (!overlay.isConnected) { overlay = null; return; }
    let board = overlayBoard;
    if (!boardBox(board)) board = getBoard();
    const r = boardBox(board);
    if (!board || !r) { overlay.style.display = 'none'; return; }
    // four style writes over the board force a layout. Skip them unless the
    // board really moved or resized (this runs on every tick and scroll).
    const key = Math.round(r.left) + ',' + Math.round(r.top) + ',' +
      Math.round(r.width) + ',' + Math.round(r.height);
    if (key === posKey && overlay.style.display === 'block') return;
    posKey = key;
    overlay.style.display = 'block';
    overlay.style.left = r.left + 'px';
    overlay.style.top = r.top + 'px';
    overlay.style.width = r.width + 'px';
    overlay.style.height = r.height + 'px';
  }
  function ensureOverlay() {
    const board = getBoard(); if (!board) return;
    if (!overlay || !overlay.isConnected) {
      overlay = document.createElementNS(NS, 'svg');
      overlay.id = 'ccc-overlay';
      overlay.setAttribute('viewBox', '0 0 800 800');
      overlay.setAttribute('preserveAspectRatio', 'none');
      overlay.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147482999;overflow:visible;';
      overlay.innerHTML = `
      <defs>
        <filter id="ccc-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur"/>
          <feComposite in="SourceGraphic" in2="blur" operator="over"/>
        </filter>
      </defs>
      <g id="ccc-boxes"></g><g id="ccc-arrows"></g><g id="ccc-badge"></g><g id="ccc-status"></g>`;
      // documentElement, not body: a transformed body on iOS Safari makes
      // position:fixed children land in the wrong place or vanish.
      (document.documentElement || document.body).appendChild(overlay);
    }
    if (overlayBoard !== board && board) {
      overlayBoard = board;
      if (overlayRO && overlayRO.disconnect) overlayRO.disconnect();
      if (typeof ResizeObserver === 'function') {
        overlayRO = new ResizeObserver(() => positionOverlay());
        try { overlayRO.observe(board); } catch {}
      }
    }
    if (!overlayHooked) {
      overlayHooked = true;
      let raf = 0;
      const reup = () => {
        if (raf || typeof requestAnimationFrame !== 'function') { positionOverlay(); return; }
        raf = requestAnimationFrame(() => { raf = 0; positionOverlay(); });
      };
      window.addEventListener('resize', reup, true);
      window.addEventListener('scroll', reup, true);
      window.addEventListener('orientationchange', reup, true);
      document.addEventListener('scroll', reup, true);
    }
    positionOverlay();
  }
  function arrowPath(from, to, color, width, opacity, isBest) {
    const [x1, y1] = squareCenter(from), [x2, y2] = squareCenter(to);
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 10) return '';
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const headLen = isBest ? 26 : 22;
    const headWidth = isBest ? 22 : 18;
    const tailPad = 26, headPad = 20;
    const sx = x1 + ux * tailPad, sy = y1 + uy * tailPad;
    const tipX = x2 - ux * (headPad - 2), tipY = y2 - uy * (headPad - 2);
    const shX = tipX - ux * headLen, shY = tipY - uy * headLen;
    const shLx = shX + px * headWidth / 2, shLy = shY + py * headWidth / 2;
    const shRx = shX - px * headWidth / 2, shRy = shY - py * headWidth / 2;
    // 16.29.0: an SVG blur filter on a big arrow is a known GPU crash on
    // Android. Arrows keep their colour and width, phones just skip the glow.
    const glow = isBest && !TOUCH ? `filter="url(#ccc-glow)"` : '';
    return `<g ${glow} opacity="${opacity}">
      <line x1="${sx}" y1="${sy}" x2="${shX}" y2="${shY}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/>
      <polygon points="${shX},${shY} ${shLx},${shLy} ${tipX},${tipY} ${shRx},${shRy}" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/>
    </g>`;
  }
  function evalLabelSvg(from, to, text, color, isBest) {
    if (!text) return '';
    const [x1, y1] = squareCenter(from), [x2, y2] = squareCenter(to);
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    // sit just past the arrow head, slightly offset sideways so it doesn't cover the tip
    const lx = x2 - ux * 8 + (-uy) * (isBest ? 28 : 24);
    const ly = y2 - uy * 8 + (ux) * (isBest ? 28 : 24);
    const fs = isBest ? 22 : 18;
    const padX = isBest ? 10 : 8;
    const w = Math.max(36, text.length * (fs * 0.62) + padX * 2);
    const h = fs + 10;
    return `<g opacity="0.96">
      <rect x="${lx - w / 2}" y="${ly - h / 2}" width="${w}" height="${h}" rx="6" fill="#0b0b0b" stroke="${color}" stroke-width="2"/>
      <text x="${lx}" y="${ly + fs * 0.35}" text-anchor="middle" font-size="${fs}" font-weight="800"
        fill="${color}" font-family="system-ui,Segoe UI,sans-serif" font-variant-numeric="tabular-nums">${text}</text>
    </g>`;
  }
  function lineScoreText(entry, line) {
    if (!line) return '';
    const white = entry.stm === 'w';
    if (line.mate != null) {
      const m = white ? line.mate : -line.mate;
      return (m > 0 ? '#' : '#-') + Math.abs(m);
    }
    const cp = white ? line.cp : -line.cp;
    const v = cp / 100;
    // always show sign so + and - are obvious
    if (v > 0) return '+' + v.toFixed(2);
    if (v < 0) return v.toFixed(2);
    return '0.00';
  }
  function boxSvg(sq, color, opacity) {
    const [cx, cy] = squareCenter(sq);
    return `<rect x="${cx - 44}" y="${cy - 44}" width="88" height="88" fill="${color}" opacity="${opacity}" rx="6"/>`;
  }
  function badgeSvg(sq, cls, scale = 1) {
    const [cx, cy] = squareCenter(sq);
    const r = 24 * scale;
    const x = cx + 34 * scale, y = cy - 34 * scale;
    const fs = (cls.sym.length > 1 ? 22 : 28) * scale;
    return `<g class="ccc-pop">
      <circle cx="${x}" cy="${y}" r="${r}" fill="${cls.color}" stroke="#fff" stroke-width="${3.5 * scale}"/>
      <text x="${x}" y="${y + fs * 0.35}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">${cls.sym}</text></g>`;
  }
  const ARROW_COLORS = ['#b388ff', '#b388ff', '#b388ff', '#b388ff', '#b388ff', '#b388ff', '#b388ff'];
  function threatSvg(sq) {
    const [cx, cy] = squareCenter(sq);
    return `<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="#34d399" stroke-width="6" opacity="0.8"/>
      <circle cx="${cx}" cy="${cy}" r="42" fill="#34d399" opacity="0.15"/>`;
  }

  function updateTimePressure() {
    const clocks = $$('.clock-time-monospace, [data-cy="clock"] .clock-time-monospace');
    if (!clocks.length) return;
    let minT = Infinity;
    for (const c of clocks) {
      const m = /(\d+):(\d+)/.exec(c.textContent.trim());
      if (!m) continue;
      const total = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      if (total < minT) minT = total;
    }
    st.timeLeft = minT === Infinity ? 0 : minT;
  }
  function exportPgn() {
    if (!st.moves.length) return '(empty)';
    const me = playingAs();
    const lines = [`[Event "CCC Rated Game"]`, `[Date "${new Date().toISOString().slice(0, 10)}"]`,
      `[White "${me === 'w' ? 'You' : 'Opponent'}"]`, `[Black "${me === 'b' ? 'You' : 'Opponent'}"]`,
      `[CCC_Engine "${(engineDef(S.engineId) || DEFAULT_ENGINE).name}"]`, ``];
    let line = ''; let i = 1, turn = 'w';
    for (const m of st.moves) {
      const tag = `{[%ccl "${m.classKey}"] [%eval ${m.loss.toFixed(3)}] [%acc ${m.acc.toFixed(1)}]}`;
      if (turn === 'w') { line += `${i}. ${m.uci} ${tag} `; turn = 'b'; }
      else { line += `${m.uci} ${tag} `; turn = 'w'; i++; }
      if (line.length > 70) { lines.push(line.trim()); line = ''; }
    }
    if (line) lines.push(line.trim());
    return lines.join('\n');
  }

  function onPosition(fen) {
    const prev = st.fen;
    st.fen = fen;
    st.lastMove = null;
    st.pending = null;
    st.plan = null;
    st.moveSentFor = null;
    st.moveAt = 0;
    st.stalls = 0;
    if (prev && ap.sentAt && ap.uci && prev === ap.fen) apLanded();
    st.turnStart = Date.now();
    apReset(fen, true);
    if (prev) {
      const mv = detectMove(prev, fen);
      if (mv) {
        mv.prevFen = prev; mv.newFen = fen; mv.rating = null;
        st.lastMove = mv; st.path.push(mv.uci); tryRateLast(); if (!mv.rating) queueUnrated(mv);
        playMoveSound(isCaptureFen(prev, mv.uci));
      } else if (/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR /.test(fen) && st.moves.length >= 4) {
        // 16.28.0: a position change we cannot read as one move is not a new
        // game. Wiping here is what reset the accuracy panel mid match, so
        // only a start position with a full game behind it does that now.
        resetGameState();
      }
    } else if (st.path.length > 1 && /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR /.test(fen)) {
      // the board jumped back to the start with plies already on the clock:
      // a fresh game, not a move
      resetGameState();
    }
    st.threats = S.showThreats ? detectThreats(fen) : [];
    if (S.engineOn && st.engineOk) startAnalysis();
    markDirty();
  }

  function startAnalysis() {
    const fen = st.fen;
    if (!fen) return;
    if (!engineAllowed()) return;
    // keep the cache small so long sessions can not grow memory without limit
    const cacheMax = TOUCH ? 25 : 60;
    if (!st.evals.has(fen) && st.evals.size > cacheMax) {
      for (const k of st.evals.keys()) { if (st.evals.size <= cacheMax - 20) break; st.evals.delete(k); }
    }
    // 16.32.0: a re-search for a position we already have lines for keeps
    // those lines on the board instead of blanking it while the engine catches
    // up. This is the main reason arrows used to blink out mid-game.
    const prev = st.evals.get(fen);
    const entry = {
      fen, stm: fen.split(' ')[1],
      lines: prev && prev.lines.length ? prev.lines.slice() : [],
      depth: prev ? (prev.depth | 0) : 0,
      done: false, best: (prev && prev.best) || null,
      terminal: null, t0: Date.now(),
    };
    st.evals.set(fen, entry);
    // accurate ELO plays a full-strength engine and makes its own measured
    // mistakes, so Skill Level is pinned at 20 while the link is on
    const skill = S.linkEloSkill ? 20 : S.skill;
    const multipv = Math.max(1, Math.min(TOUCH ? 3 : 7, S.multipv | 0));
    let ms = Math.max(400, Math.round((S.think || 0) * 1000));
    let mpv = multipv;
    if (S.linkEloSkill) {
      const floor = eloLineFloor(effectiveElo());
      mpv = Math.max(mpv, TOUCH ? Math.min(5, floor) : floor);
    }
    if (S.autoplay && isMyTurn()) {
      ms = Math.max(250, Math.min(ms, crunched(planMs(fen)) * 0.7));
      // need several candidates to match accuracy
      mpv = Math.max(mpv, TOUCH ? 4 : 5);
    }
    Engine.search({
      fen, movetime: ms, multipv: mpv, skill,
      contempt: S.playStyle === 'rage' ? 50 : (S.playStyle === 'defense' ? -30 : 0),
      onInfo: info => {
        if (st.fen !== fen) return;
        const e = st.evals.get(fen); if (!e) return;
        e.depth = Math.max(e.depth, info.depth);
        e.lines[info.mpv - 1] = info;
        if (info.mpv === 1) e.best = info.pv[0];
        tryRateLast(); markDirty();
        if (info.mpv === 1) autoDrive();
      },
      onDone: bm => {
        if (st.fen !== fen) return;
        const e = st.evals.get(fen); if (!e) return;
        e.done = true;
        if (bm) e.best = bm;
        tryRateLast(); markDirty();
        autoDrive();
      },
    });
  }

  const BLUR_SEL = [
    'a[href^="/member/"]',
    'a[href*="chess.com/member/"]',
    '.user-username-component', '.user-username', '.username',
    '.player-username', '.player-name', '.player-name-component',
    '.user-tagline-username', '.user-tagline-component',
    '.player-tagline', '.player-tagline-component',
    '.profile-header .username', '.profile-section .username',
    '[data-cy="user-username"]', '[data-cy="player-username"]', '[data-cy="player-name"]',
    '[class*="player"] [class*="username"]',
    '[class*="player"] [class*="user-name"]',
    '[class*="players"] [class*="tagline"]',
    '.clock-component .user-username',
    '.player-component .user-username', '.player-component .username',
    '.board-player .user-username', '.board-player .username',
    '.game-review-player', '.player-card-name',
    '.player-overlay .username', '.resigned-player .username'
  ];
  function applyUsernameBlur() {
    const styleId = 'ccc-blur-style';
    const old = document.getElementById(styleId);
    if (!S.blurUsernames) {
      if (old) old.remove();
      return;
    }
    if (old) return;
    const style = document.createElement('style');
    style.id = styleId;
    // Blur the text only. filter: blur() on the username element also smeared
    // any captured pieces drawn inside it, so hide the glyphs instead.
    const hide = SEL => SEL + ', ' + SEL.split(',').map(s => s.trim() + ' *').join(', ');
    const blurred = BLUR_SEL.map(hide).join(', ');
    const hovered = BLUR_SEL.map(s => s + ':hover, ' + s.split(',').map(x => x.trim() + ':hover *').join(', ')).join(', ');
    style.textContent =
      blurred + ' { color: transparent !important; -webkit-text-fill-color: transparent !important;' +
      ' text-shadow: 0 0 9px rgba(255,255,255,.85) !important; transition: color .15s ease; }\n' +
      // captured pieces and flags stay sharp, even inside a blurred player row
      '.captured-pieces, .captured-pieces *, [class*="captured"] * { color: inherit !important;' +
      ' -webkit-text-fill-color: currentColor !important; text-shadow: none !important; }\n' +
      hovered + ' { -webkit-text-fill-color: currentColor !important; text-shadow: none !important; }';
  }

  // hide chess.com ad slots so nothing pops over the board
  const AD_SEL = [
    '#ad', '#ads', '#ad-container', '#ad-slot', '#chessboard-ad', '#cb-ad',
    '.ad-slot', '.ad-container', '.ad-unit', '.ad-banner', '.ad-wrapper',
    '.advertisement', '.adsbygoogle', '.dfp-ad', '.banner-ad', '.leaderboard-ad',
    '.ad-leaderboard', '.sidebar-ad', '.vertical-ad', '.horizontal-ad',
    '.chess-ad', '.promo-ad', '.ad-placeholder',
    '[id^="google_ads"]', '[id^="div-gpt-ad"]', '[data-cy="ad"]',
    'iframe[src*="doubleclick"]', 'iframe[src*="googlesyndication"]',
    'iframe[src*="amazon-adsystem"]', 'iframe[src*="moatads"]'
  ];
  function applyAdBlock() {
    const id = 'ccc-noads';
    const old = document.getElementById(id);
    if (!S.blockAds) {
      if (old) old.remove();
      return;
    }
    if (old) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = AD_SEL.join(',\n      ') +
      ' { display: none !important; height: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }';
    (document.head || document.documentElement).appendChild(style);
  }

  // move sounds: small synth clicks, no audio files needed
  let ac = null;
  function audioCtx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ac = new AC(); } catch { return null; }
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function noiseHit(ctx, dur, gain, freq) {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = freq; bp.Q.value = 1.1;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(bp); bp.connect(g); g.connect(ctx.destination);
    src.start();
  }
  function toneHit(ctx, f0, f1, dur, gain, type) {
    const o = ctx.createOscillator(); o.type = type || 'triangle';
    const g = ctx.createGain();
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function playMoveSound(capture) {
    if (!S.moveSounds) return;
    const ctx = audioCtx(); if (!ctx) return;
    if (capture) {
      noiseHit(ctx, 0.12, 0.22, 900);
      toneHit(ctx, 220, 90, 0.16, 0.16, 'square');
    } else {
      noiseHit(ctx, 0.055, 0.13, 1700);
      toneHit(ctx, 430, 210, 0.09, 0.1, 'triangle');
    }
  }
  function isCaptureFen(prevFen, uci) {
    try {
      if (uci.length > 4) return true;
      const rows = prevFen.split(' ')[0].split('/');
      const to = uci.slice(2, 4);
      const file = 'abcdefgh'.indexOf(to[0]);
      const row = rows[8 - (+to[1])] || '';
      let f = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') f += +ch;
        else { if (f === file) return true; f++; }
      }
      return false;
    } catch { return false; }
  }

  // ---- panel themes + page background ----
  const THEMES = {
    gold:     { name: 'Blue (default)', accent: '#4aa3ff', bg: '#0f0f0f' },
    midnight: { name: 'Midnight',       accent: '#4aa3ff', bg: '#070b14' },
    emerald:  { name: 'Emerald',        accent: '#34d399', bg: '#06120d' },
    blood:    { name: 'Blood',          accent: '#ff4d5a', bg: '#14080a' },
    ice:      { name: 'Ice',            accent: '#9fe6ff', bg: '#081018' },
    candy:    { name: 'Candy',          accent: '#ff6ec7', bg: '#14081a' },
    mono:     { name: 'Mono',           accent: '#e6edf3', bg: '#0b0b0b' },
    custom:   { name: 'Custom colours', accent: '#4aa3ff', bg: '#0f0f0f' },
  };
  const BG_PRESETS = {
    none:     'Plain (nothing)',
    gold:     'Gold glow',
    midnight: 'Midnight',
    aurora:   'Aurora',
    grid:     'Grid',
    chess:    'Chessboard',
    blood:    'Blood',
    ice:      'Ice',
  };
  const BG_LAYERS = {
    gold:     'radial-gradient(circle at 50% -10%, rgba(240,180,41,.38), rgba(0,0,0,0) 60%)',
    midnight: 'radial-gradient(circle at 30% 0%, rgba(74,163,255,.38), rgba(0,0,0,0) 65%)',
    aurora:   'linear-gradient(135deg, #062e2b 0%, #131a4a 45%, #3b0a3d 100%)',
    grid:     'repeating-linear-gradient(0deg, rgba(255,255,255,.05) 0 1px, transparent 1px 44px), repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 44px)',
    chess:    'repeating-conic-gradient(#161616 0% 25%, #0b0b0b 0% 50%) 0 0 / 72px 72px',
    blood:    'radial-gradient(circle at 50% 0%, rgba(255,60,80,.45), #0a0002 70%)',
    ice:      'linear-gradient(160deg, #061a26 0%, #0b2b3a 55%, #123f52 100%)',
  };
  const hexOr = (v, fallback) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : fallback;
  function themeColors() {
    const t = THEMES[S.theme] || THEMES.gold;
    return S.theme === 'custom'
      ? { accent: hexOr(S.themeAccent, '#34d399'), bg: hexOr(S.themeBg, '#0f0f0f') }
      : { accent: t.accent, bg: t.bg };
  }
  function safeBgUrl(raw) {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (!/^(https?:\/\/|data:image\/)/i.test(v)) return '';
    return v.replace(/["'()\\\s]/g, '');
  }
  function applyPageBackground() {
    const id = 'ccc-pagebg';
    const old = document.getElementById(id);
    const img = safeBgUrl(S.bgImage);
    const preset = BG_LAYERS[S.bgPreset] ? S.bgPreset : 'none';
    if (!S.bgOn || (!img && preset === 'none')) { if (old) old.remove(); return; }
    const dim = Math.max(0, Math.min(90, +S.bgDim || 0));
    const layers = [];
    if (dim > 0) {
      const a = (dim / 100).toFixed(2);
      layers.push(`linear-gradient(rgba(0,0,0,${a}), rgba(0,0,0,${a}))`);
    }
    if (img) layers.push(`url("${img}") center center / cover no-repeat fixed`);
    else layers.push(BG_LAYERS[preset]);
    const css = `html { background: ${layers.join(', ')} !important; background-attachment: fixed !important; }\n` +
      `body { background-color: transparent !important; }\n` +
      `@media (pointer: coarse) { html { background-attachment: scroll !important; } }`;
    if (old && old.textContent === css) return;
    if (old) old.remove();
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }
  const themeOptionsHtml = () => Object.keys(THEMES)
    .map(k => `<option value="${k}">${escAttr(THEMES[k].name)}</option>`).join('');
  const engineOptionsHtml = () => ENGINES.map(e =>
    `<option value="${e.id}"${engineDef(S.engineId).id === e.id ? ' selected' : ''}>${e.name}</option>`).join('');
  const engineNoteHtml = () => {
    if (st.engineFallback) return st.engineFallback + ' would not load here - using ' + DEFAULT_ENGINE.name + ' instead.';
    const def = engineDef(S.engineId);
    return def.note + (S.engineId === def.id && st.engineOk ? ' - running' : '');
  };
  const syncEngineNote = () => {
    if (!panel) return;
    const note = $('#ccc-engine-note', panel);
    if (note) note.textContent = engineNoteHtml();
    const state = $('#ccc-engine-state', panel);
    if (state) state.textContent = st.engineError ? 'FAILED' : st.engineFallback ? 'FALLBACK' : st.engineOk ? 'RUNNING' : '';
  };
  const bgOptionsHtml = () => Object.keys(BG_PRESETS)
    .map(k => `<option value="${k}">${escAttr(BG_PRESETS[k])}</option>`).join('');

  function buildPanel() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'ccc-panel';
    panel.innerHTML = `
      <div class="ccc-head" id="ccc-drag">
        <div class="ccc-brand">
          ${ICON_URL ? `<img class="ccc-logo" src="${escAttr(ICON_URL)}" alt="">` : '<span class="ccc-logo"></span>'}
          <div class="ccc-brand-txt">
            <span class="ccc-title">AHMAD CHESS</span>
            <span class="ccc-ver">v${VERSION}</span>
          </div>
        </div>
        <div class="ccc-head-btns">
          <input type="text" id="ccc-search" class="ccc-search" placeholder="search" autocomplete="off" spellcheck="false" title="search settings">
          <button type="button" id="ccc-min" title="collapse">-</button>
          <button type="button" id="ccc-close" title="hide">Ã—</button>
        </div>
      </div>
      <div class="ccc-top-info">
        <div class="ccc-eval-row">
          <div id="ccc-eval">-</div>
          <div id="ccc-best"></div>
        </div>
        <div class="ccc-status">
          <span id="ccc-depth"></span>
          <span id="ccc-ratings" class="ccc-ratings"></span>
          <span id="ccc-opp-acc" class="ccc-opp-acc" hidden></span>
          <span id="ccc-auto-badge" class="ccc-opp-acc" hidden>AUTO</span>
        </div>
        <div id="ccc-opening" class="ccc-opening" hidden></div>
        <div id="ccc-rating" class="ccc-rating" hidden></div>
      </div>
      <div class="ccc-power">
        <button type="button" id="ccc-power-auto" class="ccc-power-btn">
          <b>Auto play</b><span id="ccc-power-auto-s">OFF</span>
        </button>
        <button type="button" id="ccc-power-best" class="ccc-power-btn best">
          <b>Best move</b><span id="ccc-power-best-s">-</span>
        </button>
        <button type="button" id="ccc-power-acc" class="ccc-power-btn acc">
          <b>Accuracy</b><span id="ccc-power-acc-s">ON</span>
        </button>
      </div>
      <div class="ccc-tabs" role="tablist">
        <button type="button" data-tab="engine" class="ccc-tab"><span>Engine</span></button>
        <button type="button" data-tab="autoplay" class="ccc-tab"><span>Autoplay</span></button>
        <button type="button" data-tab="board" class="ccc-tab"><span>Board</span></button>
        <button type="button" data-tab="theme" class="ccc-tab"><span>Theme</span></button>
        <button type="button" data-tab="config" class="ccc-tab"><span>Config</span></button>
      </div>
      <div class="ccc-body" id="ccc-body">
        <div class="ccc-pane" data-pane="engine">
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Engine</span><b id="ccc-engine-state"></b></div>
            <label class="ccc-row"><span>Engine on</span><input type="checkbox" id="ccc-engineOn" ${S.engineOn ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Model</span><select id="ccc-engineId">${engineOptionsHtml()}</select></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Play style</span></div>
            <label class="ccc-row"><span>Auto think</span><input type="checkbox" id="ccc-autoThink" ${S.autoThink !== false ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Style</span><select id="ccc-playStyle">
              <option value="both">Both</option><option value="rage">Rage</option>
              <option value="defense">Defense</option><option value="human">Human</option>
              <option value="beginner">Beginner</option></select></label>
            <label class="ccc-row"><span>ELO</span><input type="range" id="ccc-elo" min="400" max="3200" step="25" value="${S.elo}"><b id="ccc-elo-v">${S.elo}</b></label>
            <label class="ccc-row"><span>Accurate ELO</span><input type="checkbox" id="ccc-linkEloSkill" ${S.linkEloSkill ? 'checked' : ''}></label>
            <label class="ccc-row" id="ccc-skill-row"><span>Skill</span><input type="range" id="ccc-skill" min="0" max="20" step="1" value="${S.skill}"><b id="ccc-skill-v">${S.skill}</b></label>
            <label class="ccc-row"><span>Think (s)</span><input type="range" id="ccc-think" min="0.5" max="8" step="0.25" value="${S.think}"><b id="ccc-think-v">${S.think}</b></label>
            <label class="ccc-row"><span>Lines</span><input type="range" id="ccc-multipv" min="1" max="7" step="1" value="${S.multipv}"><b id="ccc-multipv-v">${S.multipv}</b></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Hotkey move</span></div>
            <label class="ccc-row"><span>Hotkey on</span><input type="checkbox" id="ccc-hotkeyOn" ${S.hotkeyOn ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Key</span><button type="button" id="ccc-hotkey-btn" class="ccc-keybtn">${(S.hotkey || 'x').toUpperCase()}</button></label>
            <button type="button" id="ccc-play-best" class="ccc-vbtn primary">Play best move now</button>
          </div>
        </div>
        <div class="ccc-pane" data-pane="autoplay">
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Auto play</span><b id="ccc-ap-chip" class="ccc-ap-chip off">OFF</b></div>
            <label class="ccc-row"><span>Autoplay</span><input type="checkbox" id="ccc-autoplay" ${S.autoplay ? 'checked' : ''}></label>
            <button type="button" id="ccc-autoplay-toggle" class="ccc-vbtn primary">${autoplayText()}</button>
            <div class="ccc-ap-now" id="ccc-ap-state">Autoplay is off</div>
            <div class="ccc-ap-sub" id="ccc-ap-status"></div>
            <div class="ccc-ap-stats">
              <div><b id="ccc-ap-moves">0</b><span>moves</span></div>
              <div><b id="ccc-ap-avg">-</b><span>avg time</span></div>
              <div><b id="ccc-ap-fast">0</b><span>instant</span></div>
            </div>
            <div class="ccc-cfg-note" id="ccc-ap-log">No moves played yet</div>
            <label class="ccc-row"><span>Hotkey</span><input type="checkbox" id="ccc-autoHotkeyOn" ${S.autoHotkeyOn !== false ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Key</span><button type="button" id="ccc-autoHotkey-btn" class="ccc-keybtn">${(S.autoHotkey || 'z').toUpperCase()}</button></label>
            <label class="ccc-row"><span>Float button</span><input type="checkbox" id="ccc-hotkeyBtn" ${S.hotkeyBtn !== false ? 'checked' : ''}></label>
            <button type="button" id="ccc-ap-session-reset" class="ccc-vbtn">Reset session log</button>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Best move</span><b id="ccc-best-chip">BEST</b></div>
            <button type="button" id="ccc-best-now" class="ccc-vbtn primary">Play the best move now</button>
            <div class="ccc-ap-now" id="ccc-best-line">Waiting for a position</div>
            <label class="ccc-row"><span>Always best</span><input type="checkbox" id="ccc-bestOnly" ${S.bestOnly ? 'checked' : ''}></label>
            <div class="ccc-cfg-note">Best move plays the engine's top move the second you tap it, on your turn, no waiting on a plan. Always best makes autoplay skip the book, the style and the human slips and just play the top move every single turn.</div>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Speed</span></div>
            <label class="ccc-row"><span>Max delay (ms)</span><input type="range" id="ccc-autoMaxMs" min="0" max="20000" step="100" value="${S.autoMaxMs}"><b id="ccc-autoMaxMs-v">${S.autoMaxMs}</b></label>
            <label class="ccc-row"><span>Quick recapture</span><input type="checkbox" id="ccc-autoFastReply" ${S.autoFastReply ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Min depth</span><input type="range" id="ccc-autoMinDepth" min="4" max="20" step="1" value="${S.autoMinDepth}"><b id="ccc-autoMinDepth-v">${S.autoMinDepth}</b></label>
            <label class="ccc-row"><span>Retries</span><input type="range" id="ccc-autoRetry" min="0" max="4" step="1" value="${S.autoRetry}"><b id="ccc-autoRetry-v">${S.autoRetry}</b></label>
            <label class="ccc-row"><span>Time crunch</span><input type="checkbox" id="ccc-timeCrunch" ${S.timeCrunch ? 'checked' : ''}></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Accuracy</span></div>
            <label class="ccc-row"><span>Match opp acc</span><input type="checkbox" id="ccc-autoMatchOpp" ${S.autoMatchOpp ? 'checked' : ''}></label>
            <div class="ccc-cfg-note" id="ccc-legit-note">Always a little sharper than the opponent - it matches their accuracy and edges about 3% past it. Legitimizer on: accuracy can never pass 96.</div>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Openings</span></div>
            <label class="ccc-row"><span>Book first</span><input type="checkbox" id="ccc-autoBookFirst" ${S.autoBookFirst ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Opening</span><select id="ccc-forcedOpening">${openingOptionsHtml()}</select></label>
            <label class="ccc-row"><span>Custom book</span><input type="checkbox" id="ccc-bookOn" ${S.bookOn ? 'checked' : ''}></label>
            <div class="ccc-book">
              <div class="ccc-book-top"><span class="ccc-book-lbl">White book</span><b class="ccc-book-cnt" id="ccc-bookWhite-cnt">0</b></div>
              <div class="ccc-book-pick">
                <input type="text" id="ccc-bookWhite-search" class="ccc-book-search" placeholder="Search openings to addâ€¦" autocomplete="off" spellcheck="false">
                <div class="ccc-book-list" id="ccc-bookWhite-list" hidden></div>
              </div>
              <div class="ccc-book-chips" id="ccc-bookWhite-chips"></div>
            </div>
            <div class="ccc-book">
              <div class="ccc-book-top"><span class="ccc-book-lbl">Black book</span><b class="ccc-book-cnt" id="ccc-bookBlack-cnt">0</b></div>
              <div class="ccc-book-pick">
                <input type="text" id="ccc-bookBlack-search" class="ccc-book-search" placeholder="Search openings to addâ€¦" autocomplete="off" spellcheck="false">
                <div class="ccc-book-list" id="ccc-bookBlack-list" hidden></div>
              </div>
              <div class="ccc-book-chips" id="ccc-bookBlack-chips"></div>
            </div>
            <details class="ccc-book-adv">
              <summary>Or paste your own lines</summary>
              <div class="ccc-book-lbl">White lines</div>
              <textarea id="ccc-bookWhite" class="ccc-book-ta" spellcheck="false" placeholder="e4 e5 Nf3 Nc6 Bb5 a6&#10;d4 d5 c4 e6 Nc3">${escAttr(S.bookWhite)}</textarea>
              <div class="ccc-book-lbl">Black lines</div>
              <textarea id="ccc-bookBlack" class="ccc-book-ta" spellcheck="false" placeholder="e4 e5 Nf3 Nc6&#10;d4 d5 c4 e6">${escAttr(S.bookBlack)}</textarea>
              <div class="ccc-book-hint">One opening per line, in SAN. Only used while Custom book is on.</div>
            </details>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Safety</span></div>
            <label class="ccc-row"><span>My turn only</span><input type="checkbox" id="ccc-autoOnlyMyTurn" ${S.autoOnlyMyTurn ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Pause low time</span><input type="checkbox" id="ccc-autoPauseLowTime" ${S.autoPauseLowTime ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Low time (s)</span><input type="range" id="ccc-autoLowTimeSec" min="5" max="60" step="1" value="${S.autoLowTimeSec}"><b id="ccc-autoLowTimeSec-v">${S.autoLowTimeSec}</b></label>
            <label class="ccc-row"><span>Free takes</span><input type="checkbox" id="ccc-instantCapture" ${S.instantCapture ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Auto brilliant</span><input type="checkbox" id="ccc-autoBrilliant" ${S.autoBrilliant ? 'checked' : ''}></label>
            <label class="ccc-row"><span>New game on end</span><input type="checkbox" id="ccc-autoNewGame" ${S.autoNewGame ? 'checked' : ''}></label>
          </div>
        </div>
        <div class="ccc-pane" data-pane="board">
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Board overlays</span></div>
            <label class="ccc-row"><span>Show moves</span><input type="checkbox" id="ccc-showMoves" ${S.showMoves ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Draw style</span><select id="ccc-style">
              <option value="arrows">Arrows</option><option value="boxes">Boxes</option><option value="both">Both</option></select></label>
            <label class="ccc-row"><span>Arrow eval</span><input type="checkbox" id="ccc-showArrowEval" ${S.showArrowEval ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Show eval</span><input type="checkbox" id="ccc-showEval" ${S.showEval ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Show depth</span><input type="checkbox" id="ccc-showDepth" ${S.showDepth ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Move rating</span><input type="checkbox" id="ccc-showRating" ${S.showRating ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Predicted</span><input type="checkbox" id="ccc-showPredicted" ${S.showPredicted ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Accuracy</span><input type="checkbox" id="ccc-showAccuracy" ${S.showAccuracy ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Threats</span><input type="checkbox" id="ccc-showThreats" ${S.showThreats ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Opening name</span><input type="checkbox" id="ccc-showOpening" ${S.showOpening ? 'checked' : ''}></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Engine lines</span></div>
            <div class="ccc-lines" id="ccc-lines"></div>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Privacy</span></div>
            <label class="ccc-row"><span>Blur names</span><input type="checkbox" id="ccc-blurUsernames" ${S.blurUsernames ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Move sounds</span><input type="checkbox" id="ccc-moveSounds" ${S.moveSounds ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Block ads</span><input type="checkbox" id="ccc-blockAds" ${S.blockAds ? 'checked' : ''}></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Tools</span></div>
            <button type="button" id="ccc-open-profile" class="ccc-vbtn">Profile checker</button>
            <button type="button" id="ccc-export-pgn" class="ccc-vbtn">Export PGN</button>
          </div>
        </div>
        <div class="ccc-pane" data-pane="theme">
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Panel</span></div>
            <label class="ccc-row"><span>Theme</span><select id="ccc-theme">${themeOptionsHtml()}</select></label>
            <label class="ccc-row"><span>Accent</span><input type="color" id="ccc-themeAccent" value="${escAttr(hexOr(S.themeAccent, '#34d399'))}"></label>
            <label class="ccc-row"><span>Panel bg</span><input type="color" id="ccc-themeBg" value="${escAttr(hexOr(S.themeBg, '#0f0f0f'))}"></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Page background</span></div>
            <label class="ccc-row"><span>Paint page</span><input type="checkbox" id="ccc-bgOn" ${S.bgOn ? 'checked' : ''}></label>
            <label class="ccc-row"><span>Backdrop</span><select id="ccc-bgPreset">${bgOptionsHtml()}</select></label>
            <label class="ccc-row"><span>Image link</span><input type="text" id="ccc-bgImage" class="ccc-text" placeholder="https://..." value="${escAttr(S.bgImage || '')}"></label>
            <label class="ccc-row"><span>Dim</span><input type="range" id="ccc-bgDim" min="0" max="90" step="5" value="${S.bgDim}"><b id="ccc-bgDim-v">${S.bgDim}</b></label>
            <button type="button" id="ccc-bg-clear" class="ccc-vbtn">Clear image</button>
            <div class="ccc-cfg-note">Theme recolours the panel - pick Custom to use your own two colours. Page background paints chess.com itself: choose a backdrop or paste an image link, then raise Dim until the board stays readable.</div>
          </div>
        </div>
        <div class="ccc-pane" data-pane="config">
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Presets</span></div>
            <div class="ccc-preset-grid">
              <button type="button" class="ccc-preset" data-preset="safe"><b>Safe</b><span>light on the phone, quick moves</span></button>
              <button type="button" class="ccc-preset" data-preset="balanced"><b>Balanced</b><span>strong and normal speed</span></button>
              <button type="button" class="ccc-preset" data-preset="max"><b>Max cheat</b><span>strongest, autoplay on</span></button>
              <button type="button" class="ccc-preset" data-preset="beginner"><b>Beginner</b><span>plays like ~1200</span></button>
            </div>
            <div class="ccc-cfg-note">Your settings save on their own - nothing to press. The buttons below only move your setup to another browser.</div>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Backup</span></div>
            <button type="button" id="ccc-cfg-download" class="ccc-vbtn">Save my settings to a file</button>
            <label class="ccc-cfg-filebtn">Load settings from a file<input type="file" id="ccc-cfg-file" accept="application/json,.json" hidden></label>
          </div>
          <div class="ccc-card">
            <div class="ccc-card-h"><span>Tools</span></div>
            <button type="button" id="ccc-cfg-test" class="ccc-vbtn">Test arrows on board</button>
            <button type="button" id="ccc-cfg-reset" class="ccc-vbtn danger">Reset everything</button>
            <div class="ccc-lines" id="ccc-cfg-msg" style="margin-top:6px;font-size:11px;color:#8b949e;"></div>
          </div>
        </div>
      </div>
      <div id="ccc-grip"></div>`;
    document.documentElement.appendChild(panel);

    // iPhone / iPad have no keyboard, so hide-to-reopen needs a tappable button
    launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.id = 'ccc-launch';
    launchBtn.title = 'Ahmad Chess';
    launchBtn.setAttribute('aria-label', 'Open Ahmad Chess');
    launchBtn.textContent = 'â™ž';
    launchBtn.hidden = true;
    launchBtn.addEventListener('click', () => { userHidden = false; setup(); });
    document.documentElement.appendChild(launchBtn);
    syncLauncher();

    // phone-friendly one-tap best move (same pick rules as autoplay)
    moveBtn = document.createElement('button');
    moveBtn.type = 'button';
    moveBtn.id = 'ccc-movebtn';
    moveBtn.title = 'Hotkey move';
    moveBtn.setAttribute('aria-label', 'Hotkey move (play best move)');
    moveBtn.textContent = 'â™Ÿ';
    moveBtn.hidden = S.hotkeyBtn === false;
    moveBtn.addEventListener('click', () => hotkeyPlay('best'));
    document.documentElement.appendChild(moveBtn);
    syncMoveBtn();

    $('#ccc-playStyle', panel).value = S.playStyle;
    $('#ccc-style', panel).value = S.style;

    function setTab(name) {
      if (name === 'hints' || name === 'tools') name = 'board';
      S.activeTab = name; save();
      $$('.ccc-tab', panel).forEach(t => t.classList.toggle('active', t.dataset.tab === name));
      $$('.ccc-pane', panel).forEach(p => p.classList.toggle('active', p.dataset.pane === name));
    }
    $$('.ccc-tab', panel).forEach(t => t.addEventListener('click', () => setTab(t.dataset.tab)));
    setTab(S.activeTab || 'engine');

    const bind = (id, key, parse = v => v) => {
      const el = $('#' + id, panel);
      if (!el) return;
      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        let v;
        if (el.type === 'checkbox') v = el.checked;
        else if (el.tagName === 'SELECT') v = el.value;
        else v = parse(el.value);
        S[key] = v;
        const lab = $('#' + id + '-v', panel);
        if (lab) lab.textContent = v;
        if (key === 'elo' || key === 'linkEloSkill') {
          // accurate ELO keeps the engine at full strength: our curve makes the
          // mistakes now, not Stockfish's Skill Level
          if (S.linkEloSkill) S.skill = 20;
          const sk = $('#ccc-skill', panel), skv = $('#ccc-skill-v', panel);
          if (sk) sk.value = S.skill;
          if (skv) skv.textContent = S.skill;
          syncEloNote();
        }
        if (['engineOn', 'elo', 'skill', 'linkEloSkill', 'think', 'multipv', 'playStyle'].includes(key)) {
          if (S.engineOn && st.engineOk && st.fen) startAnalysis();
        }
        if (key === 'showThreats' && st.fen) st.threats = v ? detectThreats(st.fen) : [];
        if (key === 'hotkeyBtn' || (key === 'autoThink' && v)) {
          if (v) { S.engineOn = true; const e = $('#ccc-engineOn', panel); if (e) e.checked = true; }
          syncMoveBtn();
          if (v && S.engineOn && st.engineOk && st.fen) startAnalysis();
        }
        if (key === 'blurUsernames') applyUsernameBlur();
        if (key === 'blockAds') applyAdBlock();
        if (key === 'theme' || key === 'themeAccent' || key === 'themeBg') applyTheme();
        if (key === 'bgOn' || key === 'bgPreset' || key === 'bgImage' || key === 'bgDim') applyPageBackground();
        if (key === 'moveSounds' && v) playMoveSound(false);
        if (['autoMaxMs', 'autoFastReply', 'autoMinDepth', 'autoRetry', 'bestOnly'].includes(key)) {
          st.plan = null;
          if (S.autoplay) autoDrive();
        }
        save();
        markDirty();
      });
    };
    bind('ccc-engineOn', 'engineOn');
    bind('ccc-autoThink', 'autoThink');
    bind('ccc-hotkeyBtn', 'hotkeyBtn');
    bind('ccc-elo', 'elo', v => +v);
    bind('ccc-linkEloSkill', 'linkEloSkill');
    bind('ccc-skill', 'skill', v => +v);
    bind('ccc-think', 'think', v => +v);
    bind('ccc-multipv', 'multipv', v => +v);
    bind('ccc-playStyle', 'playStyle');
    bind('ccc-hotkeyOn', 'hotkeyOn');
    bind('ccc-autoHotkeyOn', 'autoHotkeyOn');
    bind('ccc-bestOnly', 'bestOnly');
    // switching engine boots a fresh worker: old evals and the old worker must go
    const engineSel = $('#ccc-engineId', panel);
    if (engineSel) {
      engineSel.value = engineDef(S.engineId).id;
      engineSel.addEventListener('change', () => {
        S.engineId = engineSel.value; save();
        st.engineFallback = null;
        st.engineOk = false;
        st.engineError = null;
        st.evals.clear();
        st.pending = null;
        st.plan = null;
        Engine.stop();
        Engine.restart();
        syncEngineNote();
        console.log('[CCC] engine switched to ' + S.engineId);
        bootEngine();
        markDirty();
      });
    }
    bind('ccc-autoMatchOpp', 'autoMatchOpp');
    bind('ccc-autoMaxMs', 'autoMaxMs', v => +v);
    bind('ccc-autoMinDepth', 'autoMinDepth', v => +v);
    bind('ccc-autoFastReply', 'autoFastReply');
    bind('ccc-autoRetry', 'autoRetry', v => +v);
    bind('ccc-autoBookFirst', 'autoBookFirst');
    bind('ccc-forcedOpening', 'forcedOpening');
    bind('ccc-bookOn', 'bookOn');
    const bindBook = (id, key) => {
      const el = $('#' + id, panel);
      if (!el) return;
      let t = 0;
      el.addEventListener('input', () => {
        S[key] = el.value;
        clearTimeout(t);
        t = setTimeout(() => { save(); bookCache.clear(); markDirty(); }, 400);
      });
      el.addEventListener('change', () => { S[key] = el.value; save(); bookCache.clear(); markDirty(); });
    };
    bindBook('ccc-bookWhite', 'bookWhite');
    bindBook('ccc-bookBlack', 'bookBlack');

    // ---- searchable opening pickers (one per colour) ----
    const BOOK_NAMES = [...new Set(Object.values(OPENING_NAMES))].sort((a, b) => a.localeCompare(b));
    const bookArr = c => {
      const k = BOOK_OPS_KEY(c);
      if (!Array.isArray(S[k])) S[k] = [];
      return S[k];
    };
    function renderBookList(c) {
      const inp = $('#ccc-book' + c + '-search', panel);
      const list = $('#ccc-book' + c + '-list', panel);
      if (!inp || !list) return;
      const q = inp.value.trim().toLowerCase();
      const arr = bookArr(c);
      const items = (q ? BOOK_NAMES.filter(n => n.toLowerCase().includes(q)) : BOOK_NAMES).slice(0, 80);
      list.innerHTML = items.length
        ? items.map(n => `<button type="button" class="ccc-book-opt${arr.includes(n) ? ' on' : ''}" data-name="${escAttr(n)}">${escAttr(n)}</button>`).join('')
        : '<div class="ccc-book-none">no opening matches</div>';
      list.hidden = false;
    }
    function wireBookPicker(c) {
      const inp = $('#ccc-book' + c + '-search', panel);
      const list = $('#ccc-book' + c + '-list', panel);
      const chips = $('#ccc-book' + c + '-chips', panel);
      if (!inp || !list || !chips) return;
      inp.addEventListener('focus', () => renderBookList(c));
      inp.addEventListener('input', () => renderBookList(c));
      inp.addEventListener('keydown', e => {
        if (e.key === 'Escape') { list.hidden = true; inp.blur(); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          const first = list.querySelector('.ccc-book-opt');
          if (first) first.click();
        }
      });
      list.addEventListener('click', e => {
        const b = e.target.closest('.ccc-book-opt');
        if (!b) return;
        const arr = bookArr(c);
        if (!arr.includes(b.dataset.name)) { arr.push(b.dataset.name); save(); markDirty(); }
        inp.value = '';
        renderBookChips(panel, c); renderBookList(c); inp.focus();
      });
      chips.addEventListener('click', e => {
        const b = e.target.closest('.ccc-chip-x');
        if (!b) return;
        S[BOOK_OPS_KEY(c)] = bookArr(c).filter(n => n !== b.dataset.name);
        save(); renderBookChips(panel, c); markDirty();
      });
      renderBookChips(panel, c);
    }
    wireBookPicker('White');
    wireBookPicker('Black');
    document.addEventListener('pointerdown', e => {
      if (!panel) return;
      if (e.target.closest('#ccc-panel .ccc-book-pick')) return;
      $$('.ccc-book-list', panel).forEach(l => { l.hidden = true; });
    }, true);

    // ---- settings search box in the header ----
    const searchEl = $('#ccc-search', panel);
    const runSearch = () => {
      const q = (searchEl.value || '').trim().toLowerCase();
      const on = !!q;
      panel.classList.toggle('searching', on);
      $$('.ccc-pane', panel).forEach(p => {
        let hits = 0;
        $$('.ccc-row, .ccc-vbtn, .ccc-cfg-note, .ccc-cfg-filebtn, .ccc-preset, .ccc-book, .ccc-book-adv', p).forEach(r => {
          const hit = !q || (r.textContent || '').toLowerCase().includes(q);
          r.classList.toggle('ccc-hide', on && !hit);
          if (hit) hits++;
        });
        // cards with nothing left to show go away too, so search looks tidy
        $$('.ccc-card', p).forEach(c => {
          const kids = $$('.ccc-row, .ccc-vbtn, .ccc-cfg-note, .ccc-cfg-filebtn, .ccc-preset, .ccc-book, .ccc-book-adv', c);
          const any = kids.some(k => !k.classList.contains('ccc-hide'));
          c.classList.toggle('ccc-hide', on && !any);
        });
        p.classList.toggle('ccc-no-hit', on && !hits);
      });
      if (!on) setTab(S.activeTab || 'engine');
    };
    if (searchEl) {
      searchEl.addEventListener('input', runSearch);
      searchEl.addEventListener('keydown', e => {
        if (e.key === 'Escape') { searchEl.value = ''; runSearch(); searchEl.blur(); }
      });
    }
    bind('ccc-autoOnlyMyTurn', 'autoOnlyMyTurn');
    bind('ccc-autoPauseLowTime', 'autoPauseLowTime');
    bind('ccc-autoLowTimeSec', 'autoLowTimeSec', v => +v);
    bind('ccc-instantCapture', 'instantCapture');
    bind('ccc-autoBrilliant', 'autoBrilliant');
    bind('ccc-autoNewGame', 'autoNewGame');
    bind('ccc-timeCrunch', 'timeCrunch');
    bind('ccc-showMoves', 'showMoves');
    bind('ccc-style', 'style');
    bind('ccc-showArrowEval', 'showArrowEval');
    bind('ccc-showEval', 'showEval');
    bind('ccc-showDepth', 'showDepth');
    bind('ccc-showRating', 'showRating');
    bind('ccc-showPredicted', 'showPredicted');
    bind('ccc-showAccuracy', 'showAccuracy');
    bind('ccc-showThreats', 'showThreats');
    bind('ccc-showOpening', 'showOpening');
    bind('ccc-blurUsernames', 'blurUsernames');
    bind('ccc-moveSounds', 'moveSounds');
    bind('ccc-blockAds', 'blockAds');
    bind('ccc-theme', 'theme');
    bind('ccc-themeAccent', 'themeAccent');
    bind('ccc-themeBg', 'themeBg');
    bind('ccc-bgOn', 'bgOn');
    bind('ccc-bgPreset', 'bgPreset');
    bind('ccc-bgImage', 'bgImage');
    bind('ccc-bgDim', 'bgDim', v => +v);
    const bgClear = $('#ccc-bg-clear', panel);
    if (bgClear) bgClear.addEventListener('click', () => {
      S.bgImage = ''; save();
      const el = $('#ccc-bgImage', panel); if (el) el.value = '';
      applyPageBackground();
    });

    const cfgMsg = (t, ok = true) => {
      const m = $('#ccc-cfg-msg', panel);
      if (!m) return;
      m.textContent = t;
      m.style.color = ok ? '#34d399' : '#ff7b72';
      clearTimeout(cfgMsg._t);
      cfgMsg._t = setTimeout(() => { m.textContent = ''; }, 3200);
    };
    const syncAfterBulk = () => { refreshPanelFromConfig(); renderBookChips(panel, 'White'); renderBookChips(panel, 'Black'); if (st.fen) st.threats = S.showThreats ? detectThreats(st.fen) : []; markDirty(); };

    // only keep keys we actually know, so a bad file can't break the panel
    const mergeSettings = parsed => {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a settings file');
      const clean = {};
      for (const k of Object.keys(DEFAULTS)) if (k in parsed) clean[k] = parsed[k];
      Object.assign(S, freshDefaults(), clean);
      save();
    };
    $('#ccc-cfg-download', panel).addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `ccc-settings-${new Date().toISOString().slice(0,10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      cfgMsg('saved your settings file');
    });
    $('#ccc-cfg-file', panel).addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          mergeSettings(JSON.parse(String(reader.result)));
          syncAfterBulk(); cfgMsg('settings loaded');
        } catch (err) { cfgMsg('could not load that file', false); }
      };
      reader.readAsText(f); e.target.value = '';
    });
    const testBtn = $('#ccc-cfg-test', panel);
    if (testBtn) testBtn.addEventListener('click', () => {
      st.testArrows = Date.now();
      cfgMsg('test arrows drawn for 6 seconds');
      markDirty();
    });
    $('#ccc-cfg-reset', panel).addEventListener('click', () => {
      if (!confirm('Reset everything back to defaults? This can not be undone.')) return;
      Object.assign(S, freshDefaults());
      bookCache.clear();
      save(); syncAfterBulk(); cfgMsg('everything reset');
    });

    const PRESETS = {
      safe: { name: 'Safe', set: {
        engineOn: true, autoplay: false, elo: 1600, think: 1.2, multipv: 2, playStyle: 'both',
        showThreats: false, showPredicted: false, showArrowEval: false,
        showRating: false, showDepth: true, showAccuracy: true,
        autoBrilliant: false, instantCapture: true
      } },
      balanced: { name: 'Balanced', set: {
        engineOn: true, autoplay: false, elo: 2000, think: 2, multipv: 3, playStyle: 'both',
        showThreats: true, showPredicted: true, showArrowEval: true,
        showRating: true, showDepth: true, showAccuracy: true,
        autoBrilliant: false, instantCapture: true
      } },
      max: { name: 'Max cheat', set: {
        engineOn: true, autoplay: true, autoMatchOpp: true, elo: 3000, think: 3, multipv: 5,
        playStyle: 'rage', showThreats: true, showPredicted: true,
        showArrowEval: true, showRating: true, showDepth: true, showAccuracy: true,
        autoBrilliant: true, instantCapture: true, autoBookFirst: true
      } },
      beginner: { name: 'Beginner', set: {
        engineOn: true, autoplay: false, elo: 1100, think: 1, multipv: 1, playStyle: 'defense',
        showThreats: false, showPredicted: false, showArrowEval: false,
        showRating: false, showDepth: true, showAccuracy: true,
        autoBrilliant: false, instantCapture: false
      } },
    };
    $$('.ccc-preset', panel).forEach(btn => btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      Object.assign(S, p.set);
      if (S.linkEloSkill) S.skill = 20;
      save(); syncAfterBulk(); syncMoveBtn();
      applyUsernameBlur(); applyAdBlock(); applyTheme(); applyPageBackground();
      if (S.engineOn && st.engineOk && st.fen) startAnalysis();
      if (S.autoplay) tryAutoplay(); else clearAutoTimer();
      cfgMsg(p.name + ' preset applied');
    }));


    const apCb = $('#ccc-autoplay', panel);
    if (apCb) apCb.addEventListener('change', () => setAutoplay(apCb.checked, true));
    const apBtn = $('#ccc-autoplay-toggle', panel);
    if (apBtn) apBtn.addEventListener('click', () => setAutoplay(!S.autoplay));
    const apResetBtn = $('#ccc-ap-session-reset', panel);
    if (apResetBtn) apResetBtn.addEventListener('click', () => {
      ap.log = [];
      ap.session = { moves: 0, fast: 0, totalMs: 0, since: Date.now() };
      apPaint(true);
      markDirty();
    });
    const playBestBtn = $('#ccc-play-best', panel);
    if (playBestBtn) playBestBtn.addEventListener('click', () => hotkeyPlay('best'));
    const bestNowBtn = $('#ccc-best-now', panel);
    if (bestNowBtn) bestNowBtn.addEventListener('click', () => hotkeyPlay('best'));
    const powerAuto = $('#ccc-power-auto', panel);
    if (powerAuto) powerAuto.addEventListener('click', () => setAutoplay(!S.autoplay));
    const powerBest = $('#ccc-power-best', panel);
    if (powerBest) powerBest.addEventListener('click', () => hotkeyPlay('best'));
    const powerAcc = $('#ccc-power-acc', panel);
    if (powerAcc) powerAcc.addEventListener('click', () => {
      S.showAccuracy = !S.showAccuracy; save();
      const cb = $('#ccc-showAccuracy', panel);
      if (cb) cb.checked = S.showAccuracy;
      if (S.showAccuracy) { if (!accPanel) buildAccPanel(); accPanel.hidden = false; }
      else if (accPanel) accPanel.hidden = true;
      accBtnKey = '';
      powerAccPaint();
      markDirty();
    });
    const keyBtn = $('#ccc-hotkey-btn', panel);
    if (keyBtn) {
      keyBtn.addEventListener('click', () => {
        keyBtn.textContent = 'â€¦'; keyBtn.classList.add('listening');
        keyCapturing = true;
        setTimeout(() => { keyCapturing = false; }, 8000);
        const once = e => {
          e.preventDefault(); e.stopPropagation();
          window.removeEventListener('keydown', once, true);
          keyCapturing = false;
          keyBtn.classList.remove('listening');
          let k = e.key;
          if (k === ' ') k = 'space';
          if (k.length === 1) k = k.toLowerCase();
          if (['shift', 'control', 'alt', 'meta'].includes(k.toLowerCase())) {
            keyBtn.textContent = (S.hotkey || 'x').toUpperCase(); return;
          }
          S.hotkey = k; save();
          keyBtn.textContent = k.length === 1 ? k.toUpperCase() : k;
        };
        window.addEventListener('keydown', once, true);
      });
    }
    const autoKeyBtn = $('#ccc-autoHotkey-btn', panel);
    if (autoKeyBtn) {
              autoKeyBtn.addEventListener('click', () => {
        autoKeyBtn.textContent = 'â€¦'; autoKeyBtn.classList.add('listening');
        keyCapturing = true;
        setTimeout(() => { keyCapturing = false; }, 8000);
        const once = e => {
          e.preventDefault(); e.stopPropagation();
          window.removeEventListener('keydown', once, true);
          keyCapturing = false;
          autoKeyBtn.classList.remove('listening');
          let k = e.key;
          if (k === ' ') k = 'space';
          if (k.length === 1) k = k.toLowerCase();
          if (['shift', 'control', 'alt', 'meta'].includes(k.toLowerCase())) {
            autoKeyBtn.textContent = (S.autoHotkey || 'z').toUpperCase(); return;
          }
          S.autoHotkey = k; save();
          autoKeyBtn.textContent = k.length === 1 ? k.toUpperCase() : k;
        };
        window.addEventListener('keydown', once, true);
      });
    }


    $('#ccc-open-profile', panel).addEventListener('click', () => openProfileChecker(true));
    $('#ccc-export-pgn', panel).addEventListener('click', () => {
      const pgn = exportPgn();
      navigator.clipboard.writeText(pgn).then(() => {
        const btn = $('#ccc-export-pgn', panel);
        btn.textContent = 'copied!'; setTimeout(() => btn.textContent = 'Export PGN', 1500);
      });
    });


    $('#ccc-min', panel).addEventListener('click', () => {
      S.collapsed = !S.collapsed; save();
      panel.classList.toggle('min', S.collapsed);
    });
    const closePanel = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      userHidden = true;
      mounted = false;
      panel.hidden = true;
      panel.style.setProperty('display', 'none', 'important');
      if (launchBtn) { launchBtn.hidden = false; launchBtn.style.setProperty('display', 'flex', 'important'); }
      syncLauncher();
    };
    const closeButton = $('#ccc-close', panel);
    closeButton.addEventListener('pointerdown', closePanel, { capture: true });
    closeButton.addEventListener('click', closePanel, { capture: true });

    const head = $('#ccc-drag', panel);
    let drag = null;
    const clampX = v => Math.max(0, Math.min(v, Math.max(0, window.innerWidth - panel.offsetWidth)));
    const clampY = v => Math.max(0, Math.min(v, Math.max(0, window.innerHeight - 48)));
    head.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('#ccc-search')) return;
      drag = { x: e.clientX - panel.offsetLeft, y: e.clientY - panel.offsetTop };
      try { head.setPointerCapture(e.pointerId); } catch {}
    });
    head.addEventListener('pointermove', e => {
      if (!drag) return;
      e.preventDefault();
      S.x = clampX(e.clientX - drag.x);
      S.y = clampY(e.clientY - drag.y);
      panel.style.left = S.x + 'px'; panel.style.top = S.y + 'px'; panel.style.right = 'auto';
    });
    const endDrag = () => { if (!drag) return; drag = null; save(); };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', endDrag);

    if (S.x != null) { panel.style.left = S.x + 'px'; panel.style.right = 'auto'; }
    if (S.y != null) panel.style.top = S.y + 'px';

    // iOS: keep the panel on screen after rotation and shrink it when the keyboard opens
    const setVvh = () => {
      const h = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
      if (h) document.documentElement.style.setProperty('--ccc-vvh', Math.round(h) + 'px');
    };
    const onViewport = () => {
      setVvh();
      if (!drag && panel) {
        if (S.x != null) {
          const nx = clampX(S.x);
          if (nx !== S.x) { S.x = nx; panel.style.left = nx + 'px'; }
        }
        if (S.y != null) {
          const ny = clampY(S.y);
          if (ny !== S.y) { S.y = ny; panel.style.top = ny + 'px'; }
        }
      }
      syncLauncher();
    };
    setVvh();
    window.addEventListener('resize', onViewport);
    window.addEventListener('orientationchange', () => setTimeout(onViewport, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewport);

    injectCss();
    applyTheme();
    applyPageBackground();
    applyUsernameBlur();
    apPaint(true);
  }

  function refreshPanelFromConfig() {
    if (!panel) return;
    const setCb = (id, key) => { const el = $('#' + id, panel); if (el) el.checked = !!S[key]; };
    const setVal = (id, key, suff = '-v') => {
      const el = $('#' + id, panel); if (el) el.value = S[key];
      const lab = $('#' + id + suff, panel); if (lab) lab.textContent = S[key];
    };
    setCb('ccc-engineOn','engineOn'); setCb('ccc-hotkeyOn','hotkeyOn');
    setCb('ccc-autoThink','autoThink');     setCb('ccc-hotkeyBtn','hotkeyBtn');
    syncMoveBtn();
    setCb('ccc-autoplay','autoplay'); setCb('ccc-autoMatchOpp','autoMatchOpp');
    setCb('ccc-autoHotkeyOn','autoHotkeyOn');
    setCb('ccc-autoFastReply','autoFastReply');
    setCb('ccc-bestOnly','bestOnly');
    setVal('ccc-autoRetry','autoRetry');
    apPaint(true);
    { const ab = $('#ccc-autoHotkey-btn', panel); if (ab) ab.textContent = (S.autoHotkey || 'z').toUpperCase();
      const at = $('#ccc-autoplay-toggle', panel); if (at) at.textContent = autoplayText(); }
    setCb('ccc-autoBookFirst','autoBookFirst'); setCb('ccc-autoOnlyMyTurn','autoOnlyMyTurn');
    { const fo = $('#ccc-forcedOpening', panel); if (fo) fo.value = S.forcedOpening || ''; }
    setCb('ccc-bookOn','bookOn');
    { const bw = $('#ccc-bookWhite', panel); if (bw) bw.value = S.bookWhite || '';
      const bb = $('#ccc-bookBlack', panel); if (bb) bb.value = S.bookBlack || ''; }
    setCb('ccc-autoPauseLowTime','autoPauseLowTime');
    setCb('ccc-instantCapture','instantCapture'); setCb('ccc-autoBrilliant','autoBrilliant');
    setCb('ccc-autoNewGame','autoNewGame');
    setCb('ccc-timeCrunch','timeCrunch');
    setCb('ccc-linkEloSkill','linkEloSkill'); setCb('ccc-showMoves','showMoves');
    setCb('ccc-showArrowEval','showArrowEval'); setCb('ccc-showEval','showEval'); setCb('ccc-showDepth','showDepth');
    setCb('ccc-showRating','showRating'); setCb('ccc-showPredicted','showPredicted');
    setCb('ccc-showAccuracy','showAccuracy'); setCb('ccc-showThreats','showThreats');
    setCb('ccc-showOpening','showOpening'); setCb('ccc-blurUsernames','blurUsernames');
    setCb('ccc-moveSounds','moveSounds'); setCb('ccc-blockAds','blockAds');
    setCb('ccc-bgOn','bgOn');
    setVal('ccc-bgDim','bgDim');
    {
      const th = $('#ccc-theme', panel); if (th) th.value = S.theme;
      const bp = $('#ccc-bgPreset', panel); if (bp) bp.value = S.bgPreset;
      const bi = $('#ccc-bgImage', panel); if (bi) bi.value = S.bgImage || '';
      const ta = $('#ccc-themeAccent', panel); if (ta) ta.value = hexOr(S.themeAccent, '#34d399');
      const tb = $('#ccc-themeBg', panel); if (tb) tb.value = hexOr(S.themeBg, '#0f0f0f');
    }
    applyTheme(); applyPageBackground();
    setVal('ccc-elo','elo'); setVal('ccc-skill','skill');
    syncEloNote();
    setVal('ccc-think','think'); setVal('ccc-multipv','multipv');
    setVal('ccc-autoMaxMs','autoMaxMs');
    setVal('ccc-autoMinDepth','autoMinDepth'); setVal('ccc-autoLowTimeSec','autoLowTimeSec');
    const ps = $('#ccc-playStyle', panel); if (ps) ps.value = S.playStyle;
    const stl = $('#ccc-style', panel); if (stl) stl.value = S.style;
    const hb = $('#ccc-hotkey-btn', panel); if (hb) hb.textContent = (S.hotkey || 'x').toUpperCase();
    renderBookChips(panel, 'White');
    renderBookChips(panel, 'Black');
    panel.classList.toggle('min', !!S.collapsed);
  }

  function injectCss() {
    if ($('#ccc-css')) return;
    const style = document.createElement('style');
    style.id = 'ccc-css';
    style.textContent = `
#ccc-panel {
  --accent: #34d399;
  --bg: #0f0f0f;
  position: fixed; top: 88px; right: 20px;
  width: 344px; height: 400px; box-sizing: border-box;
  display: flex; flex-direction: column; overflow: hidden;
  z-index: 2147483000;
  background: var(--bg);
  color: #e6edf3;
  border: 1px solid #333;
  border-radius: 12px;
  box-shadow: 0 20px 60px -10px rgba(0,0,0,.8), 0 0 0 1px rgba(240,180,41,.15) inset;
  font: 12px/1.35 "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-user-select: none; user-select: none;
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
  touch-action: manipulation;
}
#ccc-panel.anim {
  animation: ccc-slide-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
@keyframes ccc-slide-in {
  0% { transform: translateY(20px) scale(0.98); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}
#ccc-panel[hidden] { display: none; }
#ccc-panel.min { height: auto !important; }
#ccc-panel.min .ccc-top-info, #ccc-panel.min .ccc-tabs, #ccc-panel.min .ccc-body { display: none; }

#ccc-panel .ccc-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 14px; cursor: grab;
  touch-action: none;
  border-bottom: 1px solid #222;
  flex: none;
}
#ccc-panel .ccc-head:active { cursor: grabbing; }
#ccc-panel .ccc-brand { display: flex; align-items: center; gap: 8px; }
#ccc-panel .ccc-logo {
  width: 26px; height: 26px; border-radius: 6px;
  background: #000;
  object-fit: contain;
  box-shadow: 0 0 12px rgba(240,180,41,.55);
}
#ccc-panel .ccc-title {
  display: inline-block !important;
  font-weight: 900 !important; letter-spacing: .08em !important; font-size: 13px !important;
  white-space: nowrap !important;
  background: none !important;
  -webkit-background-clip: initial !important; background-clip: initial !important;
  -webkit-text-fill-color: #34d399 !important; color: #34d399 !important;
  opacity: 1 !important; visibility: visible !important;
}
#ccc-panel .ccc-head-btns { display: flex; gap: 2px; }
#ccc-panel .ccc-head button {
  background: transparent; border: 0; color: #888;
  font-size: 18px; cursor: pointer;
  width: 26px; height: 26px; border-radius: 6px;
  transition: background .12s, color .12s;
}
#ccc-panel .ccc-head button:hover { color: #fff; background: #222; }

#ccc-panel .ccc-top-info { padding: 12px 14px 10px; flex: none; border-bottom: 1px solid #222; }
#ccc-panel .ccc-eval-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
#ccc-panel #ccc-eval { font-size: 26px; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--accent); }
#ccc-panel #ccc-best { font-size: 13px; font-weight: 700; color: #e6edf3; text-align: right; margin-left: auto; }
#ccc-panel .ccc-status { display: flex; align-items: center; gap: 8px; color: #888; font-size: 11px; margin-top: 4px; }
#ccc-panel #ccc-dot { width: 8px; height: 8px; border-radius: 50%; background: #444; flex: none; transition: background .2s; }
#ccc-panel #ccc-dot.ok { background: var(--accent); box-shadow: 0 0 8px var(--accent); }
#ccc-panel #ccc-dot.busy { background: #6ee7b7; animation: ccc-pulse 1s infinite; }
#ccc-panel #ccc-dot.err { background: #ff7b72; }
@keyframes ccc-pulse { 0%,100%{opacity:1} 50%{opacity:.35} }
#ccc-panel .ccc-opp-acc { margin-left: auto; padding: 2px 8px; border-radius: 10px; background: rgba(240,180,41,.15); color: var(--accent); font-weight: 800; font-size: 10px; letter-spacing: .04em; }
#ccc-panel .ccc-opening { padding: 5px 10px; margin-top: 6px; border-radius: 6px; font-size: 10.5px; font-weight: 700; border: 1px solid transparent; }
#ccc-panel .ccc-opening { background: rgba(240,180,41,.1); color: var(--accent); border-color: rgba(240,180,41,.25); }
#ccc-panel .ccc-rating { display: flex; align-items: center; gap: 8px; padding: 6px 10px; margin-top: 6px; border-radius: 8px; font-size: 11.5px; font-weight: 700; background: #1a1a1a; border: 1px solid #222; }
#ccc-panel .ccc-rating .sym { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: var(--r-color, #34d399); color: #000; font-size: 11px; font-weight: 800; }
#ccc-panel .ccc-rating .lab { color: var(--r-color, #34d399); }

#ccc-panel .ccc-tabs { display: flex; flex: none; padding: 0 8px; border-bottom: 1px solid #222; gap: 2px; }
#ccc-panel .ccc-tab { flex: 1; background: none; border: 0; color: #888; font: 700 9px/1 inherit; letter-spacing: .04em; text-transform: uppercase; padding: 12px 2px; cursor: pointer; border-bottom: 2px solid transparent; transition: color .15s, border-color .15s; }
#ccc-panel .ccc-tab:hover { color: #e6edf3; }
#ccc-panel .ccc-tab.active { color: var(--accent); border-bottom-color: var(--accent); }

#ccc-panel .ccc-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 12px 14px; }
#ccc-panel .ccc-body::-webkit-scrollbar { width: 8px; }
#ccc-panel .ccc-body::-webkit-scrollbar-thumb { background: #333; border-radius: 8px; }
#ccc-panel .ccc-pane { display: none; flex-direction: column; gap: 6px; }
#ccc-panel .ccc-pane.active { display: flex; }
#ccc-panel .ccc-sep { height: 1px; background: #222; margin: 8px 0 2px; flex: none; }

/* phones / tablets / iOS Safari */
@media (max-width: 600px) {
  #ccc-panel {
    top: max(8px, env(safe-area-inset-top)) !important;
    left: max(8px, env(safe-area-inset-left)) !important;
    right: max(8px, env(safe-area-inset-right)) !important;
    width: auto !important;
    height: min(calc(var(--ccc-vvh, 100vh) * 0.5), 396px) !important;
    max-height: calc(var(--ccc-vvh, 100vh) - 28px);
    border-radius: 14px;
  }
  #ccc-panel .ccc-head { padding: 5px 8px; cursor: default; }
  #ccc-panel .ccc-logo { width: 17px; height: 17px; border-radius: 4px; }
  #ccc-panel .ccc-title { font-size: 8.5px; letter-spacing: .03em; }
  #ccc-panel .ccc-head button { width: 21px; height: 21px; font-size: 13px; }
  #ccc-panel .ccc-top-info { padding: 6px 8px 5px; }
  #ccc-panel #ccc-eval { font-size: 18px; }
  #ccc-panel #ccc-best { font-size: 10px; }
  #ccc-panel .ccc-status { font-size: 8.5px; margin-top: 2px; }
  #ccc-panel .ccc-tab { font-size: 7px; padding: 6px 0; letter-spacing: 0; }
  #ccc-panel .ccc-body { padding: 6px 8px; }
  #ccc-panel .ccc-pane { gap: 4px; }
  #ccc-panel .ccc-row { font-size: 10.5px; gap: 7px; }
  #ccc-panel .ccc-row > span:first-child { flex-basis: 78px; }
  #ccc-panel .ccc-row input[type=range] { height: 26px; }
  #ccc-panel .ccc-rating { padding: 4px 7px; font-size: 10px; }
  #ccc-panel .ccc-opp-acc { font-size: 9px; padding: 1px 6px; }
  #ccc-panel .ccc-opening { font-size: 9px; padding: 3px 7px; margin-top: 3px; }
  #ccc-panel .ccc-row > span:first-child { flex-basis: 84px; }
  #ccc-panel .ccc-search { width: 58px; font-size: 16px; }
  #ccc-panel .ccc-search:focus { width: 88px; }
  #ccc-panel input.ccc-text, #ccc-panel input[type=color], #ccc-panel select, #ccc-panel textarea { font-size: 16px; }
  #ccc-panel input[type=color] { width: 56px; height: 34px; }
  #ccc-panel .ccc-tab, #ccc-panel .ccc-vbtn, #ccc-panel .ccc-keybtn, #ccc-panel .ccc-row select,
  #ccc-panel .ccc-cfg-filebtn, #ccc-panel .ccc-chip-x, #ccc-panel .ccc-head button,
  #ccc-panel .ccc-book-opt, #ccc-panel .ccc-search { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  #ccc-acc {
    top: auto !important;
    bottom: calc(max(10px, env(safe-area-inset-bottom)) + 54px) !important;
    left: max(8px, env(safe-area-inset-left)) !important;
    right: auto !important;
    width: min(60vw, 182px) !important;
    max-height: 34vh;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    font-size: 9.5px;
    border-radius: 8px;
  }
  #ccc-acc .acc-head { cursor: default; padding: 4px 7px; }
  #ccc-acc .acc-title { font-size: 7.5px; letter-spacing: .03em; }
  #ccc-acc .acc-head button { font-size: 11px; padding: 0 2px; }
  #ccc-acc .acc-body { padding: 5px; }
  #ccc-acc .acc-big { gap: 4px; margin-bottom: 4px; }
  #ccc-acc .acc-side { padding: 4px 3px; border-radius: 6px; }
  #ccc-acc .acc-side .lbl { font-size: 6.5px; margin-bottom: 1px; letter-spacing: 0; }
  #ccc-acc .acc-side .num { font-size: 13px; }
  #ccc-acc .acc-side .sub { font-size: 7px; margin-top: 0; }
  #ccc-acc .acc-phases { padding: 4px 5px; margin-bottom: 3px; border-radius: 6px; }
  #ccc-acc .acc-phases .p-lbl { font-size: 6px; letter-spacing: 0; }
  #ccc-acc .acc-phases .p-val { font-size: 8px; }
  #ccc-acc .acc-foot { font-size: 7px; gap: 3px; }
  #ccc-acc .acc-foot button { padding: 2px 6px; font-size: 7px; border-radius: 4px; }
  #ccc-acc .acc-foot #ccc-acc-note { font-size: 6.5px; }
  #ccc-prof {
    width: 94vw;
    max-height: calc(var(--ccc-vvh, 100vh) - 48px);
    border-radius: 14px;
  }
  #ccc-prof .prof-head { padding: 14px; }
  #ccc-prof .prof-body { padding: 14px; gap: 12px; }
  #ccc-prof .prof-row { flex-direction: column; }
  #ccc-prof input[type=text] { font-size: 16px; }
  #ccc-prof button.check-btn { width: 100%; }
}
@media (pointer: coarse) {
  #ccc-panel .ccc-row { padding: 4px 0; }
  #ccc-panel .ccc-tab { padding-top: 6px; padding-bottom: 6px; }
  #ccc-panel .ccc-row input[type=checkbox] { width: 38px; height: 22px; }
  #ccc-panel .ccc-row input[type=checkbox]::after { width: 18px; height: 18px; }
  #ccc-panel .ccc-row input[type=checkbox]:checked::after { transform: translateX(16px); }
  #ccc-panel .ccc-row input[type=range] { height: 30px; }
  #ccc-panel .ccc-head { cursor: default; }
}
/* iOS: stop :hover styles sticking after a tap */
@media (hover: none) {
  #ccc-panel .ccc-tab:hover { color: #888; }
  #ccc-panel .ccc-tab.active:hover { color: var(--accent); }
  #ccc-panel .ccc-head button:hover { background: transparent; color: #888; }
  #ccc-panel .ccc-vbtn:hover { background: #1a1a1a; border-color: #333; }
  #ccc-panel .ccc-keybtn:hover { background: #1a1a1a; }
  #ccc-panel .ccc-cfg-filebtn:hover { background: #1a1a1a; border-color: #333; }
  #ccc-panel .ccc-book-opt:hover { background: none; color: #cfd6dc; }
  #ccc-panel .ccc-chip-x:hover { color: #34d399; }
  #ccc-acc .acc-foot button:hover { background: #222; }
  #ccc-prof button.check-btn:hover { filter: none; }
}
/* Safari / WebKit (iPhone, iPad, Mac Safari) */
@supports (-webkit-touch-callout: none) {
  #ccc-panel, #ccc-acc, #ccc-prof { -webkit-user-select: none; }
  #ccc-panel input, #ccc-panel textarea, #ccc-panel select,
  #ccc-panel .ccc-book-search, #ccc-prof input, #ccc-acc input { -webkit-user-select: text; user-select: text; }
  #ccc-panel .ccc-book-list { -webkit-overflow-scrolling: touch; }
}

/* tap-to-reopen button (shown on touch screens when the panel is hidden) */
#ccc-launch {
  position: fixed;
  right: max(14px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  width: 44px; height: 44px; padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(240,180,41,.55);
  background: radial-gradient(circle at 32% 26%, #2a2a2a, #0f0f0f 72%);
  color: #34d399;
  font: 800 22px/42px "Segoe UI Symbol", system-ui, sans-serif;
  text-align: center;
  z-index: 2147483002;
  box-shadow: 0 8px 26px rgba(0,0,0,.65), 0 0 0 1px rgba(240,180,41,.2) inset;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  cursor: pointer;
}
#ccc-launch[hidden] { display: none; }

/* one-tap best move, for phones without a keyboard */
#ccc-movebtn {
  position: fixed;
  right: max(14px, env(safe-area-inset-right));
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 50px);
  width: 44px; height: 44px; padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(240,180,41,.55);
  background: radial-gradient(circle at 32% 26%, #062e2b, #0f0f0f 72%);
  color: #34d399;
  font: 800 20px/42px "Segoe UI Symbol", system-ui, sans-serif;
  text-align: center;
  z-index: 2147483003;
  box-shadow: 0 8px 24px rgba(0,0,0,.6), 0 0 0 1px rgba(240,180,41,.18) inset;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  cursor: pointer;
  transition: transform .12s ease, background .12s ease;
}
#ccc-movebtn[hidden] { display: none; }
#ccc-movebtn:active { transform: scale(.92); }
#ccc-movebtn.wait { animation: ccc-pulse .7s infinite; }

/* monochrome accuracy card: solid black, white type, nothing else */
#ccc-acc { background: #000 !important; color: #fff; box-shadow: none !important; }
#ccc-acc .acc-head { border-bottom: 1px solid #fff; }
#ccc-acc .acc-title, #ccc-acc .acc-head button { color: #fff; }
#ccc-acc .acc-side, #ccc-acc .acc-phases { background: #000; border: 1px solid #555; }
#ccc-acc .acc-phases .p-side + .p-side { border-left: 1px solid #555; }
#ccc-acc .acc-side .num, #ccc-acc .acc-phases .p-val { color: #fff; }
#ccc-acc .acc-side .lbl, #ccc-acc .acc-side .sub,
#ccc-acc .acc-phases .p-lbl, #ccc-acc .acc-foot,
#ccc-acc .acc-foot #ccc-acc-note { color: #bdbdbd; }
#ccc-acc .acc-foot button { background: #000; border: 1px solid #fff; color: #fff; }
@media (max-width: 600px) {
  #ccc-acc { width: min(70vw, 208px) !important; max-height: 40vh; font-size: 9px; border-radius: 8px; }
  #ccc-acc .acc-head { padding: 4px 7px; }
  #ccc-acc .acc-title { font-size: 8.5px; }
  #ccc-acc .acc-head button { font-size: 12px; }
  #ccc-acc .acc-body { padding: 5px; }
  #ccc-acc .acc-big { gap: 5px; margin-bottom: 5px; }
  #ccc-acc .acc-side { padding: 5px 4px; }
  #ccc-acc .acc-side .lbl { font-size: 7.5px; }
  #ccc-acc .acc-side .num { font-size: 14px; }
  #ccc-acc .acc-side .sub { font-size: 8px; }
  #ccc-acc .acc-phases { padding: 5px 3px; gap: 2px; margin-bottom: 5px; }
  #ccc-acc .acc-phases .p-lbl { font-size: 6.5px; letter-spacing: 0; }
  #ccc-acc .acc-phases .p-val { font-size: 9.5px; }
  #ccc-acc .acc-foot { flex-direction: column; align-items: flex-start; gap: 1px; font-size: 8px; }
  #ccc-acc .acc-foot #ccc-acc-note { font-size: 7.5px; }
  #ccc-acc .acc-bmc { padding: 4px 5px; margin-bottom: 4px; }
  #ccc-acc .acc-bmc .b-lbl { font-size: 6px; }
  #ccc-acc .acc-bmc .b-val { font-size: 10px; }
  #ccc-acc .acc-bmc .b-sub { font-size: 6px; }
}
#ccc-launch:active { transform: scale(.94); }

#ccc-panel .ccc-row { display: flex; align-items: center; gap: 10px; font-size: 12px; padding: 3px 0; }
#ccc-panel .ccc-row > span:first-child { flex: 0 0 92px; color: #888; font-weight: 600; }
#ccc-panel .ccc-row input[type=range] { flex: 1; min-width: 0; accent-color: var(--accent); }
#ccc-panel .ccc-row b { min-width: 40px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; color: #e6edf3; }
#ccc-panel .ccc-row input[type=checkbox] {
  -webkit-appearance: none; appearance: none; width: 32px; height: 18px; border-radius: 10px;
  background: #333; position: relative; cursor: pointer; transition: background .15s;
  flex: none; margin-left: auto;
}
#ccc-panel .ccc-row input[type=checkbox]::after {
  content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
  border-radius: 50%; background: #888; transition: transform .18s, background .18s;
}
#ccc-panel .ccc-row input[type=checkbox]:checked { background: var(--accent); }
#ccc-panel .ccc-row input[type=checkbox]:checked::after { transform: translateX(14px); background: #000; }
#ccc-panel .ccc-row select { flex: 1; min-width: 0; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 6px; padding: 6px 8px; font: inherit; }
#ccc-panel .ccc-text { flex: 1; min-width: 0; box-sizing: border-box; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 6px; padding: 6px 8px; font: 11px/1.2 inherit; }
#ccc-panel .ccc-text:focus { outline: none; border-color: var(--accent); }
#ccc-panel .ccc-row input[type=color] { flex: none; width: 44px; height: 26px; padding: 0; border: 1px solid #333; border-radius: 6px; background: #1a1a1a; cursor: pointer; }
#ccc-panel .ccc-row select:focus { outline: none; border-color: var(--accent); }

#ccc-panel .ccc-keybtn { flex: 1; background: #1a1a1a; color: var(--accent); border: 1px solid #333; border-radius: 6px; padding: 6px 10px; font: 700 12px/1 inherit; cursor: pointer; text-transform: uppercase; }
#ccc-panel .ccc-keybtn:hover { background: #222; }
#ccc-panel .ccc-keybtn.listening { color: #6ee7b7; border-color: #6ee7b7; animation: ccc-pulse 1s infinite; }

#ccc-panel .ccc-vbtn { background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 6px; padding: 9px 12px; font: 700 11px/1 inherit; cursor: pointer; text-transform: uppercase; margin-bottom: 4px; transition: background .15s; }
#ccc-panel .ccc-vbtn:hover { background: #222; border-color: #444; }
#ccc-panel .ccc-vbtn.danger { color: #ff7b72; border-color: #422; }
#ccc-panel .ccc-vbtn.danger:hover { background: #311; }

#ccc-panel .ccc-lines { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
#ccc-panel .ccc-line { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 6px; background: #1a1a1a; border: 1px solid #222; font-size: 12px; }
#ccc-panel .ccc-line .n { width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; background: rgba(240,180,41,.15); color: var(--accent); font-weight: 800; font-size: 10px; flex: none; }
#ccc-panel .ccc-line .mv { flex: 1; font-weight: 600; color: #e6edf3; }
#ccc-panel .ccc-line .sc { color: var(--accent); font-weight: 700; }
#ccc-panel .ccc-line .pred-badge { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; color: #000; font-size: 10px; font-weight: 800; margin-left: 6px; }


#ccc-panel .ccc-cfg-row { display: flex; gap: 6px; margin-bottom: 6px; }
#ccc-panel .ccc-cfg-note { font-size: 11px; line-height: 1.5; color: #8b949e; background: #141414; border: 1px solid #222; border-radius: 8px; padding: 9px 10px; margin-bottom: 8px; }
#ccc-panel .ccc-cfg-filebtn { display: block; text-align: center; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 6px; padding: 9px 12px; font: 700 11px/1 inherit; cursor: pointer; text-transform: uppercase; margin-bottom: 4px; transition: background .15s; }
#ccc-panel .ccc-cfg-filebtn:hover { background: #222; border-color: rgba(240,180,41,.55); }
#ccc-panel .ccc-cfg-lbl { font: 800 9px/1 inherit; letter-spacing: .08em; text-transform: uppercase; color: #666; margin: 2px 0 6px; }
#ccc-panel .ccc-preset-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px; }
#ccc-panel .ccc-preset { text-align: left; background: #151515; border: 1px solid #2a2a2a; border-radius: 7px; padding: 8px 9px; color: #e6edf3; cursor: pointer; transition: background .15s, border-color .15s; }
#ccc-panel .ccc-preset b { display: block; font: 800 11px/1.2 inherit; color: var(--accent); }
#ccc-panel .ccc-preset span { display: block; font: 600 9.5px/1.3 inherit; color: #888; margin-top: 2px; }
#ccc-panel .ccc-preset:hover { background: #1d1d1d; border-color: rgba(240,180,41,.55); }
#ccc-panel .ccc-preset:active { transform: translateY(1px); }
#ccc-panel .ccc-ap-chip { font: 800 9px/1 inherit; letter-spacing: .06em; padding: 3px 7px; border-radius: 999px; background: #222; color: #8b949e; border: 1px solid #333; }
#ccc-panel .ccc-ap-chip.think, #ccc-panel .ccc-ap-chip.play { color: #0f0f0f; background: var(--accent); border-color: transparent; }
#ccc-panel .ccc-ap-chip.sent { color: #79c0ff; border-color: rgba(121,192,255,.5); background: rgba(121,192,255,.12); }
#ccc-panel .ccc-ap-chip.paused, #ccc-panel .ccc-ap-chip.over, #ccc-panel .ccc-ap-chip.error { color: #ff7b72; border-color: rgba(255,123,114,.45); background: rgba(255,123,114,.12); }
#ccc-panel .ccc-ap-now { font: 700 11.5px/1.4 inherit; color: #e6edf3; margin: 6px 0 2px; }
#ccc-panel .ccc-ap-sub { font: 600 10.5px/1.4 inherit; color: #8b949e; margin-bottom: 8px; min-height: 14px; }
#ccc-panel .ccc-ap-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
#ccc-panel .ccc-ap-stats div { background: #141414; border: 1px solid #222; border-radius: 8px; padding: 7px 6px; text-align: center; }
#ccc-panel .ccc-ap-stats b { display: block; font: 800 14px/1.1 inherit; color: var(--accent); }
#ccc-panel .ccc-ap-stats span { display: block; font: 600 9px/1.3 inherit; color: #888; margin-top: 2px; }

/* the two big always-there buttons: auto play and best move */
#ccc-panel .ccc-power { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--line); background: rgba(0,0,0,.3); }
#ccc-panel .ccc-power-btn { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 8px 10px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,.04); color: rgba(255,255,255,.55); cursor: pointer; text-align: left; transition: background .15s, border-color .15s, color .15s; }
#ccc-panel .ccc-power-btn b { font: 800 11px/1 inherit; letter-spacing: .04em; text-transform: uppercase; }
#ccc-panel .ccc-power-btn span { font: 700 12px/1.1 inherit; color: rgba(255,255,255,.78); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
#ccc-panel .ccc-power-btn:hover { background: rgba(255,255,255,.09); }
#ccc-panel .ccc-power-btn:active { transform: translateY(1px); }
#ccc-panel .ccc-power-btn.on { background: linear-gradient(180deg, #6ee7b7, #34d399); border-color: transparent; color: #06120d; box-shadow: 0 0 0 1px rgba(240,180,41,.5) inset; }
#ccc-panel .ccc-power-btn.on span { color: #06120d; }
#ccc-panel .ccc-power-btn.best { color: var(--accent); border-color: rgba(240,180,41,.38); }
#ccc-panel .ccc-power-btn.best span { color: #fff; }
#ccc-panel .ccc-power-btn.acc span { color: #79c0ff; }
#ccc-panel .ccc-power-btn.acc.on { color: #06120d; }
#ccc-panel .ccc-power-btn.acc.on span { color: #06120d; }
@media (max-width: 600px) {
  #ccc-panel .ccc-power { padding: 6px 8px; gap: 5px; }
  #ccc-panel .ccc-power-btn { padding: 7px 8px; border-radius: 10px; }
  #ccc-panel .ccc-power-btn b { font-size: 9.5px; }
  #ccc-panel .ccc-power-btn span { font-size: 10.5px; }
}

/* header settings search */
#ccc-panel .ccc-head { gap: 6px; }
#ccc-panel .ccc-search { flex: none; width: 74px; margin-left: auto; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 12px; padding: 5px 8px; font: 11px/1.2 inherit; transition: width .16s ease, border-color .16s; }
#ccc-panel .ccc-search::placeholder { color: #666; }
#ccc-panel .ccc-search:focus { outline: none; width: 104px; border-color: var(--accent); }
#ccc-panel.searching .ccc-pane { display: flex; }
#ccc-panel.searching .ccc-pane.ccc-no-hit { display: none; }
#ccc-panel .ccc-hide { display: none !important; }
#ccc-panel .ccc-row input[type=file] { flex: 1; font-size: 11px; color: #888; }

#ccc-acc { position: fixed; top: 84px; left: 16px; width: 176px; z-index: 2147483000; background: #000; color: #fff; border: 1px solid #fff; border-radius: 6px; box-shadow: none; font: 10px/1.25 inherit; user-select: none; overflow: hidden; }
#ccc-acc[hidden] { display: none; }
#ccc-acc .acc-head { display: flex; align-items: center; justify-content: space-between; padding: 7px 9px; cursor: grab; border-bottom: 1px solid #222; }
#ccc-acc .acc-head:active { cursor: grabbing; }
#ccc-acc .acc-title { font-weight: 800; letter-spacing: .05em; color: #34d399; text-transform: uppercase; font-size: 9px; }
#ccc-acc .acc-head button { background: none; border: 0; color: #888; font-size: 13px; cursor: pointer; padding: 0 3px; }
#ccc-acc .acc-head button:hover { color: #fff; }
#ccc-acc .acc-body { padding: 9px; }
#ccc-acc .acc-big { display: flex; gap: 7px; margin-bottom: 8px; }
#ccc-acc .acc-side { flex: 1 1 0; min-width: 0; text-align: center; padding: 7px 5px; border-radius: 8px; background: #1a1a1a; border: 1px solid #222; }
#ccc-acc .acc-side .lbl { font-size: 8px; text-transform: uppercase; color: #888; margin-bottom: 3px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ccc-acc .acc-side .num { font-size: 20px; font-weight: 800; color: #34d399; }
#ccc-acc .acc-side .sub { font-size: 9px; color: #888; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ccc-acc .acc-phases { display: flex; justify-content: space-between; gap: 4px; padding: 7px 8px; margin-bottom: 6px; background: #1a1a1a; border-radius: 7px; border: 1px solid #222; }
#ccc-acc .acc-phases .p-side { display: flex; flex-direction: column; align-items: center; gap: 2px; flex: 1 1 0; min-width: 0; }
#ccc-acc .acc-phases .p-side + .p-side { border-left: 1px solid #2f2f2f; }
#ccc-acc .acc-phases .p-lbl { white-space: nowrap; }
#ccc-acc .acc-foot { flex-wrap: wrap; column-gap: 7px; row-gap: 1px; }
#ccc-acc .acc-phases .p-lbl { font-size: 7.5px; text-transform: uppercase; color: #888; font-weight: 700; }
#ccc-acc .acc-phases .p-val { font-weight: 800; color: #34d399; font-size: 11px; }
#ccc-acc .acc-foot { display: flex; justify-content: space-between; align-items: center; font-size: 9.5px; color: #888; }
#ccc-acc .acc-foot button { background: #222; border: 1px solid #333; color: #e6edf3; border-radius: 5px; padding: 4px 9px; font: inherit; cursor: pointer; font-weight: 700; font-size: 9px; text-transform: uppercase; }
#ccc-acc .acc-foot button:hover { background: #333; }
#ccc-acc .acc-foot #ccc-acc-note { color: #555; font-size: 8.5px; }
#ccc-acc .acc-bmc { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 6px; row-gap: 1px; padding: 6px 8px; margin-bottom: 6px; background: #1a1a1a; border: 1px solid #222; border-radius: 7px; }
#ccc-acc .acc-bmc .b-lbl { font-size: 7.5px; text-transform: uppercase; color: #888; font-weight: 700; letter-spacing: .3px; }
#ccc-acc .acc-bmc .b-val { margin-left: auto; font-size: 13px; font-weight: 800; color: #34d399; }
#ccc-acc .acc-bmc .b-sub { flex: 1 1 100%; font-size: 8px; color: #555; }
#ccc-panel .ccc-ratings { font-size: 10px; font-weight: 800; letter-spacing: .04em; color: #9aa4ae; white-space: nowrap; }
#ccc-panel .ccc-book { display: flex; flex-direction: column; gap: 5px; margin: 2px 0 6px; }
#ccc-panel .ccc-book-top { display: flex; align-items: center; justify-content: space-between; }
#ccc-panel .ccc-book-lbl { font-size: 10px; font-weight: 700; color: #888; text-transform: uppercase; letter-spacing: .05em; }
#ccc-panel .ccc-book-cnt { font-size: 10px; font-weight: 800; color: var(--accent); background: rgba(240,180,41,.12); border-radius: 8px; padding: 1px 7px; }
#ccc-panel .ccc-book-pick { position: relative; }
#ccc-panel .ccc-book-search { width: 100%; box-sizing: border-box; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 7px; padding: 7px 9px; font: 11.5px/1.2 inherit; }
#ccc-panel .ccc-book-search:focus { outline: none; border-color: var(--accent); }
#ccc-panel .ccc-book-search::placeholder { color: #666; }
#ccc-panel .ccc-book-list { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 10; max-height: 168px; overflow-y: auto; background: #141414; border: 1px solid #3a3a3a; border-radius: 8px; box-shadow: 0 12px 30px rgba(0,0,0,.7); padding: 4px; }
#ccc-panel .ccc-book-list[hidden] { display: none; }
#ccc-panel .ccc-book-opt { display: block; width: 100%; text-align: left; background: none; border: 0; color: #cfd6dc; padding: 6px 8px; border-radius: 6px; font: 11.5px/1.25 inherit; cursor: pointer; }
#ccc-panel .ccc-book-opt:hover { background: rgba(240,180,41,.14); color: #fff; }
#ccc-panel .ccc-book-opt.on { color: var(--accent); }
#ccc-panel .ccc-book-opt.on::after { content: ' âœ“'; }
#ccc-panel .ccc-book-none { padding: 6px 8px; font-size: 11px; color: #666; }
#ccc-panel .ccc-book-chips { display: flex; flex-wrap: wrap; gap: 4px; }
#ccc-panel .ccc-chip { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; background: rgba(240,180,41,.12); border: 1px solid rgba(240,180,41,.3); color: #a7f3d0; border-radius: 10px; padding: 2px 4px 2px 8px; font-size: 10.5px; font-weight: 600; }
#ccc-panel .ccc-chip-x { background: none; border: 0; color: #34d399; cursor: pointer; font-size: 13px; line-height: 1; padding: 0 2px; }
#ccc-panel .ccc-chip-x:hover { color: #fff; }
#ccc-panel .ccc-book-empty { font-size: 10.5px; color: #5f5f5f; font-style: italic; }
#ccc-panel .ccc-book-adv { border-top: 1px solid #222; padding-top: 6px; margin-bottom: 4px; }
#ccc-panel .ccc-book-adv summary { cursor: pointer; font-size: 10.5px; color: #888; font-weight: 700; padding: 2px 0 4px; }
#ccc-panel .ccc-book-adv summary:hover { color: var(--accent); }
#ccc-panel .ccc-book-adv .ccc-book-lbl { margin-top: 4px; }
#ccc-panel .ccc-book-ta { width: 100%; min-height: 58px; box-sizing: border-box; resize: vertical; background: #1a1a1a; color: #e6edf3; border: 1px solid #333; border-radius: 8px; padding: 8px; font: 11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; }
#ccc-panel .ccc-book-ta:focus { outline: none; border-color: var(--accent); }
#ccc-panel .ccc-book-hint { font-size: 10px; color: #666; line-height: 1.4; }

#ccc-prof { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%); width: min(720px, 96vw); max-height: 90vh; z-index: 2147483005; background: #0f0f0f; color: #e6edf3; border: 1px solid #444; border-radius: 14px; box-shadow: 0 30px 100px -20px rgba(0,0,0,.9); font: 14px/1.5 inherit; user-select: none; overflow: hidden; display: none; flex-direction: column; }
#ccc-prof.active { display: flex; animation: ccc-slide-in 0.3s ease both; }
#ccc-prof .prof-head { display: flex; align-items: center; justify-content: space-between; padding: 16px 20px; border-bottom: 1px solid #222; }
#ccc-prof .prof-title { font-weight: 800; letter-spacing: .06em; color: #34d399; font-size: 14px; text-transform: uppercase; }
#ccc-prof .prof-head button { background: none; border: 0; color: #888; font-size: 22px; cursor: pointer; padding: 0 6px; }
#ccc-prof .prof-head button:hover { color: #fff; }
#ccc-prof .prof-body { padding: 20px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; }
#ccc-prof .prof-row { display: flex; gap: 10px; }
#ccc-prof input[type=text] { flex: 1; background: #1a1a1a; color: #e6edf3; border: 2px solid #333; border-radius: 8px; padding: 12px 14px; font: 600 15px/1.2 inherit; box-sizing: border-box; }
#ccc-prof input[type=text]:focus { outline: none; border-color: #34d399; }
#ccc-prof button.check-btn { background: #34d399; color: #000; border: 0; border-radius: 8px; padding: 12px 24px; font: 800 14px/1 inherit; cursor: pointer; text-transform: uppercase; }
#ccc-prof button.check-btn:hover { filter: brightness(1.1); }
#ccc-prof button.check-btn:disabled { opacity: .5; cursor: wait; }
#ccc-prof .prof-result { background: #1a1a1a; border: 1px solid #222; border-radius: 10px; padding: 20px; font-size: 14px; display: none; }
#ccc-prof .prof-result.active { display: block; }
#ccc-prof .verdict { font-size: 24px; font-weight: 900; text-align: center; margin-bottom: 20px; padding: 18px; border-radius: 10px; text-transform: uppercase; border: 2px solid; }
#ccc-prof .v-legit { background: rgba(126,231,135,.1); color: #7ee787; border-color: #7ee787; }
#ccc-prof .v-suspicious { background: rgba(242,204,96,.1); color: #6ee7b7; border-color: #6ee7b7; }
#ccc-prof .v-cheat { background: rgba(255,123,114,.1); color: #ff7b72; border-color: #ff7b72; }
#ccc-prof .stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 18px; }
#ccc-prof .stat-card { background: #222; border: 1px solid #333; border-radius: 8px; padding: 14px; text-align: center; }
#ccc-prof .stat-card .lbl { font-size: 9.5px; text-transform: uppercase; color: #888; margin-bottom: 6px; font-weight: 700; }
#ccc-prof .stat-card .val { font-size: 22px; font-weight: 900; color: #34d399; font-variant-numeric: tabular-nums; }
#ccc-prof .stat-row { display: flex; justify-content: space-between; padding: 10px 0; border-top: 1px solid #222; }
#ccc-prof .stat-row .stat-lbl { color: #888; font-weight: 600; }
#ccc-prof .stat-row .stat-val { font-weight: 800; }
#ccc-prof .prof-msg { margin-top: 14px; padding: 12px; background: #222; border-radius: 8px; text-align: center; font-size: 13px; color: #888; }

/* ---- Chess Cheat Central gold theme ---- */
#ccc-panel {
  --accent: #34d399;
  --bg: #0a0a0b;
  border-color: rgba(240,180,41,.45);
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
  box-shadow: 0 22px 60px -12px rgba(0,0,0,.9), 0 0 0 1px rgba(240,180,41,.18) inset, 0 0 30px -10px rgba(240,180,41,.45);
  box-shadow: 0 22px 60px -12px rgba(0,0,0,.9), 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent) inset, 0 0 30px -10px color-mix(in srgb, var(--accent) 45%, transparent);
}
#ccc-panel .ccc-head {
  border-bottom: 1px solid rgba(240,180,41,.35);
  border-bottom-color: color-mix(in srgb, var(--accent) 35%, transparent);
  background:
    linear-gradient(90deg, rgba(240,180,41,.14), rgba(10,10,11,0) 60%),
    repeating-conic-gradient(#141414 0% 25%, #0a0a0b 0% 50%) 0 0 / 16px 16px;
}
#ccc-panel .ccc-tab.active { color: var(--accent); border-bottom-color: var(--accent); }
#ccc-panel .ccc-vbtn:hover { border-color: rgba(240,180,41,.55); border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
#ccc-panel .ccc-opp-acc, #ccc-panel .ccc-opening, #ccc-panel .ccc-book-cnt,
#ccc-panel .ccc-line .n, #ccc-panel .ccc-chip, #ccc-panel .ccc-keybtn,
#ccc-panel .ccc-book-adv summary { color: var(--accent); }
#ccc-acc, #ccc-prof { border-color: rgba(240,180,41,.4); }
#ccc-acc .acc-head, #ccc-prof .prof-head { border-bottom-color: rgba(240,180,41,.28); }
#ccc-acc .acc-title { color: #34d399; }

/* ===================== v16.22 GUI rework ===================== */
#ccc-panel {
  --accent: #34d399;
  --accent-soft: rgba(240,180,41,.15);
  --line: rgba(255,255,255,.08);
  --card: rgba(255,255,255,.035);
  width: 356px; height: 456px;
  border-radius: 18px;
  border: 1px solid rgba(255,255,255,.09);
  background: radial-gradient(140% 70% at 100% 0%, rgba(240,180,41,.12), transparent 62%), linear-gradient(180deg, #161616, #0c0c0c);
  box-shadow: 0 30px 80px -24px rgba(0,0,0,.92), 0 1px 0 rgba(255,255,255,.07) inset;
}
#ccc-panel .ccc-head { padding: 12px 12px 10px; gap: 8px; border-bottom: 1px solid var(--line); background: linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,0)); border-radius: 18px 18px 0 0; }
#ccc-panel .ccc-brand { gap: 9px; min-width: 0; }
#ccc-panel .ccc-brand-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
#ccc-panel .ccc-ver { font: 700 8px/1 inherit; letter-spacing: .16em; color: rgba(255,255,255,.3); }
#ccc-panel .ccc-logo { width: 24px; height: 24px; border-radius: 8px; box-shadow: 0 0 0 1px rgba(240,180,41,.3), 0 8px 18px -8px rgba(240,180,41,.9); }
#ccc-panel .ccc-title { font-size: 10.5px; letter-spacing: .11em; }
#ccc-panel .ccc-head-btns { display: flex; align-items: center; gap: 4px; }
#ccc-panel .ccc-search { width: 74px; box-sizing: border-box; background: rgba(0,0,0,.4); color: #e6edf3; border: 1px solid var(--line); border-radius: 999px; padding: 5px 10px; font: 11px/1.2 inherit; transition: width .15s, border-color .15s; }
#ccc-panel .ccc-search::placeholder { color: rgba(255,255,255,.3); }
#ccc-panel .ccc-search:focus { width: 108px; outline: none; border-color: rgba(240,180,41,.55); }
#ccc-panel .ccc-head button { width: 24px; height: 24px; border-radius: 8px; color: rgba(255,255,255,.45); font-size: 16px; line-height: 1; }
#ccc-panel .ccc-head button:hover { background: rgba(255,255,255,.09); color: #fff; }
#ccc-panel .ccc-top-info { padding: 12px; border-bottom: 1px solid var(--line); }
#ccc-panel #ccc-eval { font-size: 30px; letter-spacing: -.02em; line-height: 1; }
#ccc-panel #ccc-best { font-size: 12.5px; color: rgba(255,255,255,.8); }
#ccc-panel .ccc-status { flex-wrap: wrap; gap: 6px; margin-top: 8px; font-size: 9.5px; letter-spacing: .05em; text-transform: uppercase; color: rgba(255,255,255,.34); }
#ccc-panel .ccc-opp-acc { margin-left: 0; border-radius: 999px; padding: 3px 9px; background: var(--accent-soft); font-size: 9px; }
#ccc-panel .ccc-opening { margin-top: 8px; border-radius: 9px; padding: 6px 9px; }
#ccc-panel .ccc-rating { margin-top: 8px; border-radius: 10px; }
#ccc-panel .ccc-tabs { padding: 8px 10px; gap: 4px; border-bottom: 1px solid var(--line); background: rgba(0,0,0,.28); }
#ccc-panel .ccc-tab { border: 0; border-radius: 999px; padding: 8px 0; font-size: 8.5px; letter-spacing: .07em; color: rgba(255,255,255,.42); transition: background .15s, color .15s; }
#ccc-panel .ccc-tab:hover { color: #fff; background: rgba(255,255,255,.05); }
#ccc-panel .ccc-tab.active { color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px rgba(240,180,41,.28) inset; }
#ccc-panel .ccc-body { padding: 10px; }
#ccc-panel .ccc-pane { gap: 8px; }
#ccc-panel .ccc-card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 10px 11px 6px; }
#ccc-panel .ccc-card-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; font: 800 8.5px/1 inherit; letter-spacing: .13em; text-transform: uppercase; color: rgba(255,255,255,.35); }
#ccc-panel .ccc-card-h b { font-size: 8.5px; letter-spacing: .1em; color: var(--accent); }
#ccc-panel .ccc-sep { display: none; }
#ccc-panel .ccc-row { padding: 5px 0; gap: 8px; font-size: 11.5px; }
#ccc-panel .ccc-row > span:first-child { flex: 0 0 98px; color: rgba(255,255,255,.58); font-weight: 600; }
#ccc-panel .ccc-row b { min-width: 32px; color: #fff; font-size: 11px; }
#ccc-panel .ccc-row select, #ccc-panel .ccc-text { background: rgba(0,0,0,.42); border-color: var(--line); border-radius: 9px; padding: 6px 9px; }
#ccc-panel .ccc-row select:hover { border-color: rgba(255,255,255,.18); }
#ccc-panel .ccc-row input[type=color] { border-radius: 8px; border-color: var(--line); background: rgba(0,0,0,.42); }
#ccc-panel .ccc-keybtn { background: rgba(240,180,41,.12); border-color: rgba(240,180,41,.32); border-radius: 9px; }
#ccc-panel .ccc-vbtn { width: 100%; box-sizing: border-box; border-radius: 10px; background: rgba(255,255,255,.05); border-color: var(--line); font-size: 11.5px; letter-spacing: .01em; text-transform: none; padding: 10px 12px; margin-bottom: 6px; }
#ccc-panel .ccc-vbtn:hover { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.16); }
#ccc-panel .ccc-vbtn.primary { background: linear-gradient(180deg, #6ee7b7, #34d399); border-color: transparent; color: #06120d; font-weight: 800; }
#ccc-panel .ccc-vbtn.primary:hover { filter: brightness(1.06); }
#ccc-panel .ccc-cfg-note { background: rgba(0,0,0,.28); border-color: var(--line); border-radius: 10px; font-size: 10.5px; line-height: 1.55; color: rgba(255,255,255,.46); }
#ccc-panel .ccc-line { background: rgba(0,0,0,.28); border-color: var(--line); border-radius: 10px; }
#ccc-panel .ccc-preset { border-radius: 11px; }
#ccc-panel .ccc-cfg-filebtn { border-radius: 10px; text-transform: none; letter-spacing: .01em; font-size: 11.5px; }
@media (max-width: 600px) {
  #ccc-panel { border-radius: 16px; height: min(calc(var(--ccc-vvh, 100vh) * .58), 440px) !important; }
  #ccc-panel .ccc-head { padding: 6px 9px; gap: 6px; }
  #ccc-panel .ccc-brand { gap: 7px; }
  #ccc-panel .ccc-logo { width: 18px; height: 18px; border-radius: 6px; }
  #ccc-panel .ccc-title { font-size: 8px; letter-spacing: .05em; }
  #ccc-panel .ccc-ver { display: none; }
  #ccc-panel .ccc-search { width: 54px; font-size: 16px; padding: 3px 8px; }
  #ccc-panel .ccc-search:focus { width: 84px; }
  #ccc-panel .ccc-head button { width: 22px; height: 22px; font-size: 13px; }
  #ccc-panel .ccc-top-info { padding: 7px 9px 6px; }
  #ccc-panel #ccc-eval { font-size: 21px; }
  #ccc-panel #ccc-best { font-size: 10px; }
  #ccc-panel .ccc-status { font-size: 8px; gap: 4px; margin-top: 5px; }
  #ccc-panel .ccc-tabs { padding: 5px 6px; gap: 3px; }
  #ccc-panel .ccc-tab { font-size: 7px; padding: 6px 0; }
  #ccc-panel .ccc-body { padding: 6px; }
  #ccc-panel .ccc-pane { gap: 6px; }
  #ccc-panel .ccc-card { padding: 7px 8px 3px; border-radius: 12px; }
  #ccc-panel .ccc-card-h { margin-bottom: 4px; font-size: 7.5px; }
  #ccc-panel .ccc-row { font-size: 10.5px; padding: 4px 0; gap: 7px; }
  #ccc-panel .ccc-row > span:first-child { flex-basis: 82px; }
  #ccc-panel .ccc-vbtn { padding: 9px; font-size: 10.5px; }
}

/* Ahmad Chess: blue accents, purple move arrows, and a left-side tab rail. */
#ccc-panel {
  --accent: #4aa3ff !important;
  --bg: #0b1220;
  width: 430px !important;
  height: 470px !important;
  display: grid !important;
  grid-template-columns: 78px minmax(0, 1fr);
  grid-template-rows: auto auto auto minmax(0, 1fr);
  border-color: rgba(74,163,255,.55) !important;
  box-shadow: 0 20px 60px -10px rgba(0,0,0,.8), 0 0 0 1px rgba(74,163,255,.15) inset !important;
}
#ccc-panel .ccc-head,
#ccc-panel .ccc-top-info,
#ccc-panel .ccc-power {
  grid-column: 1 / -1;
}
#ccc-panel .ccc-title {
  background: linear-gradient(180deg, #d7ecff 0%, #4aa3ff 55%, #2476c9 100%) !important;
  -webkit-text-fill-color: transparent;
}
#ccc-panel .ccc-logo {
  box-shadow: 0 0 12px rgba(74,163,255,.45) !important;
}
#ccc-panel .ccc-tabs {
  grid-column: 1;
  grid-row: 4;
  display: flex !important;
  flex-direction: column !important;
  align-items: stretch;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 5px;
  gap: 5px;
  border-bottom: 0;
  border-right: 1px solid #24354a;
  background: rgba(74,163,255,.045);
}
#ccc-panel .ccc-tab {
  flex: 0 0 auto;
  width: 100%;
  padding: 12px 4px;
  border: 0;
  border-left: 3px solid transparent;
  border-radius: 6px;
  text-align: center;
  color: #9aaabd;
  font-size: 9px;
  line-height: 1.2;
}
#ccc-panel .ccc-tab:hover {
  color: #e6edf3;
  background: rgba(74,163,255,.1);
}
#ccc-panel .ccc-tab.active {
  color: #72b7ff;
  background: rgba(74,163,255,.13);
  border-left-color: #4aa3ff;
  border-bottom-color: transparent;
}
#ccc-panel .ccc-body {
  grid-column: 2;
  grid-row: 4;
  min-width: 0;
  padding: 10px;
}
#ccc-panel .ccc-opp-acc,
#ccc-panel .ccc-opening {
  background: rgba(74,163,255,.12);
  border-color: rgba(74,163,255,.28);
}
#ccc-panel .ccc-dot.ok { background: #4aa3ff; }
#ccc-panel .ccc-row input[type="checkbox"] { accent-color: #4aa3ff; }
#ccc-panel .ccc-row select,
#ccc-panel .ccc-row input[type="number"],
#ccc-panel .ccc-row input[type="text"],
#ccc-panel .ccc-row textarea {
  accent-color: #4aa3ff;
}
#ccc-panel .ccc-body::-webkit-scrollbar-thumb { background: #34506d; }
#ccc-panel.min {
  display: flex !important;
  width: 344px !important;
  height: auto !important;
}
@media (max-width: 600px) {
  #ccc-panel {
    grid-template-columns: 64px minmax(0, 1fr);
    grid-template-rows: auto auto auto minmax(0, 1fr);
    width: auto !important;
    height: min(calc(var(--ccc-vvh, 100vh) * 0.62), 470px) !important;
  }
  #ccc-panel .ccc-tab { font-size: 8px; padding: 10px 2px; }
  #ccc-panel .ccc-body { padding: 6px; }
}
`;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyTheme() {
    const c = themeColors();
    const root = panel || document.getElementById('ccc-panel');
    if (!root) return;
    root.style.setProperty('--accent', c.accent);
    root.style.setProperty('--bg', c.bg);
  }

  function buildAccPanel() {
    if (accPanel) return;
    accPanel = document.createElement('div');
    accPanel.id = 'ccc-acc';
    accPanel.innerHTML = `
      <div class="acc-head" id="ccc-acc-drag">
        <span class="acc-title">Accuracy</span>
        <button type="button" id="ccc-acc-close" title="hide">Ã—</button>
      </div>
      <div class="acc-body">
        <div class="acc-big">
          <div class="acc-side"><div class="lbl">You</div><div class="num" id="ccc-acc-me">0.0%</div><div class="sub" id="ccc-acc-me-n">0 moves</div></div>
          <div class="acc-side"><div class="lbl">Opponent</div><div class="num" id="ccc-acc-opp">0.0%</div><div class="sub" id="ccc-acc-opp-n">0 moves</div></div>
        </div>
        <div class="acc-phases">
          <div class="p-side"><span class="p-lbl">Opening</span><span class="p-val" id="ccc-ph-op"></span></div>
          <div class="p-side"><span class="p-lbl">Midgame</span><span class="p-val" id="ccc-ph-mid"></span></div>
          <div class="p-side"><span class="p-lbl">Endgame</span><span class="p-val" id="ccc-ph-end"></span></div>
        </div>
        <div class="acc-bmc">
          <span class="b-lbl">Best move check</span>
          <span class="b-val" id="ccc-bmc">-</span>
          <span class="b-sub" id="ccc-bmc-n">best + great + brilliant / all moves</span>
        </div>
        <div class="acc-foot"><span id="ccc-acc-all">No rated moves yet</span><span id="ccc-acc-note">auto-resets on a new game</span></div>
      </div>`;
    document.documentElement.appendChild(accPanel);
    $('#ccc-acc-close', accPanel).addEventListener('click', () => {
      S.showAccuracy = false; save();
      const el = panel && $('#ccc-showAccuracy', panel);
      if (el) el.checked = false;
      accPanel.hidden = true;
    });
    const head = $('#ccc-acc-drag', accPanel);
    let drag = null;
    head.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { x: e.clientX - accPanel.offsetLeft, y: e.clientY - accPanel.offsetTop };
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener('pointermove', e => {
      if (!drag) return;
      S.accX = Math.max(0, e.clientX - drag.x); S.accY = Math.max(0, e.clientY - drag.y);
      accPanel.style.left = S.accX + 'px'; accPanel.style.top = S.accY + 'px'; accPanel.style.right = 'auto';
    });
    head.addEventListener('pointerup', () => { drag = null; save(); });
    if (S.accX != null) { accPanel.style.left = S.accX + 'px'; accPanel.style.right = 'auto'; }
    if (S.accY != null) accPanel.style.top = S.accY + 'px';
  }

  function renderAcc(statsIn) {
    if (!S.showAccuracy) { if (accPanel) accPanel.hidden = true; return; }
    if (!accPanel) buildAccPanel();
    accPanel.hidden = false;
    // the same stats object is reused by render(), so it is computed once per frame
    const stats = statsIn || accuracyStats();
    const fmt = v => v == null ? '-' : v.toFixed(1) + '%';
    const rr = readRatingsCached();
    const withRating = (txt, elo) => elo ? txt + ' Â· ' + elo : txt;
    const me = playingAs();
    // 16.27.0: no rated moves yet is a dash, not 0.0% - a fresh game looked
    // like a broken/stale panel when both sides read 0.0%.
    const sideTxt = s => s.n ? fmt(s.acc) : '-';
    setText($('#ccc-acc-me', accPanel), sideTxt(stats.me));
    setText($('#ccc-acc-me-n', accPanel), withRating(stats.me.n + ' move' + (stats.me.n === 1 ? '' : 's'), rr && rr.me));
    setText($('#ccc-acc-opp', accPanel), sideTxt(stats.opp));
    setText($('#ccc-acc-opp-n', accPanel), withRating(stats.opp.n + ' move' + (stats.opp.n === 1 ? '' : 's'), rr && rr.opp));
    setText($('#ccc-ph-op', accPanel), st.openingMoves > 0 ? st.openingRating : '');
    setText($('#ccc-ph-mid', accPanel), estimateElo(st.moves.filter(m => m.side === me && m.ply > 12 && m.ply <= 40)) || '');
    setText($('#ccc-ph-end', accPanel), estimateElo(st.moves.filter(m => m.side === me && m.ply > 40)) || '');
    const bmc = stats.bmc || {};
    setText($('#ccc-bmc', accPanel), bmc.pct == null ? '-' : bmc.pct.toFixed(1) + '%');
    setText($('#ccc-bmc-n', accPanel), (bmc.n || 0) + ' best/great/brilliant Â· ' + (bmc.total || 0) + ' moves');
    // a game accuracy from one or two moves is noise, so wait for a real sample
    setText($('#ccc-acc-all', accPanel), !stats.all.n ? 'No rated moves yet'
      : (stats.all.n < 3 ? 'Warming up Â· ' + stats.all.n + ' rated'
        : 'Game ' + fmt(stats.all.acc) + ' Â· ' + stats.all.n + ' rated'));
  }

  function buildProfilePanel() {
    if (profilePanel) return;
    profilePanel = document.createElement('div');
    profilePanel.id = 'ccc-prof';
    profilePanel.innerHTML = `
      <div class="prof-head">
        <span class="prof-title">Profile Checker</span>
        <button type="button" id="ccc-prof-close">Ã—</button>
      </div>
      <div class="prof-body">
        <div class="prof-row">
          <input type="text" id="ccc-prof-input" placeholder="chess.com username" spellcheck="false">
        </div>
        <button type="button" class="check-btn" id="ccc-prof-btn">Analyze</button>
        <div class="prof-result" id="ccc-prof-result">
          <div id="ccc-prof-verdict" class="verdict v-legit">LEGIT</div>
          <div class="stat-grid">
            <div class="stat-card"><div class="lbl">Win Rate</div><div class="val" id="ccc-pv-wr">-</div></div>
            <div class="stat-card"><div class="lbl">Avg Accuracy</div><div class="val" id="ccc-pv-avgacc">-</div></div>
            <div class="stat-card"><div class="lbl">Account Age</div><div class="val" id="ccc-pv-age">-</div></div>
          </div>
          <div class="stat-row"><span class="stat-lbl">Rating</span><span class="stat-val" id="ccc-pv-rating">-</span></div>
          <div class="stat-row"><span class="stat-lbl">Games</span><span class="stat-val" id="ccc-pv-games">-</span></div>
          <div class="stat-row"><span class="stat-lbl">Bullet</span><span class="stat-val" id="ccc-pv-bullet">-</span></div>
          <div class="stat-row"><span class="stat-lbl">Blitz</span><span class="stat-val" id="ccc-pv-blitz">-</span></div>
          <div class="stat-row"><span class="stat-lbl">Rapid</span><span class="stat-val" id="ccc-pv-rapid">-</span></div>
          <div class="stat-row"><span class="stat-lbl">Daily</span><span class="stat-val" id="ccc-pv-daily">-</span></div>
          <div class="prof-msg" id="ccc-pv-msg"></div>
        </div>
      </div>`;
    document.documentElement.appendChild(profilePanel);
    $('#ccc-prof-close', profilePanel).addEventListener('click', () => profilePanel.classList.remove('active'));
    $('#ccc-prof-btn', profilePanel).addEventListener('click', checkProfile);
    $('#ccc-prof-input', profilePanel).addEventListener('keydown', e => { if (e.key === 'Enter') checkProfile(); });
  }

  function openProfileChecker(autoRun) {
    if (!profilePanel) buildProfilePanel();
    profilePanel.classList.add('active');
    const detected = detectProfileFromUrl();
    if (detected) { $('#ccc-prof-input', profilePanel).value = detected; if (autoRun) checkProfile(); }
    else $('#ccc-prof-input', profilePanel).focus();
  }

  async function chessJson(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status === 404 ? 'Player not found' : 'chess.com API ' + r.status);
    return r.json();
  }

  // average of the accuracies chess.com published for this player's recent games
  async function averageAccuracy(username, limit = 60) {
    const uname = String(username).toLowerCase();
    let archives = [];
    try {
      const a = await chessJson(`https://api.chess.com/pub/player/${username}/games/archives`);
      archives = (a.archives || []).slice(-3).reverse();
    } catch { return null; }
    let sum = 0, n = 0;
    for (const url of archives) {
      let data;
      try { data = await chessJson(url); } catch { continue; }
      for (const g of (data.games || []).slice().reverse()) {
        const acc = g && g.accuracies;
        if (!acc) continue;
        const isW = g.white && String(g.white.username || '').toLowerCase() === uname;
        const isB = g.black && String(g.black.username || '').toLowerCase() === uname;
        const v = isW ? acc.white : isB ? acc.black : null;
        if (typeof v === 'number' && v > 0 && v <= 100) { sum += v; n++; }
        if (n >= limit) break;
      }
      if (n >= limit) break;
    }
    return n ? { acc: sum / n, n } : null;
  }

  function accountAge(joinedSec) {
    if (!joinedSec) return null;
    const ms = Date.now() - joinedSec * 1000;
    if (ms <= 0) return null;
    const days = Math.floor(ms / 86400000);
    const years = Math.floor(days / 365.25);
    const months = Math.floor((days - years * 365.25) / 30.44);
    if (years >= 1) return years + 'y ' + Math.max(0, months) + 'm';
    if (months >= 1) return months + 'm ' + Math.max(0, Math.round(days - months * 30.44)) + 'd';
    return days + 'd';
  }

  async function checkProfile() {
    const username = $('#ccc-prof-input', profilePanel).value.trim().replace(/^@/, '');
    if (!username) return;
    const btn = $('#ccc-prof-btn', profilePanel);
    const res = $('#ccc-prof-result', profilePanel);
    btn.textContent = 'Loadingâ€¦'; btn.disabled = true;
    res.classList.remove('active');
    const put = (id, v) => { const el = $('#' + id, profilePanel); if (el) el.textContent = v; };
    put('ccc-pv-avgacc', 'n/a'); put('ccc-pv-age', 'n/a'); put('ccc-pv-rating', 'n/a');
    try {
      const [data, player] = await Promise.all([
        chessJson(`https://api.chess.com/pub/player/${username}/stats`),
        chessJson(`https://api.chess.com/pub/player/${username}`).catch(() => null),
      ]);
      let totalWins = 0, totalDraws = 0, totalGames = 0;
      for (const key in data) {
        const r = data[key] && data[key].record;
        if (!r) continue;
        totalWins += r.win || 0;
        totalDraws += r.draw || 0;
        totalGames += (r.win || 0) + (r.loss || 0) + (r.draw || 0);
      }
      const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;
      const rating = data.chess_blitz?.last?.rating || data.chess_rapid?.last?.rating || data.chess_bullet?.last?.rating || data.chess_daily?.last?.rating || 1500;
      const expectedWR = 50 + (rating - 1500) * 0.02;
      const wrDeviation = winRate - expectedWR;
      let verdict = 'LEGIT', verdictClass = 'v-legit', msg = 'Stats look normal.';
      if (winRate > 60 && totalGames > 50) {
        if (wrDeviation > 10) { verdict = 'SUSPICIOUS'; verdictClass = 'v-suspicious'; msg = 'Win rate abnormally high for this rating.'; }
        if (winRate > 75 && rating < 2500) { verdict = 'OBVIOUS CHEAT'; verdictClass = 'v-cheat'; msg = 'Win rate highly inconsistent with rating.'; }
      } else if (totalGames < 10) msg = 'Too few games to analyze.';
      const modeRating = k => data[k]?.last?.rating ?? 'n/a';
      const modeRecord = k => data[k]?.record ? `${data[k].record.win || 0}W / ${data[k].record.loss || 0}L / ${data[k].record.draw || 0}D` : 'n/a';
      const joined = player && player.joined;
      $('#ccc-prof-verdict', profilePanel).textContent = verdict;
      $('#ccc-prof-verdict', profilePanel).className = 'verdict ' + verdictClass;
      put('ccc-pv-wr', winRate.toFixed(1) + '%');
      put('ccc-pv-rating', rating);
      put('ccc-pv-games', totalGames);
      put('ccc-pv-age', accountAge(joined) || 'n/a');
      const ageEl = $('#ccc-pv-age', profilePanel);
      if (ageEl) ageEl.title = joined ? 'joined ' + new Date(joined * 1000).toISOString().slice(0, 10) : '';
      put('ccc-pv-bullet', `${modeRating('chess_bullet')} Â· ${modeRecord('chess_bullet')}`);
      put('ccc-pv-blitz', `${modeRating('chess_blitz')} Â· ${modeRecord('chess_blitz')}`);
      put('ccc-pv-rapid', `${modeRating('chess_rapid')} Â· ${modeRecord('chess_rapid')}`);
      put('ccc-pv-daily', `${modeRating('chess_daily')} Â· ${modeRecord('chess_daily')}`);
      put('ccc-pv-msg', msg + ' Â· loading accuracyâ€¦');
      res.classList.add('active');

      const avg = await averageAccuracy(username);
      if (avg) {
        put('ccc-pv-avgacc', avg.acc.toFixed(1) + '%');
        put('ccc-pv-msg', msg + ` Â· avg from ${avg.n} analysed game${avg.n === 1 ? '' : 's'}`);
      } else {
        put('ccc-pv-avgacc', 'n/a');
        put('ccc-pv-msg', msg + ' Â· no analysed games found');
      }
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      btn.textContent = 'Analyze'; btn.disabled = false;
    }
  }

  function render() {
    const board = getBoard();
    if (!panel) return;
    // keep the board overlay live even while the panel is closed on mobile
    if (board) ensureOverlay();
    const entry = st.fen ? st.evals.get(st.fen) : null;
    const lines = entry ? entry.lines.filter(Boolean).slice(0, S.multipv) : [];

    updateTimePressure();

    const openEl = q('#ccc-opening', panel);
    const oname = openingName(st.path);
    if (S.showOpening && oname) { openEl.hidden = false; setText(openEl, oname); }
    else openEl.hidden = true;

    const depthEl = q('#ccc-depth', panel);
    setText(depthEl, (S.showDepth && entry) ? 'd' + entry.depth : '');

    const legitEl = q('#ccc-legit-note', panel);
    if (legitEl) {
      const d = entry ? (entry.depth || 0) : 0;
      setText(legitEl, d
        ? 'Legitimizer: d' + d + ' - ' + (legitErrorChance(d) * 100).toFixed(1) + '% off-moves, acc max 96'
        : 'Legitimizer on - accuracy can never pass 96');
    }

    const ratingsEl = q('#ccc-ratings', panel);
    if (ratingsEl) {
      const rr = readRatingsCached();
      const bits = [];
      if (rr && rr.me) bits.push('YOU ' + rr.me);
      if (rr && rr.opp) bits.push('OPP ' + rr.opp);
      setText(ratingsEl, bits.join(' Â· '));
      ratingsEl.hidden = !bits.length;
    }

    const acc = accuracyStats();
    const oppChip = q('#ccc-opp-acc', panel);
    const oppStats = acc.opp;
    if ((S.autoMatchOpp || S.matchAccuracy) && oppStats.n > 0) {
      oppChip.hidden = false;
      oppChip.textContent = 'OPP ' + oppStats.acc.toFixed(0) + '%';
    } else oppChip.hidden = true;

    const autoBadge = q('#ccc-auto-badge', panel);
    if (autoBadge) {
      autoBadge.hidden = !S.autoplay && !ap.want;
      if (!autoBadge.hidden) {
        let txt = 'AUTO';
        if (ap.state === 'sent') txt = 'AUTO âœ“';
        else if (ap.state === 'play') txt = 'AUTO ' + Math.max(0, Math.ceil((ap.sendAt - Date.now()) / 1000)) + 's';
        else if (ap.state === 'think') txt = 'AUTO â€¦';
        else if (ap.state === 'wait') txt = 'AUTO wait';
        else if (ap.state === 'paused') txt = 'AUTO pause';
        else if (ap.state === 'over') txt = 'AUTO over';
        else if (ap.state === 'error') txt = 'AUTO !';
        autoBadge.textContent = txt;
        autoBadge.title = ap.reason || '';
      }
    }

    const evalEl = q('#ccc-eval', panel), bestEl = q('#ccc-best', panel);
    setText(evalEl, (S.showEval && entry) ? fmtEval(entry) : '');
    if (S.showBest && entry && entry.best) {
      let bestTxt = entry.best;
      try { bestTxt = notation(st.fen, entry.best); } catch {}
      setText(bestEl, bestTxt);
    } else setText(bestEl, '');
    apPaintBest();

    const rateEl = q('#ccc-rating', panel);
    const rating = st.lastMove && st.lastMove.rating;
    if (S.showRating && rating && CLASSES[rating.key]) {
      const cls = CLASSES[rating.key];
      rateEl.hidden = false;
      rateEl.style.setProperty('--r-color', cls.color);
      setHtml(rateEl, `<span class="sym">${cls.sym}</span><span class="lab">${cls.label}</span>`);
    } else { rateEl.hidden = true; setHtml(rateEl, ''); }

    const linesEl = q('#ccc-lines', panel);
    if (S.showMoves && lines.length) {
      setHtml(linesEl, lines.map((l, i) => {
        let sc;
        if (l.mate != null) { const white = entry.stm === 'w'; const m = white ? l.mate : -l.mate; sc = (m > 0 ? '#' : '#-') + Math.abs(m); }
        else { const cp = entry.stm === 'w' ? l.cp : -l.cp; sc = (cp > 0 ? '+' : '') + (cp / 100).toFixed(2); }
        let mv = l.pv[0];
        let predBadge = '';
        if (S.showPredicted) {
          const pk = predictMoveRating(entry, mv);
          if (pk && CLASSES[pk]) predBadge = `<span class="pred-badge" style="background:${CLASSES[pk].color}" title="${CLASSES[pk].label}">${CLASSES[pk].sym}</span>`;
        }
        try { mv = notation(st.fen, l.pv[0]); } catch {}
        return `<div class="ccc-line"><span class="n">${i + 1}</span><span class="mv">${mv}</span><span class="sc">${sc}</span>${predBadge}</div>`;
      }).join(''));
    } else setHtml(linesEl, '');

    // 16.32.0: the accuracy GUI and the power bar paint on their own, before
    // anything that can bail out, and the board layer repaints itself.
    renderAcc(acc);
    powerAccPaint();
    paintOverlayNow();
  }

  // The board layer owns the arrows. It reads the position and the cached
  // engine entry and never the panel, so the arrows survive the panel being
  // closed, the overlay being rebuilt, a resize, or a search restarting.
  function paintOverlayNow() {
    ensureOverlay();
    if (!overlay) return;
    const entry = st.fen ? (st.evals.get(st.fen) || null) : null;
    const lines = entry ? entry.lines.filter(Boolean).slice(0, S.multipv) : [];
    paintBoardOverlay(entry, lines);
  }

  function paintBoardOverlay(entry, lines) {
    const board = overlayBoard;
    positionOverlay();
    const flipped = /flipped/i.test((board && board.className) || '');
    const mapSq = sq => {
      if (!flipped) return sq;
      const f = 7 - FILES.indexOf(sq[0]), r = 9 - +sq[1];
      return FILES[f] + r;
    };
    const rating = st.lastMove && st.lastMove.rating;
    let boxes = '', arrows = '', badge = '';
    if (S.showMoves && lines.length) {
      lines.forEach((l, i) => {
        const uci = l.pv[0];
        if (!uci || uci.length < 4) return;
        const from = mapSq(uci.slice(0, 2)), to = mapSq(uci.slice(2, 4));
        const col = ARROW_COLORS[i % ARROW_COLORS.length];
        const op = Math.max(0.35, 0.9 - i * 0.15);
        const w = i === 0 ? 16 : (i === 1 ? 11 : 8);
        const isBest = i === 0;
        // 16.27.0: arrows are the main readout and never depend on the draw
        // style. A saved "Boxes" style used to leave the board with no arrows,
        // which looked like the whole thing had stopped working.
        if (S.style === 'boxes' || S.style === 'both') { boxes += boxSvg(from, col, 0.22) + boxSvg(to, col, 0.32); }
        arrows += arrowPath(from, to, col, w, op, isBest);
        if (S.showArrowEval !== false) {
          const sc = lineScoreText(entry, l);
          if (sc) arrows += evalLabelSvg(from, to, sc, col, isBest);
        }
        if (S.showPredicted) {
          const pk = predictMoveRating(entry, uci);
          if (pk && CLASSES[pk]) arrows += badgeSvg(to, CLASSES[pk], isBest ? 1 : 0.78);
        }
      });
      // hold the frame we just drew: if this position's entry gets rebuilt
      // with no lines yet, the board keeps the arrows it already had
      st.arrowHold = { fen: st.fen, arrows, boxes };
    } else if (S.showMoves && st.arrowHold && st.arrowHold.fen === st.fen) {
      arrows = st.arrowHold.arrows;
      boxes = st.arrowHold.boxes;
    }
    if (S.showRating && rating && st.lastMove && CLASSES[rating.key]) {
      badge = badgeSvg(mapSq(st.lastMove.uci.slice(2, 4)), CLASSES[rating.key]);
    }
    if (S.showThreats && st.threats.length) {
      st.threats.forEach(t => { boxes += threatSvg(mapSq(idxSq(t.sq))); });
    }
    const boxG = q('#ccc-boxes', overlay), arrG = q('#ccc-arrows', overlay), badgeG = q('#ccc-badge', overlay);
    setHtml(boxG, boxes);
    setHtml(arrG, arrows);
    setHtml(badgeG, badge);

    // on-board status: a small pill that only shows when it has something to
    // say. The old full-width black bar covered the board and stayed up long
    // after the arrows came back, which read as the overlay being broken.
    const statG = q('#ccc-status', overlay);
    let dbgLine = '';
    if (statG) {
      let msg = '';
      if (!S.showMoves) msg = 'arrows: show moves is off';
      else if (!st.fen) msg = 'arrows: no position read';
      else if (!lines.length) {
        if (!S.engineOn) msg = 'arrows: engine off';
        else if (st.engineError) msg = 'arrows: engine blocked';
        else if (!st.engineOk) msg = 'arrows: engine loading';
        else msg = 'arrows: engine sent no moves';
      }
      if (msg) {
        const raw = String(engDbg.last || '').replace(/[^a-zA-Z0-9 ./+-]/g, '').slice(0, 30);
        dbgLine = `uci ${engDbg.uci} ready ${engDbg.ready} info ${engDbg.pv} best ${engDbg.best} err ${engDbg.err} ${engDbg.mode} ${engDbg.engine}` +
          (raw ? ' | ' + raw : '');
        statG.__cccDbg = dbgLine;
      }
      if (st.testArrows && Date.now() - st.testArrows < 6000) {
        setStatus(statG, arrowPath('e2', 'e4', '#34d399', 16, 0.95, true)
          + arrowPath('h2', 'h4', '#79c0ff', 11, 0.9, false)
          + `<text x="400" y="46" text-anchor="middle" font-size="24" font-weight="800" fill="#34d399" font-family="system-ui,sans-serif">TEST ARROWS</text>`);
        if (!st.testArrowTimer) {
          st.testArrowTimer = setTimeout(() => { st.testArrowTimer = null; st.testArrows = 0; markDirty(); }, 6000);
        }
      } else if (msg) {
        const w = Math.min(740, Math.max(320, msg.length * 10.6 + 40));
        setStatus(statG, `<g opacity="0.94">
          <rect x="20" y="18" width="${w}" height="34" rx="17" fill="#0b0b0b" stroke="#34d399" stroke-width="1.5"/>
          <text x="36" y="40" font-size="17" font-weight="700" fill="#34d399" font-family="system-ui,sans-serif">${msg}</text></g>`);
      } else setStatus(statG, '');
    }
  }

  function setup() {
    if (!panel) buildPanel();
    panel.style.removeProperty('display');
    panel.hidden = false;
    mounted = true;
    userHidden = false;
    syncLauncher();
    panel.classList.add('anim');
    setTimeout(() => panel.classList.remove('anim'), 500);
    // always build the accuracy GUI, even when it starts hidden: it is one tap
    // away from coming back and a saved setting can no longer lose it
    if (!accPanel) buildAccPanel();
    accPanel.hidden = !S.showAccuracy;
    accBtnKey = ''; powerAccPaint();
    applyUsernameBlur(); applyAdBlock(); applyPageBackground();
    bootEngine();
    syncMoveBtn();
    if (detectProfileFromUrl()) setTimeout(() => openProfileChecker(true), 400);
  }
  function teardown() {
    mounted = false; userHidden = false; Engine.stop();
    if (panel) panel.hidden = true;
    if (launchBtn) launchBtn.hidden = true;
    if (moveBtn) moveBtn.hidden = true;
    if (accPanel) accPanel.hidden = true;
    if (profilePanel) profilePanel.classList.remove('active');
    if (overlayRO && overlayRO.disconnect) { try { overlayRO.disconnect(); } catch {} }
    overlayRO = null; overlayBoard = null;
    if (overlay) { overlay.remove(); overlay = null; }
    st.fen = null; st.lastMove = null; st.evals.clear();
    st.hydrated = false;
  }
  function silentFen() {
    const board = getBoard();
    if (!board) return null;
    return resolveFen(board);
  }
  function tick() {
    const hasProfile = !!detectProfileFromUrl();
    if (!onBotPage() && !hasProfile) { if (mounted) teardown(); return; }
    if (onBotPage()) { if (engineAllowed() && getBoard()) bootEngine(); }
    if (!mounted) {
      if (userHidden) {
        // keep thinking - and keep the arrows - while the panel is closed
        const f = silentFen();
        if (f && f !== st.fen) onPosition(f);
        if (st.fen) paintOverlayNow();
        return;
      }
      setup();
    }
    const board = getBoard();
    if (!board) return;
    const fen = resolveFen(board);
    if (fen && fen !== st.fen) onPosition(fen);
    if (fen && !st.hydrated && !st.path.length) hydrateFromPage();
    // auto-think: always keep a live analysis for the position on screen
    if (S.engineOn && st.engineOk && st.fen && engineAllowed()) {
      const e = st.evals.get(st.fen);
      if (!e) startAnalysis();
      else if (!e.done && !e.lines.length && Date.now() - (e.t0 || 0) > 3000) startAnalysis();
      // a search that goes quiet mid-way means a wedged worker: reboot it
      if (Engine.isDead() || Engine.silentMs() > 9000) {
        st.engRestarts = (st.engRestarts || 0) + 1;
        console.warn('[CCC] engine silent, restarting worker (' + st.engRestarts + ')');
        Engine.restart();
        st.engineOk = false;
        if (st.engRestarts <= 4) bootEngine();
        else st.engineError = 'Engine blocked / failed';
        markDirty();
      }
    }
    if (st.unrated && st.unrated.length) retryUnrated();
    memoryGuard();
    // still run autoplay even if game API is weird once we have fen
    if (!fen && st.fen) { /* keep going */ }
    else if (!fen) return;
    if (st.pending && Date.now() - st.pending.t > 800) {
      const p = st.pending; st.pending = null;
      if (st.fen === p.fen) clickMove(p.uci);
    }
    // if the move we fired never landed on the board, retry it instead of
    // going dead for the rest of the game
    const retryMax = S.autoRetry == null ? 2 : (S.autoRetry | 0);
    if (ap.sentAt && st.fen === ap.fen && Date.now() - ap.sentAt > 4500 && ap.tries <= retryMax) {
      console.warn('[CCC] move did not land, retry ' + ap.tries);
      // keep the chosen move: the position has not changed, so the same move
      // is still the right one - the next drive sends it again
      ap.sentAt = 0; ap.sendAt = 0; ap.want = 0;
      st.moveSentFor = null; st.pending = null;
      apSet('idle', 'Move did not land - sending it again (' + ap.tries + '/' + retryMax + ')');
    }
    // keep the arrow layer glued to the live board every tick, so an overlay
    // that got hidden by a resize / rotation / board swap comes back by itself
    if (st.fen) { ensureOverlay(); positionOverlay(); }
    // a rematch can reuse the very same FEN, so nothing above fires. Watch the
    // side and chess.com's ply count: a new game needs BOTH a low count and
    // either the count or the colour staying changed for about a second.
    if (st.fen) {
      const side = playingAs();
      if (st.sideSeen && st.sideSeen !== side) {
        if (ngw.side !== side) { ngw.side = side; ngw.sideAt = Date.now(); }
      } else { ngw.side = side; ngw.sideAt = 0; }
      const n = pagePlyCount();
      const lowPly = n >= 0 && n <= 1 && st.moves.length >= 4;
      if (lowPly) ngw.low++;
      else ngw.low = 0;
      // the side flip alone is not enough: the board can report the wrong
      // colour for a moment, and that alone used to wipe a live game
      const sideFlip = ngw.sideAt > 0 && Date.now() - ngw.sideAt > 1200 && n >= 0 && n <= 2;
      if (ngw.low >= 4 || sideFlip) {
        console.log('[CCC] new game spotted - resetting accuracy');
        resetGameState();
        ngw.low = 0; ngw.sideAt = 0; ngw.side = side;
      } else if (n >= 0) {
        st.plySeen = n;
      }
      st.sideSeen = side;
    }
    if (S.autoplay) apHousekeeping();
    if (S.autoplay || ap.want) autoDrive();
    if (S.autoNewGame) { try { maybeNewGame(); } catch (e) { console.error('[CCC] new game', e); } }
  }

  // these run at document-start, before <head> may exist - never let one throw here
  try { applyAdBlock(); } catch {}
  try { applyTheme(); } catch {}
  try { applyPageBackground(); } catch {}
  try { applyUsernameBlur(); } catch {}
  document.addEventListener('pointerdown', () => { audioCtx(); }, { once: true, passive: true });
  // a search running in a background tab only burns battery, and a worker kept
  // alive across a navigation keeps its memory. Stop it on hide, free it on exit.
  document.addEventListener('visibilitychange', () => {
    try { if (document.hidden) Engine.stop(); } catch {}
  });
  window.addEventListener('pagehide', () => { try { Engine.restart(); } catch {} });
  setInterval(() => {
    if (document.hidden) return;
    try { tick(); } catch (e) { noteError('tick', e); }
  }, 250);
  console.log('[CCC] page context v' + VERSION + ' - Ahmad Chess' + (IOS ? ' (iOS)' : ''));
})();
