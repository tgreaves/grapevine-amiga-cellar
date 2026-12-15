"""Prototype renderer for Grapevine issues 1-4 (single-program text diskmags by Monty Python).
Works on decrunched memory images (addresses are absolute, from address 0).
usage: python3 -I gv14render.py [outdir]
Writes gv14-<issue>-*.png. Analysis tool only."""
import sys, struct, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools'))
import png

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gv14unpack
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
# The four executables, extracted from adf/grapevineN-1.adf (e.g. with tools/adf.py) into one folder.
EXE_DIR = os.environ.get('GV14_EXE_DIR', '.')
_cache = {}

def mem(i):
    """The unpacked program of issue i as a memory image from address 0 (gv14unpack, no emulation)."""
    if i not in _cache:
        load, image, _entry = gv14unpack.unpack(open(os.path.join(EXE_DIR, '%d.exe' % i), 'rb').read())
        buf = bytearray(0x80000)
        buf[load:load + len(image)] = image
        _cache[i] = bytes(buf)
    return _cache[i]
def words(d, a, n): return list(struct.unpack('>%dH' % n, d[a:a + 2 * n]))
def rgb(c): return ((c >> 8 & 15) * 17, (c >> 4 & 15) * 17, (c & 15) * 17)

# ---------------------------------------------------------------- per-issue tables
# Issues 1/2: plasma + 1-plane text.  Issues 3/4: 1-bit moire (dual playfield) + 3-plane text.
CFG = {
 1: dict(kind='plasma', text=0x5e886, font=0x60b18, fstride=120, nglyph=60, pitch=17,
         sine=0x5e436, coef=0x5e38a, ncoef=6, coefsets=13, coef0=12, postmul=16,
         paltab=0x5e33c, npal=6, pal0=0x5e23c, textcol=0x5e21c,
         pics=[('intro1', 0x66a58, 44, 5, 279, 0x5e098, None),
               ('intro2', 0x61298, 26, 4, 216, 0x5e0d8, (64, 31))],
         intro2pals=[0x5e0d8, 0x5e0f8, 0x5e118, 0x5e138, 0x5e198, 0x5e178, 0x5e158]),
 2: dict(kind='plasma', text=0x40230, font=0x42c18, fstride=126, nglyph=63, pitch=16,
         sine=0x3fde0, coef=0x3fd1a, ncoef=7, coefsets=13, coef0=12, postmul=None,
         paltab=0x3fcc0, npal=9, pal0=0x3fc20, textcol=0x3fb40,
         pics=[('intro1', 0x59a40, 44, 4, 277, 0x3f99c, None),
               ('intro2a', 0x50300, 32, 5, 121, 0x3f95c, (48, 13)),
               ('intro2b', 0x54ea0, 32, 5, 121, 0x3f95c, (48, 134)),
               ('end', 0x433f8, 40, 5, 265, 0x3f9bc, (16, 0))]),
 3: dict(kind='moire', text=0x4334c, font=0x47a1c, fstride=118, nglyph=59, pitch=16,
         coef=0x41698, coef0=8, lissa=0x42f46, masks=[0x4903c, 0x4933c, 0x4963c, 0x4993c],
         pf1=[0x444, 0xadf, 0x000, 0x5bf, 0x08d, 0x05a, 0x036, 0x023],
         pics=[('introA', 0x58f34, 40, 4, 256, 0x63034, None),
               ('introB', 0x4c734, 40, 5, 256, 0x62ff4, None),
               ('endstrip', 0x49c3c, 40, 5, 55, 0x62ff4, None)]),
 4: dict(kind='moire', text=0x225d4, font=0x270f0, fstride=120, nglyph=60, pitch=17,
         coef=0x20920, coef0=8, lissa=0x221ce, masks=[0x28770, 0x28a70, 0x28d70, 0x29070],
         pf1=[0x444, 0xeee, 0xccc, 0xaaa, 0x888, 0x666, 0x444, 0x222],
         pics=[('introA', 0x42370, 40, 4, 256, 0x4c4b0, None),
               ('introB', 0x35b70, 40, 5, 256, 0x4c470, None),
               ('end', 0x29370, 40, 5, 256, 0x4c430, None)]),
}

def interleaved(d, base, bpr, planes, rows):
    """row-interleaved planar bitmap (row: plane0 .. planeN-1, bpr bytes each) -> rows of indices"""
    out = []
    for y in range(rows):
        r = [0] * (bpr * 8)
        for p in range(planes):
            a = base + (y * planes + p) * bpr
            for bx in range(bpr):
                b = d[a + bx]
                if b:
                    for k in range(8):
                        if b & (0x80 >> k): r[bx * 8 + k] |= 1 << p
        out.append(r)
    return out

def save(name, idx, pal, scale=1, w=None):
    rows = []
    for r in idx:
        line = bytearray()
        for v in r: line += bytes(pal[v] if isinstance(pal[v], tuple) else rgb(pal[v])) * scale
        for _ in range(scale): rows.append(bytes(line))
    png.write(os.path.join(OUT, name), len(idx[0]) * scale, len(idx) * scale, rows)

# visible part of the 352-px bitmap in issues 1-4 text screens (DIW $2272-$39C6, DDFSTRT $28, scroll 12):
VIS_X0, VIS_W = 5, 340      # bitmap columns 5..344
VIS_ROWS = 277              # bitmap rows 0..276 (lines 35..311)

# ---------------------------------------------------------------- text pages
def pages(i):
    d = mem(i); c = CFG[i]; a = c['text']
    assert d[a:a + 2] == b'xx'
    starts = []; p = a + 1                     # pointer sits on the 2nd 'x' of the leading "xx"
    while d[p + 1] != 0x78:                    # next page exists unless 'x' follows the end 'x'
        s = p + 2; e = d.index(b'x', s); starts.append((s, e)); p = e
    return starts

def layout(i, s, e):
    """-> list of (x, y, glyph) as the original renderer places them (x,y in the 352x279 bitmap)"""
    d = mem(i); c = CFG[i]; out = []; line = 0; p = s
    while p < e:
        q = p
        while d[q] >= 0x20: q += 1          # line length: bytes >= $20 up to the control byte ('x' counts too)
        n = q - p; d1 = 20 - n; col = 1
        while d[p] >= 0x20 and d[p] != 0x78:
            ch = d[p]; ch = 0x20 if ch == 0x61 else ch
            out.append((8 + 16 * col + 8 * d1, 8 + c['pitch'] * line, ch - 0x20)); col += 1; p += 1
        if p >= e or d[p] == 0x78: break
        line += 1; p += 1                     # any byte < $20 (LF, NUL) starts a new line
    return out

def glyph1(i, g):
    """1-plane 16x16 glyph (issues 1/2): rows of 0/1"""
    d = mem(i); c = CFG[i]; out = []
    for r in range(16):
        a = c['font'] + r * c['fstride'] + 2 * g
        w = d[a] << 8 | d[a + 1]
        out.append([(w >> (15 - k)) & 1 for k in range(16)])
    return out

def glyph3(i, g):
    """3-plane 16x16 glyph (issues 3/4), font rows interleaved p0,p1,p2"""
    d = mem(i); c = CFG[i]; out = []
    for r in range(16):
        row = [0] * 16
        for p in range(3):
            a = c['font'] + (r * 3 + p) * c['fstride'] + 2 * g
            w = d[a] << 8 | d[a + 1]
            for k in range(16):
                if w >> (15 - k) & 1: row[k] |= 1 << p
        out.append(row)
    return out

# ---------------------------------------------------------------- backgrounds
def plasma(i, setno):
    d = mem(i); c = CFG[i]; sin = struct.unpack('>512H', d[c['sine']:c['sine'] + 1024])
    k = words(d, c['coef'] + setno * 2 * c['ncoef'], c['ncoef'])
    post = c['postmul'] if c['postmul'] else k[6]
    img = [[0] * 352 for _ in range(279)]
    for y in range(278):                     # rows 0..277 are drawn; row 278 stays clear
        sy = sin[(y * k[3]) & 511] + sin[(y * k[4]) & 511] + sin[(y * k[5]) & 511]
        for x in range(352):
            v = sin[(x * k[0]) & 511] + sin[(x * k[1]) & 511] + sin[(x * k[2]) & 511] + sy
            img[y][x] = (((v * post) & 0xFFFF) >> 11) & 15
    return img

def cycled(d, pal, step):
    """colours 1..15 after `step` (>=15) cycle steps from palette table pal: COLORn = T[(15-n-step) mod 16]"""
    T = words(d, pal, 16)
    return [0] + [T[(15 - n - step) % 16] for n in range(1, 16)]

def moire_pattern(i, setno):
    d = mem(i); c = CFG[i]
    m1, m2, sc, tab = struct.unpack('>HHHI', d[c['coef'] + 10 * setno:c['coef'] + 10 * setno + 10])
    sin = struct.unpack('>512H', d[tab:tab + 1024])
    bits = bytearray(352 * 347)
    for y in range(347):
        sy = sin[((y + 0x6d) * m2) & 511]
        for x in range(352):
            v = sin[((x + 0x50) * m1) & 511] + sy
            bits[y * 352 + x] = (((v * sc) & 0xFFFF) >> 11) & 1
    return bits

def lissa(i, frame):
    d = mem(i); t = struct.unpack('>512H', d[CFG[i]['lissa']:CFG[i]['lissa'] + 1024])
    a, b, e, f = (5 * frame) & 511, (7 * frame) & 511, (8 * frame) & 511, (6 * frame) & 511
    return t[a] >> 2, t[b] >> 2, t[e] >> 2, t[f] >> 2      # x1, y1, x2, y2 (0..16)

# ---------------------------------------------------------------- screens
def text_screen_12(i, page, setno, step, tc_index=0):
    d = mem(i); c = CFG[i]
    bg = plasma(i, setno)
    s, e = pages(i)[page]
    pal_tab = [struct.unpack('>I', d[c['paltab'] + 4 * k:c['paltab'] + 4 * k + 4])[0] for k in range(c['npal'])]
    cols = cycled(d, c['pal0'], step)
    tcol = words(d, c['textcol'], 16)[tc_index]
    txt = [[0] * 352 for _ in range(279)]
    for x, y, g in layout(i, s, e):
        gl = glyph1(i, g)
        for r in range(16):
            for k in range(16):
                if gl[r][k] and 0 <= y + r < 279 and 0 <= x + k < 352: txt[y + r][x + k] = 1
    pal = cols + [tcol] * 16
    img = [[(bg[y][x] | 16 * txt[y][x]) for x in range(VIS_X0, VIS_X0 + VIS_W)] for y in range(VIS_ROWS)]
    return img, pal

def text_screen_34(i, page, setno, frame=40, flash=(0x000, 0x800, 0x080, 0x008)):
    d = mem(i); c = CFG[i]
    L = moire_pattern(i, setno)
    x1, y1, x2, y2 = lissa(i, frame)
    s, e = pages(i)[page]
    txt = [[0] * 352 for _ in range(279)]
    for x, y, g in layout(i, s, e):
        gl = glyph3(i, g)
        for r in range(16):
            for k in range(16):
                if 0 <= y + r < 279 and 0 <= x + k < 352: txt[y + r][x + k] = gl[r][k]
    # dual playfield: PF1 = text (colours 0-7, in front), PF2 = two moire layers (colours 9/10/11; 8 = transparent)
    pal = list(c['pf1']); pal[0] = flash[0]
    pal += [0, flash[1], flash[2], flash[3]]
    img = []
    n = len(L)
    for Y in range(VIS_ROWS):
        row = []
        for X in range(VIS_W):
            t = txt[Y][X + VIS_X0]
            if t: row.append(t); continue
            l1 = L[((Y + y1) * 352 + X + 2 + x1) % n]
            l2 = L[((Y + y2) * 352 + X + 17 - x2) % n]
            v = l1 | l2 << 1
            row.append(8 + v if v else 0)
        img.append(row)
    return img, pal

def fontsheet(i):
    c = CFG[i]; n = c['nglyph']; per = 20
    rows = (n + per - 1) // per
    img = [[0] * (per * 18) for _ in range(rows * 18)]
    for g in range(n):
        gl = glyph1(i, g) if c['kind'] == 'plasma' else glyph3(i, g)
        ox, oy = (g % per) * 18 + 1, (g // per) * 18 + 1
        for r in range(16):
            for k in range(16): img[oy + r][ox + k] = gl[r][k] if gl[r][k] else (8 if (r + k) % 2 else 0)
    if c['kind'] == 'plasma': pal = [0x000, 0xfff] + [0] * 6 + [0x222]
    else: pal = [0x000] + c['pf1'][1:] + [0x222]
    pal[0] = 0x000
    return img, pal

def masksheet(i):
    d = mem(i); c = CFG[i]
    img = [[0] * (4 * 136) for _ in range(48)]
    for s, base in enumerate(c['masks']):
        for r in range(48):
            for bx in range(16):
                b = d[base + r * 16 + bx]
                for k in range(8): img[r][s * 136 + bx * 8 + k] = 1 if b & (0x80 >> k) else 0
    return img, [0x000, 0xfff]

def pic(i, name):
    d = mem(i); c = CFG[i]
    for n, base, bpr, planes, rows, pal, pos in c['pics']:
        if n == name: return interleaved(d, base, bpr, planes, rows), words(d, pal, 32), pos
    raise KeyError(name)

if __name__ == '__main__':
    what = sys.argv[2:] or ['pics', 'fonts', 'pages']
    for i in (1, 2, 3, 4):
        c = CFG[i]
        if 'pics' in what:
            for n, *_ in c['pics']:
                img, pal, pos = pic(i, n)
                save('gv14-%d-%s.png' % (i, n), img, pal)
            if i == 1:  # the seven colourings of intro picture 2
                img, _, _ = pic(1, 'intro2'); d = mem(1)
                big = []
                for y, r in enumerate(img):
                    line = []
                    for k, pa in enumerate(c['intro2pals']):
                        P = words(d, pa, 16)
                        line += [rgb(P[v]) for v in r] + [(40, 40, 40)] * 4
                    big.append(line)
                rows = [b''.join(bytes(px) for px in l) for l in big]
                png.write(os.path.join(OUT, 'gv14-1-intro2-palettes.png'), len(big[0]), len(big), rows)
        if 'fonts' in what:
            img, pal = fontsheet(i); save('gv14-%d-font.png' % i, img, pal, 2)
            if c['kind'] == 'moire':
                img, pal = masksheet(i); save('gv14-%d-masks.png' % i, img, pal, 2)
        if 'pages' in what:
            P = pages(i); print('issue', i, 'pages', len(P))
            for pg in (0, 2):
                if c['kind'] == 'plasma':
                    img, pal = text_screen_12(i, pg, c['coef0'], 20)
                else:
                    img, pal = text_screen_34(i, pg, c['coef0'] - 1)
                save('gv14-%d-page%02d.png' % (i, pg), img, pal)
