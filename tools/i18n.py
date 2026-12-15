"""Build translated pages (/es/, /ar/, /ko/, /nl/) from the English index.html.

    python3 tools/i18n.py extract   -> writes i18n/strings.json (all translatable English strings)
    python3 tools/i18n.py build     -> writes <lang>/index.html for every i18n/<lang>.json

Each i18n/<lang>.json maps an English string to its translation.
"""
import html, json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LANGS = {'es': ('Español', 'ltr'), 'ar': ('العربية', 'rtl'), 'ko': ('한국어', 'ltr'), 'nl': ('Nederlands', 'ltr')}
SITE = 'https://www.seyonsubstrates.com'
KEEP = {'English', 'Español', 'العربية', '한국어', 'Nederlands', 'EN', 'pH', 'EC', 'GSTIN', 'IEC', 'TANCOIR',
        'Selva', 'Seyon Coir Products', 'seyonsubstrates@gmail.com', 'WhatsApp', '–'}
ATTRS = r'(alt|aria-label|title|placeholder|data-msg-[a-z]+)'


def protect(s):
    blocks = []
    def keep(m):
        blocks.append(m.group(0)); return f'\x00{len(blocks) - 1}\x00'
    s = re.sub(r'<(script|style|svg)\b.*?</\1>', keep, s, flags=re.S)
    return s, blocks


def restore(s, blocks):
    return re.sub(r'\x00(\d+)\x00', lambda m: blocks[int(m.group(1))], s)


def strings(src):
    s, _ = protect(src)
    out = []
    for t in re.findall(r'>([^<>\x00]+)<', s):
        t = html.unescape(t.strip())
        if re.search(r'[A-Za-z]', t) and t not in KEEP:
            out.append(t)
    for t in re.findall(ATTRS + r'="([^"]+)"', s):
        t = html.unescape(t[1])
        if t not in KEEP: out.append(t)
    for t in re.findall(r'<meta (?:name="description"|property="og:(?:title|description)") content="([^"]+)"', s):
        out.append(html.unescape(t))
    return list(dict.fromkeys(out))


def translate(src, d, code, dirn):
    missing = set()
    def tr(t):
        if t in KEEP: return t
        if t not in d: missing.add(t); return t
        return d[t]
    s, blocks = protect(src)
    def node(m):
        raw = m.group(1); t = html.unescape(raw.strip())
        if not re.search(r'[A-Za-z]', t): return m.group(0)
        lead = raw[:len(raw) - len(raw.lstrip())]; trail = raw[len(raw.rstrip()):]
        return '>' + lead + html.escape(tr(t), quote=False) + trail + '<'
    s = re.sub(r'>([^<>\x00]+)<', node, s)
    s = re.sub(ATTRS + r'="([^"]+)"', lambda m: f'{m.group(1)}="{html.escape(tr(html.unescape(m.group(2))))}"', s)
    s = re.sub(r'(<meta (?:name="description"|property="og:(?:title|description)") content=")([^"]+)"',
               lambda m: m.group(1) + html.escape(tr(html.unescape(m.group(2)))) + '"', s)
    s = restore(s, blocks)
    s = s.replace('<html lang="en">', f'<html lang="{code}" dir="{dirn}">', 1)
    s = s.replace('<span class="lang-code">EN</span>', f'<span class="lang-code">{code.upper()}</span>', 1)
    s = s.replace(' aria-current="page"', '', 1)
    s = s.replace(f'hreflang="{code}">', f'hreflang="{code}" aria-current="page">', 1)
    s = s.replace(f'<link rel="canonical" href="{SITE}/">', f'<link rel="canonical" href="{SITE}/{code}/">')
    s = s.replace(f'<meta property="og:url" content="{SITE}/">', f'<meta property="og:url" content="{SITE}/{code}/">')
    return s, missing


def alternates(s):
    s = re.sub(r'<link rel="alternate" hreflang=[^>]+>\n', '', s)
    alts = f'<link rel="alternate" hreflang="en" href="{SITE}/">\n' + ''.join(
        f'<link rel="alternate" hreflang="{c}" href="{SITE}/{c}/">\n' for c in LANGS) + \
        f'<link rel="alternate" hreflang="x-default" href="{SITE}/">\n'
    return s.replace('<link rel="icon"', alts + '<link rel="icon"', 1)


def main(cmd):
    en_path = ROOT / 'index.html'
    src = alternates(en_path.read_text())
    # cache-bust: point every page at the current versions of the scripts
    import hashlib
    site_js = ROOT / 'assets' / 'site.js'
    h3 = hashlib.sha1((ROOT / 'assets' / 'hero3d.js').read_bytes()).hexdigest()[:8]
    js = re.sub(r"/assets/hero3d\.js(\?v=[0-9a-f]+)?'", f"/assets/hero3d.js?v={h3}'", site_js.read_text())
    site_js.write_text(js)
    hs = hashlib.sha1(js.encode()).hexdigest()[:8]
    src = re.sub(r'/assets/site\.js(\?v=[0-9a-f]+)?"', f'/assets/site.js?v={hs}"', src)
    if cmd == 'extract':
        (ROOT / 'i18n' / 'strings.json').write_text(json.dumps(strings(src), ensure_ascii=False, indent=1))
        print(len(strings(src)), 'strings'); return
    en_path.write_text(src)
    urls = [f'{SITE}/'] + [f'{SITE}/{c}/' for c in LANGS]
    for code, (_, dirn) in LANGS.items():
        f = ROOT / 'i18n' / f'{code}.json'
        if not f.exists(): print('skip', code); continue
        out, missing = translate(src, json.loads(f.read_text()), code, dirn)
        (ROOT / code).mkdir(exist_ok=True); (ROOT / code / 'index.html').write_text(out)
        print(code, 'built', 'MISSING:' if missing else '', *sorted(missing)[:20], sep='\n  ' if missing else ' ')
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + \
         ''.join(f'<url><loc>{u}</loc></url>' for u in urls) + '</urlset>\n'
    (ROOT / 'sitemap.xml').write_text(sm)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'build')
