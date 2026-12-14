import struct
def decrunch(buf):
    """buf: 'PP20'/'PPAK' + 4 eff bytes + crunched + 4-byte trailer"""
    eff=buf[4:8]; n=len(buf)
    dlen=(buf[n-4]<<16)|(buf[n-3]<<8)|buf[n-2]; skip=buf[n-1]
    src=buf[8:n-4]; pos=len(src)
    out=bytearray(dlen); o=dlen
    bb=0; bl=0
    def rb(k):
        nonlocal bb,bl,pos
        while bl<k:
            pos-=1
            if pos<0: raise ValueError('out of bits')
            bb|=src[pos]<<bl; bl+=8
        v=0
        for _ in range(k):
            v=(v<<1)|(bb&1); bb>>=1
        bl-=k
        return v
    rb(skip)
    while o>0:
        if rb(1)==0:
            t=1
            while True:
                x=rb(2); t+=x
                if x!=3: break
            for _ in range(t):
                o-=1; out[o]=rb(8)
            if o==0: break
        x=rb(2); ob=eff[x]; t=x+2
        if x==3:
            if rb(1)==0: ob=7
            off=rb(ob)
            while True:
                y=rb(3); t+=y
                if y!=7: break
        else: off=rb(ob)
        for _ in range(t):
            o-=1; out[o]=out[o+1+off]
    return bytes(out)
