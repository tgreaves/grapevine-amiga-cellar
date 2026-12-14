import struct
def clips(c):
    n=struct.unpack('>H',c[:2])[0]
    for i in range(n):
        e=c[2+40*i:42+40*i]; off,ln=struct.unpack('>II',e[:8]); nm=e[8:].rstrip(b' \0').decode()
        yield nm,c[off:off+ln]
def unrle(data,limit=200000):
    o=bytearray(); i=0
    while i<len(data) and len(o)<limit:
        x=data[i]; i+=1
        if x==0x55 and i+1<len(data): n=data[i]; v=data[i+1]; i+=2; o+=bytes([v])*(n+1)
        else: o.append(x)
    return o,i
def decode(b):
    o,used=unrle(b[12:])
    f,w,h=struct.unpack('>HHH',o[:6]); W=w+1; H=h+1
    assert W<=80 and H<=512, (W,H)
    return W*8,H,bytes(o[6:6+W*H]).ljust(W*H,b'\0'), f, len(o)
