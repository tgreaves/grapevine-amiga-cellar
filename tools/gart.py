import sys,struct,re
sys.path.insert(0,__file__.rsplit('/',1)[0]); import pp
def entries(d):
    n=struct.unpack('>H',d[:2])[0]
    for i in range(n-1):
        e=d[2+48*i:50+48*i]; off,ln=struct.unpack('>II',e[40:])
        yield e[:40].decode('latin1').rstrip(), d[off:off+ln]
def parse(ch):
    p=4; c={}
    while p<len(ch):
        tag=ch[p:p+4].decode(); cl=struct.unpack('>I',ch[p+4:p+8])[0]
        if tag=='PALT': cl=32
        c[tag]=ch[p+8:p+8+cl]; p+=8+cl
        if tag=='LOCL': break
    c['text']=pp.decrunch(c['TEXT'])
    lc=c['LOCL']; i=lc.find(b'PPAK'); c['loclhdr']=lc[:i]; c['locl']=pp.decrunch(lc[i:])
    return c
