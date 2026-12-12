"""Inference adapters for steel surface inspection."""
import importlib, time, hashlib
from pathlib import Path
from PIL import Image

DEFAULT_YOLO_CHECKPOINT = 'runs/yolo11n_baseline/weights/best.pt'

class Engine:
    def __init__(self, config, root):
        self.config = config
        self.mode = config['mode']
        if self.mode == 'yolo':
            from ultralytics import YOLO

            checkpoint = root / config.get('checkpoint', DEFAULT_YOLO_CHECKPOINT)
            if not checkpoint.is_file():
                raise FileNotFoundError(checkpoint)
            self.model = YOLO(checkpoint, task='detect')
            self.classes = list(self.model.names.values())
            return

        self.classes = config['classes']
        if not self.classes or len(set(self.classes)) != len(self.classes):
            raise ValueError('classes must be unique and nonempty')
        self.model = None
        if self.mode == 'mock': return
        if self.mode != 'torch': raise ValueError('mode must be yolo, mock or torch')
        import torch
        self.torch = torch
        self.device = torch.device(config.get('device','cpu'))
        module, factory = config['factory'].split(':', 1)
        self.model = getattr(importlib.import_module(module), factory)()
        state = torch.load(root / config['checkpoint'], map_location='cpu', weights_only=True)
        if config.get('state_key'): state = state[config['state_key']]
        self.model.load_state_dict(state, strict=True)
        self.model.to(self.device).eval()

    def predict(self, path):
        start = time.perf_counter()
        if self.mode == 'yolo':
            result = self.model.predict(path, imgsz=320, conf=0.25, verbose=False)[0]
            height, width = result.orig_shape
            boxes = result.boxes.cpu()
            detections = [
                {'class': result.names[int(label)], 'confidence': confidence, 'xyxy': xyxy}
                for label, confidence, xyxy in zip(
                    boxes.cls.tolist(), boxes.conf.tolist(), boxes.xyxy.tolist()
                )
            ]
            return {'width': width, 'height': height, 'detections': detections,
                    'latency_ms': (time.perf_counter() - start) * 1000, 'mode': self.mode}

        if self.mode == 'mock':
            digest = hashlib.sha256(path.read_bytes()).digest()
            index = digest[0] % len(self.classes)
            confidence = 0.55 + digest[1] / 255 * 0.44
        else:
            import numpy as np
            torch = self.torch
            c = self.config
            with Image.open(path) as im:
                im = im.convert(c['color']).resize(tuple(c['size'][::-1]), Image.Resampling.BILINEAR)
                arr = np.asarray(im, dtype=np.float32) / 255
            if arr.ndim == 2: arr = arr[...,None]
            x = torch.from_numpy(arr).permute(2,0,1)
            if c.get('mean') is not None:
                x = (x - torch.tensor(c['mean'])[:,None,None]) / torch.tensor(c['std'])[:,None,None]
            with torch.inference_mode():
                out = self.model(x.unsqueeze(0).to(self.device))
                if tuple(out.shape) != (1,len(self.classes)) or not torch.isfinite(out).all():
                    raise ValueError('Model output must be finite logits [1, number of classes]')
                probs = out.softmax(1)
                conf, idx = probs.max(1)
                index, confidence = idx.item(), conf.item()
        return {'predicted_class': self.classes[index], 'confidence': confidence,
                'latency_ms': (time.perf_counter()-start)*1000, 'mode': self.mode}
