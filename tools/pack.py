# Собирает meta.json и brain.bin в ../brain.json
import json,base64
m=json.load(open('meta.json'));b=open('brain.bin','rb').read()
L=[json.dumps({'groups':m['groups']},ensure_ascii=False,separators=(',',':'))]
for p in m['parts']:
    e=lambda o,n:base64.b64encode(b[o:o+n]).decode()
    q=dict(p);q['p']=e(p['p'],p['nv']*8);q['n']=e(p['n'],p['nv']*4);q['i']=e(p['i'],p['nt']*3*(4 if p['i4'] else 2))
    L.append(json.dumps(q,separators=(',',':')))
s='[\n'+',\n'.join(L)+'\n]\n';open('../brain.json','w').write(s);print(len(s.encode()))
