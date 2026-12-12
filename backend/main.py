import hashlib
import json
import os
import random
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .inference import DEFAULT_YOLO_CHECKPOINT, Engine

ROOT = Path(__file__).resolve().parents[1]
IMAGE_TYPES = {'.png', '.jpg', '.jpeg', '.bmp', '.webp'}


class Inspection(BaseModel):
    sample_id: str | None = None
    image_id: str | None = None
    model: str = 'baseline'


def dashboard_mode(engine):
    return 'mock' if engine.mode == 'mock' else 'real'


def create_app(root=ROOT):
    root = Path(root).resolve()
    config = json.loads((root / 'inspection_config.json').read_text(encoding='utf-8'))
    specs = config['models']
    baseline = specs['baseline']
    if 'STEEL_MODE' in os.environ:
        baseline['mode'] = {'mock': 'mock', 'real': baseline['mode'] if baseline['mode'] != 'mock' else 'torch'}[os.environ['STEEL_MODE']]
    engines = {'baseline': Engine(baseline, root)}
    for name, spec in specs.items():
        if name == 'baseline':
            continue
        if spec['mode'] == 'yolo':
            checkpoint = root / spec.get('checkpoint', DEFAULT_YOLO_CHECKPOINT)
            if os.getenv('STEEL_MODE') == 'mock' or not checkpoint.is_file():
                continue
        engines[name] = Engine(spec, root)
    lock = Lock()

    demo_dir = (root / 'frontend' / 'assets').resolve()
    dataset = (root / Path(os.getenv('STEEL_DATA_DIR', config['dataset'])).expanduser()).resolve()
    if not dataset.is_dir():
        if 'STEEL_DATA_DIR' in os.environ:
            raise RuntimeError(f'Dataset folder not found: {dataset}')
        dataset = demo_dir
    demo = dataset == demo_dir
    paths = (demo_dir / 'neu').glob('*.jpg') if demo else dataset.rglob('*')
    samples = {}
    for path in sorted(paths):
        if path.is_file() and path.suffix.lower() in IMAGE_TYPES:
            key = hashlib.sha256(path.relative_to(dataset).as_posix().encode()).hexdigest()[:24]
            samples[key] = path

    app = FastAPI(title='Steel Inspect AI')
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["https://haoluu030.github.io"],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.get('/api/health')
    def health():
        return {'mode': dashboard_mode(engines['baseline']), 'sample_count': len(samples),
                'demo_images': demo, 'models': [
                    {'id': name, 'label': specs[name].get('label', name),
                     'mode': engine.mode, 'classes': engine.classes}
                    for name, engine in engines.items()]}

    @app.get('/api/samples')
    def batch():
        ids = random.sample(list(samples), min(5, len(samples)))
        return [{'id': sid, 'image_id': sid, 'image_url': f'/api/images/{sid}',
                 'url': f'/api/images/{sid}', 'name': sid[:8].upper()} for sid in ids]

    @app.get('/api/images/{sample_id}')
    def image(sample_id: str):
        if sample_id not in samples:
            raise HTTPException(404, 'Unknown sample')
        return FileResponse(samples[sample_id])

    @app.post('/api/predict')
    def predict(request: Inspection):
        if request.sample_id and request.image_id and request.sample_id != request.image_id:
            raise HTTPException(422, 'Sample identifiers disagree')
        sid = request.sample_id or request.image_id
        if not sid:
            raise HTTPException(422, 'A sample_id or image_id is required')
        if sid not in samples or request.model not in engines:
            raise HTTPException(404, 'Unknown sample or model')
        path, engine = samples[sid], engines[request.model]
        with lock:
            result = engine.predict(path)
        if engine.mode == 'yolo':
            return {**result, 'mode': 'real', 'model': request.model,
                    'sample_id': sid, 'image_id': sid}

        truth = path.parent.name if not demo and path.parent.name in engine.classes else None
        return {**result, 'mode': dashboard_mode(engine), 'model': request.model,
                'sample_id': sid, 'image_id': sid, 'class': result['predicted_class'],
                'true_class': truth, 'correct': truth == result['predicted_class']
                if truth is not None and engine.mode == 'torch' else None}

    if (root / 'frontend').is_dir():
        app.mount('/', StaticFiles(directory=root / 'frontend', html=True), name='frontend')
    return app


app = create_app()
