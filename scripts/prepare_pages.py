"""Stage the dashboard and its test-image pool for GitHub Pages."""
import hashlib
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1])
pool = root / 'dataset/yolo/images/test'
images = sorted(pool.glob('*.jpg'))
if not images:
    raise SystemExit(f'No test JPEGs found in {pool}')

shutil.copytree(root / 'frontend', output)
assets = output / 'assets/test'
assets.mkdir(parents=True)
samples = []
for image in images:
    shutil.copyfile(image, assets / image.name)
    sample_id = hashlib.sha256(image.name.encode()).hexdigest()[:24]
    samples.append({'id': sample_id, 'name': sample_id[:8].upper(),
                    'image_url': 'assets/test/' + quote(image.name)})
(output / 'samples.json').write_text(json.dumps(samples), encoding='utf-8')
