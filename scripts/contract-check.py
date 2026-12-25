import json,re,glob,sys,os
spec=json.load(open(sys.argv[1]))['paths']
pats=[(re.compile('^'+re.sub(r'\\\{[^}]+\\\}','[^/]+',re.escape(p))+'$'),p) for p in spec]
found={}
for f in glob.glob('app/**/*.ts*',recursive=True)+glob.glob('src/**/*.ts*',recursive=True):
    t=open(f).read()
    for m in re.finditer(r"\bapi(?:<[^()]*?>)?\(\s*([`'\"])(/[^`'\"]*)\1",t):
        p=m.group(2).split('?')[0]
        p=re.sub(r'\$\{[^}]*\}','{x}',p)
        found.setdefault(p,set()).add(f)
bad=[]
for p,fs in sorted(found.items()):
    q=re.sub(r'\{x\}','abc',p)
    if not any(r.match(q) for r,_ in pats): bad.append((p,sorted(fs)[0]))
print(len(found),'paths called;',len(bad),'not in the spec')
for p,f in bad: print(' ',p,' <-',f)
