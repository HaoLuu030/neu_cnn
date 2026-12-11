/* Batch solid geometry into a depth-tested layer. Textured decals are composited
   through depth-tested openings so local file images also work without a server. */
function createStationRenderer() {
  const surface = document.createElement('canvas');
  const gl = surface.getContext('webgl', {alpha:true, antialias:true, premultipliedAlpha:true});
  if (!gl) return null;
  function shader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
    attribute vec3 position, normal;
    attribute vec4 color;
    attribute float material;
    uniform vec3 right, up, eye, target;
    uniform vec2 size;
    uniform float cameraDistance;
    varying vec3 N, P;
    varying vec4 C;
    varying float M;
    void main(){
      vec3 v=position-target;
      float w=1.-dot(v,eye)/cameraDistance;
      gl_Position=vec4(dot(v,right)*size.x,dot(v,up)*size.y,1.004*w-.02004,w);
      N=normal; P=position; C=color; M=material;
    }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec3 N,P;
    varying vec4 C;
    varying float M;
    uniform vec3 eye, target;
    uniform float cameraDistance;
    // A soft rectangular light source, with one coordinate along each edge.
    float panel(vec2 position,vec2 halfSize,float softness){
      vec2 edge=abs(position)-halfSize;
      return 1.-smoothstep(-softness,softness,max(edge.x,edge.y));
    }
    void main(){
      vec3 viewDir=normalize(target+cameraDistance*eye-P);
      if(M>6.5){
        float edge=pow(1.-abs(dot(normalize(N),viewDir)),2.);
        float height=clamp((P.y-1.39)/.93,0.,1.);
        float alpha=.065+.19*edge+.10*height;
        gl_FragColor=vec4(mix(vec3(.04,.83,.96),vec3(.62,1.,1.),edge)*alpha,alpha);
        return;
      }
      if(M>2.5){
        vec3 base=C.rgb;
        if(M>5.5){gl_FragColor=vec4(base,1.);return;}
        if(M>4.5){
          float daylight=smoothstep(3.1,6.2,P.y);
          base=mix(vec3(.69,.80,.85),vec3(.92,.97,1.),daylight);
          float reflection=sin((P.x+P.z)*1.1+P.y*1.8);
          base+=.025*smoothstep(.65,1.,reflection);
        }else if(M>3.5){
          vec2 tile=abs(fract(P.xz/3.+.5)-.5)*3.;
          float joint=1.-smoothstep(0.,.052,min(tile.x,tile.y));
          float aisle=exp(-.12*P.x*P.x-.9*P.z*P.z);
          float belt=exp(-pow(abs(P.x)/13.13,8.)-pow(P.z/1.22,2.));
          vec2 feet=vec2(min(abs(abs(P.x)-1.95),abs(mod(abs(P.x)-1.95+1.35,2.7)-1.35)),abs(abs(P.z)-.78));
          float contact=exp(-22.*dot(feet,feet));
          float windows=.035*cos(P.x*1.05+P.z*.35)*smoothstep(2.,11.,abs(P.z));
          // Reflected clerestory light lands on the polished concrete.
          vec3 ray=reflect(-viewDir,vec3(0.,1.,0.));
          float tz=(15.-sign(ray.z)*P.z)/max(.001,abs(ray.z));
          float tx=(15.-sign(ray.x)*P.x)/max(.001,abs(ray.x));
          vec3 wallHit=P+ray*min(tx,tz);
          float bay=mod((tx<tz?wallHit.z:wallHit.x)+3.,6.)-3.;
          float reflectedWindow=panel(vec2(bay,wallHit.y-4.65),vec2(2.65,1.55),.60);
          float sun=panel(vec2(mod(P.x+.65*P.z+3.,6.)-3.,P.z+4.),vec2(2.05,4.),.56);
          base*=.92-.075*joint-.12*aisle-.15*belt-.24*contact+windows;
          base+=vec3(.08,.10,.12)*reflectedWindow+vec3(.065,.059,.045)*sun;
        }else{
          float light=dot(normalize(N),normalize(vec3(-.4,.75,.55)));
          base*=.91+.10*light+.035*smoothstep(0.,6.,P.y);
        }
        gl_FragColor=vec4(base,1.);return;
      }
      if(M>1.5){if(dot(N,eye)<=0.) discard;gl_FragColor=vec4(0.);return;}
      if(M>.5){gl_FragColor=vec4(C.rgb*C.a,C.a);return;}
      vec3 n=normalize(N), r=reflect(-viewDir,n);
      float sky=smoothstep(-.25,.65,r.y);
      float windows=exp(-9.*abs(r.y-.35))*(.7+.3*cos(4.*r.x+P.x*.45));
      float strip=exp(-18.*abs(r.y-.77));
      float diffuse=max(0.,dot(n,normalize(vec3(-.55,.85,.85))));
      float bounce=.06*cos(P.y*4.+P.z*.7)+.03*cos(P.x*2.1);
      vec3 metal=C.rgb*(.53+.28*diffuse+.18*sky+bounce);
      metal+=vec3(.84,.91,1.)*(.22*windows+.31*strip);
      float rim=pow(1.-abs(dot(n,viewDir)),3.);
      float overhead=panel(vec2(mod(P.x+3.*r.x+2.5,5.)-2.5,r.y-.68),vec2(1.6,.05),.09);
      float bayLight=exp(-1.7*P.x*P.x-1.2*P.z*P.z)*(1.-smoothstep(1.4,2.5,P.y));
      metal+=vec3(.12,.15,.18)*rim+.16*overhead+vec3(-.015,.075,.09)*bayLight;
      gl_FragColor=vec4(metal,1.);
    }`));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms=Object.fromEntries(['right','up','eye','target','size','cameraDistance'].map(n=>[n,gl.getUniformLocation(program,n)]));
  const attributes=['position','normal','color','material'].map(n=>gl.getAttribLocation(program,n));
  const solid=gl.createBuffer(), changing=gl.createBuffer();
  let solidCount=0, initialized=false;
  const materials={room:3,floor:4,glass:5,light:6};
  function vertices(items){
    const data=[];
    for(const o of items){
      if(o.hidden) continue;
      for(const f of o.g.faces){
        for(let j=1;j<f.v.length-1;j++){
          for(const index of [0,j,j+1]){
            const v=f.v[index], n=f.normals?.[index]??f.n;
            data.push(v[0]+o.p[0],v[1]+o.p[1],v[2]+o.p[2],...n,...o.c,materials[o.material]??(o.beam?7:o.texture?2:o.unlit?1:0));
          }
        }
      }
    }
    return new Float32Array(data);
  }
  function draw(buffer,count){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    let offset=0;
    for(const [i,lanes] of [3,3,4,1].entries()){
      gl.enableVertexAttribArray(attributes[i]);
      gl.vertexAttribPointer(attributes[i],lanes,gl.FLOAT,false,44,offset);
      offset+=lanes*4;
    }
    gl.drawArrays(gl.TRIANGLES,0,count);
  }
  return function(ctx,objects,dynamic,view,project){
    const {width:w,height:h}=ctx.canvas;
    if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    for(const k of ['right','up','eye','target']) gl.uniform3fv(uniforms[k],view[k]);
    gl.uniform1f(uniforms.cameraDistance,view.cameraDistance);
    gl.uniform2f(uniforms.size,2*view.scale/w,2*view.scale/h);
    if(!initialized){
      const data=vertices(objects.filter(o=>!dynamic.has(o)));
      gl.bindBuffer(gl.ARRAY_BUFFER,solid);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      solidCount=data.length/11;initialized=true;
    }
    draw(solid,solidCount);
    function drawChanging(items){
      const data=vertices(items);
      gl.bindBuffer(gl.ARRAY_BUFFER,changing);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
      draw(changing,data.length/11);
    }
    drawChanging([...dynamic].filter(o=>o.c[3]===1));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    drawChanging([...dynamic].filter(o=>o.c[3]<1));
    gl.depthMask(true);gl.disable(gl.BLEND);
    for(const o of objects){
      if(!o.texture||o.hidden)continue;
      const im=o.texture,f=o.g.faces[0];
      if(!(im instanceof HTMLCanvasElement || im.complete&&im.naturalWidth))continue;
      if(f.n.reduce((s,n,i)=>s+n*view.eye[i],0)<=0)continue;
      const p=f.v.map(v=>project(v.map((c,i)=>c+o.p[i])));
      ctx.save();ctx.setTransform((p[2][0]-p[3][0])/im.width,(p[2][1]-p[3][1])/im.width,
        (p[0][0]-p[3][0])/im.height,(p[0][1]-p[3][1])/im.height,p[3][0],p[3][1]);
      ctx.drawImage(im,0,0);ctx.restore();
    }
    ctx.drawImage(surface,0,0);
  };
}

