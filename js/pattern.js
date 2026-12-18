/*
 * デザイン案の切り替え（先生に見比べてもらうための一時的な仕組み）
 *
 * URL の末尾に ?pattern=a / b / c を付けると、その案で表示する。
 * 選んだ案はページを移動しても引き継がれる。
 *
 * 案が決まったら：
 *   1. 各 HTML の <script src="js/pattern.js"></script> を、選んだ案のフォントと CSS の <link> に置き換える
 *   2. このファイルと、選ばれなかった案の CSS を削除する
 */
(function () {
  'use strict';

  var PATTERNS = {
    a: { name: '論文誌', font: 'Shippori+Mincho:wght@400;600;700' },
    b: { name: '索引', font: 'Zen+Kaku+Gothic+New:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500' },
    c: { name: 'やわらか', font: 'Zen+Maru+Gothic:wght@400;500;700' }
  };

  var p = new URLSearchParams(location.search).get('pattern');
  if (!PATTERNS[p]) {
    try { p = sessionStorage.getItem('pattern'); } catch (e) { p = null; }
  }
  if (!PATTERNS[p]) p = 'a';
  try { sessionStorage.setItem('pattern', p); } catch (e) { /* ignore */ }

  document.documentElement.setAttribute('data-pattern', p);
  document.write(
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=' + PATTERNS[p].font + '&display=swap">' +
    '<link rel="stylesheet" href="css/pattern-' + p + '.css">'
  );

  document.addEventListener('DOMContentLoaded', function () {
    var box = document.createElement('nav');
    box.className = 'pattern-switcher';
    box.setAttribute('aria-label', 'デザイン案の切り替え');
    var html = '<span class="pattern-switcher-label">デザイン案</span>';
    Object.keys(PATTERNS).forEach(function (key) {
      var cur = key === p ? ' aria-current="true"' : '';
      html += '<a href="?pattern=' + key + '"' + cur + '>' + key.toUpperCase() + '<span>' + PATTERNS[key].name + '</span></a>';
    });
    box.innerHTML = html;
    document.body.appendChild(box);
  });
})();
