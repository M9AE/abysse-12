"""Génère les icônes Android depuis le dessin ci-dessous (nécessite Playwright + Chrome). Les PNG sont déjà dans le dépôt."""
import asyncio, math, pathlib
from playwright.async_api import async_playwright
RES = pathlib.Path(__file__).parent.parent / 'android/app/src/main/res'
FONT = pathlib.Path(__file__).parent.parent / 'node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2'
def art():
    s = ''
    for i in range(12):
        a = i / 12 * 2 * math.pi - math.pi / 2
        c = '#e4402f' if i == 7 else '#f5b81c' if i in (2, 9) else '#4a9fe6'
        f = lambda r, d=0: f'{54 + math.cos(a + d) * r:.2f} {54 + math.sin(a + d) * r:.2f}'
        x, y = f(20).split()
        s += f'<path d="M{f(20)}Q{f(28, .28)} {f(33)}" stroke="{c}" stroke-width="3.6" fill="none" stroke-linecap="round"/><circle cx="{x}" cy="{y}" r="3.4" fill="#eaf4f0"/><circle cx="{x}" cy="{y}" r="1.7" fill="{c}"/>'
    return s + '<circle cx="54" cy="54" r="15.5" fill="#05181c"/><circle cx="54" cy="54" r="13" fill="#ff8fb1"/><text x="54" y="59.4" text-anchor="middle" font-family="D" font-size="14.5" fill="#05181c">12</text>'
async def main():
    import base64
    font = base64.b64encode(FONT.read_bytes()).decode()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def shot(size, bg, shape, path, zoom=1):
            pg = await b.new_page(viewport={'width': size, 'height': size})
            v = 108 / zoom; o = (108 - v) / 2
            clip = {'full': '', 'round': 'border-radius:50%;', 'square': 'border-radius:22%;'}[shape]
            await pg.set_content(f'<style>@font-face{{font-family:D;src:url(data:font/woff2;base64,{font})}}body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px;{clip}{"background:#0f4d55;" if bg else ""}}}</style><svg viewBox="{o} {o} {v} {v}">{art() if zoom else ""}</svg>')
            await pg.evaluate('document.fonts.load("20px D").then(()=>document.fonts.ready)')
            path.parent.mkdir(parents=True, exist_ok=True)
            await pg.screenshot(path=path, omit_background=True)
            await pg.close()
        for d, k in dict(mdpi=1, hdpi=1.5, xhdpi=2, xxhdpi=3, xxxhdpi=4).items():
            m = RES / f'mipmap-{d}'
            await shot(int(108 * k), False, 'full', m / 'ic_launcher_foreground.png')
            await shot(int(48 * k), True, 'square', m / 'ic_launcher.png', 1.45)
            await shot(int(48 * k), True, 'round', m / 'ic_launcher_round.png', 1.45)
            (m / 'ic_launcher_background.png').unlink(missing_ok=True)
        await b.close()
asyncio.run(main())
