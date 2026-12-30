"""La placette: mesure des vides et plan, avant et après la pose du 2026-12-30 (posée par l'Atelier)."""
import copy,importlib.util as u,json,math,os,subprocess,sys
ICI=os.path.dirname(os.path.abspath(__file__))
JEU=os.path.join(ICI,'..','..','..','..','..','..','games','la-petite-ligne-2')
sys.dont_write_bytecode=True
s=u.spec_from_file_location('d',os.path.join(ICI,'dessiner_plan.py'));d=u.module_from_spec(s);s.loader.exec_module(d)
R=(28,144,24,22)
def lit(ref):
  p='games/la-petite-ligne-2/donnees-src/lieux/combe-veilleuse/plan/dehors/';o=[]
  for f,k in(('mobilier.json','meubles'),('nature.json','arbres')): o+=json.loads(subprocess.check_output(['git','show',ref+':'+p+f],cwd=os.path.join(JEU,'..','..')))[k]
  return o
def T(t): 
  z=json.load(open(os.path.join(JEU,'donnees','commun','meubles',t+'.json')));return z['size']['w'],z['size']['h'],z['bricks']
MENU={'herbes-hautes','caillou','bordure-de-carre'}
def rects(l,gros=False):
  o=[]
  for m in l:
    if gros and m['type'] in MENU: continue
    w,h,b=T(m['type'])
    if (m.get('rotation') or 0)%2: w,h=h,w
    o.append((m['x']-w/2,m['y']-h/2,w,h))
  return o
def dr(p,r): return math.hypot(max(r[0]-p[0],0,p[0]-r[0]-r[2]),max(r[1]-p[1],0,p[1]-r[1]-r[3]))
MAIS=[tuple(b['rect']) for b in d.B]
def vide(l,gros):
  rs=[r for r in rects(l,gros) if r[0]<62 and r[0]>18 and 134<r[1]<176]+MAIS
  best=(0,)
  for i in range(0,49):
    for j in range(0,45):
      p=(28+i/2,144+j/2); q=min(dr(p,r) for r in rs)
      if q>best[0]: best=(q,p)
  return round(best[0],1),best[1]
def etat(n,l):
  k=[m for m in l if 28<=m['x']<=52 and 144<=m['y']<=166]
  a,b=vide(l,False),vide(l,True)
  g=[m for m in k if T(m['type'])[2]]
  print(n,len(k),'éléments, dont',len(g),'avec un geste; plus grand vide: rayon',a,'; en ne comptant ni herbes ni cailloux:',b)
BOUGE={'placette-chevalet':(37.5,159),'placette-bois':(48.5,161.5),'placette-panier':(40.5,151.5),'placette-tonneau':(33.5,152.5),'placette-abandon-6':(29.5,151.5),'placette-pave-2':(51.5,149.5),
 'placette-abandon-5':(46.5,157.5),'placette-abandon-7':(45.5,152.5),'placette-tonnelet':(48.5,150.5)}
AJOUT=[ # id,type,x,y,rot,scène,raison
('marche-caisse-1','caisse',45.5,150.5,0,'3',"une caisse du dernier marché, vide, à la place de l'étal"),
('marche-caisse-2','caisse',46.5,149.5,0,'3',"une autre caisse du dernier marché, que personne n'a rechargée"),
('marche-ardoise','ardoise-de-boutique',42.5,150.5,0,'3',"les prix du dernier marché, effacés par la pluie"),
('quilles-butee','butee-de-quilles',30.5,158,0,'4',"le fond de la piste de quilles, côté versant: il arrêtait les boules avant la pente"),
('quilles-planche','planche-de-quilles',33.5,158,0,'4',"la piste de quilles des dimanches, restée en place: il n'y a plus ni quilles ni boules"),
('fontaine-baquet','baquet-de-lessive',40.5,150.5,0,'2',"la lessive se faisait à la fontaine; la pluie remplit le baquet qu'on a laissé"),
('feu-tabouret','tabouret-de-ferme',50.5,158.5,0,'1',"un siège près du feu: quelqu'un vient encore s'y asseoir"),
('cartes-tabouret-1','tabouret-de-ferme',32.5,152.5,0,'4',"le siège d'un joueur de cartes, au tonneau"),
('cartes-tabouret-2','tabouret-de-ferme',33.5,151.5,0,'4',"l'autre siège, repoussé: la partie s'est arrêtée là"),
('bal-chaise','chaise',43.5,158,2,'5',"une chaise seule au milieu de la place, tournée vers le kiosque, plus haut: on demandait d'apporter la sienne au dernier bal"),
('fete-affiche','combe-affiche-du-bal',49.5,150.5,0,'5',"l'affiche du dernier bal, sur ses pieds, lue en entrant dans la rue"),
]
base=lit('b5d77758f449')
def apres():
  l=copy.deepcopy(base)
  for m in l:
    if m['id'] in BOUGE: m['x'],m['y']=BOUGE[m['id']]; m['b']=1
  return l+[dict(id=i,type=t,x=x,y=y,rotation=r,a=1,pourquoi=w) for i,t,x,y,r,s,w in AJOUT]
l=apres(); etat('avant la pose',base); etat('posé',l)
k=[m for m in l if 26<=m['x']<=54 and 142<=m['y']<=168]
for i,m in enumerate(k):
  w,h,b=T(m['type']); 
  if (m.get('rotation') or 0)%2:w,h=h,w
  r=(m['x']-w/2+.05,m['y']-h/2+.05,w-.1,h-.1)
  for n in k[i+1:]:
    a,c,_=T(n['type'])
    if (n.get('rotation') or 0)%2:a,c=c,a
    q=(n['x']-a/2+.05,n['y']-c/2+.05,a-.1,c-.1)
    if d.chevauche(r,q) and 'tilleul' not in m['id']+n['id']: print('CHEVAUCHE',m['id'],n['id'])
  sol=json.load(open(os.path.join(JEU,'donnees','commun','meubles',m['type']+'.json')))['solid']
  if sol:
    for a,b_,c in d.A:
      if d.type_densite(a,b_,c) is None: continue
      if min(d.d_seg((r[0]+r[2]*x,r[1]+r[3]*y),d.N[a],d.N[b_]) for x in(0,.5,1) for y in(0,.5,1))<.75: print('PASSAGE',m['id'],a,b_)

K=30;X0,Y0,W,H=26,142,29,27
SC={'1':'#C2502E','2':'#2F7FA6','3':'#B07A1E','4':'#5C7F3A','5':'#7A4A92','6':'#5C7F3A'}
SCENES={'1':(48,157.7,3.4,5.6,'Le feu tenu'),'2':(33.8,148.8,7.4,6.2,'La fontaine'),'3':(41.6,149.3,5.8,2.6,"Le dernier marché"),'4':(29.8,150.7,4.3,2.6,'Les jeux'),'6':(29.8,156.7,6.6,2.6,'Les quilles'),'5':(48.8,149.8,1.5,1.5,"L'affiche")}
o=['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="1230" font-family="DejaVu Sans" font-size="13"><rect width="100%%" height="100%%" fill="#FFFDF5"/>'%(2*W*K+60)]
def t(x,y,s,c='#10181A',z=13,g=0): o.append('<text x="%.1f" y="%.1f" fill="%s" font-size="%d"%s>%s</text>'%(x,y,c,z,' font-weight="bold"' if g else '',s))
def panneau(ox,titre,l,apres):
  f=lambda x,y:(ox+(x-X0)*K,60+(y-Y0)*K)
  t(ox,40,titre,z=20,g=1)
  o.append('<clipPath id="c%d"><rect x="%d" y="60" width="%d" height="%d"/></clipPath><g clip-path="url(#c%d)">'%(ox,ox,W*K,H*K,ox))
  x,y=f(X0,Y0);o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#B9C79A"/>'%(x,y,W*K,H*K))
  x,y=f(28,144);o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#E0D8C4"/>'%(x,y,24*K,22*K))
  x,y=f(52,149);o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#E0D8C4"/>'%(x,y,4*K,8*K))
  for i in range(X0,X0+W+1): a=f(i,Y0);o.append('<path d="M%d %d v%d" stroke="#000" stroke-opacity="%s"/>'%(a[0],a[1],H*K,.18 if i%5==0 else .05))
  for j in range(Y0,Y0+H+1): a=f(X0,j);o.append('<path d="M%d %d h%d" stroke="#000" stroke-opacity="%s"/>'%(a[0],a[1],W*K,.18 if j%5==0 else .05))
  for a,b,c in d.A:
    if d.type_densite(a,b,c) is None: continue
    p,q=f(*d.N[a][:2]),f(*d.N[b][:2]);o.append('<path d="M%.0f %.0f L%.0f %.0f" stroke="#fff" stroke-width="%d" stroke-opacity=".75"/>'%(*p,*q,1.5*K))
  for b in d.B:
    r=b['rect'];x,y=f(r[0],r[1]);o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#8C6A5A"/>'%(x,y,r[2]*K,r[3]*K))
  if apres:
    for k,(x,y,w,h,n) in SCENES.items():
      a=f(x,y);o.append('<rect x="%.0f" y="%.0f" width="%.0f" height="%.0f" rx="10" fill="%s" fill-opacity=".13" stroke="%s" stroke-width="2" stroke-dasharray="6 4"/>'%(*a,w*K,h*K,SC[k],SC[k]))
  for m in l:
    if not(26<=m['x']<=55 and 142<=m['y']<=169): continue
    w,h,br=T(m['type']);
    if (m.get('rotation') or 0)%2:w,h=h,w
    if m['type']=='tilleul': a=f(m['x'],m['y']);o.append('<circle cx="%.0f" cy="%.0f" r="%d" fill="#4F7A3A" fill-opacity=".55"/>'%(*a,1.6*K));continue
    c='#D9480F' if m['type']=='brasero' else '#1F7A4D' if m.get('a') else '#C98A00' if m.get('b') else '#9DB37A' if m['type'] in MENU else '#6B7280'
    a=f(m['x']-w/2+.1,m['y']-h/2+.1);o.append('<rect x="%.0f" y="%.0f" width="%.0f" height="%.0f" fill="%s" stroke="%s" stroke-width="%d"/>'%(*a,(w-.2)*K,(h-.2)*K,c,'#B3123A' if br else '#222',3 if br else 1))
  if apres:
    for k,(x,y,w,h,n) in SCENES.items():
      a=f(x,y+h);L=len(n)*9+26;o.append('<rect x="%.0f" y="%.0f" width="%d" height="19" fill="%s"/>'%(a[0],a[1]+1,L,SC[k]));t(a[0]+5,a[1]+15,('4' if k=='6' else k)+' '+n,'#fff',13,1)
  q,p=vide(l,True);a=f(*p);o.append('<circle cx="%.0f" cy="%.0f" r="%.0f" fill="none" stroke="#B3123A" stroke-width="3" stroke-dasharray="4 6"/>'%(*a,q*K))
  o.append('</g>');t(ox,60+H*K+22,'Plus grand vide (cercle rouge): rayon %s m, sans compter herbes ni cailloux.'%str(q).replace('.',','),z=15)
panneau(20,"Avant la pose (51 éléments, 14 gestes)",base,False);panneau(40+W*K,'Posé (62 éléments, 19 gestes)',apres(),True)
y=930
for c,s in (('#1F7A4D','ajouté'),('#C98A00','déplacé'),('#6B7280','inchangé'),('#9DB37A','herbe, caillou, bordure'),('#D9480F','brasero allumé')): 
  o.append('<rect x="20" y="%d" width="16" height="16" fill="%s"/>'%(y-13,c));t(44,y,s);y+=22
for z in ("Cadre rouge: un geste (s'asseoir, lire, prendre...).",'Bande blanche: passage de 1,5 m, laissé libre.','Un carreau: 1 m. Nord en haut.',"Avant le lot de décembre: 10 éléments, 1 geste, vide de 12,1 m."): t(20,y,z);y+=22
y=930
for i,(id_,ty,x,yy,r,s,w) in enumerate(AJOUT): t(620,y+i*22,'%s  %s (%s; %s)'%(s,id_,str(x).replace('.',','),str(yy).replace('.',',')),SC[s],13,1);t(960,y+i*22,w)
o.append('</svg>');open(os.path.join(ICI,'placette-proposition.svg'),'w').write('\n'.join(o))
