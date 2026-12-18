/*
 * デザイン案の切り替え（先生に見比べてもらうための一時的な仕組み）
 *
 * URL の末尾に ?pattern=1 または ?pattern=2 を付けると、その案で表示する。
 * 選んだ案はページを移動しても引き継がれる。色とフォントは両案共通。
 *
 * 案が決まったら：
 *   1. 各 HTML の <script src="js/pattern.js"></script> を、選んだ案の CSS の <link> に置き換える
 *      （案1なら css/site.css、案2なら css/site-card.css）
 *   2. このファイルと、選ばれなかった案の CSS、css/base.css の .pattern-switcher の部分を削除する
 */
(function () {
  'use strict';

  var PATTERNS = {
    '1': { name: '誌面', css: 'site' },
    '2': { name: 'カード', css: 'site-card' }
  };

  var p = new URLSearchParams(location.search).get('pattern');
  if (!PATTERNS[p]) {
    try { p = sessionStorage.getItem('pattern'); } catch (e) { p = null; }
  }
  if (!PATTERNS[p]) p = '1';
  try { sessionStorage.setItem('pattern', p); } catch (e) { /* ignore */ }

  // ?v= は CSS を更新したときにブラウザが古いファイルを使わないようにするための版番号（pattern.js 自身の ?v= と同じ値）
  var me = document.currentScript && document.currentScript.src.split('?v=')[1];
  document.write('<link rel="stylesheet" href="css/' + PATTERNS[p].css + '.css' + (me ? '?v=' + me : '') + '">');

  document.addEventListener('DOMContentLoaded', function () {
    var box = document.createElement('nav');
    box.className = 'pattern-switcher';
    box.setAttribute('aria-label', 'デザイン案の切り替え');
    var html = '<span class="pattern-switcher-label">デザイン案</span>';
    Object.keys(PATTERNS).forEach(function (key) {
      var cur = key === p ? ' aria-current="true"' : '';
      html += '<a href="?pattern=' + key + '"' + cur + '>' + key + ' ' + PATTERNS[key].name + '</a>';
    });
    box.innerHTML = html;
    document.body.appendChild(box);
  });
})();
