"""Page of the albums for the client (artifact 'Album Party Tunnel'): songs.json (songs in the game), docs/album_misti.json (songs still
missing in each mixed album) and docs/album.json (all the prompts, by genre).
When a song enters the game: take it out of docs/album.json and docs/album_misti.json, update the date below, run `python3 tools/album_page.py OUT.html`, republish the artifact."""
import json,html,re,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
e=html.escape
ORD=['synthwave','moombahton','nudisco','phonk','dubstep','chiptune','afrohouse','happyhardcore','cybermetal','jerseyclub','drumandbass','bigbeat','hardstyle','electrohouse','psytrance','glitchhop','trance','futurebass','techno','electroswing']
NAME=dict(phonk='Drift phonk',nudisco='Nu-disco',dubstep='Melodic dubstep',glitchhop='Glitch hop',futurebass='Future bass',electroswing='Electro swing',trance='Trance',techno='Techno')
A={a['id']:a for a in json.load(open(ROOT/'docs/album.json'))}                 # every prompt, by genre: the store we draw from
PLAN=json.load(open(ROOT/'docs/album_misti.json'))                            # the albums of the game: which songs are still to make
CAT=json.load(open(ROOT/'songs.json')); SONG={s['id']:s for s in CAT['songs']}; INGAME={a['id']:[SONG[i] for i in a['songs']] for a in CAT['albums']}
IT=dict(re.findall(r"'album\.(\w+)': '([^']*)'",open(ROOT/'js/lang/it.js').read()))
GENRE={s['id']:s['genre'] for s in CAT['songs']}
def gname(k): return NAME.get(k) or GENRE.get(k) or k
def find(g,title): return next(s for s in A[g]['songs'] if s['title']==title)
cop='<button type="button">%s</button>'
def card(n,g,title,idea,where=''):
    s=find(g,title)
    return f'<li id="{title.lower().replace(" ","-")}"><b>{n}. {e(title)}</b> <span>{e(gname(g))}, {s["bpm"]} bpm</span>{where}<p>{e(idea)}</p><pre>{e(s["prompt"])}</pre>{cop%"Copia prompt"}</li>'
name=lambda a: a.get('name') or IT[a['id']]
old=[a for a in PLAN if a['id'] in INGAME]; new=[a for a in PLAN if a['id'] not in INGAME]
now=[(a,x) for a in old for x in a['add']]; later=[x for a in new for x in a['add']]; ing=len(CAT['songs'])
def have(a):
    g=INGAME[a['id']]; tot=len(g)+len(a['add'])
    rows=''.join(f'<li class="ok"><b>{e(s["title"])}</b> <span>{e(s["genre"])}, {s["bpm"]} bpm, {int(s["duration"]//60)}:{int(s["duration"]%60):02d}</span></li>' for s in g)
    rows+=''.join(f'<li><b>{e(t)}</b> <span>{e(gname(k))}, {find(k,t)["bpm"]} bpm</span><p class="s">Da fare: <a href="#{t.lower().replace(" ","-")}">il prompt è qui sopra</a></p></li>' for k,t,_ in a['add'])
    st=f'{len(g)} su {tot}, ne manca {len(a["add"])}' if len(a['add'])==1 else f'{len(g)} su {tot}, ne mancano {len(a["add"])}' if a['add'] else f'{tot} su {tot}, completo'
    return f'<details id="{a["id"]}"><summary><b>{e(name(a))}</b><em class="{"" if a["add"] else "has"}">{st}</em></summary><ul class="l">{rows}</ul></details>'
def todo(a):
    return f'<details id="{a["id"]}"><summary><b>{e(name(a))}</b><em>{e(a["about"])}</em><em>{len(a["add"])} canzoni da fare</em></summary><ul class="l">{"".join(card(i,*x) for i,x in enumerate(a["add"],1))}</ul></details>'
page=f'''<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Album Party Tunnel</title>
<meta name="claude:search" content="Elenco semplice degli album misti di un gioco ritmico e delle canzoni che servono per completarli. In alto quello che manca ai primi quattro album, poi gli album già nel gioco e i quattro album nuovi. Ogni canzone ha genere, velocità e il prompt per Suno con il tasto Copia; in fondo le impostazioni di Suno.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{{color-scheme:light dark;--bg:light-dark(#fff,#141414);--ink:light-dark(#141414,#f2f2f2);--dim:light-dark(#555,#b5b5b5);--box:light-dark(#f0f0f0,#242424);--pre:light-dark(#fff,#111);--btn:light-dark(#c2006f,#ff5cb8);--on:light-dark(#fff,#1a0010);--ok:light-dark(#0a6b3d,#5fe0a0)}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{margin:0 auto;max-width:760px;padding:24px 16px 48px;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,sans-serif}}
h1{{font-size:28px;line-height:1.1;margin:0 0 12px}}h2{{font-size:20px;margin:28px 0 10px}}p{{margin:0 0 10px}}ul,ol{{margin:0 0 10px;padding-left:22px}}a{{color:inherit}}
span{{color:var(--dim)}}
details{{background:var(--box);border-radius:10px;margin-bottom:8px;scroll-margin-top:8px}}
summary{{cursor:pointer;padding:14px;font-size:17px;border-radius:10px}}
summary em{{display:block;font-style:normal;font-size:15px;color:var(--dim)}}summary em.has{{color:var(--ok);font-weight:600}}
.l{{list-style:none;margin:0;padding:0 14px 6px}}.l li{{border-top:1px solid light-dark(#cfcfcf,#444);padding:14px 0}}.l p{{margin:4px 0 8px}}
.top{{background:var(--box);border-radius:10px}}.top li:first-child{{border-top:0}}
.s{{font-weight:600}}.ok .s{{color:var(--ok);margin:4px 0 0}}
pre{{margin:0 0 8px;padding:12px;border-radius:8px;background:var(--pre);font:15px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}}
.set pre{{background:var(--box)}}
button{{width:100%;min-height:46px;border:0;border-radius:8px;background:var(--btn);color:var(--on);font:600 16px system-ui,-apple-system,sans-serif;cursor:pointer}}
:focus-visible{{outline:3px solid var(--ink);outline-offset:2px}}
</style></head><body>
<h1>Album Party Tunnel</h1>
<p>{len(PLAN)} album da 5 canzoni, generi mischiati come nel gioco. <b>{ing} canzoni già nel gioco, {len(now)+len(later)} da fare.</b> Aggiornato il 26 dicembre 2026.</p>
<h2>{"Da fare per prima: con questa i primi quattro album sono completi" if len(now)==1 else f"Da fare per prime: le {len(now)} che completano i primi quattro album"}</h2>
<ul class="l top">{"".join(card(i,*x,where=f'<p class="s">Per «{e(name(a))}»</p>') for i,(a,x) in enumerate(now,1))}</ul>
<h2>Album già nel gioco</h2>
{"".join(have(a) for a in old)}
<h2>Dopo: {len(new)} album nuovi, {len(later)} canzoni</h2>
<p>Ogni genere torna una volta sola, con uno strumento diverso. Conviene finire un album alla volta, nell'ordine in cui sono qui. Nomi degli album e titoli sono provvisori.</p>
{"".join(todo(a) for a in new)}
<section class="set"><h2>Impostazioni di Suno, uguali per tutte</h2>
<ul>
<li>Il prompt va in Style, il titolo in Song Title.</li>
<li>Instrumental attivo, Weirdness 30–35%, Style Influence 70%, Variety e bacchetta spenti.</li>
<li>Durata: circa 2 minuti. Se in More Options c'è Duration, metti 2:10. Se no, usa Extend e poi Get Whole Song prima di scaricare.</li>
<li>Tracce separate: Get Stems → Auto, WAV normale, non Tempo-Locked.</li>
<li>Se un file supera i 30 MB e non si incolla in chat, lascialo nella cartella «brani Party Tunnel» sul Mac.</li>
<li>In Exclude metti sempre questo:</li>
</ul>
<pre>vocals, vocal chops, choir, chants, crowd noise</pre>{cop%"Copia Exclude"}</section>
<script>
{{
const pick=p=>{{const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r)}};
document.addEventListener('click',async e=>{{
  const b=e.target.closest('button');if(!b)return;
  const p=b.previousElementSibling,old=b.dataset.l??=b.textContent;let ok=true;
  try{{await navigator.clipboard.writeText(p.textContent)}}catch{{pick(p);try{{ok=document.execCommand('copy')}}catch{{ok=false}}}}
  b.textContent=ok?'Copiato':'Testo selezionato: copialo a mano';
  clearTimeout(b.t);b.t=setTimeout(()=>b.textContent=old,2000);
}});
const open=()=>{{const d=location.hash.length>1&&document.getElementById(location.hash.slice(1));if(!d)return;const f=d.closest('details');if(f)f.open=true;d.scrollIntoView()}};
addEventListener('hashchange',open);open();
document.addEventListener('click',e=>{{const a=e.target.closest('a[href^="#"]');if(a&&a.hash===location.hash)open()}});
}}
</script></body></html>'''
open(sys.argv[1],'w').write(page)
# controlli
bad=re.compile(r"\b(festival|rave|tribal|chant\w*|chopped|scratch\w*|anthem\w*|choir|vocal\w*|crowd|party|sing\w*|rap|chops?|gospel|opera\w*|stadium|triplet\w*|swung|shuffle\w*|no vocals)\b",re.I); T=[s['title'] for s in CAT['songs']]; n=0
for k in ORD:
    b=[]; L=[]
    for i,s in enumerate(A[k]['songs']):
        p=s['prompt']; x=[]; m=re.findall(r'(\d+) bpm',p); T.append(s['title']); L.append(s['lead'].lower()); n+=1
        if m!=[str(s['bpm'])]: x.append(f'bpm {m} {s["bpm"]}')
        if not p.endswith(', instrumental'): x.append('fine')
        if not 140<=len(p)<=280: x.append(f'len {len(p)}')
        if 'drop' not in p or 'short intro' not in p: x.append('intro/drop')
        if bad.search(p): x.append(bad.search(p).group(0))
        if s['bpm']>=150 and re.search('arpeggi|16th|rolls?\\b',p): x.append('veloce: '+p)
        if len(s['idea'])>95: x.append('idea lunga')
        if x: print(k,i,s['title'],x)
    if len(set(L))<len(L): print(k,'lead uguali',L)
U=[x[1] for a in PLAN for x in a['add']]
for a in PLAN:
    m=len(INGAME.get(a['id'],[]))+len(a['add'])
    if m!=5: print(a['id'],'NON 5 ma',m)
    for x in a['add']:
        if len(x[2])>110: print('idea lunga',x[1])
print('usate due volte:',[t for t in U if U.count(t)>1],'generi degli album nuovi:',len({x[0] for x in later}))
print(n,'prompt; titoli doppi:',[t for t in T if T.count(t)>1])
