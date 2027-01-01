#!/usr/bin/env python3
"""From the sums to the two thumbs: you write only the rhythm of both thumbs together, this finds who cuts what.

    python3 tools/assign.py bigbeat FILE        prints the levels of FILE with the thumbs, ready for tools/tables/bigbeat.txt

FILE looks like the table, but with one column:   [insane]
                                                  16-17,20 | 0D 2 4D 6 8 10D 12D 14      D = both thumbs, 8L 8R = that thumb, 12D! = a double that
                                                  @ and # lines are kept as they are      goes straight down, 8H = a sideways cut, 6? as in the table
It keeps the least time between two cuts of one thumb, lets the thumbs take turns, makes both arrive at a double going the same way where the level
asks for it, and gives equal bars the same hands or the mirror. It is a first draft: one instrument per thumb is a choice that only you can make.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import table as B                                                                               # noqa: E402
import validate_maps as V                                                                       # noqa: E402

GAP = {}


def gaps(song):
    _, P = B.pulses(song)
    step = float((P[-1] - P[0]) / (len(P) - 1))
    for lv in V.DIFFS:
        GAP[lv] = next(n for n in range(1, 20) if n * step >= V.rules_of(lv, 2)['handGap'] - V.GAP_TOL)


def span(t):
    o=[]
    for w in t.replace(' ','').split(','):
        a,_,b=w.partition('-'); o+=range(int(a),int(b or a)+1)
    return o
def solve(level,lines):
    bars={}
    for ln in lines:
        b,s=[x.strip() for x in ln.split('|')]
        for n in span(b): bars[n]=s.split()
    g=GAP[level]; beam=[(0,-99,-99,(-1,0,0),{}, {})]; MIS=dict(easy=12,normal=12,hard=3,expert=.5,expertplus=.5,insane=.5)[level]
    for n in sorted(bars):
        w=bars[n]; st=[int(re.match(r'\d+',x)[0]) for x in w]; fx=[x[len(re.match(r'\d+',x)[0]):] for x in w]
        key=tuple(w); new=[]
        for c,l,r,last,path,seen in beam:
            opts=[((),c,l,r,last)]
            for s,f in zip(st,fx):
                t=16*n+s; nx=[]
                for o,cc,ll,rr,la0 in opts:
                    for h in ((2,) if 'D' in f else (0,) if 'L' in f else (1,) if 'R' in f else (0,1)):
                        k=cc
                        if h in (0,2):
                            d=t-ll
                            if d<g: k+=100
                            elif h==2: k+=.4 if d<=2 else 0
                        if h in (1,2):
                            d=t-rr
                            if d<g: k+=100
                            elif h==2: k+=.4 if d<=2 else 0
                        la,dl,dr=la0
                        if h==2:
                            if 2 not in (dl,dr) and dl!=dr: k+=MIS
                            elif 1 in (dl,dr): k+=4 if '!' in f else .3
                        ndl,ndr=(dl if h==1 else 2 if 'H' in f else 1 if h==2 and '!' in f else 2 if dl==2 else dl^1),(dr if h==0 else 2 if 'H' in f else 1 if h==2 and '!' in f else 2 if dr==2 else dr^1)
                        if h!=2 and h==la:
                            d=t-(ll if h==0 else rr); k+=4 if d<=2 else 2.5 if d<=4 else 1.2 if d<=6 else .5
                        nx.append((o+(h,),k,t if h in (0,2) else ll,t if h in (1,2) else rr,(la if h==2 else h,ndl,ndr)))
                nx.sort(key=lambda x:x[1]); opts=nx[:64]
            for o,k,ll,rr,la in opts:
                if key in seen:
                    p=seen[key]; m=tuple({0:1,1:0,2:2}[x] for x in p)
                    if o not in (p,m): k+=1.5
                nl=sum(x==0 for x in o); nr=sum(x==1 for x in o)
                k+=.1*abs(nl-nr)
                new.append((k,ll,rr,la,{**path,n:o},{**seen,key:o}))
        new.sort(key=lambda x:x[0]); beam=new[:300]
    c,_,_,_,path,_=beam[0]
    dd=[0,0]
    for n in sorted(bars):
        for x,h in zip(bars[n],path[n]):
            if h==2 and (2 not in dd and dd[0]!=dd[1] or '!' in x and 1 in dd): print(level,'D',n,x,dd,file=sys.stderr)
            for z in ((0,1) if h==2 else (h,)): dd[z]=2 if 'H' in x else 1 if h==2 and '!' in x else 2 if dd[z]==2 else dd[z]^1
    out=[]
    for n in sorted(bars):
        st=[re.match(r'\d+',x)[0] for x in bars[n]]; q=['?' if '?' in x else '' for x in bars[n]]; st=[a+(':H' if 'H' in x else '') for a,x in zip(st,bars[n])]
        L=' '.join(s for s,h in zip(st,path[n]) if h in (0,2)) or '-'; R=' '.join(s+(e if h==2 else '') for s,h,e in zip(st,path[n],q) if h in (1,2)) or '-'
        out.append('%d | %s | %s'%(n,L,R))
    return c,out
if __name__=='__main__':
    gaps(sys.argv[1])
    lv=None; buf={}; head={}
    for ln in open(sys.argv[2]):
        ln=ln.rstrip('\n')
        m=re.match(r'\[(\w+)\]',ln)
        if m: lv=m[1]; buf[lv]=[]; head[lv]=[]; continue
        if not ln.strip(): continue
        if ln[0] in '@#': head[lv].append(ln); continue
        buf[lv].append(ln.split(' #')[0])
    for lv in buf:
        c,o=solve(lv,buf[lv]); print('\n[%s]'%lv); print('\n'.join(head[lv]+o)); print(lv,'cost',round(c,1),file=sys.stderr)
