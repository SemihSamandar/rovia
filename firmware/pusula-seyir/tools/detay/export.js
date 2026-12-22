// Detailed stop models from the Seyir demo page, as world-space polygons.
//   node tools/detay/export.js > tools/detay/models.json
// Runs the demo's own model builder (demo.html) on demo.json, so the card shows
// the models that were approved in the browser demo.
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'demo.html'),'utf8');
const a=html.indexOf('<script>')+10,b=html.indexOf('// ---------------- panel');
// The card draws these models on the plain daylight map: day palette, and rounder
// domes, drums, minarets and towers than the browser demo could afford.
let src=html.slice(a,b);
const patch=(from,to)=>{if(!src.includes(from))throw new Error('demo.html changed: '+from);src=src.replace(from,to)};
patch('let D=null,total=0,mode=0,','let D=null,total=0,mode=2,');
patch('function circle(cx,cz,r,seg){','function circle(cx,cz,r,seg){if(seg>=8)seg=Math.round(seg*1.5);');
patch('[,cx,cz,r,y0,h,pal,layer,seg,dx,dz]=sp,K=6','[,cx,cz,r,y0,h,pal,layer,seg0,dx,dz]=sp,seg=Math.round(seg0*1.5),K=8');
const api=new Function(src+';return {scene,get LM(){return LM},faceColor};')();
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'demo.json'),'utf8'));
api.scene.prepare(data);
const R=v=>Math.round(v*1000)/1000;
const out=[];
for(const l of api.LM){
  const faces=[];
  const add=pt=>{for(const f of pt.faces)faces.push({p:f.p.map(q=>q.map(R)),n:f.n.map(R),c:api.faceColor(f,0),d:f.host!=null?1:0,
    // a window with its light on: glows on the card's night theme
    w:f.win!=null&&(f.seed%100)<f.win*100?1:0})};
  l.parts.forEach(add);
  for(const g of l.free)g.parts.forEach(add);
  out.push({name:l.name,faces});
}
process.stdout.write(JSON.stringify(out));
