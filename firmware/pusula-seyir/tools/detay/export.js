// Detailed stop models from the Seyir demo page, as world-space polygons.
//   node tools/detay/export.js > tools/detay/models.json
// Runs the demo's own model builder (demo.html) on demo.json, so the card shows
// exactly the models that were approved in the browser demo.
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'demo.html'),'utf8');
const a=html.indexOf('<script>')+10,b=html.indexOf('// ---------------- panel');
const api=new Function(html.slice(a,b)+';return {scene,get LM(){return LM},faceColor};')();
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'demo.json'),'utf8'));
api.scene.prepare(data);
const R=v=>Math.round(v*1000)/1000;
const out=[];
for(const l of api.LM){
  const faces=[];
  const add=pt=>{for(const f of pt.faces)faces.push({p:f.p.map(q=>q.map(R)),n:f.n.map(R),c:api.faceColor(f,0),d:f.host!=null?1:0})};
  l.parts.forEach(add);
  for(const g of l.free)g.parts.forEach(add);
  out.push({name:l.name,faces});
}
process.stdout.write(JSON.stringify(out));
