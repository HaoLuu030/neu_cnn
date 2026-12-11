/* Perspective production line with WebGL and Canvas 2D renderers. World axes: X = conveyor travel, Y = up. */
window.createFactoryScene = function(canvas) {
  const ctx=canvas.getContext('2d');
  if(!ctx) throw Error('Canvas rendering unavailable. Try another browser.');
  const cache=new Map(),objects=[],rollers=[];const rgba=(h,a=1)=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255,a];
  function build(key,fn){if(cache.has(key))return cache.get(key);const faces=[];function tri(p,q,r,n){faces.push({v:[p,q,r],n:Array.isArray(n[0])?n[0]:n});}function quad(a,b,c,d,n,normals){faces.push({v:[a,b,c,d],n,normals});}fn(tri,quad);const g={faces};cache.set(key,g);return g;}
  function boxGeo(w,h,d){return build(`b${w},${h},${d}`,(t,q)=>{const x=w/2,y=h/2,z=d/2;q([-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z],[0,0,1]);q([x,-y,-z],[-x,-y,-z],[-x,y,-z],[x,y,-z],[0,0,-1]);q([-x,y,z],[x,y,z],[x,y,-z],[-x,y,-z],[0,1,0]);q([-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z],[0,-1,0]);q([x,-y,z],[x,-y,-z],[x,y,-z],[x,y,z],[1,0,0]);q([-x,-y,-z],[-x,-y,z],[-x,y,z],[-x,y,-z],[-1,0,0]);});}
  function cylinderGeo(r,len,axis='y',top=r){return build(`c${r},${len},${axis},${top}`,(t,q)=>{const N=24,fix=p=>axis==='z'?[p[0],p[2],p[1]]:p;for(let i=0;i<N;i++){let a=i*2*Math.PI/N,b=(i+1)*2*Math.PI/N;let p=fix([r*Math.cos(a),-len/2,r*Math.sin(a)]),s=fix([r*Math.cos(b),-len/2,r*Math.sin(b)]),v=fix([top*Math.cos(b),len/2,top*Math.sin(b)]),w=fix([top*Math.cos(a),len/2,top*Math.sin(a)]);const normal=angle=>fix([Math.cos(angle),0,Math.sin(angle)]);q(p,s,v,w,normal((a+b)/2),[normal(a),normal(b),normal(b),normal(a)]);t(fix([0,-len/2,0]),s,p,fix([0,-1,0]));t(fix([0,len/2,0]),w,v,fix([0,1,0]));}});}
  function flatGeo(w,d,axis='y'){return build(`p${w},${d},${axis}`,(t,q)=>{if(axis==='y')q([-w/2,0,d/2],[w/2,0,d/2],[w/2,0,-d/2],[-w/2,0,-d/2],[0,1,0]);else q([-w/2,-d/2,0],[w/2,-d/2,0],[w/2,d/2,0],[-w/2,d/2,0],[0,0,1]);});}
  function obj(g,x,y,z,c,options={}){let o={g,p:[x,y,z],c:rgba(c,options.alpha??1),...options};objects.push(o);return o;}
  const box=(w,h,d,x,y,z,c,o)=>obj(boxGeo(w,h,d),x,y,z,c,o);const cyl=(r,l,x,y,z,c,axis='y',o)=>obj(cylinderGeo(r,l,axis),x,y,z,c,o);const plane=(w,d,x,y,z,c,axis='y',o)=>obj(flatGeo(w,d,axis),x,y,z,c,o);
  const textures=new Map();function tex(source){if(typeof source!=='string')return source;if(textures.has(source))return textures.get(source);const im=new Image();im.src=source;textures.set(source,im);return im;}
  function label(text,bg='#243b53',fg='#f7fbff'){const c=document.createElement('canvas');c.width=512;c.height=112;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,512,112);ctx.fillStyle=fg;ctx.font='bold 66px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,56);return tex(c);}
  const silver='b8c6d3',white='eef4f9',dark='394d61',blue='20bcf3',steel='8399ac';
  const room=buildWorkshop(box);
  // The floor and walls use the same perspective projection as the station.
  const cameraDistance=10;
  const rollerPitch=.26, endRoller=50;
  const beltLength=(2*endRoller+1)*rollerPitch;
  const halfLength=beltLength/2;
  for(const z of [-1.88,1.88]){
    for(let i=-39;i<=39;i++) box(.33,.008,.075,i*.33,-.008,z,i%2?'d3a34d':'59697a');
  }
  // Build equal sections so the frame, rollers and side rails end together.
  const sections=13, sectionLength=beltLength/sections;
  for(let i=0;i<sections;i++){
    const x=-halfLength+(i+.5)*sectionLength;
    box(sectionLength,.30,1.88,x,.90,0,steel);
    box(sectionLength,.07,1.70,x,1.07,0,dark);
    for(const z of [-.99,.99]){
      box(sectionLength,.28,.16,x,1.09,z,silver);
      box(sectionLength,.045,.18,x,1.25,z,white);
      box(.28,.24,.045,x,1.09,z*1.09,white);
      for(const dx of [-.07,.07])cyl(.035,.06,x+dx,1.09,z*1.13,dark,'z');
    }
  }
  for(const sign of [-1,1])for(let x=1.95;x<halfLength;x+=2.7){
    for(const z of [-.78,.78]){
      box(.20,.78,.20,sign*x,.45,z,silver);
      box(.11,.77,.035,sign*x,.45,z+.115,white);
      box(.36,.07,.36,sign*x,.045,z,dark);
      box(.38,.025,.38,sign*x,.014,z,'e4b84d');
    }
    box(.16,.12,1.68,sign*x,.36,0,steel);
  }
  for(let i=-endRoller;i<=endRoller;i++){
    const x=i*rollerPitch;
    cyl(.115,1.76,x,1.17,0,i%2?'a4b5c5':'b4c3d0','z');
    const stripe=box(.035,.009,1.70,x,1.287,0,'e5eef7');
    rollers.push({stripe,x,phase:i*.37});
  }
  // Frame the conveyor entrance and exit with posts outside the rails.
  for (const x of [-1.43, 1.43]) {
    for (const z of [-1.18, 1.18]) {
      box(.38, 1.66, .18, x, 1.98, z, silver);
      box(.46, .18, .24, x, 1.24, z, white);
      box(.048, .92, .018, x, 1.99, Math.sign(z)*1.28, blue, {unlit:1});
    }
    box(.38, .44, 2.52, x, 2.59, 0, silver);
    for (let j = 0; j < 4; j++) {
      box(.012, .026, .71, x + Math.sign(x)*.193, 2.43+j*.085, -.29, dark);
    }
  }
  // The back of the inspection bay sits behind both conveyor portals.
  box(2.52,1.48,.09,0,2.04,-1.20,'253c4a');
  for(const x of [-1.20,1.20]) box(.035,1.16,.025,x,2.10,-1.14,'78e2ef',{unlit:1});

  // Extrude a rolled sheet-metal hood with curved front and rear shoulders.
  function hood(width,x,color) {
    const profile=[[-1.28,0],[1.28,0]];
    for (let i=0;i<=12;i++){
      const angle=i*Math.PI/24;
      profile.push([.77+.51*Math.cos(angle),.09+.51*Math.sin(angle)]);
    }
    for (let i=12;i>=0;i--){
      const angle=i*Math.PI/24;
      profile.push([-.77-.51*Math.cos(angle),.09+.51*Math.sin(angle)]);
    }
    const mesh=build('hood'+width,(tri,quad)=>{
      const at=(side,[z,y])=>[side*width/2,y,z];
      for(let i=0;i<profile.length;i++){
        const a=profile[i], b=profile[(i+1)%profile.length];
        const dz=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dz,dy);
        const normal=[0,-dz/len,dy/len];
        const rolled=point=>[0,(point[1]-.09)/.51,(point[0]-Math.sign(point[0])*.77)/.51];
        const normals=a[1]>=.089 && b[1]>=.089 && Math.sign(a[0])===Math.sign(b[0])
          ? [rolled(a),rolled(a),rolled(b),rolled(b)] : undefined;
        quad(at(-1,a),at(1,a),at(1,b),at(-1,b),normal,normals);
        for(const side of [-1,1]) tri(at(side,[0,.20]),at(side,a),at(side,b),[side,0,0]);
      }
    });
    obj(mesh,x,2.79,0,color);
  }
  hood(2.44,0,'32475b');
  for (const x of [-1.43,1.43]) hood(.42,x,'dce5ee');
  // A flush service hatch gives the overhead view the same detail as the fascia.
  box(1.48,.018,1.16,-.22,3.401,-.04,'1e303e');
  box(1.44,.016,1.12,-.22,3.415,-.04,'a5b7c6');
  for(let i=0;i<9;i++){
    box(.76,.008,.045,-.22,3.428,-.39+i*.083,'425462');
  }
  for(const x of [-.85,.41])for(const z of [-.49,.41]){
    cyl(.033,.016,x,3.429,z,'dce7ec');
    box(.032,.003,.008,x,3.439,z,'536776');
  }
  // Follow the slope of the dark front fascia with the nameplate.
  const badge=build('badge',(_,quad)=>quad([-.88,0,0],[.88,0,0],[.88,.19,-.065],[-.88,.19,-.065],[0,.32,.95]));
  obj(badge,0,2.90,1.316,'ffffff',{texture:label('AI  INSPECTOR','#293d50'),unlit:1});
  box(2.50,.12,1.90,0,2.74,0,dark);
  cyl(.31,.25,0,2.56,0,steel);cyl(.25,.10,0,2.39,0,dark);
  cyl(.19,.035,0,2.325,0,blue,'y',{unlit:1});
  cyl(.27,.035,0,2.48,0,'dce9f2');
  cyl(.22,.030,0,2.34,0,'536d7c');
  for(const x of [-1.12,1.12]){
    box(.085,.035,1.62,x,2.662,0,'bdf8ff',{unlit:1});
  }
  box(2.95,.43,2.12,0,.68,0,silver);
  for(let i=0;i<4;i++)box(.04,.13,.025,1.05+i*.09,.68,1.08,dark);
  cyl(.13,.07,.97,3.425,0,dark);cyl(.095,.30,.97,3.60,0,'36bd82','y',{unlit:1});
  cyl(.105,.035,.97,3.77,0,dark);cyl(.098,.028,.97,3.64,0,'c3ffe5');
  const plateThickness=.10, plateBottom=1.292, plateTop=plateBottom+plateThickness;
  const beam=obj(cylinderGeo(.57,.92,'y',.09),0,1.85,0,'18cfff',{alpha:.21,unlit:1,beam:true,hidden:true});const scanLine=box(.88,.006,.035,0,plateTop+.006,0,blue,{unlit:1,hidden:true});
  // Loading-zone frame and output-zone frame; geometry follows orbit view.
  function zone(x,c){for(const z of [-.55,.55])box(1.25,.022,.05,x,1.31,z,c,{unlit:1});for(const dx of [-.60,.60])box(.05,.022,1.1,x+dx,1.31,0,c,{unlit:1});}zone(-4.14,blue);zone(4.14,'20b87b');
  let renderMetal;
  try {renderMetal=createStationRenderer();} catch (error) {console.warn("Using Canvas 2D renderer",error);}
  const dynamic=new Set([...rollers.map(r=>r.stripe),beam,scanLine]);
  const products=new Set();
  function createProduct(sample){
    const x=-4.25;
    const body=box(.92,plateThickness,.94,x,plateBottom+plateThickness/2,0,silver);
    const top=plane(.90,.92,x,plateTop+.001,0,'ffffff','y',{texture:tex(sample.image_url),unlit:1});
    const p={x,body,top};
    products.add(p);dynamic.add(body);dynamic.add(top);
    return p;
  }
  function moveProduct(p,x){p.x=x;p.body.p[0]=x;p.top.p[0]=x;}function removeProduct(p){products.delete(p);for(const o of [p.body,p.top]){dynamic.delete(o);const i=objects.indexOf(o);if(i>=0)objects.splice(i,1);}}
  let yaw=.29,elev=.29,zoom=1,drag=null,phase=0;const presets=[[.29,.29],[-.29,.29],[0,.29],[0,Math.PI/2]];let preset=0, wantedYaw=yaw, wantedElev=elev, wantedZoom=zoom;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(!drag)return;wantedYaw=Math.max(-.32,Math.min(.32,wantedYaw+(e.clientX-drag.x)*.007));wantedElev=Math.max(.18,Math.min(Math.PI/2,wantedElev+(e.clientY-drag.y)*.006));drag={x:e.clientX,y:e.clientY};});for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>drag=null);canvas.addEventListener('wheel',e=>{e.preventDefault();wantedZoom=Math.max(.98,Math.min(1.5,wantedZoom*Math.exp(-e.deltaY*.001)));},{passive:false});
  function orbit(){preset=(preset+1)%presets.length;const [angle,tilt]=presets[preset];const delta=angle-yaw;wantedYaw=yaw+Math.atan2(Math.sin(delta),Math.cos(delta));wantedElev=tilt;wantedZoom=1;}
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const light=[-.48,.75,.43],rim=[.6,.3,-.65];
  const roomLayer=renderMetal?null:document.createElement('canvas');
  let roomView='';
  function render(dt,moving,scanning){
    const dpr=Math.min(window.devicePixelRatio||1,1.7),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const blend=1-Math.exp(-22*dt);
    yaw+=(wantedYaw-yaw)*blend;
    elev+=(wantedElev-elev)*blend;
    zoom+=(wantedZoom-zoom)*blend;
    const sy=Math.sin(yaw),cy=Math.cos(yaw),se=Math.sin(elev),ce=Math.cos(elev),right=[cy,0,-sy],up=[-sy*se,ce,-cy*se],forward=[sy*ce,se,cy*ce];const aspect=w/h,ex=Math.max(5.85,2.78*aspect)/zoom,scale=w/(2*ex);const target=[0,1.72,0];
    function project(p){let a=p.map((v,i)=>v-target[i]);const depth=dot(a,forward), k=scale*cameraDistance/(cameraDistance-depth);return [w/2+dot(a,right)*k,h/2-dot(a,up)*k,depth];}
    ctx.clearRect(0,0,w,h);
    if(moving)phase+=dt*8;for(const r of rollers){const a=phase+r.phase;r.stripe.p[0]=r.x+.085*Math.sin(a);r.stripe.p[1]=1.17+.116*Math.cos(a);}beam.hidden=!scanning;scanLine.hidden=!scanning;scanLine.p[2]=Math.sin(performance.now()/180)*.45;
    if(renderMetal){renderMetal(ctx,objects,dynamic,{right,up,eye:forward,target,scale,cameraDistance},project);return;}
    const viewKey=[w,h,yaw.toFixed(5),elev.toFixed(5),zoom.toFixed(5)].join(',');
    if(viewKey!==roomView){
      roomView=viewKey;
      roomLayer.width=w;roomLayer.height=h;
      paintWorkshopFallback(roomLayer.getContext('2d'),room,project,forward,target,cameraDistance);
    }
    ctx.drawImage(roomLayer,0,0);
    const floor=[],faces=[];for(const o of objects){if(o.hidden||o.material)continue;for(const f of o.g.faces){if(dot(f.n,forward)<=.005 && o.c[3]===1)continue;const points=f.v.map(v=>project(v.map((x,i)=>x+o.p[i])));const depth=points.reduce((sum,p)=>sum+p[2],0)/points.length;const n=f.n, facing=dot(n,forward);
      // Broad window reflections and a narrow overhead highlight on machined metal.
      const reflectedY=2*facing*n[1]-forward[1];
      const windowBand=Math.exp(-Math.pow((reflectedY-.40)/.21,2));
      const glint=Math.exp(-Math.pow((reflectedY-.77)/.08,2));
      const shade=o.unlit?1:.48+.48*Math.max(0,dot(n,light))+.13*Math.max(0,dot(n,rim))+.24*windowBand;
      const rgb=o.c.slice(0,3).map(c=>Math.min(255,Math.round(255*c*shade+(o.unlit?0:34*glint))));
      let fill=`rgba(${rgb.join(',')},${o.c[3]})`;
      if (!o.unlit && f.v.length===4 && Math.abs(n[1])<.01 && o.g.faces.length===6) {
        const ys=points.map(p=>p[1]), top=Math.min(...ys), bottom=Math.max(...ys);
        if(bottom-top>3){
          const finish=ctx.createLinearGradient(0,top,0,bottom);
          const tint=d=>'rgb('+rgb.map(c=>Math.max(0,Math.min(255,c+d))).join(',')+')';
          finish.addColorStop(0,tint(39));finish.addColorStop(.18,tint(12));
          finish.addColorStop(.65,tint(-10));finish.addColorStop(1,tint(20));
          fill=finish;
        }
      }
      const face={points,depth,fill,o};if(o.p[1]<=0.015)floor.push(face);else faces.push(face);}}
    function paint(f){const p=f.points;ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)ctx.lineTo(p[i][0],p[i][1]);ctx.closePath();ctx.fillStyle=f.fill;if(f.o.unlit && !f.o.texture && f.o.c[3]===1){ctx.shadowColor=f.fill;ctx.shadowBlur=4*dpr;}ctx.fill();ctx.shadowBlur=0;if(f.o.c[3]===1){ctx.strokeStyle=f.fill;ctx.lineWidth=.6;ctx.stroke();}const im=f.o.texture;if(im&&p.length===4&&(im instanceof HTMLCanvasElement||im.complete&&im.naturalWidth)){ctx.save();ctx.clip();ctx.setTransform((p[2][0]-p[3][0])/(im.width||1),(p[2][1]-p[3][1])/(im.width||1),(p[0][0]-p[3][0])/(im.height||1),(p[0][1]-p[3][1])/(im.height||1),p[3][0],p[3][1]);ctx.drawImage(im,0,0);ctx.restore();}}
    floor.sort((a,b)=>a.o.p[1]-b.o.p[1]||a.depth-b.depth).forEach(paint);faces.sort((a,b)=>a.depth-b.depth).forEach(paint);
  }
  return {createProduct,moveProduct,removeProduct,orbit,render};
};


