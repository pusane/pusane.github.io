"""Teaching totals, grade distributions and course-to-course transitions for the teaching page.

    python3 _tools/grades.py /path/to/Student_List.xlsx

Writes assets/data/grades.js. The workbook has student names and grades: keep it OUTSIDE this
(public) repository. Only rounded totals are written: grade groups under 20 students are merged,
terms with fewer than 50 students or with a group under 5 are left out, and so is P/F spring 2020.
"""
import os,sys,json,collections as C
import zipfile,re,xml.etree.ElementTree as E
N='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'; R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
def load(p):
    z=zipfile.ZipFile(p); ss=[]
    if 'xl/sharedStrings.xml' in z.namelist(): ss=[''.join(t.text or '' for t in si.iter(N+'t')) for si in E.fromstring(z.read('xl/sharedStrings.xml'))]
    rel={r.get('Id'):r.get('Target') for r in E.fromstring(z.read('xl/_rels/workbook.xml.rels'))}; out={}
    for s in E.fromstring(z.read('xl/workbook.xml')).iter(N+'sheet'):
        t=rel[s.get(R)]; t=t.lstrip('/') if t.startswith('/') else 'xl/'+t; rows=[]
        for r in E.fromstring(z.read(t)).iter(N+'row'):
            d={}
            for c in r:
                k=0
                for ch in re.match('[A-Z]+',c.get('r')).group(): k=k*26+ord(ch)-64
                v=c.find(N+'v'); x=None if v is None else v.text
                if c.get('t')=='s' and x is not None: x=ss[int(x)]
                elif c.get('t')=='inlineStr': x=''.join(q.text or '' for q in c.iter(N+'t'))
                if x is not None: d[k-1]=x.strip()
            rows.append([d.get(i) for i in range(max(d,default=-1)+1)])
        out[s.get('name')]=rows
    return out
OLD={'EE 313':'EE 214','EE 374':'EE 371'}
R=[(int(r[1]),r[0],OLD.get(r[2],r[2]),r[3],r[7],r[2]) for r in (x+[None]*(10-len(x)) for x in load(sys.argv[1])['List'][1:])]
R=list(dict.fromkeys(R))  # the workbook repeats some rows
G=['AA','BA','BB','CB','CC','DC','DD','F']; V=dict(zip(G,[4,3.5,3,2.5,2,1.5,1,0]))
def share(cs,tot):  # largest remainder, sums to tot
    n=sum(cs); q=[c*tot/n for c in cs]; f=[int(x) for x in q]
    for i in sorted(range(len(cs)),key=lambda i:f[i]-q[i])[:tot-sum(f)]: f[i]+=1
    return f
L=[r for r in R if r[4] in V and not (r[0]==2020 and r[1]=='SPRING')]
D={}
for c in ['EE 201','EE 210','EE 214','EE 241','EE 242','EE 271','EE 371','EE 372']:
    rs=[r for r in L if r[2]==c]; n=len(rs); k=C.Counter(r[4] for r in rs)
    labs=list(G); cnt=[k[g] for g in G]
    while min(cnt)<5: cnt[-2:]=[cnt[-2]+cnt[-1]]; labs=labs[:-1]; 
    if len(labs)<8: labs[-1]=G[len(labs)-1]+'–F'
    srt=sorted((V[r[4]] for r in rs)); med=[g for g in G if V[g]==srt[n//2]][0]
    T=[]
    for (y,t,o) in sorted({(r[0],r[1],r[5]) for r in rs},key=lambda x:(x[0],x[1]!='SPRING'),reverse=True):
        g=[V[r[4]] for r in rs if (r[0],r[1])==(y,t)]
        if len(g)>=50: 
            b=[sum(x>=3 for x in g),sum(2<=x<3 for x in g),sum(x<2 for x in g)]
            if min(b)<5: print('hidden term',c,y,t,file=sys.stderr); continue
            T.append([y,t[0],share(b,100)]+([o] if o!=c else []))
    D[c]=dict(n=round(n,-1),since=min(r[0] for r in rs),labs=labs,pct=share(cnt,100),med=med,bb=round(100*sum(x>=3 for x in srt)/n),terms=T)
st=C.defaultdict(lambda:C.defaultdict(list))
for r in L: st[r[3]][r[2]].append(((r[0],r[1]!='SPRING'),V[r[4]]))
src=[('AA–BA',3.5,4),('BB–CB',2.5,3),('CC',2,2),('DC–DD',1,1.5)]
F=[]
for a,q in [('EE 271','EE 371'),('EE 214','EE 371'),('EE 371','EE 372'),('EE 271','EE 372')]:
    B=C.defaultdict(list)
    for v in st.values():
        if v[a] and v[q]:
            t,y=min(v[q]); pre=[x for x in sorted(v[a]) if x[0]<t]
            if pre: 
                for s,lo,hi in src:
                    if lo<=pre[-1][1]<=hi: B[s].append(y)
    rows=[]; use=dict(B)
    if min(len(B[s]) for s in('CC','DC–DD'))<20: use={'AA–BA':B['AA–BA'],'BB–CB':B['BB–CB'],'CC–DD':B['CC']+B['DC–DD']}
    for s in ['AA–BA','BB–CB','CC','DC–DD','CC–DD']:
        if s in use:
            g=use[s]; assert len(g)>=15,(a,q,s,len(g))
            raw=[sum(x>=3.5 for x in g),sum(2.5<=x<3.5 for x in g),sum(1<=x<2.5 for x in g),sum(x==0 for x in g)]
            rows.append([s,share(raw,20)])
    F.append(dict(a=a,b=q,n=round(sum(len(use[s]) for s in use),-1),rows=rows))
per=C.defaultdict(set); [per[r[3]].add(r[2]) for r in R]
sem=C.Counter((r[0],r[1]) for r in R)
REP=dict(terms=len(sem),classes=len({(r[0],r[1],r[2]) for r in R}),courses=len({r[2] for r in R}),enrol=len(R),students=len(per),
  multi=sum(len(v)>1 for v in per.values()),years=[[y,sem[y,'SPRING'],sem[y,'FALL']] for y in range(min(r[0] for r in R),max(r[0] for r in R)+1)])
out=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'assets/data/grades.js')
open(out,'w',encoding='utf-8').write('// Written by _tools/grades.py. Rounded totals only; no individual records.\nwindow.GRADES = '+json.dumps(dict(report=REP,dist=D,flow=F),ensure_ascii=False)+';\n')
