import sys,struct
sys.path.insert(0,'.'); import hunks
M32=0xffffffff
def unpack(code):
    mem=bytearray(code)+bytearray(0x50000)
    rw=lambda a: (mem[a]<<8)|mem[a+1]
    def ww(a,v): v&=0xffff; mem[a]=v>>8; mem[a+1]=v&255
    rl=lambda a: struct.unpack('>I',mem[a:a+4])[0]
    a2=0x1f0; d1=rl(a2); d2=rl(a2+4); a2+=8; a1=a2; a5=a1; total=d1
    a1+=d1; a2+=d2; a6=a1+2
    st={'a2':a2,'d6':0,'d7':0}
    def rdw():
        st['a2']-=2; return rw(st['a2'])
    st['a2']-=2; d0=rw(st['a2'])
    st['a2']-=4; d6=rl(st['a2'])
    d7=16-d0; d6=(d6>>d7)&M32; d7=d0; d3=16
    st['d6']=d6; st['d7']=d7
    def readbits(n):  # 0xE8
        d6=st['d6']; d0=d6&0xffff; d6=(d6>>n)&M32; d7=st['d7']-n
        if d7<=0:
            d7+=d3
            r=d7&31; d6=((d6>>r)|(d6<<(32-r)))&M32 if r else d6   # ror.l d7,d6
            d6=(d6&0xffff0000)|rdw()
            d6=((d6<<r)|(d6>>(32-r)))&M32 if r else d6           # rol.l d7,d6
        st['d6']=d6; st['d7']=d7
        return d0&((1<<n)-1)
    def decode(a4,a0):  # 0xBC
        d1=0
        while True:
            d7=st['d7']-1; d6=st['d6']
            if d7==0:
                d7=16; d0=d6&0xffff; d6=(d6>>1)&M32
                d6=((d6&0xffff)<<16)|(d6>>16); d6=(d6&0xffff0000)|rdw(); d6=((d6&0xffff)<<16)|(d6>>16)
                x=d0&1
            else:
                x=d6&1; d6=(d6>>1)&M32
            st['d6']=d6; st['d7']=d7
            d1=((d1<<1)|x)&0xffff
            d0=rw(a4); a4+=2
            if not (d0<=d1): break
        d1=(d1+rw(a4+0x3e))&0xffff; d1=(d1*2)&0xffff
        return rw(a0+(d1 if d1<0x8000 else d1-0x10000))
    def readtable(a0,a4,d2):  # 0x120
        d5=readbits(4)-1; d4=0; a3=0
        while d5>=0:
            d4+=1; n=min(d4,d2); v=readbits(n); ww(a0,v); a0+=2; a3+=v; d5-=1
        d5=(a3-1)&0xffff
        if d5>=0x8000: d5-=0x10000
        while d5>=0:
            v=readbits(d2); ww(a4,v); a4+=2; d5-=1
    def build(a3,a4):  # 0x158
        ww(a4,0); a4+=2; d2=0; d3_=0
        for _ in range(15):
            d6=rw(a3); a3+=2
            ww(a4+0x40,d3_); d0=(rw(a4-2)*2)&0xffff; ww(a4+0x40,(rw(a4+0x40)-d0)&0xffff)
            d3_=(d3_+d6)&0xffff; d2=(d2+d6)&0xffff; ww(a4,d2); a4+=2; d2=(d2<<1)&0xffff
    while True:
        for k in range(16): ww(a6+0x49e+2*k,0)
        readtable(a6+0x4be,a6+0x9e,9)
        readtable(a6+0x49e,a6+0x80,4)
        build(a6+0x4be,a6-2)
        build(a6+0x49e,a6+0x1e)
        d5=readbits(16)
        while True:
            d0=decode(a6,a6+0x9e)
            if d0&0x100:
                a1-=1; mem[a1]=d0&255
            else:
                d4=d0
                d0=decode(a6+0x20,a6+0x80)
                d1=d0; d2=d0
                if d0==0: d1=1; d2=16
                v=readbits(d1); v|=(1<<(d2&31)); v&=0xffff
                if v>=0x8000: v-=0x10000
                a3=a1+1+v
                for _ in range(d4+1): a3-=1; a1-=1; mem[a1]=mem[a3]
                a3-=1; a1-=1; mem[a1]=mem[a3]
                a3-=1; a1-=1; mem[a1]=mem[a3]
            d5-=1
            if d5<0: break
        if not readbits(1): break
    assert a1==a5, (hex(a1),hex(a5))
    return bytes(mem[a5:a5+total])
if __name__=='__main__':
    hs,_=hunks.load(sys.argv[1]); code=bytes(hs[-1]['data'])
    out=unpack(code); open(sys.argv[2],'wb').write(out); print('unpacked',len(out))
    print('size table @1dc:',[hex(struct.unpack('>I',code[0x1dc+4*i:0x1e0+4*i])[0]) for i in range(5)])
