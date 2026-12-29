"""Ten ideas for the icon, drawn with the shapes and the colours of the game (js/render/block.js, js/config.js). python3 icone.py FOLDER : one SVG each, 1024 x 1024, no round corners (the phone cuts them)."""
import math, os, sys
INK = '#2b0f3a'
L = dict(a='#ff9f14', b='#ec8300', side='#8a4a00', rim='#ffe42e'); R = dict(a='#12c4ea', b='#00a3cc', side='#06505f', rim='#3dffcf'); W = dict(a='#ffffff', b='#e9e2f2', side='#6d5a80', rim='#ffffff')
n = [0]
def uid(): n[0] += 1; return f'i{n[0]}'
def poly(P, fill, extra=''): return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in P)}" fill="{fill}" {extra}/>'
def sq(cx, cy, h, r, fill, extra=''): return f'<rect x="{cx-h:.1f}" y="{cy-h:.1f}" width="{2*h:.1f}" height="{2*h:.1f}" rx="{r:.1f}" fill="{fill}" {extra}/>'
def arrow(s, k=1.0, fill='#fff', ink=INK):
    def P(y0, w, t, g):
        d = .15; q = [(-w, y0), (-w, y0-t), (0, y0-t-d), (w, y0-t), (w, y0), (0, y0-d)]
        if g: q = [(x*1.13, y+(.045 if y > .2 else -.055)) for x, y in q]
        return [(x*s*k, -(y*k + (1-k)*.30)*s) for x, y in q]
    return (poly(P(.375, .3525, .17, 1), ink) if ink else '') + poly(P(.36, .324, .145, 0), fill)
def face(s, c, k=1.0):
    """The front of a block, side s, centred on 0,0; arrow at the top, pointing down."""
    h = s/2; i = uid(); u = h*.86
    return (sq(0, 0, h, .15*s, c['rim']) + f'<clipPath id="{i}">{sq(0,0,u,.105*s,"#000")}</clipPath><g clip-path="url(#{i})">' + sq(0, 0, u, 0, c['a']) + poly([(-u, -u), (u, -u), (u, u)], c['b']) + '</g>' + arrow(s*.94, k))
def body(s, c, dx, dy, k=1.0, ink=True):
    """A block with its depth: dx, dy = how far the back is, in sides (on the screen)."""
    N = 26 if dx or dy else 0; o = ''; st = [1-i/N for i in range(N+1)] if N else [0]
    if ink: o += ''.join(sq(dx*s*q, dy*s*q, s*.612, .235*s, INK) for q in st)
    o += ''.join(sq(dx*s*q, dy*s*q, s*.565, .205*s, c['rim']) for q in st)
    o += ''.join(sq(dx*s*q, dy*s*q, s*.5, .15*s, c['side']) for q in st[:-1])
    return o + face(s, c, k)
def at(x, y, rot, inner): return f'<g transform="translate({x:.1f} {y:.1f}) rotate({rot})">{inner}</g>'
def split(s, c, dx, dy, ang, gap, turn, k=1.0, c2=None):
    """The block cut in two along a line (ang: degrees from upright), the halves moved apart and turned. c2: colour of the second half."""
    o = ''; ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang)); u, v = (sa, -ca), (ca, sa); B = 2*s      # u: along the cut, v: across it
    for side, col in ((-1, c), (1, c2 or c)):
        i = uid(); P = [(u[0]*B, u[1]*B), (-u[0]*B, -u[1]*B), (-u[0]*B+v[0]*B*side, -u[1]*B+v[1]*B*side), (u[0]*B+v[0]*B*side, u[1]*B+v[1]*B*side)]
        e = s*.028; edge = poly([(u[0]*B, u[1]*B), (-u[0]*B, -u[1]*B), (-u[0]*B+v[0]*e*side, -u[1]*B+v[1]*e*side), (u[0]*B+v[0]*e*side, u[1]*B+v[1]*e*side)], '#fff')
        j = uid()
        o += f'<g transform="translate({v[0]*gap*side:.1f} {v[1]*gap*side:.1f}) rotate({turn*side})"><clipPath id="{i}">{poly(P, "#000")}</clipPath><g clip-path="url(#{i})">{body(s, col, dx, dy, k)}<clipPath id="{j}">{sq(0,0,s*.5,.15*s,"#000")}</clipPath><g clip-path="url(#{j})">{edge}</g></g></g>'
    return o
def blade(length, w, glow='#12c4ea'):
    """The cut as it is in the game: one ribbon, thin at both ends."""
    f = lambda q, l: f'M0,{-l/2:.1f} Q{q:.1f},0 0,{l/2:.1f} Q{-q:.1f},0 0,{-l/2:.1f}Z'
    return f'<path d="{f(w*1.75, length*1.04)}" fill="{INK}"/><path d="{f(w*1.25, length)}" fill="{glow}"/><path d="{f(w*.62, length*.95)}" fill="#fff"/>'
def bits(P): return ''.join(f'<rect x="{x-s/2}" y="{y-s/2}" width="{s}" height="{s}" fill="{c}" transform="rotate({r} {x} {y})"/>' for x, y, s, c, r in P)
def rays(cx, cy, k, a, b, turn=0): return f'<rect width="1024" height="1024" fill="{a}"/>' + ''.join(poly([(cx, cy)] + [(cx+1600*math.cos(math.radians(turn+360/k*(i+q))), cy+1600*math.sin(math.radians(turn+360/k*(i+q)))) for q in (0, .5)], b) for i in range(k))
def stripes(a, b, w, ang=-35): return f'<rect width="1024" height="1024" fill="{a}"/><g transform="rotate({ang} 512 512)">' + ''.join(f'<rect x="-600" y="{y}" width="2300" height="{w}" fill="{b}"/>' for y in range(-700, 1800, 2*w)) + '</g>'
def lane(vx, vy, half, bottom=1024, c='#0b0714', edge='#fff', w=20, inner='#5b2b8c', top=0.03):
    """The black lane going to the far end, with its two white edges."""
    f = lambda x, t: (vx+(x)*half*t, vy+(bottom-vy)*t); T = 1.25; o = poly([f(-1, top), f(1, top), f(1, T), f(-1, T)], c)
    for x in (-.5, 0, .5): e = .012; o += poly([f(x-e*.4, top), f(x+e*.4, top), f(x+e, T), f(x-e, T)], inner)
    for t in (.10, .19, .34, .62, 1.05): o += poly([f(-1, t), f(1, t), f(1, t*1.028), f(-1, t*1.028)], inner)
    for x in (-1, 1): e = w/half; o += poly([f(x*(1+e), top), f(x, top), f(x, T), f(x*(1+e*1.6), T)], edge)
    return o
BG = lambda c: f'<rect width="1024" height="1024" fill="{c}"/>'

def il_taglio(c=L, a='#6a1fd0', b='#8a35f2', glow='#12c4ea', p=('#ffe42e', '#ff8a00')):
    return rays(512, 512, 14, a, b, 6) + at(520, 528, 12, split(500, c, -.12, -.15, 0, 70, 9)) + at(512, 512, 12, blade(1030, 64, glow)) + bits([(212, 66, 46, p[0], 20), (900, 860, 62, p[1], 32), (884, 150, 40, '#fff', 12), (128, 880, 42, '#fff', 40), (300, 938, 28, p[0], 10), (744, 82, 30, p[0], 25)])
AZ = ('#3dffcf', '#12c4ea')
def taglio_azzurro(): return il_taglio(R, glow='#ff8a00', p=AZ)
def taglio_azzurro_rosa(): return il_taglio(R, '#ff2f8e', '#ff57a6', '#ffe42e', ('#3dffcf', '#ffe42e'))
def taglio_azzurro_arancio(): return il_taglio(R, '#ff8a00', '#ffa31f', '#ff2f8e', ('#3dffcf', '#ff2f8e'))
def due_cubi():
    return stripes('#ff2f8e', '#ff57a6', 92, -28) + at(664, 366, 10, body(392, R, .13, -.13)) + at(384, 640, -10, body(474, L, -.12, -.12))
def corridoio():
    o = BG('#d92bff'); vx, vy = 512, 300
    for t, c in ((1.42, '#a312d6'), (1.12, '#d92bff'), (.80, '#7d0fb0'), (.60, '#d92bff'), (.40, '#5a0a86'), (.28, '#1a0626')): h = 760*t; o += f'<rect x="{vx-h/2:.0f}" y="{vy-h*.5:.0f}" width="{h:.0f}" height="{h:.0f}" fill="{c}"/>'
    return o + lane(vx, vy, 640, w=30, inner='#ff2f8e') + at(512, 628, 0, body(430, L, 0, -.15))
def meta():
    return BG('#ff8a00') + poly([(712, -10), (1034, -10), (1034, 1034), (312, 1034)], '#00b0dc') + at(512, 512, 0, split(610, R, 0, 0, 21, 20, 0, 1.0, L)) + poly([(684, -10), (740, -10), (340, 1034), (284, 1034)], '#fff')
def il_cubo():
    return BG('#ffe42e') + sq(512, 512, 432, 150, '#ff9f14') + (lambda i: f'<clipPath id="{i}">{sq(512,512,432,150,"#000")}</clipPath><g clip-path="url(#{i})">{poly([(80,80),(944,80),(944,944)],"#ec8300")}</g>')(uid()) + at(512, 720, 0, arrow(1000, 1.0))
def cubo_tagliato():
    def half(side, a, b, rim):
        i = uid(); cut = [(632, -80), (392, 1104)]; far = 1100*side; P = cut + [(cut[1][0]+far, 1104), (cut[0][0]+far, -80)]; j = uid()
        return f'<g transform="translate({26*side} {-34*side})"><clipPath id="{i}">{poly(P, "#000")}</clipPath><g clip-path="url(#{i})"><rect x="-80" y="-80" width="1184" height="1184" fill="{rim}"/><clipPath id="{j}">{sq(512,512,424,150,"#000")}</clipPath><g clip-path="url(#{j})">{sq(512,512,430,0,a)}{poly([(80,80),(944,80),(944,944)],b)}</g>{at(512, 730, 0, arrow(1040))}</g></g>'
    return BG('#12071c') + half(-1, '#ff9f14', '#ec8300', '#ffe42e') + half(1, '#12c4ea', '#00a3cc', '#3dffcf') + poly([(660, -80), (604, -80), (364, 1104), (420, 1104)], '#fff')
def tunnel():
    o = BG('#14061f')
    for i, c in enumerate(('#7a1cff', '#14061f', '#ff2f8e', '#14061f', '#7a1cff', '#14061f', '#ff2f8e')): h = 660*(.80**i); o += at(512, 512, 45-i*7.5, sq(0, 0, h, h*.2, c))
    return o + at(512, 512, 0, body(410, L, 0, 0))
def bianco_nero():
    return rays(512, 512, 16, '#0b0711', '#ffffff', 5) + at(512, 512, -9, body(560, L, -.10, -.13))
def lettera():
    # a P whose hole is the block
    P = 'M262,150 h330 a262,262 0 0 1 0,524 h-110 v206 h-220 Z'
    return stripes('#00b0dc', '#19c3ec', 104, -35) + f'<g stroke-linejoin="round"><path d="{P}" fill="{INK}" stroke="{INK}" stroke-width="96" transform="translate(-26 30)"/><path d="{P}" fill="#fff" stroke="{INK}" stroke-width="58"/><path d="{P}" fill="#fff" stroke="#fff" stroke-width="10"/></g>' + at(566, 412, 0, body(262, L, 0, 0, 1.0))
def raffica():
    o = BG('#2a0a55') + ''.join(poly([(860, 120)] + [(860+1700*math.cos(math.radians(a+q)), 120+1700*math.sin(math.radians(a+q))) for q in (0, 9)], '#43128a') for a in range(80, 210, 18))
    dark = lambda c, k: dict(a=mix(c['a'], '#150722', k), b=mix(c['b'], '#150722', k), side=mix(c['side'], '#150722', k), rim=mix(c['rim'], '#150722', k*.75))
    for x, y, s, c, r, k in ((842, 150, 92, L, 0, .55), (770, 232, 134, R, 0, .42), (678, 352, 204, L, 0, .22), (574, 500, 320, R, 180, 0), (356, 694, 520, L, 0, 0)): o += at(x, y, 0, f'<g transform="rotate({r})">{body(s, dark(c, k) if k else c, .13*(-1 if r else 1), -.14*(-1 if r else 1))}</g>')
    return o
def mix(a, b, k): A, B = ([int(x[i:i+2], 16) for i in (1, 3, 5)] for x in (a, b)); return '#%02x%02x%02x' % tuple(round(p+(q-p)*k) for p, q in zip(A, B))
ALL = [('il-taglio', il_taglio), ('due-cubi', due_cubi), ('corridoio', corridoio), ('meta-e-meta', meta), ('il-cubo', il_cubo), ('cubo-tagliato', cubo_tagliato), ('tunnel', tunnel), ('bianco-e-nero', bianco_nero), ('la-p', lettera), ('raffica', raffica), ('taglio-azzurro', taglio_azzurro), ('taglio-azzurro-rosa', taglio_azzurro_rosa), ('taglio-azzurro-arancio', taglio_azzurro_arancio)]
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for k, (name, f) in enumerate(ALL): open(f'{sys.argv[1]}/{k+1:02d}-{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{f()}</svg>')
