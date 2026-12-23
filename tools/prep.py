# Готовит модель из файлов Brain for Blender: python3 prep.py <папка с pial_DK_obj и subcortical_obj>
import numpy as np,subprocess,json,base64,glob,os,sys
from scipy.spatial import cKDTree as KD
from scipy import ndimage as ND
D=os.path.join(sys.argv[1],'')
def obj(p):
    V=[];F=[]
    for l in open(p):
        if l[:2]=='v ':V.append([float(x) for x in l.split()[1:4]])
        elif l[:2]=='f ':
            q=[int(x.split('/')[0])-1 for x in l.split()[1:]]
            for k in range(1,len(q)-1):F.append([q[0],q[k],q[k+1]])
    return np.array(V,np.float32),np.array(F,np.int64)
def weld(V,F):
    k=np.round(V*1e4).astype(np.int64);_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True)
    F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return V[i],F
def simp(n,V,F,t):
    V.astype('<f4').tofile(n+'.v');F.astype('<u4').tofile(n+'.i')
    print(subprocess.run(['node','simp.mjs',n,str(t)],capture_output=True,text=True).stdout.strip())
    return np.fromfile(n+'.o','<u4').reshape(-1,3).astype(np.int64)
def norms(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
    for k in range(3):np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
G={} ;GL=[]
def gid(r,b,s=''):
    k=(r,b,s)
    if k not in G:G[k]=len(GL);GL.append({'r':r,'b':b,'s':s})
    return G[k]
def classify(r,c,T):
    """r: names per centroid; c: centroids -> group ids"""
    out=np.zeros(len(c),int);ax=np.abs(c[:,0]);y=c[:,1];z=c[:,2]
    def d(a,reg): return T[reg].query(c[a])[0]
    for reg in np.unique(r):
        a=np.where(r==reg)[0];Y=y[a];Z=z[a];X=ax[a];B=np.full(len(a),'',object);S_=np.full(len(a),'',object)
        if reg=='precentral':
            B[:]='6';B[d(a,'postcentral')<8.5]='4';S_[:]=np.where(Z>38,'up',np.where(Z>14,'mid','low'))
        elif reg=='postcentral':
            B[:]='1–2';B[d(a,'precentral')<7]='3';S_[:]=np.where(Z>38,'up',np.where(Z>14,'mid','low'))
        elif reg=='paracentral':
            m=np.median(Y);B[:]=np.where(Y>m-4,'4','5')
        elif reg=='superiorfrontal':
            B[:]=np.select([Y<24,Y<42,Y<58],['6','8','9'],'10');S_[:]=np.where(X<10.5,'med','lat')
        elif reg=='caudalmiddlefrontal':B[:]=np.where(Y<18,'6','8')
        elif reg=='rostralmiddlefrontal':B[:]=np.select([Y>54,Z>3],['10','9'],'46')
        elif reg=='lateralorbitofrontal':B[:]=np.where(X>29,'47','11')
        elif reg=='medialorbitofrontal':B[:]=np.where(Z>-18,'12','11')
        elif reg=='superiortemporal':
            B[:]='22';S_[:]=np.where(Y<-26,'post','ant');q=d(a,'transversetemporal')<7;B[q]='42';S_[q]='';q=(Y>3)&(B!='42');B[q]='38';S_[q]=''
        elif reg=='middletemporal':B[:]=np.where(Y>-50,'21','37')
        elif reg=='inferiortemporal':B[:]=np.where(Y>-48,'20','37')
        elif reg=='fusiform':B[:]=np.select([Y<-68,Y<-42],['19','37'],'20')
        elif reg=='inferiorparietal':B[:]=np.where(Y<-78,'19','39')
        elif reg=='superiorparietal':B[:]='7';B[d(a,'postcentral')<8]='5';B[Y<-80]='19'
        elif reg=='precuneus':B[:]=np.where(Z>14,'7','31')
        elif reg in('cuneus','lingual'):B[:]=np.where(d(a,'pericalcarine')<9,'18','19')
        elif reg=='lateraloccipital':B[:]=np.where(Y<-88,'18','19')
        else:
            B[:]={'parsopercularis':'44','parstriangularis':'45','parsorbitalis':'47','frontalpole':'10','rostralanteriorcingulate':'32','caudalanteriorcingulate':'24','posteriorcingulate':'23','isthmuscingulate':'29–30','insula':'','transversetemporal':'41','temporalpole':'38','bankssts':'21','supramarginal':'40','pericalcarine':'17','entorhinal':'28','parahippocampal':'35–36','unknown':''}[reg]
        out[a]=[gid(reg,b,s) for b,s in zip(B,S_)]
    return out
def smooth(F,L,it):
    e=np.sort(F[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1);t=np.repeat(np.arange(len(F)),3)
    o=np.lexsort((e[:,1],e[:,0]));e=e[o];t=t[o];s=np.where((e[1:]==e[:-1]).all(1))[0]
    nb=np.full((len(F),3),-1);c=np.zeros(len(F),int)
    for a,b in zip(t[s],t[s+1]):
        for p,q in((a,b),(b,a)):
            if c[p]<3:nb[p,c[p]]=q;c[p]+=1
    for _ in range(it):
        l=np.where(nb>=0,L[nb],-1);m=(l[:,0]==l[:,1]);n=(l[:,1]==l[:,2]);k=(l[:,0]==l[:,2]);R=L.copy()
        R[m]=l[m,0];R[n]=l[n,1];R[k]=l[k,0];R[R<0]=L[R<0];L=R
    return L
def depth(V):
    p=np.floor(V.min(0))-14;I=np.round(V-p).astype(int);g=np.zeros(I.max(0)+15,bool);g[tuple(I.T)]=1
    r=ND.distance_transform_edt(~g)<=7;r=ND.binary_fill_holes(r);r=ND.distance_transform_edt(r)>7;r=ND.binary_fill_holes(r)
    E=ND.distance_transform_edt(r);return E[tuple(I.T)]
blob=bytearray();parts=[]
def put(name,V,F,extra=None,**kw):
    N=norms(V,F) if 'N' not in kw else kw.pop('N')
    lo=V.min(0);sc=(V.max(0)-lo).max()/65535
    q=np.round((V-lo)/sc).astype('<u2');q=np.c_[q,np.zeros(len(q),'<u2') if extra is None else extra.astype('<u2')]
    n=np.c_[np.round(N*127).astype('i1'),np.zeros(len(V),'i1')]
    idx=F.astype('<u4' if len(V)>65535 else '<u2')
    m={'name':name,'nv':len(V),'nt':len(F),'lo':[round(float(x),4) for x in lo],'sc':float(sc),'i4':len(V)>65535,**kw}
    for k,a in(('p',q),('n',n),('i',idx)):
        while len(blob)%4:blob.append(0)
        m[k]=len(blob);blob.extend(a.astype(a.dtype).tobytes())
    parts.append(m)
cent={}
for h in('lh','rh'):
    Vs=[];Fs=[];Ls=[];o=0;names=[]
    for f in sorted(glob.glob(D+f'pial_DK_obj/{h}.pial.DK.*.obj')):
        r=f.split('.')[-2];v,t=obj(f);Vs.append(v);Fs.append(t+o);o+=len(v);Ls+= [r]*len(t)
    V=np.concatenate(Vs);F=np.concatenate(Fs);L=np.array(Ls)
    k=np.round(V*1e4).astype(np.int64);_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);V=V[i];F=inv.reshape(-1)[F]
    T={r:KD(V[np.unique(F[L==r])]) for r in np.unique(L)}
    C=V[F].mean(1)
    dep=depth(V);print(h,len(V),len(F),'depth',np.percentile(dep,[5,50,95,100]))
    N0=norms(V,F)
    S=simp(h,V,F,72000);c=V[S].mean(1);r=L[KD(C).query(c)[1]]
    g=smooth(S,classify(r,c,T),10)
    # сгладить линии границ: граничные вершины сдвигаются вдоль поверхности
    P=V.copy();e=np.sort(S[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1);t=np.repeat(np.arange(len(S)),3)
    o=np.lexsort((e[:,1],e[:,0]));e=e[o];t=t[o];q=np.where((e[1:]==e[:-1]).all(1))[0];q=q[g[t[q]]!=g[t[q+1]]];E=e[q]
    deg=np.bincount(E.reshape(-1),minlength=len(P));mv=deg==2;orig=V[S];n0=np.cross(orig[:,1]-orig[:,0],orig[:,2]-orig[:,0])
    for _ in range(12):
        A_=np.zeros_like(P)
        for a_,b_ in((0,1),(1,0)):np.add.at(A_,E[:,a_],P[E[:,b_]])
        d_=np.zeros_like(P);d_[mv]=A_[mv]/2-P[mv];d_-=(d_*N0).sum(1,keepdims=True)*N0;Q=P+.45*d_
        w_=Q[S];f_=(np.cross(w_[:,1]-w_[:,0],w_[:,2]-w_[:,0])*n0).sum(1)<=.12*(n0**2).sum(1);bad=np.zeros(len(P),bool);bad[S[f_]]=1;Q[bad]=P[bad];P=Q
    print('граница',mv.sum(),'сдвиг',np.linalg.norm(P-V,axis=1)[mv].mean())
    key=np.unique(np.c_[S.reshape(-1),np.repeat(g,3)],axis=0,return_inverse=True);K=key[0];FF=key[1].reshape(-1,3)
    ex=K[:,1]+256*np.clip(np.round(dep[K[:,0]]*8),0,255).astype(int)
    put(h,P[K[:,0]],FF,ex,N=N0[KD(V).query(P[K[:,0]])[1]],kind='cortex')
    A=np.linalg.norm(np.cross(V[S[:,1]]-V[S[:,0]],V[S[:,2]]-V[S[:,0]]),axis=1)
    for q in np.unique(g):
        a=g==q;w=A[a]*np.exp(-dep[S[a]].mean(1)/4);m=(c[a]*w[:,None]).sum(0)/w.sum()
        p=c[a][np.argmin(((c[a]-m)**2).sum(1)+20*dep[S[a]].mean(1))]
        cent.setdefault(int(q),{})[h]=[round(float(x),1) for x in p]+[int(A[a].sum())]
for f in sorted(glob.glob(D+'subcortical_obj/*.obj')):
    n=os.path.basename(f)[:-4];v,t=weld(*obj(f))
    if 'White' in n: continue
    tgt=16000 if 'Cerebellum' in n else 5000 if n=='Brain-Stem' else 3500
    s=simp('s',v,t,tgt)
    def emit(nm,s):
        u,inv=np.unique(s,return_inverse=True);put(nm,v[u],inv.reshape(-1,3),kind='deep',N=norms(v,s)[u])
    if n=='Brain-Stem':
        c=v[s].mean(1);print('stem',v.min(0),v.max(0))
        for z0 in range(int(v[:,2].min()),int(v[:,2].max()),6):
            a=v[(v[:,2]>=z0)&(v[:,2]<z0+6)];print(z0,a.min(0).round(),a.max(0).round())
        np.savez('stem.npz',v=v,s=s)
        ax=c[:,2]+0.35*(c[:,1]+30)  # наклонная ось
        for nm,a in(('Midbrain',ax>-19),('Pons',(ax<=-19)&(ax>-44)),('Medulla',ax<=-44)):emit(nm,s[a])
    else: emit(n,s)
for k,x in enumerate(GL):x['c']=cent.get(k,{})
json.dump({'groups':GL,'parts':parts,'bytes':len(blob)},open('meta.json','w'),ensure_ascii=False)
open('brain.bin','wb').write(blob);print(len(GL),len(blob)/1e6)
for p in parts:print(p['name'],p['nv'],p['nt'],end='; ')
