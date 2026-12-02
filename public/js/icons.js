/**
 * 像素图标系统
 * 用 12x12 字符网格生成 SVG,风格统一、边缘锐利。
 */
(function (global) {
  'use strict';

  function buildPixelSvg(rows, palette) {
    let rects = '';
    rows.forEach(function (row, y) {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || !palette[ch]) continue;
        rects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + palette[ch] + '"/>';
      }
    });
    return '<svg viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' + rects + '</svg>';
  }

  const DEFS = {
    redpacket: {
      name: '红包',
      palette: { R: '#b71c1c', r: '#e53935', G: '#f9a825', y: '#ffe082' },
      rows: [
        '............',
        '...RRRRRR...',
        '..RrrrrrrR..',
        '.RrrrrrrrrR.',
        '.RrrGGGGrrR.',
        '.RrrGyyGrrR.',
        '.RrrGyyGrrR.',
        '.RrrGGGGrrR.',
        '.RrrrrrrrrR.',
        '.RrrrrrrrrR.',
        '..RRRRRRRR..',
        '............'
      ]
    },
    coin: {
      name: '金币',
      palette: { G: '#f57f17', y: '#ffca28', W: '#fff9c4' },
      rows: [
        '............',
        '....GGGG....',
        '..GGyyyyGG..',
        '.GyyyyyyyyG.',
        '.GyyyyyyyyG.',
        '.GyyWWyyyyG.',
        '.GyyWWyyyyG.',
        '.GyyyyyyyyG.',
        '.GyyyyyyyyG.',
        '..GGyyyyGG..',
        '....GGGG....',
        '............'
      ]
    },
    gem: {
      name: '宝石',
      palette: { b: '#1565c0', B: '#42a5f5', c: '#4fc3f7' },
      rows: [
        '............',
        '...bbbbbb...',
        '..bBccccBb..',
        '.bBccccccBb.',
        'bBccccccccBb',
        '.bBccccccBb.',
        '..bBccccBb..',
        '...bBccBb...',
        '....bBBb....',
        '.....bb.....',
        '............',
        '............'
      ]
    },
    cake: {
      name: '蛋糕',
      palette: { r: '#e53935', w: '#fff3e0', p: '#f48fb1', P: '#ad1457' },
      rows: [
        '............',
        '.....rr.....',
        '.....rr.....',
        '....wwww....',
        '...wwwwww...',
        '..pppppppp..',
        '..pPppppPp..',
        '..pppppppp..',
        '..pPppppPp..',
        '..pppppppp..',
        '..PPPPPPPP..',
        '............'
      ]
    },
    star: {
      name: '星星',
      palette: { y: '#ffca28', o: '#f57f17' },
      rows: [
        '............',
        '.....yy.....',
        '....yyyy....',
        '....yyyy....',
        'yyyyyyyyyyyy',
        '.yyyyyyyyyy.',
        '..yyyyyyyy..',
        '...yyyyyy...',
        '..yyyyyyyy..',
        '.yyy.yy.yyy.',
        'yy........yy',
        '............'
      ]
    },
    gift: {
      name: '礼物盒',
      palette: { R: '#c62828', r: '#ef5350', G: '#ffd54f', y: '#ffb300' },
      rows: [
        '............',
        '..yy....yy..',
        '..yyy..yyy..',
        '...yyyyyy...',
        '..RRRRRRRR..',
        '.RrrrrrrrrR.',
        '.RrrGGGGrrR.',
        '.RrrGGGGrrR.',
        '.RrrrrrrrrR.',
        '.RrrrrrrrrR.',
        '.RRRRRRRRRR.',
        '............'
      ]
    },
    crown: {
      name: '皇冠',
      palette: { y: '#ffca28', o: '#f57f17', R: '#e53935', B: '#42a5f5' },
      rows: [
        '............',
        '.y..y..y..y.',
        '.yy.yy.yy.y.',
        '.yyyyyyyyyy.',
        '.yRyyyyyyRy.',
        '.yyyyyyyyyy.',
        '.yyByyyyByy.',
        '.yyyyyyyyyy.',
        '.yyyyyyyyyy.',
        '..yyyyyyyy..',
        '..oooooooo..',
        '............'
      ]
    },
    heart: {
      name: '爱心',
      palette: { R: '#c62828', r: '#ef5350', W: '#ffcdd2' },
      rows: [
        '............',
        '..RRR..RRR..',
        '.RrrrRRrrrR.',
        'RrrrrrrrrrrR',
        'RrrrWrrrrrrR',
        'RrrrWrrrrrrR',
        '.RrrrrrrrrR.',
        '..RrrrrrrR..',
        '...RrrrrR...',
        '....RrrR....',
        '.....RR.....',
        '............'
      ]
    },
    chest: {
      name: '宝箱',
      palette: { b: '#8d6e63', B: '#5d4037', y: '#ffca28' },
      rows: [
        '............',
        '..bbbbbbbb..',
        '.bByyyyyyBb.',
        '.bbbbbbbbbb.',
        '.byyyyyyyyb.',
        '.bbbbbbbbbb.',
        '.bbyyyyBybb.',
        '.bbbbbbbbbb.',
        '.bByyyyyyBb.',
        '.bbbbbbbbbb.',
        '..BBBBBBBB..',
        '............'
      ]
    },
    candy: {
      name: '糖果',
      palette: { p: '#f06292', w: '#fff3e0' },
      rows: [
        '............',
        '...pp..pp...',
        '..pppppppp..',
        '.ppwwwwwwpp.',
        'ppwwwwwwwwpp',
        'ppwwwwwwwwpp',
        '.ppwwwwwwpp.',
        '..pppppppp..',
        '...pp..pp...',
        '............',
        '............',
        '............'
      ]
    },
    flower: {
      name: '花朵',
      palette: { p: '#f48fb1', P: '#ec407a', y: '#ffd54f', g: '#66bb6a' },
      rows: [
        '............',
        '....pppp....',
        '...ppPPpp...',
        '..ppPyyPpp..',
        '..ppPyyPpp..',
        '...ppPPpp...',
        '....pppp....',
        '.....gg.....',
        '...gggggg...',
        '.....gg.....',
        '............',
        '............'
      ]
    },
    ring: {
      name: '戒指',
      palette: { B: '#4fc3f7', y: '#ffca28' },
      rows: [
        '............',
        '.....BB.....',
        '....BBBB....',
        '.....BB.....',
        '.....yy.....',
        '...yyyyyy...',
        '..yy....yy..',
        '..yy....yy..',
        '...yyyyyy...',
        '............',
        '............',
        '............'
      ]
    },
    mystery: {
      name: '神秘礼物',
      palette: { R: '#6d4c41', r: '#8d6e63', y: '#d7b98e' },
      rows: [
        '............',
        '..yyyyyy....',
        '.yyyyyyyy...',
        'yyy..yy..y..',
        'yy...yy..y..',
        '.....yy.yy..',
        '....yyy.y...',
        '....yy..y...',
        '........y...',
        '........y...',
        '............',
        '............'
      ]
    }
  };

  const ICONS = {};
  Object.keys(DEFS).forEach(function (key) {
    ICONS[key] = {
      name: DEFS[key].name,
      svg: buildPixelSvg(DEFS[key].rows, DEFS[key].palette)
    };
  });

  // 卡背图案:经典问号
  const CARD_BACK = buildPixelSvg([
    '............',
    '..BBBBBBBB..',
    '.ByyyyyyyyB.',
    '.ByyBBByyB..',
    '....BByB....',
    '...BBBy.....',
    '...BBy......',
    '............',
    '...BB.......',
    '...BB.......',
    '............',
    '............'
  ], { B: '#4e342e', y: '#ffca28' });

  global.PIXEL_ICONS = ICONS;
  global.getIconSvg = function (key) {
    return (ICONS[key] || ICONS.mystery).svg;
  };
  global.CARD_BACK_SVG = CARD_BACK;
})(window);
