(function(root){
 "use strict";
 function points(rows){
  const valid=rows.filter(root.MyVibeSnapshots.valid).sort((a,b)=>a.at-b.at);
  if(!valid.length)return [];
  const start=valid[0].at,end=valid.at(-1).at;
  return valid.map(s=>({x:end===start?180:32+296*(s.at-start)/(end-start),y:12+100*(100-s.score)/100}));
 }
 function render(rows){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 360 132");svg.setAttribute("width","100%");
  function node(tag,attrs,text){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;svg.append(n);return n;}
  for(const score of [0,50,100]){
   const y=12+100-score;
   node("line",{x1:32,x2:328,y1:y,y2:y,stroke:"#94a3b8","stroke-dasharray":score===50?"4 3":"none"});
   node("text",{x:2,y:y+4,fill:"currentColor","font-size":10},score);
  }
  const p=points(rows);
  if(p.length>1)node("polyline",{points:p.map(v=>v.x+","+v.y).join(" "),fill:"none",stroke:"#2563eb","stroke-width":2});
  for(const v of p)node("circle",{cx:v.x,cy:v.y,r:3,fill:"#2563eb"});
  return svg;
 }
 root.MyVibeTrendChart={points,render};
})(globalThis);
