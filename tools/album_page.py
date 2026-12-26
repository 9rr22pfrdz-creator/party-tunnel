"""Page of the albums for the client (artifact 'Album Party Tunnel'), from docs/album.json (songs to make) and songs.json (songs in the game).
When a song enters the game: take it out of docs/album.json, update the date below, run `python3 tools/album_page.py OUT.html`, republish the artifact."""
import json,html,re,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
e=html.escape
ORD=['synthwave','moombahton','nudisco','phonk','dubstep','chiptune','afrohouse','happyhardcore','cybermetal','jerseyclub','drumandbass','bigbeat','hardstyle','electrohouse','psytrance','glitchhop','trance','futurebass','techno','electroswing']
NAME=dict(phonk='Drift phonk',nudisco='Nu-disco',dubstep='Melodic dubstep',glitchhop='Glitch hop',futurebass='Future bass',electroswing='Electro swing',trance='Trance',techno='Techno')
A={a['id']:a for a in json.load(open(ROOT/'docs/album.json'))}
G={}
for s in json.load(open(ROOT/'songs.json'))['songs']:
    k={n:i for i,n in NAME.items()}.get(s['genre'],s['id'])      # new songs take their id from the title, not from the genre
    k='phonk' if s['id'].startswith('phonk') else k; NAME.setdefault(k,s['genre']); G.setdefault(k,[]).append(s)
cop='<button type="button">%s</button>'
def alb(k):
    a=A[k]; g=G.get(k,[]); n=len(g); tot=n+len(a['songs']); o=[]
    for i,s in enumerate(g,1): o.append(f'<li class="ok"><b>{i}. {e(s["title"])}</b> <span>{s["bpm"]} bpm, {int(s["duration"]//60)}:{int(s["duration"]%60):02d}</span><p class="s">✓ Già nel gioco</p></li>')
    for i,s in enumerate(a['songs'],n+1):
        note='<p>Lascia questo album per ultimo: lo swing il nostro sistema non lo segue ancora bene.</p>' if k=='electroswing' and i==1 else ''
        o.append(f'<li id="{k}-{i}"><b>{i}. {e(s["title"])}</b> <span>{s["bpm"]} bpm</span><p class="s">Da fare</p>{note}<p>{e(s["idea"])}</p><pre>{e(s["prompt"])}</pre>{cop%"Copia prompt"}</li>')
    st=f'{n} nel gioco, {tot-n} da fare' if n else f'{tot} da fare'
    return f'<details id="{k}"><summary><b>{e(NAME[k])}</b> <span>«{e(a["album"])}»</span><em class="{"has" if n else ""}">{st}</em></summary><ul class="l">{"".join(o)}</ul></details>',n,tot
B=[alb(k) for k in ORD]; MISS=[k for k,b in zip(ORD,B) if not b[1]]; ing=sum(b[1] for b in B); tot=sum(b[2] for b in B)
first=''.join(f'<li><a href="#{k}">{e(NAME[k])}</a>: {e(A[k]["songs"][0]["title"])}</li>' for k in MISS)
page=f'''<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><title>Album Party Tunnel</title>
<meta name="claude:search" content="Elenco semplice di {len(ORD)} album musicali per un gioco ritmico, uno per genere, da sei canzoni. Ogni album si apre e mostra quali canzoni sono già nel gioco e quali sono da fare, con il prompt per Suno e il tasto Copia. In fondo le impostazioni di Suno.">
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
.s{{font-weight:600}}.ok .s{{color:var(--ok);margin:4px 0 0}}
pre{{margin:0 0 8px;padding:12px;border-radius:8px;background:var(--pre);font:15px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}}
.set pre{{background:var(--box)}}
button{{width:100%;min-height:46px;border:0;border-radius:8px;background:var(--btn);color:var(--on);font:600 16px system-ui,-apple-system,sans-serif;cursor:pointer}}
:focus-visible{{outline:3px solid var(--ink);outline-offset:2px}}
</style></head><body>
<h1>Album Party Tunnel</h1>
<p>{len(ORD)} album da 6 canzoni, uno per genere. <b>{ing} canzoni già nel gioco, {tot-ing} da fare.</b> Aggiornato il 26 dicembre 2026.</p>
<h2>Da fare per prime</h2>
<p>La prima canzone dei generi che nel gioco mancano ancora:</p><ol>{first}</ol>
<h2>Gli album</h2>
{"".join(b[0] for b in B)}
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
const open=()=>{{const d=location.hash.length>1&&document.getElementById(location.hash.slice(1));if(d&&d.tagName==='DETAILS'){{d.open=true;d.scrollIntoView()}}}};
addEventListener('hashchange',open);open();
document.addEventListener('click',e=>{{const a=e.target.closest('a[href^="#"]');if(a&&a.hash===location.hash)open()}});
}}
</script></body></html>'''
open(sys.argv[1],'w').write(page)
# controlli
bad=re.compile(r"\b(festival|rave|tribal|chant\w*|chopped|scratch\w*|anthem\w*|choir|vocal\w*|crowd|party|sing\w*|rap|chops?|gospel|opera\w*|stadium|triplet\w*|swung|shuffle\w*|no vocals)\b",re.I); T=[s['title'] for g in G.values() for s in g]; n=0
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
    if len(A[k]['songs'])+len(G.get(k,[]))!=6: print(k,'NON 6')
    if len(set(L))<len(L): print(k,'lead uguali',L)
print(n,'prompt; titoli doppi:',[t for t in T if T.count(t)>1], ing,tot, 'album doppi', [a['album'] for a in A.values() if [b['album'] for b in A.values()].count(a['album'])>1])
