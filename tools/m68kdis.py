import sys,struct,re,bisect
sys_path_lib=__import__('os').environ.get('CAPSTONE_PATH','')  # pip install --target <dir> capstone
sys.path.insert(0,'.'); sys.path.insert(0,sys_path_lib); import hunks as H, capstone
def disasm(path,out):
    hs,_=H.load(path); code=hs[0]['data']
    rel={}  # offset -> target hunk
    for th,offs in hs[0]['relocs'].items():
        for o in offs: rel[o]=th
    md=capstone.Cs(capstone.CS_ARCH_M68K,capstone.CS_MODE_BIG_ENDIAN|capstone.CS_MODE_M68K_000)
    lines=[]; p=0
    while p<len(code):
        got=False
        for ins in md.disasm(bytes(code[p:p+16]),p,count=1):
            ann=[]
            for o in range(ins.address,ins.address+ins.size):
                if o in rel:
                    v=struct.unpack('>I',code[o:o+4])[0]; ann.append('H%d+$%x'%(rel[o],v))
            lines.append('%05x  %-10s %-40s %s'%(ins.address,ins.mnemonic,ins.op_str,' ; '+' '.join(ann) if ann else ''))
            p+=ins.size; got=True
        if not got:
            lines.append('%05x  dc.w $%04x'%(p,struct.unpack('>H',code[p:p+2])[0])); p+=2
    open(out,'w').write('\n'.join(lines))
    return hs
if __name__=='__main__':
    disasm(sys.argv[1],sys.argv[2])
