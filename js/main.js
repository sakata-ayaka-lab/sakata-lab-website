/*
 * お知らせ（data/news.json）と研究業績（data/achievements.json）を表示する。
 *
 * 文章中のリンクは [表示する文字](https://...) の形で書く。
 * それ以外の HTML はそのまま文字として表示される（タグは効かない）。
 */
(function () {
  'use strict';

  // スマホ幅のメニュー（ハンバーガーメニュー）の開け閉め
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    var label = toggle.querySelector('.menu-toggle-label');
    var setOpen = function (open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      nav.classList.toggle('is-open', open);
      if (label) label.textContent = open ? '閉じる' : 'メニュー';
    };
    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });
    // メニューの外側を押したら閉じる
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
  }

  var CATEGORY_CLASS = {
    '講演': 'talk',
    '招待講演': 'invited',
    '論文公開': 'preprint',
    '論文採択': 'accepted',
    '受賞': 'award',
    '公募': 'recruit'
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // [文字](URL) をリンクにする。URL は http(s) のみ許可。
  function inline(text) {
    return escapeHtml(text).replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      function (_, label, url) {
        return '<a href="' + url + '">' + label + '</a>';
      }
    );
  }

  // "2026.05.15-16" → 20260515（並べ替え用）
  function dateKey(d) {
    var m = String(d).match(/^(\d{4})\.(\d{1,2})(?:\.(\d{1,2}))?/);
    if (!m) return 0;
    return +m[1] * 10000 + +m[2] * 100 + (m[3] ? +m[3] : 0);
  }

  function loadJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ': ' + r.status);
      return r.json();
    });
  }

  function showError(el) {
    el.innerHTML = '<p class="load-error">読み込みに失敗しました。時間をおいて再度お試しください。</p>';
  }

  /* ---------------------------------------------------------------- News */

  function newsItem(n) {
    var cls = CATEGORY_CLASS[n.category] || 'other';
    return '<li class="news-item" data-category="' + escapeHtml(n.category) + '">' +
      '<span class="news-date">' + escapeHtml(n.date) + '</span>' +
      '<span class="news-cat cat-' + cls + '">' + escapeHtml(n.category) + '</span>' +
      '<span class="news-text">' + inline(n.text) + '</span>' +
      '</li>';
  }

  function renderNews(el, items) {
    var limit = parseInt(el.getAttribute('data-limit'), 10);
    if (limit) items = items.slice(0, limit);

    if (el.getAttribute('data-group') !== 'year') {
      el.innerHTML = items.map(newsItem).join('');
      return;
    }

    var html = '';
    var year = null;
    items.forEach(function (n) {
      var y = String(n.date).slice(0, 4);
      if (y !== year) {
        if (year !== null) html += '</ul></section>';
        html += '<section class="news-year"><h2 class="news-year-title">' + y + '</h2><ul class="news-list">';
        year = y;
      }
      html += newsItem(n);
    });
    if (year !== null) html += '</ul></section>';
    el.innerHTML = html;
  }

  function setupFilter(filterEl, listEl, items) {
    var cats = [];
    items.forEach(function (n) {
      if (cats.indexOf(n.category) < 0) cats.push(n.category);
    });
    var buttons = ['すべて'].concat(cats).map(function (c, i) {
      return '<button type="button" aria-pressed="' + (i === 0) + '" data-value="' + (i === 0 ? '' : escapeHtml(c)) + '">' + escapeHtml(c) + '</button>';
    });
    filterEl.innerHTML = '<span class="news-filter-label">表示：</span>' + buttons.join('');
    filterEl.hidden = false;

    filterEl.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var value = btn.getAttribute('data-value');
      Array.prototype.forEach.call(filterEl.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderNews(listEl, value ? items.filter(function (n) { return n.category === value; }) : items);
    });
  }

  var newsEls = document.querySelectorAll('[data-news]');
  if (newsEls.length) {
    loadJson('data/news.json').then(function (items) {
      items = items.slice().sort(function (a, b) { return dateKey(b.date) - dateKey(a.date); });
      Array.prototype.forEach.call(newsEls, function (el) {
        renderNews(el, items);
        var filterEl = document.querySelector('[data-news-filter]');
        if (filterEl && el.getAttribute('data-group') === 'year') setupFilter(filterEl, el, items);
      });
    }).catch(function () {
      Array.prototype.forEach.call(newsEls, showError);
    });
  }

  /* -------------------------------------------------------- Achievements */

  function paper(p) {
    var title = p.url
      ? '<a href="' + escapeHtml(p.url) + '">' + escapeHtml(p.title) + '</a>'
      : escapeHtml(p.title);
    return '<li class="paper">' +
      '<span class="paper-title">' + title + '</span>' +
      '<span class="paper-authors">' + escapeHtml(p.authors) + '</span>' +
      '<span class="paper-venue">' + escapeHtml(p.venue) + '</span>' +
      '</li>';
  }

  function presentation(t) {
    var fmt = String(t.format || '');
    return '<li class="pres">' +
      '<span class="pres-format format-' + escapeHtml(fmt.toLowerCase()) + '">' + escapeHtml(fmt) + '</span>' +
      '<span class="pres-title">' + escapeHtml(t.title) + '</span>' +
      '<span class="pres-authors">' + escapeHtml(t.authors) + '</span>' +
      '<span class="pres-event">' + escapeHtml(t.event) + '</span>' +
      '<span class="pres-meta">' + escapeHtml([t.venue, t.date].filter(Boolean).join(', ')) + '</span>' +
      '</li>';
  }

  function achievementSection(id, sec, render) {
    var note = sec.note ? '<span class="section-note">' + escapeHtml(sec.note) + '</span>' : '';
    var legend = sec.legend ? '<p class="legend">' + escapeHtml(sec.legend) + '</p>' : '';
    return '<section class="section" aria-labelledby="ach-' + id + '">' +
      '<div class="section-head"><h2 id="ach-' + id + '">' + escapeHtml(sec.title) + note + '</h2></div>' +
      '<div class="section-body">' + legend +
      '<ol class="' + id + '-list">' + sec.items.map(render).join('') + '</ol>' +
      '</div></section>';
  }

  var achEl = document.querySelector('[data-achievements]');
  if (achEl) {
    loadJson('data/achievements.json').then(function (d) {
      achEl.innerHTML =
        achievementSection('papers', d.papers, paper) +
        achievementSection('presentations', d.presentations, presentation);
    }).catch(function () { showError(achEl); });
  }
})();
