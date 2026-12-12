/* UI + simulation state. No model-specific logic here. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), classes=['cr','gg','in','pa','ps','rp','rs','sc','sp'];
  const served=location.protocol!=='file:';let apiMode='offline',scene, samples=[],queue=[],active=null,staged=null,history=[],running=false,loading=false,generation=0,lastTime=performance.now();
  const apiOrigin = location.hostname === 'haoluu030.github.io'
    ? 'https://install-pharmacy-apache-everything.trycloudflare.com'
    : '';
  async function inspectionSamples() {
    const batch = await request(apiOrigin + '/api/samples');
    if (!apiOrigin) return batch;
    const manifest = await request('./samples.json');
    const images = new Map(manifest.map(sample => [sample.id, sample.image_url]));
    return batch.map(sample => {
      const image_url = images.get(sample.id);
      if (!image_url) throw Error('Sample missing from the published test images');
      return {...sample, image_url};
    });
  }
  function text(id,value){$(id).textContent=value;}
  function status(value){text('status',value);}
  async function localSamples(){
    if (served) {
      const pool = await request('./samples.json');
      return drawFive(pool);
    }
    const pool=Object.entries(window.neuSampleFiles).flatMap(([code,names])=>names.map(name=>({
          id:code+'/'+name, image_url:'../dataset/neu-held-out/'+code+'/'+name
        })));
    pool.sort((a,b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    pool.forEach((sample,index)=>{sample.name=`DEMO-${String(index+1).padStart(3,'0')}`;});
    return drawFive(pool);
  }
  function drawFive(pool){
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    return pool.slice(0,5);
  }
  async function request(path,options){const response=await fetch(path,options);if(!response.ok)throw Error(`API returned ${response.status}`);return response.json();}
  const checkpointSelect = $('checkpoint');
  const checkpointLabels = new Map();
  let selectedCheckpoint = 'baseline';

  function configureCheckpoints(models) {
    checkpointSelect.replaceChildren();
    for (const model of models.filter(item => item.mode === 'yolo')) {
      const label = model.label ?? (model.id === 'baseline' ? 'YOLO11n baseline' : model.id);
      checkpointLabels.set(model.id, label);
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = label;
      checkpointSelect.append(option);
    }
    checkpointSelect.value = selectedCheckpoint;
    $('checkpoint-control').hidden = false;
    text('model', checkpointLabels.get(selectedCheckpoint));
  }

  checkpointSelect.addEventListener('change', () => {
    selectedCheckpoint = checkpointSelect.value;
    text('model', checkpointLabels.get(selectedCheckpoint));
  });

  // This is the only integration seam: keep this contract when connecting PyTorch.
  const inspectionService = {
    async predict(sample, model = selectedCheckpoint, signal) {
      if (apiMode === 'real' || apiMode === 'mock') {
        return request(apiOrigin + '/api/predict', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({sample_id: sample.id, model}),
          signal,
        });
      }
      return {sample_id: sample.id, mode: 'simulation', predicted_class: null,
        confidence: null, true_class: null, latency_ms: null};
    },
  };
  function renderSamples(){ $('samples').replaceChildren();for(const s of samples){const b=document.createElement('button');b.className='sample'+(s.state==='ready'?'':' used');b.dataset.id=s.id;b.disabled=s.state!=='ready'||loading;b.draggable=!b.disabled;const grip=document.createElement('i');grip.className='grip';grip.textContent='⠿';const img=new Image();img.src=s.image_url;img.alt=`Steel surface ${s.name}`;img.draggable=false;const info=document.createElement('span');const title=document.createElement('b');title.textContent=s.name;const label=document.createElement('small');label.textContent=({ready:'○ Ready',queued:'• Queued',moving:'→ In transit',scanning:'◉ Inspecting',done:'✓ Inspected',error:'! Error'})[s.state];info.append(title,label);b.append(grip,img,info);b.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',s.id);e.dataTransfer.effectAllowed='copy';});b.addEventListener('click',()=>enqueue(s.id));$('samples').append(b);} }
  function renderQueue(){text('queue-count',`${queue.length} waiting${active?' · 1 active':''}`);$('queue').replaceChildren();if(!queue.length){const el=document.createElement('span');el.className='empty';el.textContent='No samples waiting';$('queue').append(el);}for(const s of queue){const el=document.createElement('span');el.className='queue-chip';el.textContent=s.name;$('queue').append(el);}}
  let liveBatch = false;
  let stopAfterPlate = false;
  function renderControls(){ $('live').disabled=loading||!scene||active?.phase==='error';text('live',liveBatch?'Stop live simulation':'▶ Live simulation'); $('start').disabled=loading||running||(!queue.length&&!active)||active?.phase==='error'||!scene;$('pause').disabled=!running;$('random').disabled=loading;$('reset').disabled=loading;
    checkpointSelect.disabled = loading || running || Boolean(active) || checkpointLabels.size < 2;
  }
  function render(){if(scene){if(staged&&(!queue.length||active||staged.id!==queue[0].id)){scene.removeProduct(staged.mesh);staged=null;}if(!active&&queue.length&&!staged){staged={id:queue[0].id,mesh:scene.createProduct(queue[0])};}}renderSamples();renderQueue();renderControls();}
  function enqueue(id){const s=samples.find(s=>s.id===id);if(!s||s.state!=='ready'||loading||!scene)return;s.state='queued';queue.push(s);render();if(!running)status(`${queue.length} queued — press Start`);}
  const viewport=$('viewport');viewport.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';viewport.classList.add('over');});viewport.addEventListener('dragleave',e=>{if(!viewport.contains(e.relatedTarget))viewport.classList.remove('over');});viewport.addEventListener('drop',e=>{e.preventDefault();viewport.classList.remove('over');enqueue(e.dataTransfer.getData('text/plain'));});
  function renderBoxes(result, overlay) {
    overlay.replaceChildren();
    if (!result?.detections?.length) return;
    (overlay.ownerSVGElement || overlay).setAttribute('viewBox', `0 0 ${result.width} ${result.height}`);
    const make = (tag, attrs) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      overlay.append(node);
      return node;
    };
    for (const detection of result.detections) {
      const [left, top, right, bottom] = detection.xyxy;
      make('rect', {x:left, y:top, width:right-left, height:bottom-top,
        fill:'none', stroke:'#4eff91', 'stroke-width':1.5});
      const label = make('text', {x:left, y:Math.max(11,top-2), fill:'white',
        stroke:'#16222c', 'stroke-width':2.5, 'paint-order':'stroke', 'font-size':10});
      label.textContent = `${detection.class} ${Math.round(detection.confidence*100)}%`;
      label.setAttribute('x', Math.max(0, Math.min(left, result.width-label.getComputedTextLength())));
    }
  }
  function renderResults(){
    const last = history.at(-1);
    const detections = last?.detections;
    const top = detections?.reduce((best, item) =>
      !best || item.confidence > best.confidence ? item : best, null);
    const confidence = top?.confidence ?? last?.confidence;
    $('enlarge').classList.toggle('annotated', Array.isArray(last?.detections));
    renderBoxes(last, $('boxes'));
    $('enlarge').disabled = !last;
    text('prediction-label', detections ? 'Top detected class' : 'Predicted class');
    $('latest-image').hidden = !last;
    $('placeholder').hidden = !!last;
    if (last) $('latest-image').src = last.image_url;
    text('prediction', top?.class ?? last?.predicted_class?.toUpperCase() ??
      (detections ? 'No defects detected' : '—'));
    const modelLabel = detections ? checkpointLabels.get(last.model) ?? 'YOLO'
      : last?.mode === 'real' ? 'CNN' : last?.mode === 'mock' ? 'Mock' : 'Simulation only';
    text('latest-id', last ? `${last.name} · ${modelLabel}` : 'Waiting for sample');
    text('confidence', confidence == null ? '—' : `${(confidence * 100).toFixed(1)}%`);
    $('confidence-bar').style.width = `${(confidence ?? 0) * 100}%`;
    text('truth',last?.true_class?.toUpperCase()??'—');text('latency',last?.latency_ms==null?'—':`${last.latency_ms.toFixed(1)} ms`);text('count',history.length);const real=history.filter(r=>r.mode==='real'&&r.true_class!=null);text('correct',real.length?`${real.filter(r=>r.true_class===r.predicted_class).length} / ${real.length}`:'—');$('bars').replaceChildren();for(const c of classes){const n=history.reduce((total,r)=>total+(r.detections?r.detections.filter(d=>d.class===c).length:Number(r.predicted_class===c)),0),bar=document.createElement('div');bar.className='bar';const number=document.createElement('span');number.textContent=n;const fill=document.createElement('i');fill.style.height=`${Math.max(2,52*n/Math.max(1,n,history.length))}px`;const name=document.createElement('span');name.textContent=({crazing:'CR',inclusion:'IN',patches:'PA',pitted_surface:'PS','rolled-in_scale':'RS',scratches:'SC'})[c]??c.toUpperCase();bar.append(number,fill,name);$('bars').append(bar);} $('history').replaceChildren();if(!history.length)$('history').textContent='No inspections yet.';for(const r of [...history].reverse()){const row=document.createElement('button');row.type='button';row.className='history-row';row.setAttribute('aria-haspopup','dialog');row.addEventListener('click',()=>openInspection(r));const name=document.createElement('b');name.textContent=r.name;const result=document.createElement('span');result.textContent=r.detections?`${r.detections.length} detected`:r.predicted_class?`${r.predicted_class.toUpperCase()} · ${r.mode==='mock'?'MOCK':r.true_class==null?'CNN':r.true_class===r.predicted_class?'Correct':'Incorrect'}`:'Transport complete';row.append(name,result);$('history').append(row);}}
  function clearConveyor(){stopAfterPlate=false;liveBatch=false;generation++;running=false;if(active)scene?.removeProduct(active.mesh);if(staged)scene?.removeProduct(staged.mesh);active=null;staged=null;queue=[];samples.forEach(s=>s.state='ready');render();renderResults();status('Ready to load samples');}
  function reset(){history=[];clearConveyor();}
  async function loadSamples(){if(loading)return;clearConveyor();loading=true;renderControls();try{const pool=apiMode==='offline'?await localSamples():await inspectionSamples();samples=pool.map(s=>({...s,name:apiMode==='offline'?s.name:s.id.slice(0,8).toUpperCase(),state:'ready'}));status(samples.length?'Ready to load samples':'No sample images found');}catch(e){samples=[];status(e.message);}finally{loading=false;render();renderResults();}}
  function begin(){if(!scene||running||(!queue.length&&!active)||active?.phase==='error')return;stopAfterPlate=false;running=true;status(active?`Resuming ${active.sample.name}`:'Production running');renderControls();}
  function feedNextReady() {
    if (active || queue.length) return;
    const next = samples.find(sample => sample.state === 'ready');
    if (next) enqueue(next.id);
  }

  async function toggleLiveBatch() {
    if (!scene || loading || active?.phase === 'error') return;
    if (liveBatch) {
      liveBatch = false;
      running = Boolean(active);
      stopAfterPlate = Boolean(active);
      status(active ? 'Stopping after this plate' : 'Stopped');
      renderControls();
      return;
    }
    if (!active && !queue.length && !samples.some(sample => sample.state === 'ready')) {
      await loadSamples();
      if (!samples.length) return;
    }
    stopAfterPlate = false;
    liveBatch = true;
    feedNextReady();
    begin();
    renderControls();
  }
  $('live').onclick = toggleLiveBatch;
  $('start').onclick=begin;$('pause').onclick=()=>{running=false;liveBatch=false;status('Paused');renderControls();};$('reset').onclick=reset;$('random').onclick=loadSamples;$('orbit').onclick=()=>scene?.orbit();
  function startInspection(item){item.phase='scan';item.sample.state='scanning';item.wait=.75;item.response=null;render();status(`Inspecting ${item.sample.name}…`);const token=generation;inspectionService.predict(item.sample).then(r=>{if(token===generation&&active===item)item.response=r;}).catch(e=>{if(token!==generation||active!==item)return;item.phase='error';item.sample.state='error';running=false;status(`${e.message} — reset to retry`);render();});}
  function tick(now){const dt=Math.min(.05,(now-lastTime)/1000);lastTime=now;const speed=Number($('speed').value);if(running&&scene){if(!active&&queue.length){const s=queue.shift();s.state='moving';const mesh=staged?.id===s.id?staged.mesh:scene.createProduct(s);staged=null;active={sample:s,mesh,phase:'in'};status(`Transporting ${s.name}`);render();}if(active){if(active.phase==='in'){scene.moveProduct(active.mesh,Math.min(0,active.mesh.x+dt*2.6*speed));if(active.mesh.x>=0)startInspection(active);}else if(active.phase==='scan'){active.wait-=dt*speed;if(active.wait<=0&&active.response){active.phase='out';active.sample.state='moving';status(`Inspection finished · ${active.sample.name}`);render();}}else if(active.phase==='out'){scene.moveProduct(active.mesh,Math.min(4.35,active.mesh.x+dt*2.6*speed));if(active.mesh.x>=4.35){active.sample.state='done';history.push({...active.response,name:active.sample.name,image_url:active.sample.image_url});scene.removeProduct(active.mesh);active=null;renderResults();
          if (liveBatch) feedNextReady();
          if (stopAfterPlate || !queue.length) {
            running=false; liveBatch=false;
            status(stopAfterPlate ? 'Stopped' : '✓ Batch complete');
            stopAfterPlate=false;
          }render();}}}}scene?.render(dt,running&&!!active&&['in','out'].includes(active.phase),!!active&&active.phase==='scan');requestAnimationFrame(tick);}
  async function init(){try{scene=createFactoryScene($('scene'));}catch(e){status(e.message);$('start').disabled=true;console.error(e);return;}if(served){try{const r=await fetch(apiOrigin + '/api/health');if(r.ok){const h=await r.json();if(['real','mock'].includes(h.mode)){apiMode=h.mode;if(h.mode==='real' && h.models?.find(m=>m.id==='baseline')?.mode==='yolo'){
          const detector=h.models.find(m=>m.id==='baseline');
          classes.splice(0,classes.length,...detector.classes);
          text('class-count',classes.length+' classes');
          configureCheckpoints(h.models);
          text('connection','● YOLO CONNECTED');
          text('backend-status','● YOLO connected');text('footer-note','Live defect detection');
          for(const id of ['truth','correct']) $(id).parentElement.style.display='none';
        }else if(h.mode==='real'){text('connection','● CNN CONNECTED');$('connection').classList.add('real');$('backend-status').classList.add('real');text('model','PyTorch CNN');$('backend-status').innerHTML='● CNN connected <small>FastAPI · PyTorch inference</small>';text('footer-note','Real CNN mode — predictions from configured model.');}else{text('connection','● MOCK API MODE');text('model','Mock adapter');$('backend-status').innerHTML='○ Mock API <small>Not actual AI predictions</small>';text('footer-note','Mock predictions are synthetic, not research results.');}}}}catch{ /* Offline mode is intentional; no backend required. */ }}await loadSamples();requestAnimationFrame(tick);}
  const inspectionView = $('inspection-view');
  const comparisonSelect = $('comparison-checkpoint');
  const comparisonButton = $('run-comparison');
  let comparisonInspection = null;
  let comparisonRequest = null;

  function renderInspectionFrame(result, frame, photo, boxes) {
    const width = result.width || 200;
    const height = result.height || 200;
    frame.setAttribute('viewBox', `0 0 ${width} ${height}`);
    photo.setAttribute('href', result.image_url);
    photo.setAttribute('width', width);
    photo.setAttribute('height', height);
    renderBoxes(result, boxes);
  }

  function openInspection(result) {
    if (!result) return;
    comparisonRequest?.abort();
    comparisonRequest = null;
    comparisonInspection = result;
    const label = checkpointLabels.get(result.model);
    text('inspection-title', result.name);
    text('original-checkpoint', label ? `Original · ${label}` : 'Original inspection');
    comparisonSelect.replaceChildren();
    if (result.mode === 'real' && Array.isArray(result.detections) && result.sample_id && label) {
      for (const [id, name] of checkpointLabels) {
        if (id === result.model) continue;
        const option = document.createElement('option');
        option.value = id;
        option.textContent = name;
        comparisonSelect.append(option);
      }
    }
    const canCompare = comparisonSelect.options.length > 0;
    $('comparison-controls').hidden = !canCompare;
    $('comparison-panel').hidden = !canCompare;
    inspectionView.classList.toggle('comparing', canCompare);
    comparisonSelect.disabled = !canCompare;
    comparisonButton.disabled = !canCompare;
    text('comparison-title', 'Comparison');
    text('comparison-status', '');
    renderInspectionFrame(result, $('large-frame'), $('large-image'), $('large-boxes'));
    if (canCompare) {
      renderInspectionFrame({...result, detections: []}, $('comparison-frame'),
        $('comparison-image'), $('comparison-boxes'));
    }
    inspectionView.showModal();
  }

  comparisonButton.addEventListener('click', async () => {
    const original = comparisonInspection;
    const model = comparisonSelect.value;
    if (!original || !model || comparisonButton.disabled) return;
    const controller = new AbortController();
    comparisonRequest = controller;
    comparisonSelect.disabled = true;
    comparisonButton.disabled = true;
    text('comparison-status', 'Running comparison…');
    try {
      const prediction = await inspectionService.predict({id: original.sample_id}, model, controller.signal);
      if (controller.signal.aborted || !inspectionView.open || comparisonInspection !== original) return;
      const result = {...prediction, image_url: original.image_url};
      renderInspectionFrame(result, $('comparison-frame'), $('comparison-image'), $('comparison-boxes'));
      text('comparison-title', `Comparison · ${checkpointLabels.get(model)}`);
      const count = result.detections.length;
      text('comparison-status', count === 1 ? '1 defect detected.' : count ? `${count} defects detected.` : 'No defects detected.');
    } catch {
      if (controller.signal.aborted || !inspectionView.open || comparisonInspection !== original) return;
      text('comparison-status', 'The comparison failed. Try again.');
      comparisonSelect.disabled = false;
      comparisonButton.disabled = false;
    } finally {
      if (comparisonRequest === controller) comparisonRequest = null;
    }
  });

  $('enlarge').addEventListener('click', () => openInspection(history.at(-1)));
  inspectionView.addEventListener('click', event => {
    if (event.target === inspectionView) inspectionView.close();
  });
  inspectionView.addEventListener('close', () => {
    if (inspectionView.open) return;
    comparisonRequest?.abort();
    comparisonRequest = null;
    comparisonInspection = null;
  });
  init();
})();
