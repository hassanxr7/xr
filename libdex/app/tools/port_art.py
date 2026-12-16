#!/usr/bin/env python3
"""Draws the Libdex port illustrations (SVG, 3840x2160 — sharp at any size, 8K included).

    python3 app/tools/port_art.py        → assets/img/ports/*.svg

These are illustrations, not photographs. Real photos can be uploaded in
Admin → Website & company → Images and then replace them on the site.
"""
import os
import random

W, H = 3840, 2160
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'img', 'ports')

CONT = ['#c0392b', '#1f5fae', '#e08a1e', '#2a8f5c', '#7d8a96', '#b5472c', '#0f3d6e', '#d9a21b', '#5b6b7a', '#8e2f2f', '#2f7d8c', '#ffffff']


def grad(id_, stops, x2=0, y2=1):
    s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def container(x, y, w, h, color, rnd):
    ribs = ''.join(f'<path d="M{x + i * w / 9:.1f} {y + 3:.1f}v{h - 6:.1f}" />' for i in range(1, 9))
    return (f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{color}"/>'
            f'<g stroke="#000" stroke-opacity=".18" stroke-width="2">{ribs}</g>'
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h * .18:.1f}" fill="#fff" opacity=".12"/>'
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="2"/>')


def stack(x0, y_base, cols, rows, cw, ch, rnd, gap=4, jag=True):
    out = []
    for c in range(cols):
        r_here = rows if not jag else max(1, rows - rnd.choice([0, 0, 0, 1, 2]))
        for r in range(r_here):
            out.append(container(x0 + c * (cw + gap), y_base - (r + 1) * (ch + 2), cw, ch, rnd.choice(CONT), rnd))
    return ''.join(out)


def ship(x, waterline, length, name, rnd, hull='#1b2633', boot='#a8322a', bridge_at=0.82):
    hh = 230  # hull height above waterline
    p = []
    # hull
    p.append(f'<path d="M{x} {waterline - hh} L{x + length} {waterline - hh} L{x + length - 60} {waterline + 70} '
             f'L{x + 140} {waterline + 70} Q{x + 30} {waterline + 10} {x} {waterline - hh} Z" fill="{hull}"/>')
    p.append(f'<path d="M{x + 40} {waterline + 10} L{x + length - 40} {waterline + 10} L{x + length - 60} {waterline + 70} '
             f'L{x + 140} {waterline + 70} Z" fill="{boot}"/>')
    p.append(f'<rect x="{x}" y="{waterline - hh}" width="{length}" height="14" fill="#fff" opacity=".85"/>')
    p.append(f'<text x="{x + 220}" y="{waterline - 70}" font-family="Arial,Helvetica,sans-serif" font-weight="700" '
             f'font-size="64" letter-spacing="10" fill="#ffffff" opacity=".9">{name}</text>')
    # containers on deck
    bx = x + length * bridge_at
    cw, ch = 118, 56
    cx = x + 120
    while cx + cw < x + length - 120:
        if bx - 40 < cx + cw and cx < bx + 230:
            cx = bx + 240
            continue
        rows = rnd.choice([5, 6, 6, 7, 7, 8])
        for r in range(rows):
            p.append(container(cx, waterline - hh - (r + 1) * (ch + 2), cw, ch, rnd.choice(CONT), rnd))
        cx += cw + 6
    # bridge / accommodation
    p.append(f'<rect x="{bx}" y="{waterline - hh - 640}" width="220" height="640" fill="#eef2f6"/>')
    for r in range(9):
        p.append(f'<rect x="{bx + 18}" y="{waterline - hh - 610 + r * 64}" width="184" height="22" fill="#24384f" opacity=".85"/>')
    p.append(f'<rect x="{bx - 40}" y="{waterline - hh - 660}" width="300" height="40" fill="#dfe6ee"/>')
    p.append(f'<rect x="{bx + 150}" y="{waterline - hh - 820}" width="54" height="170" fill="#1b2633"/>')
    p.append(f'<rect x="{bx + 150}" y="{waterline - hh - 800}" width="54" height="26" fill="#f28a12"/>')
    p.append(f'<path d="M{bx + 60} {waterline - hh - 660} v-120 M{bx + 30} {waterline - hh - 740} h60" stroke="#c9d3de" stroke-width="8"/>')
    return ''.join(p)


def gantry(x, quay, rnd, h=1250, color='#e9a21a'):
    """Ship-to-shore container crane."""
    legw = 260
    p = [f'<g stroke="{color}" stroke-width="22" fill="none" stroke-linejoin="round">']
    p.append(f'<path d="M{x} {quay} L{x + 40} {quay - h} M{x + legw} {quay} L{x + legw - 40} {quay - h}"/>')
    for i in range(1, 6):
        yy = quay - h * i / 6
        p.append(f'<path d="M{x + 40 * i / 6} {yy} L{x + legw - 40 * i / 6} {yy}"/>')
    p.append(f'<path d="M{x} {quay} L{x + legw - 40} {quay - h * .5} M{x + legw} {quay} L{x + 40} {quay - h * .5}" stroke-width="12"/>')
    p.append('</g>')
    # boom over the water and back-reach
    p.append(f'<rect x="{x - 900}" y="{quay - h - 40}" width="{legw + 1250}" height="60" fill="{color}"/>')
    p.append(f'<g stroke="{color}" stroke-width="10">' + ''.join(
        f'<path d="M{x - 900 + i * 90} {quay - h - 40} l45 60"/>' for i in range(0, int((legw + 1250) / 90))) + '</g>')
    p.append(f'<path d="M{x + legw / 2} {quay - h - 360} L{x - 880} {quay - h - 40} M{x + legw / 2} {quay - h - 360} L{x + legw + 330} {quay - h - 40}" '
             f'stroke="#55616e" stroke-width="10"/>')
    p.append(f'<rect x="{x + legw / 2 - 30}" y="{quay - h - 380}" width="60" height="360" fill="{color}"/>')
    p.append(f'<rect x="{x - 40}" y="{quay - h - 160}" width="180" height="120" fill="#f4f6f8" stroke="{color}" stroke-width="8"/>')
    tx = x - rnd.randint(250, 750)
    p.append(f'<rect x="{tx}" y="{quay - h + 20}" width="110" height="50" fill="#33414f"/>')
    p.append(f'<path d="M{tx + 30} {quay - h + 70} V{quay - h + 520} M{tx + 80} {quay - h + 70} V{quay - h + 520}" stroke="#33414f" stroke-width="5"/>')
    p.append(f'<rect x="{tx - 10}" y="{quay - h + 520}" width="130" height="24" fill="#33414f"/>')
    return ''.join(p)


def water(top, bottom, rnd, c1, c2, reflect=''):
    p = [f'<rect x="0" y="{top}" width="{W}" height="{bottom - top}" fill="url(#sea)"/>']
    if reflect:
        p.append(reflect)
    p.append('<g stroke="#ffffff" stroke-linecap="round">')
    for _ in range(420):
        y = rnd.uniform(top + 10, bottom)
        k = (y - top) / (bottom - top)
        w = 30 + 220 * k
        x = rnd.uniform(-50, W)
        p.append(f'<path d="M{x:.0f} {y:.0f}h{w:.0f}" stroke-opacity="{0.06 + 0.18 * rnd.random():.2f}" stroke-width="{2 + 4 * k:.1f}"/>')
    p.append('</g>')
    return ''.join(p)


def mombasa():
    rnd = random.Random(7)
    defs = [grad('sky', [(0, '#0b2a52'), (.45, '#2d5f99'), (.78, '#f2b06b'), (1, '#ffd9a0')]),
            grad('sea', [(0, '#1d4f7a'), (.5, '#123a5c'), (1, '#0a2238')]),
            grad('hill', [(0, '#2f5a4a'), (1, '#1d3b31')]),
            grad('quay', [(0, '#9aa3ab'), (1, '#6c757d')])]
    horizon = 1180
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
         f'aria-label="Illustration: container port at Mombasa, Kenya, with ship-to-shore cranes and a container ship at berth">'
         f'<defs>{"".join(defs)}<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4d6"/>'
         f'<stop offset=".35" stop-color="#ffd48a" stop-opacity=".9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>']
    p.append(f'<rect width="{W}" height="{horizon}" fill="url(#sky)"/>')
    p.append('<circle cx="2900" cy="1010" r="520" fill="url(#sun)"/><circle cx="2900" cy="1040" r="95" fill="#fff6e0"/>')
    # clouds
    for _ in range(14):
        cx, cy = rnd.uniform(0, W), rnd.uniform(150, 650)
        p.append(f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{rnd.uniform(220, 520):.0f}" ry="{rnd.uniform(18, 40):.0f}" fill="#ffffff" opacity="{rnd.uniform(.08, .22):.2f}"/>')
    # far shore: green hills of the mainland with low buildings
    p.append(f'<path d="M0 {horizon - 120} Q600 {horizon - 260} 1200 {horizon - 150} T2400 {horizon - 170} T3840 {horizon - 140} V{horizon} H0Z" fill="url(#hill)" opacity=".85"/>')
    for _ in range(90):
        bx = rnd.uniform(0, W)
        bh = rnd.uniform(20, 70)
        p.append(f'<rect x="{bx:.0f}" y="{horizon - 60 - bh:.0f}" width="{rnd.uniform(30, 90):.0f}" height="{bh + 60:.0f}" fill="#e8e1d3" opacity=".55"/>')
    # container yard on the far quay
    p.append(f'<rect x="0" y="{horizon - 40}" width="{W}" height="40" fill="#5d6670"/>')
    for i in range(12):
        p.append(f'<g opacity=".8">{stack(60 + i * 320, horizon - 40, 4, rnd.randint(2, 4), 60, 28, rnd, gap=3)}</g>')
    quay = 1560
    p.append(water(horizon, H, rnd, '#1d4f7a', '#0a2238',
                   '<ellipse cx="2900" cy="1300" rx="380" ry="240" fill="#ffd48a" opacity=".18"/>'))
    # quay (foreground) on the left, ship berthed along it
    p.append(f'<path d="M0 {quay} H2550 L2620 {quay + 60} H0Z" fill="url(#quay)"/>')
    p.append(f'<rect x="0" y="{quay + 60}" width="2620" height="40" fill="#3d454d"/>')
    for i in range(0, 2550, 160):
        p.append(f'<rect x="{i + 40}" y="{quay + 66}" width="60" height="28" fill="#1e2329"/>')
    # ship
    p.append(ship(380, quay - 20, 2850, '', rnd))
    # cranes along the quay
    for i, cx in enumerate([620, 1260, 1900]):
        p.append(gantry(cx, quay, rnd, h=900 + 40 * (i % 2), color=['#e9a21a', '#d9481f', '#e9a21a'][i]))
    # tug boat
    tx, ty = 3200, 1850
    p.append(f'<path d="M{tx} {ty} h360 l-40 70 h-290 z" fill="#c0392b"/><rect x="{tx + 90}" y="{ty - 90}" width="150" height="90" fill="#f4f6f8"/>'
             f'<rect x="{tx + 110}" y="{ty - 72}" width="110" height="26" fill="#24384f"/><rect x="{tx + 170}" y="{ty - 160}" width="30" height="70" fill="#1b2633"/>'
             f'<path d="M{tx - 60} {ty + 60} q 60 20 140 0" stroke="#fff" stroke-opacity=".5" stroke-width="6" fill="none"/>')
    # caption plate
    p.append(caption('PORT OF MOMBASA · KENYA'))
    p.append('</svg>')
    return ''.join(p)


def mogadishu():
    rnd = random.Random(11)
    defs = [grad('sky', [(0, '#3d7fc6'), (.6, '#8cc3ec'), (1, '#e9f5fb')]),
            grad('sea', [(0, '#2fb3b8'), (.35, '#1b8aa3'), (1, '#0c4f6e')]),
            grad('quay', [(0, '#b9b2a3'), (1, '#8d8677')]),
            grad('sand', [(0, '#efe0bd'), (1, '#d9c495')])]
    horizon = 1080
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
         f'aria-label="Illustration: the port of Mogadishu, Somalia, with ships at berth in front of the white city on the Indian Ocean">'
         f'<defs>{"".join(defs)}</defs>']
    p.append(f'<rect width="{W}" height="{horizon}" fill="url(#sky)"/>')
    for _ in range(10):
        cx, cy = rnd.uniform(0, W), rnd.uniform(120, 520)
        p.append(f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{rnd.uniform(200, 460):.0f}" ry="{rnd.uniform(26, 60):.0f}" fill="#ffffff" opacity="{rnd.uniform(.35, .7):.2f}"/>')
    # the white city on the shore
    p.append(f'<path d="M0 {horizon - 30} H{W} V{horizon} H0Z" fill="url(#sand)"/>')
    x = 0
    while x < W:
        bw = rnd.uniform(70, 190)
        bh = rnd.uniform(60, 260)
        col = rnd.choice(['#ffffff', '#f7f4ee', '#efe9de', '#f9f6f0', '#e8e3d8'])
        p.append(f'<rect x="{x:.0f}" y="{horizon - 30 - bh:.0f}" width="{bw:.0f}" height="{bh:.0f}" fill="{col}" stroke="#d9d2c3" stroke-width="2"/>')
        for wy in range(int(horizon - 10 - bh), int(horizon - 50), 42):
            for wx in range(int(x + 12), int(x + bw - 20), 34):
                p.append(f'<rect x="{wx}" y="{wy}" width="14" height="18" fill="#5b7b94" opacity=".55"/>')
        x += bw + rnd.uniform(-10, 14)
    # mosque dome and minarets, lighthouse
    p.append(f'<path d="M1500 {horizon - 290} a120 120 0 0 1 240 0 z" fill="#f4f1ea" stroke="#d6cfbf" stroke-width="3"/>'
             f'<rect x="1500" y="{horizon - 290}" width="240" height="260" fill="#f7f4ee"/>'
             f'<rect x="1440" y="{horizon - 520}" width="34" height="490" fill="#fbf9f4"/><path d="M1440 {horizon - 520} l17 -60 17 60z" fill="#2a8f5c"/>'
             f'<rect x="1766" y="{horizon - 520}" width="34" height="490" fill="#fbf9f4"/><path d="M1766 {horizon - 520} l17 -60 17 60z" fill="#2a8f5c"/>'
             f'<path d="M1612 {horizon - 410} v-40" stroke="#2a8f5c" stroke-width="8"/>')
    p.append(f'<path d="M3500 {horizon - 30} L3530 {horizon - 470} H3590 L3620 {horizon - 30}Z" fill="#ffffff" stroke="#d6cfbf" stroke-width="3"/>'
             f'<rect x="3520" y="{horizon - 520}" width="80" height="50" fill="#33414f"/><path d="M3510 {horizon - 520} h100 l-50 -50z" fill="#c0392b"/>'
             f'<rect x="3530" y="{horizon - 330}" width="60" height="40" fill="#c0392b"/>')
    p.append(water(horizon, H, rnd, '#2fb3b8', '#0c4f6e'))
    # breakwater and quay
    quay = 1500
    p.append(f'<path d="M1100 {quay} H{W} V{quay + 90} H1050Z" fill="url(#quay)"/>')
    p.append(f'<rect x="1050" y="{quay + 90}" width="{W}" height="36" fill="#5b5548"/>')
    for i in range(1100, W, 170):
        p.append(f'<rect x="{i}" y="{quay + 96}" width="70" height="24" fill="#2c2a25"/>')
    # mobile harbour crane
    cx = 3000
    p.append(f'<rect x="{cx - 160}" y="{quay - 120}" width="320" height="120" fill="#33414f"/><rect x="{cx - 120}" y="{quay - 260}" width="240" height="140" fill="#e9a21a"/>'
             f'<path d="M{cx} {quay - 240} L{cx - 1150} {quay - 1100}" stroke="#e9a21a" stroke-width="44" stroke-linecap="round"/>'
             f'<path d="M{cx - 1150} {quay - 1100} V{quay - 560}" stroke="#33414f" stroke-width="6"/>'
             f'<rect x="{cx - 1210}" y="{quay - 560}" width="120" height="56" fill="#1f5fae"/>')
    # general cargo ship + a smaller feeder
    p.append(ship(1180, quay - 20, 2200, '', rnd, hull='#20364f', boot='#8e2f2f', bridge_at=.8))
    p.append(f'<g transform="translate(120 1760) scale(.55)">{ship(0, 0, 1500, "", random.Random(3), hull="#7a1f1f", boot="#2c2a25", bridge_at=.78)}</g>')
    # small fishing boats
    for bx in [420, 720, 3300]:
        p.append(f'<path d="M{bx} 1960 h200 l-30 40 h-150 z" fill="#ffffff"/><path d="M{bx + 20} 1960 h160" stroke="#1f5fae" stroke-width="10"/>'
                 f'<path d="M{bx + 100} 1960 V1850" stroke="#5b5548" stroke-width="6"/>')
    p.append(caption('PORT OF MOGADISHU · SOMALIA'))
    p.append('</svg>')
    return ''.join(p)


def caption(text):
    return (f'<g opacity=".92"><rect x="80" y="{H - 170}" width="{60 + len(text) * 34}" height="96" rx="16" fill="#0a1f3c" opacity=".72"/>'
            f'<text x="120" y="{H - 106}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="44" letter-spacing="6" fill="#ffffff">{text}</text></g>')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in [('mombasa', mombasa), ('mogadishu', mogadishu)]:
        path = os.path.join(OUT, f'port-of-{name}.svg')
        with open(path, 'w') as f:
            f.write(fn())
        print(path, os.path.getsize(path))
