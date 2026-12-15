"""Reference decrunchers for Grapevine issues 1-4 (self-booting crunched executables).

    unpack(exe_bytes) -> (load_address, image_bytes, entry_address)

Issues 1-3: "Double Action v1.0" by Vince of Tristar (LZ pass + byte RLE pass).
Issue 4:    "DEFJAM" cruncher (LZ with a 256-byte literal table + $89 RLE pass). The code it
            hands over to at $C0 is the program itself; there is no further crunched layer.
See gv14-crunchers.md for the format description and the evidence (stub addresses).
"""
import struct
from collections import Counter

U32 = lambda b, o: struct.unpack_from('>I', b, o)[0]


class FormatError(Exception):
    pass


def load_hunks(exe):
    """Minimal AmigaDOS load-file parser. Returns (list of hunk bytearrays, reloc list).
    Only HUNK_CODE/DATA/BSS/RELOC32/END/SYMBOL are expected in these files."""
    p = 0

    def L():
        nonlocal p
        v = U32(exe, p); p += 4; return v
    if L() != 0x3F3:
        raise FormatError('not a load file')
    while L():
        raise FormatError('resident library names not supported')
    n = L(); first = L(); last = L()
    sizes = [(L() & 0x3FFFFFFF) * 4 for _ in range(last - first + 1)]
    hunks, relocs, h = [], [], -1
    while p + 4 <= len(exe):
        t = L() & 0x3FFFFFFF
        if t in (0x3E9, 0x3EA):
            k = (L() & 0x3FFFFFFF) * 4
            hunks.append(bytearray(exe[p:p + k]) + bytearray(sizes[len(hunks)] - k)); p += k
        elif t == 0x3EB:
            L(); hunks.append(bytearray(sizes[len(hunks)]))
        elif t == 0x3EC:
            while True:
                c = L()
                if c == 0: break
                tgt = L()
                for _ in range(c): relocs.append((len(hunks) - 1, tgt, L()))
        elif t == 0x3F0:
            while True:
                c = L()
                if c == 0: break
                p += 4 * c + 4
        elif t == 0x3F2:
            pass
        else:
            raise FormatError(f'unexpected hunk type {t:#x}')
    return hunks, relocs


# ---------------------------------------------------------------- Double Action v1.0

# Stub prologue (hunk-relative to the stub base): DMA/INT off, drive select, LED bit, then the
# copy of the decruncher to $7F000. Bytes 0x0E/0x0F (DMACON value) differ between issues.
DA_PROLOGUE = bytes.fromhex('47f900dff000377c4000009a377c')
DA_SIGNATURE = b' Double Action v1.0 '

# Offset classes (bits, base). The decoder tree is identical apart from these and the four
# "length/class" leaves described in gv14-crunchers.md.
DA_VARIANTS = {
    # issue 1: three offset classes
    3: dict(classes=[(8, 2), (9, 0x102), (10, 0x302)]),
    # issues 2, 3: two offset classes
    2: dict(classes=[(7, 2), (8, 0x82)]),
}


class _EndOfStream(Exception):
    pass


class _DABits:
    """Backwards longword bit reader, MSB first, sentinel-terminated (lsl.l / roxl.l)."""

    def __init__(self, src, lo, hi):
        self.src, self.lo, self.pos = src, lo, hi - 4
        self.buf = U32(src, self.pos)     # first longword is used as is (contains its sentinel)

    def get(self, n):
        v = 0
        for _ in range(n):
            carry = self.buf >> 31
            self.buf = (self.buf << 1) & 0xFFFFFFFF
            if self.buf == 0:              # sentinel shifted out: refill
                if self.pos == self.lo:
                    raise _EndOfStream     # stub goes straight to the move/RLE passes
                self.pos -= 4
                w = U32(self.src, self.pos)
                carry, self.buf = w >> 31, ((w << 1) | 1) & 0xFFFFFFFF   # roxl.l, X=1
            v = ((v << 1) | carry) & 0xFFFF   # roxl.w #1,d6 (only the low word matters)
        return v


def _da_lz(packed, classes, out_len, st=None):
    """Decode the LZ pass. packed = the packed block (multiple of 4). Returns out_len bytes."""
    out = bytearray(out_len)
    p = out_len                            # a2, written with predecrement
    bits = _DABits(packed, 0, len(packed))
    three = len(classes) == 3
    st = Counter() if st is None else st

    def literals(n):                       # n literal bytes, n in 1..65536
        nonlocal p
        st['lit_bytes'] += n; st['max_lit_run'] = max(st['max_lit_run'], n)
        for _ in range(n):
            p -= 1; out[p] = bits.get(8)

    def match(length, cls):
        nonlocal p
        nb, base = classes[cls]
        off = bits.get(nb) + base
        st[f'match_len{min(length, 11)}'] += 1; st[f'class{cls}'] += 1
        if p + off > out_len: raise FormatError('match source above the output')
        for _ in range(length):
            p -= 1; out[p] = out[p + off]

    def sel():                             # 0x164 (issue 1) / 0x16e+ (issues 2, 3)
        if bits.get(1) == 0: return 0
        if not three: return 1
        return 1 if bits.get(1) == 0 else 2

    def literal_run(c):                    # c from the 3-bit code: c+1 bytes, then group bit
        literals(c + 1)
        return 7 if bits.get(1) else 6

    try:
        group = None
        while True:
            if group is None:
                c = bits.get(3)
                if c < 6:
                    group = literal_run(c); continue
                group = c
            g = bits.get(2)
            if group == 6:
                if g == 0: match(2, 0)
                elif g == 1: match(2, 1)
                elif g == 2: match(4, sel() if three else 0)
                else:                      # longer literal runs
                    if bits.get(1) == 0:
                        group = literal_run(bits.get(3) + 6); continue      # 7..14 bytes
                    wide = bits.get(1); n = bits.get(16 if wide else 10)
                    st['lit16' if wide else 'lit10'] += 1; st['lit_count0'] += n == 0
                    literals(n if n else 0x10000)                           # 0 means 65536
                    group = 7 if bits.get(1) else 6; continue
            else:                          # group 7
                if g < 3:
                    if three: match(3, g)
                    else: match(3, 0) if g == 0 else match(3 if g == 1 else 4, 1)
                else:
                    h = bits.get(2)
                    if h < 3: match(5 + h, sel())
                    else:
                        h = bits.get(2)
                        if h < 3: match(8 + h, sel())
                        else: match(11 + bits.get(8), sel())
            group = None
    except _EndOfStream:
        st['end_group_pending'] += group is not None
    if p != 0:
        raise FormatError(f'Double Action LZ pass ended {p} bytes short')
    return out


def _da_rle(data, out_len, esc_run, esc_zero, st=None):
    """Backwards RLE: forward-order sequences are  v n ESC_RUN  (n x v)  and  n ESC_ZERO
    (n x 0), n = 0 meaning 256. The lowest input byte is always literal."""
    out = bytearray(out_len)
    st = Counter() if st is None else st
    q, i = out_len, len(data)
    while True:
        i -= 1; d0 = data[i]
        if i == 0:
            q -= 1; out[q] = d0; break
        if i < 0: break
        if d0 == esc_run:
            i -= 2
            if i < 0: raise FormatError('RLE escape crosses the start of the data')
            n, v = data[i + 1], data[i]
        elif d0 == esc_zero:
            i -= 1
            if i < 0: raise FormatError('RLE escape crosses the start of the data')
            n, v = data[i], 0
        else:
            q -= 1; out[q] = d0; continue
        st['rle_run' if d0 == esc_run else 'rle_zero'] += 1; st['rle_n0'] += n == 0
        n = n or 256
        q -= n
        out[q:q + n] = bytes([v]) * n
        if i == 0: break                   # next iteration would read below the start
    if q != 0:
        raise FormatError(f'Double Action RLE pass ended {q} bytes short')
    return out


def unpack_double_action(code, st=None):
    if DA_SIGNATURE not in code:
        raise FormatError('no Double Action signature')
    # issue 3: memory-check preamble, then the stub proper (the 'bne.w' at +8 branches to it)
    base = 0
    if code[:4] == bytes.fromhex('2c780004') and code[8:10] == bytes.fromhex('6600'):
        base = 10 + struct.unpack_from('>h', code, 10)[0]
    if code[base:base + len(DA_PROLOGUE)] != DA_PROLOGUE:
        raise FormatError('unknown Double Action stub')
    # base+0x32: movea.l d16(pc),a1 -> P+$16 ($7F000); base+0x2e: lea d16(pc),a0 -> decruncher;
    # base+0x42: lea d16(pc),a0 -> packed data.
    dec = base + 0x30 + struct.unpack_from('>h', code, base + 0x30)[0]
    P = base + 0x34 + struct.unpack_from('>h', code, base + 0x34)[0] - 0x16
    data = base + 0x44 + struct.unpack_from('>h', code, base + 0x44)[0]
    lz_end, packed_end = U32(code, P), U32(code, P + 4)
    esc_run, esc_zero = code[P + 8], code[P + 9]
    packed_dest, final_end, entry = U32(code, P + 10), U32(code, P + 14), U32(code, P + 18)
    margin = U32(code, P + 26)
    n_packed = packed_end - packed_dest
    assert data == P + 0x22 and n_packed % 4 == 0 and data + n_packed <= len(code)
    classes = DA_VARIANTS[3 if bytes.fromhex('343c0302') in code[dec:P] else 2]['classes']
    lz = _da_lz(code[data:data + n_packed], classes, lz_end - packed_dest, st)
    load = packed_dest + margin
    assert load == entry
    img = _da_rle(lz, final_end - load, esc_run, esc_zero, st)
    return load, bytes(img), entry


# ---------------------------------------------------------------- DEFJAM (issue 4)

class _LsbBits:
    """Backwards longword bit reader, LSB first, sentinel-terminated (lsr.l / roxr.l with X=1).
    (move.l -(a0),d0 / move.w #$10,ccr / roxr.l #1,d0 at stub $7F124.)"""

    def __init__(self, src, end):
        self.src, self.pos = src, end - 4
        self.buf = U32(src, self.pos)

    def bit(self):
        c = self.buf & 1
        self.buf >>= 1
        if self.buf == 0:
            self.pos -= 4
            w = U32(self.src, self.pos)
            c, self.buf = w & 1, (w >> 1) | 0x80000000
        return c

    def get(self, n):
        v = 0
        for _ in range(n): v = (v << 1) | self.bit()
        return v


def _defjam_lz(packed, table, off_bits=6, st=None):
    """packed: the crunched block; last longword = LZ output length, the one before seeds the
    bit buffer. Output is written backwards; returns the LZ output."""
    n_out = U32(packed, len(packed) - 4)
    out = bytearray(n_out)
    p = n_out
    b = _LsbBits(packed, len(packed) - 4)
    st = Counter() if st is None else st
    while True:
        n = b.get(3)
        if n == 7:
            if b.bit() == 0: n = b.get(2) + 7
            else:
                n = b.get(8)
                if n: n += 10
                else:
                    n = b.get(12)
                    n = n + 0x109 if n else b.get(15) + 0x110B
        st['lit_bytes'] += n; st['max_lit_run'] = max(st['max_lit_run'], n); st['lit_run0'] += n == 0
        for _ in range(n):
            if b.bit() == 0: idx = b.get(6) + 8
            elif b.bit() == 0: idx = b.get(3)
            elif b.bit() == 0: idx = b.get(6) + 0x48
            else: idx = b.get(7) + 0x88
            if idx > 255: raise FormatError('literal index past the 256-byte table')
            p -= 1; out[p] = table[idx]
        if p <= 0: break
        if b.bit() == 0:
            length = 3 if b.bit() == 0 else 2
        else:
            k = b.get(2)
            if k == 0: length = 4
            elif k == 1: length = 5 + b.get(1)
            elif k == 2: length = 7 + b.get(3)
            else: length = 15 + b.get(8)
        off = b.get(off_bits)
        st['off0'] += off == 0; st['max_len'] = max(st['max_len'], length)
        if off == 0: raise FormatError('offset 0 would copy an unwritten byte')
        if p + off > n_out: raise FormatError('match source above the output')
        for _ in range(length):
            p -= 1; out[p] = out[p + off]
        if p <= 0: break
    if p != 0:
        raise FormatError(f'DEFJAM LZ overran by {-p} bytes')
    return out


def _defjam_rle(data, esc=0x89, st=None):
    """Forward RLE: ESC 00 -> one ESC byte; ESC n v (n>0) -> n+3 copies of v."""
    out = bytearray()
    st = Counter() if st is None else st
    i = 0
    while i < len(data):
        c = data[i]; i += 1
        if c == esc:
            n = data[i]; i += 1
            st['esc_literal' if n == 0 else 'esc_run'] += 1
            if n:
                c = data[i]; i += 1
                out += bytes([c]) * (n + 2)
        out.append(c)
    return out


# Byte layout of the issue-4 stub (hunk-relative). The copied block is file 0x72..0x2F8 -> $7F000.
DJ_STAGE0 = bytes.fromhex('4df900dff0007e00303c7fff3d4000963d40009a3d40009c3d40009e')
DJ_SIGNATURE = b' DEFJAM '


def unpack_defjam(code, st=None):
    if code[:len(DJ_STAGE0)] != DJ_STAGE0 or DJ_SIGNATURE not in code[:0x80]:
        raise FormatError('unknown DEFJAM stub')
    S16 = lambda o: struct.unpack_from('>h', code, o)[0]
    blk = 0x40 + S16(0x40)                 # +3E lea d16(pc),a0  -> block copied to $7F000
    blk_dest = U32(code, 0x38)             # +36 lea $7F000,a1
    blk_len = struct.unpack_from('>H', code, 0x4A)[0] + 1      # +48 move.w #$285,d0 (dbra)
    entry = U32(code, 0x54)                # +52 pea $C0  (rte frame: SR=$2000, PC=$C0)
    packed = 0x5E + S16(0x5E)              # +5C lea d16(pc),a1 -> crunched data
    lz_entry = struct.unpack_from('>H', code, 0x68)[0]          # +66 jmp $40(a3)
    b = lambda off: blk + off              # block offset -> hunk offset
    esc = code[b(1)]                       # $7F000 moveq #$89,d7
    rle_out = U32(code, b(4))              # $7F002 lea $C0,a0     (also LZ input copy target)
    rle_stop = U32(code, b(0xA))           # $7F008 lea $7E000,a2  (compared with the INPUT ptr)
    n_packed = U32(code, b(lz_entry + 2))  # $7F040 adda.l #$282A8,a0
    lz_out = U32(code, b(0x5A))            # $7F058 lea $46338,a1
    table = b(0x60) + S16(b(0x60))         # $7F05E lea d16(pc),a4 -> 256-byte literal table
    assert blk_dest == 0x7F000 and packed == blk + blk_len and table + 256 == packed
    assert code[b(lz_entry):b(lz_entry) + 2] == bytes.fromhex('d1fc') and entry == rle_out
    # offset width: moveq #n,d1 before each offset read ($7F10C,$7F13A,$7F15A,$7F168,$7F16E)
    widths = {code[b(o) + 1] for o in (0x10C, 0x13A, 0x15A, 0x168, 0x16E)}
    assert all(code[b(o)] == 0x72 for o in (0x10C, 0x13A, 0x15A, 0x168, 0x16E)) and len(widths) == 1
    lz = _defjam_lz(code[packed:packed + n_packed], code[table:table + 256], widths.pop(), st)
    assert lz_out + len(lz) <= rle_stop
    img = _defjam_rle(lz, esc, st)
    # The stub keeps reading until the input pointer reaches rle_stop, i.e. rle_stop-lz_out-len(lz)
    # bytes ($400) of undefined memory past the LZ output; that only affects memory above
    # rle_out+len(img). The real data ends exactly at rle_stop on the OUTPUT side:
    assert rle_out + len(img) == rle_stop
    return rle_out, bytes(img), entry


def unpack(exe):
    hunks, relocs = load_hunks(exe)
    code = bytes(hunks[0])
    if DA_SIGNATURE in code:
        if any(h == 0 and o >= 0x100 for h, t, o in relocs):
            raise FormatError('relocations inside the crunched data are not expected')
        return unpack_double_action(code)
    if DJ_SIGNATURE in code[:0x80]:
        return unpack_defjam(code)
    raise FormatError('unknown cruncher')


if __name__ == '__main__':
    import sys, hashlib
    for f in sys.argv[1:]:
        load, img, entry = unpack(open(f, 'rb').read())
        print(f'{f}: load ${load:X} .. ${load + len(img):X} ({len(img)} bytes) entry ${entry:X} '
              f'sha1 {hashlib.sha1(img).hexdigest()}')
