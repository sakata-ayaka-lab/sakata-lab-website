/*
 * デザイン案の切り替え（先生に見比べてもらうための一時的な仕組み）
 *
 * URL の末尾に ?pattern=a1 などを付けると、その案で表示する。
 * 選んだ案はページを移動しても引き継がれる。
 *
 * 案が決まったら：
 *   1. 各 HTML の <script src="js/pattern.js"></script> を、選んだ案のフォントと CSS の <link> に置き換える
 *   2. このファイルと、選ばれなかった案の CSS を削除する
 */
(function () {
  'use strict';

  var MINCHO = 'Shippori+Mincho:wght@400;600;700';

  var PATTERNS = {
    a1: { name: '論文誌', css: ['a'], font: MINCHO },
    a2: { name: '論文誌・見出しゴシック', css: ['a', 'a2'], font: MINCHO + '&family=Zen+Kaku+Gothic+New:wght@500;700' },
    a3: { name: '論文誌・UD明朝', css: ['a', 'a3'], font: 'BIZ+UDPMincho:wght@400;700' },
    c1: { name: 'Zen角ゴシック', css: ['c', 'c1'], font: 'Zen+Kaku+Gothic+New:wght@400;500;700' },
    c2: { name: 'BIZ UDゴシック', css: ['c', 'c2'], font: 'BIZ+UDPGothic:wght@400;700' },
    c3: { name: 'IBM Plex Sans', css: ['c', 'c3'], font: 'IBM+Plex+Sans+JP:wght@400;500;700' }
  };
  var ALIASES = { a: 'a1', c: 'c1' };

  function pick(v) {
    v = ALIASES[v] || v;
    return PATTERNS[v] ? v : null;
  }

  var p = pick(new URLSearchParams(location.search).get('pattern'));
  if (!p) {
    try { p = pick(sessionStorage.getItem('pattern')); } catch (e) { p = null; }
  }
  if (!p) p = 'a1';
  try { sessionStorage.setItem('pattern', p); } catch (e) { /* ignore */ }

  document.documentElement.setAttribute('data-pattern', p);
  var links = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=' + PATTERNS[p].font + '&display=swap">';
  PATTERNS[p].css.forEach(function (c) {
    links += '<link rel="stylesheet" href="css/pattern-' + c + '.css">';
  });
  document.write(links);

  document.addEventListener('DOMContentLoaded', function () {
    var box = document.createElement('nav');
    box.className = 'pattern-switcher';
    box.setAttribute('aria-label', 'デザイン案の切り替え');
    var html = '<span class="pattern-switcher-label">デザイン案</span>';
    var group = null;
    Object.keys(PATTERNS).forEach(function (key) {
      if (key[0] !== group) {
        if (group) html += '</span>';
        html += '<span class="pattern-switcher-group">';
        group = key[0];
      }
      var cur = key === p ? ' aria-current="true"' : '';
      html += '<a href="?pattern=' + key + '" title="' + PATTERNS[key].name + '"' + cur + '>' + key.toUpperCase() + '</a>';
    });
    html += '</span><span class="pattern-switcher-name">' + PATTERNS[p].name + '</span>';
    box.innerHTML = html;
    document.body.appendChild(box);
  });
})();
