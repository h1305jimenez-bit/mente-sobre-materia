// Atrapar balas una por una con el tiempo detenido y lanzarlas con la mano.
(function(){
 if(!window.EXT)return;
 let hb=null,hbT=0;
 const near=()=>{let best=null,bd=useCam?95:70;for(const s of shots){if(!s.frozen||s.owner!=='r')continue;const[x,y,z]=toScreen(s.p);if(z>1)continue;const d=Math.hypot(x-H.x,y-H.y);if(d<bd){bd=d;best=s}}return best};
 const _tg=tryGrab;
 tryGrab=function(){
  if(state==='play'&&!hb&&(stopOn||stopGrace>0)){const s=near();if(s){
   shots.splice(shots.indexOf(s),1);hb=s;hbT=0;s.frozen=0;
   ring(s.p.clone(),'#5dff9a',.8,.3);tone(1300,.12,'sine',.04,0,1800);say('¡Bala atrapada! Muévela rápido para lanzarla');ev('catch');return}}
  return _tg.apply(this,arguments)};
 function release(throwIt){const s=hb;hb=null;if(!s)return;
  if(throwIt){const tg=aimPoint();s.owner='p';s.dmg=Math.max(s.dmg||8,14);s.life=4;s.v.copy(tg.sub(s.p).normalize().multiplyScalar(36));
   ring(s.p.clone(),'#ffffff',1.2,.3);noise(.2,.2,1800);tone(500,.2,'sawtooth',.03,0,1600);say('¡Bala de regreso!');ev('bulletThrow')}
  else{s.owner='x';s.drop=1;s.life=4;s.v.set(0,0,0)}
  shots.push(s)}
 EXT.start.push(()=>{if(hb){S.remove(hb.m);hb=null}});
 EXT.update.push((sdt,dt)=>{
  if(!hb)return;
  if(state!=='play'){release(0);return}
  hbT+=dt;const tgt=camRayPoint(H.x,H.y,2.3);hb.p.lerp(tgt,Math.min(1,dt*14));hb.m.position.copy(hb.p);
  if(hb.bul)hb.m.lookAt(aimPoint());
  const fast=Math.hypot(H.vx,H.vy)>(useCam?1000:1300);
  if(hbT>.15&&(fast||!H.pinch))release(fast||hbT>.35)});
 EXT.draw.push((og,w,h)=>{
  if(state!=='play'||!(stopOn||stopGrace>0)||hb)return;const s=near();if(!s)return;const[x,y]=toScreen(s.p);
  og.strokeStyle='rgba(93,255,154,.9)';og.lineWidth=2;og.beginPath();og.arc(x,y,16+Math.sin(performance.now()/120)*3,0,7);og.stroke();
  og.font='bold 13px system-ui';og.fillStyle='#5dff9a';og.textAlign='center';og.fillText('cierra la mano: atrapa',x,y-24)});
})();
