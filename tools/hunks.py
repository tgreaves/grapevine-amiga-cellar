import struct
def load(path):
    d=open(path,'rb').read(); p=0
    def L():
        nonlocal p; v=struct.unpack('>I',d[p:p+4])[0]; p+=4; return v
    assert L()==0x3f3
    while L(): pass  # resident libs (none)
    n=L(); f=L(); l=L(); sizes=[L() for _ in range(l-f+1)]
    hunks=[]; cur=None
    while p<len(d):
        t=L()&0x3fffffff
        if t in (0x3e9,0x3ea):
            sz=L()*4; cur={'type':'CODE' if t==0x3e9 else 'DATA','data':bytearray(d[p:p+sz]),'fileoff':p,'relocs':{}}; p+=sz
        elif t==0x3eb:
            sz=L()*4; cur={'type':'BSS','data':bytearray(sz),'fileoff':None,'relocs':{}}
        elif t==0x3ec:
            while True:
                c=L()
                if c==0: break
                h=L(); cur['relocs'].setdefault(h,[]).extend(L() for _ in range(c))
        elif t==0x3f2:
            hunks.append(cur); cur=None
        elif t==0x3f0:  # symbols
            while True:
                c=L()
                if c==0: break
                p+=4*c+4
        else: raise ValueError(hex(t))
    if cur: hunks.append(cur)
    return hunks,sizes
