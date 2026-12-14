import sys,struct
def build(raw,sizes_longs,bss_longs,out):
    p=0; hunks=[]
    for n in sizes_longs:
        hunks.append(bytearray(raw[p:p+n*4])); p+=n*4
    relocs=[{} for _ in range(len(sizes_longs)+1)]
    rw=lambda: struct.unpack('>H',raw[q[0]:q[0]+2])[0]
    q=[p]
    def W():
        v=struct.unpack('>H',raw[q[0]:q[0]+2])[0]; q[0]+=2; return v
    def Lg():
        v=struct.unpack('>I',raw[q[0]:q[0]+4])[0]; q[0]+=4; return v
    while True:
        h=W()
        if h&0x8000: break
        while True:
            cnt=W()
            if cnt==0: break
            tgt=W(); off=0
            for _ in range(cnt):
                d=W()
                if d==0: d=Lg()
                off+=d*2
                relocs[h].setdefault(tgt,[]).append(off)
    # write an AmigaDOS load file
    o=bytearray()
    L=lambda v: o.extend(struct.pack('>I',v))
    L(0x3f3); L(0); n=len(sizes_longs)+1; L(n); L(0); L(n-1)
    for i,s in enumerate(sizes_longs): L(s|(0x40000000 if i==1 else 0))
    L(bss_longs)
    types=[0x3e9,0x3ea,0x3ea,0x3ea]
    for i,hd in enumerate(hunks):
        L(types[i]); L(len(hd)//4); o.extend(hd)
        if relocs[i]:
            L(0x3ec)
            for t,offs in sorted(relocs[i].items()):
                L(len(offs)); L(t)
                for x in offs: L(x)
            L(0)
        L(0x3f2)
    L(0x3eb); L(bss_longs); L(0x3f2)
    open(out,'wb').write(o)
    return {i:{t:len(v) for t,v in r.items()} for i,r in enumerate(relocs)}, q[0], len(raw)
if __name__=='__main__':
    raw=open(sys.argv[1],'rb').read()
    print(build(raw,[0x1fc3,0x65e1,0x4cbf,0x4ae0],0x9c86,sys.argv[2]))
