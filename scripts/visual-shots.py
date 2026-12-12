"""Before/after shots for the arena look (visual pass 2026-12-11).

    python scripts/visual-shots.py <plugin dir> <out dir> [--share-png path]

Serves a stand-in for the WordPress /arena/ page (the theme's real app.css, the
shell's title row, How to play sheet and its arena-only CSS) from the audit's
harness folder, stubs the REST API with ten real seed matchups, and plays the
same scripted daily three times:

  b-*   the shipped bundle (index-BwIot5tT, the audited build), old look
  o-*   the new bundle with the flag off (window.rankArena.visual unset)
  a-*   the new bundle with window.rankArena.visual = 2 (the arena look)

Desktop is 1000x620 (the arcade embed), phone is 390x844 touch. Any page error
fails the run. Covers are the audit's stand-in panels (RAWG is not contacted).
--share-png serves that PNG for the share image in the a-* run (render it from
the PHP with tests/render-share.php); b-* and o-* use the audit's GD repro.
"""
import argparse, datetime, functools, io, json, os, re, shutil, sys, tempfile, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from PIL import Image
from playwright.sync_api import sync_playwright

AUDIT = r'C:\Users\soon2\Documents\TAG Wordpress Website\tag-arcade\rank-arena\design\visual-pass-2026-12-11\_work'
OLD_JS, OLD_CSS = 'index-BwIot5tT.js', 'index-BWQ6DnRB.css'

ap = argparse.ArgumentParser()
ap.add_argument('plugin')
ap.add_argument('out')
ap.add_argument('--share-png')
ap.add_argument('--only', default='b,o,a')
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
sys.path.insert(0, AUDIT)
import gd_share  # noqa: E402  (the audit's Python repro of the old GD card)

SEED = json.load(open(os.path.join(args.plugin, 'includes', 'seed-games.json'), encoding='utf-8'))
for i, g in enumerate(SEED):
    g['id'] = i + 1
BY_TITLE = {g['title']: g for g in SEED}
DATE = '2026-12-12'
NUMBER = (datetime.date(2026, 12, 12) - datetime.date(2026, 3, 22)).days + 1
STAT, LABEL = 'sales_millions', 'Total Sales'
PAIRS = [('Hades', 'Celeste'), ('Stardew Valley', 'Terraria'), ('Hollow Knight', 'Dead Cells'),
         ('The Witcher 3: Wild Hunt', 'Cyberpunk 2077'), ('Valheim', 'Phasmophobia'), ('Portal 2', 'Helldivers 2'),
         ('Undertale', 'Cuphead'), ('Elden Ring', 'Dark Souls III'), ('Balatro', 'Vampire Survivors'), ('Minecraft', 'Grand Theft Auto V')]
NO_COVER = {'Balatro'}
COVER_FOR = {}
ENDLESS_PAIRS = [('Hades', 'Hollow Knight'), ('Celeste', 'Portal 2'), ('Terraria', 'Stardew Valley')]


def game(title):
    g = BY_TITLE.get(title) or next(x for x in SEED if x['title'].lower().startswith(title.lower()[:6]))
    if g['title'] not in COVER_FOR:
        COVER_FOR[g['title']] = len(COVER_FOR) % 24
    cover = None if g['title'] in NO_COVER else f'/covers/c{COVER_FOR[g["title"]]:02d}.jpg'
    return {'id': g['id'], 'title': g['title'], 'year': g['year'], 'genre': g['genre'], 'cover_url': cover}


def stat_of(gid, stat=STAT):
    return SEED[gid - 1].get(stat)


def make_handler(run):
    endless = {'i': 0}

    def handle(route):
        req = route.request
        path = req.url.split('/wp-json/rank-arena/v1', 1)[1].split('?')[0]
        pairs = [(game(a), game(b)) for a, b in PAIRS]
        if path == '/share/image':
            if run == 'a' and args.share_png:
                return route.fulfill(status=200, content_type='image/png', body=open(args.share_png, 'rb').read())
            from urllib.parse import urlparse, parse_qs
            q = {k: v[0] for k, v in parse_qs(urlparse(req.url).query).items()}
            png = gd_share.png_bytes(score=int(q.get('s', 7)), total=int(q.get('t', 10)), number=int(q.get('n', NUMBER)), cat=q.get('c', STAT),
                                     trail=q.get('trail', '').ljust(int(q.get('t', 10)), '0'), streak=int(q.get('streak', 0)))
            return route.fulfill(status=200, content_type='image/png', body=png)
        body = {}
        if path == '/challenge/today':
            body = {'challengeNumber': NUMBER, 'date': DATE, 'statCategory': STAT, 'statLabel': LABEL, 'totalRounds': 10,
                    'matchups': [{'round': i, 'game_a': a, 'game_b': b} for i, (a, b) in enumerate(pairs)]}
        elif path == '/challenge/submit':
            p = json.loads(req.post_data)
            a, b = pairs[p['round']]
            av, bv = stat_of(a['id']), stat_of(b['id'])
            correct = 'a' if av > bv else 'b' if bv > av else p['choice']
            body = {'correct': p['choice'] == correct, 'correctAnswer': correct, 'game_a_stat': av, 'game_b_stat': bv}
        elif path == '/endless/pair':
            a, b = ENDLESS_PAIRS[endless['i'] % len(ENDLESS_PAIRS)]
            body = {'statCategory': 'metacritic', 'statLabel': 'Metacritic Score', 'game_a': game(a), 'game_b': game(b)}
        elif path == '/endless/score':
            p = json.loads(req.post_data)
            av, bv = stat_of(p['game_a_id'], p['stat_category']), stat_of(p['game_b_id'], p['stat_category'])
            correct = 'a' if av > bv else 'b' if bv > av else p['choice']
            endless['i'] += 1
            body = {'correct': p['choice'] == correct, 'correctAnswer': correct, 'game_a_stat': av, 'game_b_stat': bv}
        elif path in ('/challenge/result', '/endless/result'):
            body = {'saved': False}
        elif path == '/leaderboard/daily':
            names = ['pixelmancer', 'couchcoop', 'MidnightLoot', 'bossrush_bea', 'savestate_sam', 'quietquest']
            body = {'date': DATE, 'leaderboard': [{'rank': i + 1, 'userId': 10 + i, 'displayName': n, 'score': s}
                                                  for i, (n, s) in enumerate(zip(names, [10, 9, 9, 8, 7, 6]))],
                    'total': 6, 'hasMore': False, 'userRank': None}
        elif path == '/leaderboard/endless':
            body = {'leaderboard': [], 'total': 0, 'hasMore': False, 'userRank': None}
        elif path == '/me':
            body = {'logged_in': False}
        elif path == '/me/result':
            body = {'played': False}
        route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    return handle


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def build_site(run):
    """A temp copy of the audit's harness site with the bundle for this run."""
    d = tempfile.mkdtemp(prefix=f'ra-shots-{run}-')
    for f in ('theme-app.css', 'share-discord.js', 'share-text.js'):
        shutil.copy2(os.path.join(AUDIT, 'site', f), d)
    shutil.copytree(os.path.join(AUDIT, 'site', 'covers'), os.path.join(d, 'covers'))
    shutil.copytree(os.path.join(args.plugin, 'dist', 'assets'), os.path.join(d, 'assets'))
    html = open(os.path.join(AUDIT, 'site', 'play.html'), encoding='utf-8').read()
    if run == 'b':
        js, css = OLD_JS, OLD_CSS
    else:
        idx = open(os.path.join(args.plugin, 'dist', 'index.html'), encoding='utf-8').read()
        js = re.search(r'assets/(index-[\w-]+\.js)', idx).group(1)
        css = re.search(r'assets/(index-[\w-]+\.css)', idx).group(1)
    html = html.replace(OLD_JS, js).replace(OLD_CSS, css)
    if run == 'a':
        html = html.replace("mode: 'game' };", "mode: 'game', visual: 2 };")
    open(os.path.join(d, 'play.html'), 'w', encoding='utf-8').write(html)
    return d


def save(png, name, maxw=1000):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    im.save(os.path.join(args.out, name), 'JPEG', quality=86)


pairs_r = [(game(a), game(b)) for a, b in PAIRS]
answers = ['a' if stat_of(a['id']) > stat_of(b['id']) else 'b' for a, b in pairs_r]
picks = [('b' if x == 'a' else 'a') if i in {1, 4, 7} else x for i, x in enumerate(answers)]  # 7/10
errors_all = {}

with sync_playwright() as p:
    br = p.chromium.launch()
    for run in args.only.split(','):
        root = build_site(run)
        srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{srv.server_address[1]}'
        errs = errors_all.setdefault(run, [])

        def page(w=1000, h=620, touch=False, hash_='', reduce=False, keyboard=False):
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 500 else 2,
                                 has_touch=touch, is_mobile=touch, reduced_motion='reduce' if reduce else 'no-preference')
            ctx.add_init_script("""
              try { localStorage.setItem('rankArena_streak', JSON.stringify({current:3,longest:5,lastPlayed:'2026-12-11'})); } catch(e) {}
              Math.random = (function(){ let s = 42; return function(){ s = (s*16807) % 2147483647; return (s-1)/2147483646; }; })();
            """)
            ctx.route('**/wp-json/rank-arena/v1/**', make_handler(run))
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'{base}/play.html{hash_}')
            pg.wait_for_selector('#rank-arena-root nav', timeout=15000)
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(1500)  # the painted stage loads after the first round shows
            return ctx, pg

        def shot(pg, name, full=False):
            save(pg.screenshot(full_page=full), f'{run}-{name}.jpg')

        def card(pg, side):
            return pg.locator('#rank-arena-root .tag-card').nth(0 if side == 'a' else 1)

        def wait_idle(pg):
            pg.wait_for_function("() => { const c = document.querySelectorAll('#rank-arena-root .tag-card'); return c.length===2 && !c[0].disabled; }", timeout=10000)

        # desktop daily
        ctx, pg = page()
        shot(pg, 'd01-round')
        card(pg, 'a').hover(); pg.wait_for_timeout(250)
        shot(pg, 'd01b-hover')
        pg.mouse.move(5, 5)
        card(pg, picks[0]).click()
        pg.wait_for_timeout(1100)
        shot(pg, 'd02-correct')
        wait_idle(pg); pg.wait_for_timeout(300)
        card(pg, picks[1]).click()
        pg.wait_for_timeout(1250)
        shot(pg, 'd03-wrong')
        pg.wait_for_timeout(1200)
        shot(pg, 'd03b-next')
        for r in range(2, 10):
            pg.wait_for_timeout(1500)
            wait_idle(pg)
            if r == 8:
                shot(pg, 'd08-nocover')
            card(pg, picks[r]).click()
        pg.wait_for_selector('text=/Share Results/i', timeout=10000)
        pg.wait_for_timeout(1300)
        shot(pg, 'd04-results')
        pg.locator('text=/Share Results/i').click()
        pg.wait_for_timeout(1200)
        shot(pg, 'd09-share')
        ctx.close()
        # keyboard: focus ring vs selection
        ctx, pg = page()
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)  # keyboard mode: focus on card A, card B picked
        shot(pg, 'd10-keyboard-select')
        ctx.close()
        # endless, ranks
        ctx, pg = page(hash_='#/endless'); shot(pg, 'd05-endless')
        card(pg, 'b').click(); pg.wait_for_timeout(2600)  # Hades 93 vs Hollow Knight 87: a miss ends the run
        shot(pg, 'd11-endless-over')
        ctx.close()
        ctx, pg = page(hash_='#/leaderboard'); pg.wait_for_timeout(500); shot(pg, 'd06-ranks'); ctx.close()

        # phone daily
        ctx, pg = page(390, 844, touch=True)
        shot(pg, 'p01-round')
        card(pg, picks[0]).tap(); pg.wait_for_timeout(500)
        shot(pg, 'p02-selected')
        card(pg, picks[0]).tap(); pg.wait_for_timeout(1100)
        shot(pg, 'p03-reveal')
        wait_idle(pg); pg.wait_for_timeout(300)
        card(pg, picks[1]).tap(); pg.wait_for_timeout(250)
        pg.locator('#rank-arena-root button', has_text='CONFIRM PICK').tap()
        pg.wait_for_timeout(450)
        shot(pg, 'p05-after-confirm')  # the CONFIRM PICK bug: lit under the reveal before the fix
        pg.wait_for_timeout(1900)
        shot(pg, 'p06-next')
        for r in range(2, 10):
            pg.wait_for_timeout(1500)
            wait_idle(pg)
            card(pg, picks[r]).tap(); pg.wait_for_timeout(250); card(pg, picks[r]).tap()
        pg.wait_for_selector('text=/Share Results/i', timeout=10000)
        pg.wait_for_timeout(1300)
        shot(pg, 'p04-results')
        ctx.close()
        srv.shutdown()
    br.close()

bad = {k: v for k, v in errors_all.items() if v}
print('page errors:', json.dumps(bad, indent=1) if bad else 'none')
sys.exit(1 if bad else 0)
