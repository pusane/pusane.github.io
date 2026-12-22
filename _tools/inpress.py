"""Look up accepted papers ("y": null in assets/data/publications.js) on Crossref.

Run by the weekly task, not by assemble.py:  python3 _tools/inpress.py [publications.js]

- Published (volume plus pages or article number): fills in venue, year and DOI.
- Early access (DOI only): adds the DOI and leaves the paper under "In press".
- Not found, or anything uncertain: leaves the entry alone.
A record counts only if title and journal match and Pusane is among the authors.
Each output line starts with PUBLISHED, EARLY, WAITING or ERROR.
"""
import json, os, re, subprocess, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MONTHS = 'January February March April May June July August September October November December'.split()


def norm(s):
    s = re.sub(r'<[^>]+>', '', s).replace('&amp;', '&').replace('&', ' and ')
    s = unicodedata.normalize('NFKD', s.replace('ı', 'i')).lower()
    return re.sub(r'[^a-z0-9]', '', s)


def search(title):
    r = subprocess.run(['curl', '-sSG', '--fail', '--max-time', '30', 'https://api.crossref.org/works',
                        '--data-urlencode', 'query.bibliographic=' + title, '--data-urlencode', 'rows=10'],
                       capture_output=True, text=True)
    if r.returncode:
        raise IOError(r.stderr.strip() or 'curl exit %d' % r.returncode)
    return json.loads(r.stdout)['message']['items']


def match(p, items):
    for x in items:
        if (x.get('type') == 'journal-article'
                and norm(p['t']) in [norm(t) for t in x.get('title', [])]
                and norm(p['v']) in [norm(c) for c in x.get('container-title', [])]
                and any('pusane' in norm(a.get('family', '')) for a in x.get('author', []))):
            return x


def update(p, x):
    """Change entry p from Crossref record x; return PUBLISHED, EARLY or WAITING."""
    pages, art, vol = x.get('page', ''), x.get('article-number', ''), x.get('volume')
    date = ((x.get('published-print') or x.get('issued') or {}).get('date-parts') or [[None]])[0]
    if pages in ('1-1', '1'):          # IEEE early-access placeholder
        pages = ''
    if vol and (pages or art) and date[0]:
        v = [p['v'], 'vol. ' + vol]
        if x.get('issue'):
            v.append('no. ' + x['issue'])
        v.append(('pp. ' if '-' in pages else 'p. ') + pages if pages else 'Art. no. ' + art)
        v.append((MONTHS[date[1] - 1] + ' ' if len(date) > 1 else '') + str(date[0]))
        p.update(v=', '.join(v), y=date[0], doi=x['DOI'])
        return 'PUBLISHED'
    if norm(p.get('doi', '')) != norm(x['DOI']):
        p['doi'] = x['DOI']
        return 'EARLY'
    return 'WAITING'


def main(path):
    lines = open(path, encoding='utf-8').read().split('\n')
    changed = failed = False
    for i, line in enumerate(lines):
        if not re.match(r'\s*\{"k":.*"y": null', line):
            continue
        p = json.loads(line.strip().rstrip(','))
        try:
            x = match(p, search(p['t']))
            status = update(p, x) if x else 'WAITING'
        except Exception as e:
            print('ERROR %s (%s)' % (p['t'], e))
            failed = True
            continue
        if status != 'WAITING':
            # keep the file's key order: k, a, t, v, y, doi, tp
            q = {k: p[k] for k in ('k', 'a', 't', 'v', 'y', 'doi', 'tp') if k in p}
            lines[i] = '  ' + json.dumps(q, ensure_ascii=False) + (',' if line.rstrip().endswith(',') else '')
            changed = True
        print('%s %s | %s | %s' % (status, p['t'], p['v'], p.get('doi', 'no DOI')))
    if changed:
        open(path, 'w', encoding='utf-8').write('\n'.join(lines))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'assets', 'data', 'publications.js')))
