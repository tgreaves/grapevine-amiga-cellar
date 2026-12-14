import struct, sys, os
d=open(sys.argv[1],'rb').read()
out=sys.argv[2] if len(sys.argv)>2 else None
B=lambda n:d[n*512:(n+1)*512]
L=lambda b,i:struct.unpack('>I',b[i*4:i*4+4])[0]
dostype=d[3]
ffs=dostype&1
print('dostype',d[:4])
def name(b): n=b[432]; return b[433:433+n].decode('latin1')
def readfile(hb):
    b=B(hb); size=L(b,81)
    data=bytearray()
    blocks=[]
    while True:
        cnt=L(b,2)
        lst=[L(b,6+71-i) for i in range(cnt)]  # table from 6..77 reversed
        blocks+=lst
        ext=L(b,126)
        if not ext: break
        b=B(ext)
    for db in blocks:
        bb=B(db)
        if ffs: data+=bb
        else: data+=bb[24:24+L(bb,3)]
    return bytes(data[:size])
def walk(bn,path):
    b=B(bn)
    for i in range(72):
        h=L(b,6+i)
        while h:
            hb=B(h); t=struct.unpack('>i',hb[508:512])[0]; nm=name(hb)
            p=path+'/'+nm
            if t==2:
                print('DIR ',p); 
                if out: os.makedirs(out+p,exist_ok=True)
                walk(h,p)
            else:
                data=readfile(h); print('FILE %8d %s'%(len(data),p))
                if out:
                    os.makedirs(os.path.dirname(out+p),exist_ok=True); open(out+p,'wb').write(data)
            h=L(hb,124)
r=B(880); print('volume',name(r))
walk(880,'')
