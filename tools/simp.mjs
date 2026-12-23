import fs from 'fs';import {MeshoptSimplifier as S} from 'meshoptimizer/meshopt_simplifier.module.js';
await S.ready;
const [,,base,target]=process.argv;
const b=fs.readFileSync(base+'.v'),i=fs.readFileSync(base+'.i');
const v=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),f=new Uint32Array(i.buffer.slice(i.byteOffset,i.byteOffset+i.length));
const [o,e]=S.simplify(f,v,3,Math.min(+target*3,f.length),1.0,[]);
fs.writeFileSync(base+'.o',Buffer.from(o.buffer,o.byteOffset,o.byteLength));console.log(base,f.length/3,'->',o.length/3,e);
