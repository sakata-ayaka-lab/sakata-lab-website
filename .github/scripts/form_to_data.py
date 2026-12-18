#!/usr/bin/env python3
"""
Issue フォーム（.github/ISSUE_TEMPLATE/）の入力内容を読み、data/ の JSON に 1 件追加する。
GitHub Actions（.github/workflows/form-to-pr.yml）から呼ばれる。

  python3 .github/scripts/form_to_data.py <event.json> <出力フォルダ>

- 追加する位置は日付順（新しいものが上）。同じ日付のものがあるときは、その中でいちばん上に入れる。
- 入力に問題があれば <出力フォルダ>/errors.md に理由を書き、終了コード 3 で終わる（データは変えない）。
- うまくいけば <出力フォルダ>/summary.md（PR の説明）と title.txt（PR のタイトル）を書く。

Issue の本文は誰でも書ける文字なので、ここでは値として読むだけにし、
シェルのコマンドには決して埋め込まない。
"""
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

NEWS_FILE = Path('data/news.json')
ACH_FILE = Path('data/achievements.json')

NEWS_CATEGORIES = ['講演', '招待講演', '論文公開', '論文採択', '受賞', '公募']
FORMATS = {'口頭発表': 'Oral', 'ポスター発表': 'Poster', '招待講演': 'Invited'}
NEWS_VERB = {'Oral': '口頭発表しました', 'Poster': 'ポスター発表しました', 'Invited': '招待講演を行いました'}

# フォームの見出し（label）→ 項目名。テンプレートの label を変えたらここも合わせる。
FIELDS = {
    'news': {
        '日付': 'date', '種類': 'category', '本文': 'text',
        'リンクを付ける語句（任意）': 'link_text', 'リンク先 URL（任意）': 'link_url',
    },
    'paper': {
        'タイトル': 'title', '著者': 'authors', '掲載先': 'venue', '公開年月': 'date',
        '論文の URL（任意）': 'url', 'お知らせにも載せる': 'add_news',
        'お知らせの種類（お知らせにも載せるとき）': 'news_category',
        'お知らせの文章（任意）': 'news_text', 'お知らせの日付（任意）': 'news_date',
    },
    'presentation': {
        '形式': 'format', '著者': 'authors', 'タイトル': 'title', '学会・研究会名': 'event',
        '会場': 'venue', '発表日': 'date', '最終日（任意）': 'date_end',
        'お知らせにも載せる': 'add_news',
        'お知らせに書く発表者名（お知らせにも載せるとき）': 'news_name',
        '学会ページの URL（任意）': 'event_url',
    },
}
LABEL_KIND = {'フォーム:お知らせ': 'news', 'フォーム:論文': 'paper', 'フォーム:学会発表': 'presentation'}
KIND_NAME = {'news': 'お知らせ', 'paper': '論文', 'presentation': '学会発表'}


class FormError(Exception):
    pass


# ------------------------------------------------------------ 読み取り

def parse_body(body, kind):
    """「### 見出し」ごとに区切って値を取り出す。"""
    values = {}
    parts = re.split(r'^###[ \t]+(.+?)[ \t]*$', body.replace('\r\n', '\n'), flags=re.M)
    for i in range(1, len(parts) - 1, 2):
        key = FIELDS[kind].get(parts[i].strip())
        if key:
            values[key] = parts[i + 1].strip()
    for k, v in list(values.items()):
        if v == '_No response_':
            values[k] = ''
    return values


def checked(value):
    return bool(re.search(r'^- \[[xX]\]', value or '', flags=re.M))


def one_line(s):
    """改行を取り除き、前後の空白を落とす（日本語の文なので改行は詰める）。"""
    return re.sub(r'\s*\n\s*', '', s or '').strip()


def need(values, key, label, errors):
    v = one_line(values.get(key, ''))
    if not v:
        errors.append(f'「{label}」が空です。')
    return v


def parse_ymd(s, label, errors):
    s = s.strip().replace('/', '-').replace('.', '-')
    try:
        return datetime.strptime(s, '%Y-%m-%d').date()
    except ValueError:
        errors.append(f'「{label}」は 年-月-日 の形（例：2026-12-18）で入力してください。今の入力：{s or "（空欄）"}')
        return None


def parse_ym(s, label, errors):
    s = s.strip().replace('/', '-').replace('.', '-')
    m = re.fullmatch(r'(\d{4})-(\d{1,2})', s)
    if not m or not 1 <= int(m[2]) <= 12:
        errors.append(f'「{label}」は 年-月 の形（例：2026-09）で入力してください。今の入力：{s or "（空欄）"}')
        return None
    return int(m[1]), int(m[2])


def check_url(url, label, errors):
    url = url.strip()
    if url and not re.fullmatch(r'https?://[^\s()\[\]<>"]+', url):
        errors.append(f'「{label}」は http:// か https:// で始まる URL を入れてください（空白やかっこは使えません）。')
    return url


def check_link_text(s, label, errors):
    if any(c in s for c in '[]'):
        errors.append(f'「{label}」に [ ] は使えません。')


# ------------------------------------------------------------ 並べる位置

def news_key(d):
    m = re.match(r'^(\d{4})\.(\d{1,2})(?:\.(\d{1,2}))?', str(d))
    return (int(m[1]), int(m[2]), int(m[3] or 0)) if m else (0, 0, 0)


def insert_sorted(items, new, key):
    """新しい順に並んだ items の、正しい位置に new を入れる（同じ日付の中ではいちばん上）。"""
    k = key(new)
    for i, it in enumerate(items):
        if key(it) <= k:
            items.insert(i, new)
            return
    items.append(new)


def news_date(d):
    return f'{d.year}.{d.month:02d}.{d.day:02d}'


def link(text, url):
    return f'[{text}]({url})' if url else text


# ------------------------------------------------------------ 種類ごとの処理

def make_news(values, errors):
    d = parse_ymd(values.get('date', ''), '日付', errors)
    cat = values.get('category', '').strip()
    if cat not in NEWS_CATEGORIES:
        errors.append('「種類」を選んでください。')
    text = need(values, 'text', '本文', errors)
    link_text = one_line(values.get('link_text', ''))
    url = check_url(values.get('link_url', ''), 'リンク先 URL（任意）', errors)
    check_link_text(text, '本文', errors)
    check_link_text(link_text, 'リンクを付ける語句（任意）', errors)
    if link_text and not url:
        errors.append('「リンクを付ける語句」を入れたときは、「リンク先 URL」も入れてください。')
    if link_text and text and link_text not in text:
        errors.append('「リンクを付ける語句」が本文の中に見つかりません。本文の文字をそのままコピーして貼ってください。')
    if errors:
        return None
    if url and link_text:
        text = text.replace(link_text, link(link_text, url), 1)
    elif url:
        text = link(text, url)
    return {'date': news_date(d), 'category': cat, 'text': text}


def make_paper(values, errors, submitted):
    title = need(values, 'title', 'タイトル', errors)
    authors = need(values, 'authors', '著者', errors)
    venue = need(values, 'venue', '掲載先', errors)
    ym = parse_ym(values.get('date', ''), '公開年月', errors)
    url = check_url(values.get('url', ''), '論文の URL（任意）', errors)
    news = None
    if checked(values.get('add_news')):
        cat = values.get('news_category', '').strip()
        if cat not in ('論文採択', '論文公開'):
            errors.append('お知らせにも載せるときは、「お知らせの種類」を選んでください。')
        text = one_line(values.get('news_text', ''))
        check_link_text(text, 'お知らせの文章（任意）', errors)
        nd_raw = values.get('news_date', '').strip()
        nd = parse_ymd(nd_raw, 'お知らせの日付（任意）', errors) if nd_raw else submitted
        if not errors:
            if not text:
                text = (f'論文「{title}」が{venue}に採択されました' if cat == '論文採択'
                        else f'論文「{title}」を公開しました')
            news = {'date': news_date(nd), 'category': cat, 'text': link(text, url)}
    if errors:
        return None, None
    item = {'date': f'{ym[0]}-{ym[1]:02d}', 'title': title}
    if url:
        item['url'] = url
    item['authors'] = authors
    item['venue'] = f'{venue}, {ym[0]}年{ym[1]}月'
    return item, news


def presenter(authors):
    for name in re.split(r'\s*(?:,|，|、|\band\b)\s*', authors):
        if '*' in name:
            return name.replace('*', '').strip()
    return ''


def make_presentation(values, errors):
    fmt = FORMATS.get(values.get('format', '').strip())
    if not fmt:
        errors.append('「形式」を選んでください。')
    authors = need(values, 'authors', '著者', errors)
    if authors and '*' not in authors:
        errors.append('「著者」で、発表者の名前のすぐ後ろに * を付けてください（例：丹澤春香*, 坂田綾香）。')
    title = need(values, 'title', 'タイトル', errors)
    event = need(values, 'event', '学会・研究会名', errors)
    venue = need(values, 'venue', '会場', errors)
    start = parse_ymd(values.get('date', ''), '発表日', errors)
    end_raw = values.get('date_end', '').strip()
    end = parse_ymd(end_raw, '最終日（任意）', errors) if end_raw else None
    if start and end and end < start:
        errors.append('「最終日」が「発表日」より前になっています。')
    event_url = check_url(values.get('event_url', ''), '学会ページの URL（任意）', errors)
    add_news = checked(values.get('add_news'))
    if add_news:
        check_link_text(event, '学会・研究会名', errors)
    if errors:
        return None, None
    item = {'format': fmt, 'authors': authors, 'title': title, 'event': event, 'venue': venue,
            'date': start.isoformat()}
    if end and end != start:
        item['date_end'] = end.isoformat()
    news = None
    if add_news:
        name = one_line(values.get('news_name', '')) or presenter(authors)
        news = {'date': news_date(start), 'category': '招待講演' if fmt == 'Invited' else '講演',
                'text': f'{link(event, event_url)}にて，{name}が{NEWS_VERB[fmt]}'}
    return item, news


# ------------------------------------------------------------ 本体

def main():
    event = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    issue = event['issue']
    labels = [l['name'] for l in issue.get('labels', [])]
    kind = next((LABEL_KIND[l] for l in labels if l in LABEL_KIND), None)
    if not kind:
        print('フォームのラベルが付いていないので何もしません')
        return 0

    values = parse_body(issue.get('body') or '', kind)
    created = datetime.fromisoformat(issue['created_at'].replace('Z', '+00:00'))
    submitted = created.astimezone(timezone(timedelta(hours=9))).date()  # 日本時間の送信日

    news_list = json.loads(NEWS_FILE.read_text(encoding='utf-8'))
    ach = json.loads(ACH_FILE.read_text(encoding='utf-8'))
    errors = []
    added = []
    news = None
    try:
        if kind == 'news':
            news = make_news(values, errors)
        elif kind == 'paper':
            item, news = make_paper(values, errors, submitted)
            if item:
                if any(p['title'] == item['title'] for p in ach['papers']['items']):
                    errors.append('同じタイトルの論文がすでにあります。')
                else:
                    insert_sorted(ach['papers']['items'], item, lambda p: str(p.get('date', '')))
                    added.append(('論文', item))
        else:
            item, news = make_presentation(values, errors)
            if item:
                items = ach['presentations']['items']
                if any(p['title'] == item['title'] and p['date'] == item['date'] for p in items):
                    errors.append('同じタイトル・同じ発表日の発表がすでにあります。')
                else:
                    insert_sorted(items, item, lambda p: str(p.get('date', '')))
                    added.append(('学会発表', item))
        if news and not errors:
            if any(n['date'] == news['date'] and n['text'] == news['text'] for n in news_list):
                errors.append('同じ日付・同じ文章のお知らせがすでにあります。')
            else:
                insert_sorted(news_list, news, lambda n: news_key(n['date']))
                added.append(('お知らせ', news))
    except FormError as e:
        errors.append(str(e))

    if errors:
        (out / 'errors.md').write_text('\n'.join(f'- {e}' for e in errors) + '\n', encoding='utf-8')
        print('\n'.join(errors), file=sys.stderr)
        return 3

    NEWS_FILE.write_text(json.dumps(news_list, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    ACH_FILE.write_text(json.dumps(ach, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    head = added[0][1]
    title = f'{KIND_NAME[kind]}を追加：{head.get("title") or head.get("text")}'
    title = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', title)
    (out / 'title.txt').write_text(title[:120], encoding='utf-8')
    lines = []
    for name, it in added:
        lines.append(f'**{name}**')
        lines.append('```json')
        lines.append(json.dumps(it, ensure_ascii=False, indent=2))
        lines.append('```')
    (out / 'summary.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
