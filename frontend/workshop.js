/* Dimensions are in the same world coordinates as the production line. */
function buildWorkshop(box) {
  const room = [];
  function part(w,h,d,x,y,z,color,material='room') {
    room.push(box(w,h,d,x,y,z,color,{material}));
  }
  part(32,.12,32,0,-.085,0,'ccd6db','floor');
  part(32,.16,32,0,14,0,'d9e4e9');
  for (let side=0;side<4;side++) {
    // Local coordinates run along each wall, with inset measured toward the aisle.
    function wall(w,h,d,along,y,inset,color,material) {
      const across=15-inset;
      const xy=[[along,-across],[across,along],[-along,across],[-across,-along]][side];
      part(side%2?d:w,h,side%2?w:d,xy[0],y,xy[1],color,material);
    }
    wall(30.2,14,.18,0,7,0,'e1e8ec');
    wall(30,.22,.24,0,.11,.16,'73868f');
    for(let bay=-12;bay<=12;bay+=6){
      wall(.27,13.8,.42,bay-2.9,6.9,.23,'a9bdc8');
      wall(5.45,3.2,.16,bay,4.65,.17,'8ca9b9');
      for(let pane=-1;pane<=1;pane++){
        wall(1.73,3,.07,bay+pane*1.79,4.65,.30,'cee6ee','glass');
      }
      wall(5.45,.06,.12,bay,4.32,.38,'afc3ce');
      wall(5.65,.12,.38,bay,3.02,.29,'b6c7cf');
      wall(2.9,.12,.40,bay,7.35,.47,'99aab2');
      wall(2.76,.055,.32,bay,7.27,.50,'f5fcff','light');
    }
    if(side%2===0){
      // Inspection bench in the aisle, with a monitor and a lower storage shelf.
      for(const x of [-5.0,-2.4])for(const z of [2.0,2.9])
        wall(.095,1.05,.095,x,.53,z,'8799a5');
      wall(2.9,.12,1.16,-3.7,1.08,2.45,'677d8c');
      wall(2.6,.07,.88,-3.7,.30,2.45,'aebdc6');
      wall(.15,.32,.14,-4.35,1.28,2.51,'617480');
      wall(.80,.49,.09,-4.35,1.60,2.50,'485e6c');
      wall(.72,.40,.02,-4.35,1.60,2.56,'a5d5de');
    }else{
      // Stacked steel blanks on timber bearers.
      for(const x of [-4.9,-2.6])wall(.25,.17,1.62,x,.085,2.5,'a58e6f');
      for(let plate=0;plate<6;plate++)
        wall(3.25,.085,1.52,-3.75,.21+plate*.10,2.5,'a0b2be');
    }
    // Service cabinets, sectional door and guarded maintenance platform.
    wall(5.5,2.65,.58,-6,1.40,.58,'81949f');
    for(let door=0;door<4;door++){
      const x=-8.05+door*1.37;
      wall(1.32,2.48,.08,x,1.41,.91,'d1dde2');
      wall(.055,.28,.09,x+.46,1.42,1.0,'516571');
      for(let vent=0;vent<3;vent++)wall(.67,.035,.04,x,.51+vent*.075,.97,'859aa5');
    }
    wall(4.1,2.7,.12,2,1.36,.24,'a1b2bd');
    for(let slat=0;slat<8;slat++)wall(4.0,.027,.06,2,.24+slat*.31,.33,'8499a5');
    wall(6.3,.23,1.65,8,.12,1.0,'879aa4');
    for(const y of [.76,1.24])wall(6.3,.075,.075,8,y,1.82,'e7b746');
    for(const x of [4.90,6.96,9.04,11.10])wall(.09,1.18,.09,x,.80,1.82,'dab044');
  }
  return room;
}

// Clip room polygons before projection, since the camera is inside the building.
function paintWorkshopFallback(ctx,room,project,eye,target,distance){
  const faces=[];
  const camera=target.map((v,i)=>v+eye[i]*distance);
  const depth=p=>eye.reduce((sum,n,i)=>sum+n*(p[i]-target[i]),0);
  for(const o of room){
    for(const face of o.g.faces){
      const vertices=face.v.map(v=>v.map((c,i)=>c+o.p[i]));
      if(face.n.reduce((s,n,i)=>s+n*(camera[i]-vertices[0][i]),0)<=0)continue;
      const clipped=[];
      let prev=vertices.at(-1), prevZ=depth(prev);
      for(const v of vertices){
        const z=depth(v), near=distance-.1;
        if((prevZ<near)!==(z<near)){
          const t=(near-prevZ)/(z-prevZ);
          clipped.push(prev.map((c,i)=>c+(v[i]-c)*t));
        }
        if(z<near)clipped.push(v);
        prev=v;prevZ=z;
      }
      if(clipped.length<3)continue;
      const shade=.91+.07*face.n[1]+.04*face.n[2];
      faces.push({points:clipped.map(project),depth:clipped.reduce((s,v)=>s+depth(v),0)/clipped.length,
        color:'rgb('+o.c.slice(0,3).map(c=>Math.round(c*255*shade)).join(',')+')',floor:o.material==='floor'});
    }
  }
  faces.sort((a,b)=>Number(b.floor)-Number(a.floor)||a.depth-b.depth);
  for(const {points,color} of faces){
    ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
    for(const p of points.slice(1))ctx.lineTo(p[0],p[1]);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
}
