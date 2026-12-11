"""Start the inspection API and dashboard. Use --offline for the standalone demo."""
import sys
import subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
from tempfile import TemporaryDirectory
import webbrowser

ROOT = Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def do_GET(self):
        if self.path == '/api/health':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"mode":"offline"}')
        else:
            super().do_GET()

if __name__ == '__main__':
    if '--offline' not in sys.argv:
        try:
            import uvicorn
        except ImportError:
            venv_python = ROOT / '.venv' / ('Scripts/python.exe' if sys.platform == 'win32' else 'bin/python')
            if venv_python.is_file() and Path(sys.executable) != venv_python:
                raise SystemExit(subprocess.call([str(venv_python), __file__]))
            raise SystemExit('Install backend dependencies with python -m pip install -r backend/requirements.txt')
        from backend.main import app
        # Bind before opening the browser so a busy port never opens another site's UI.
        config = uvicorn.Config(app, host='127.0.0.1', port=8000)
        sock = config.bind_socket()
        Timer(.6, lambda: webbrowser.open('http://127.0.0.1:8000/')).start()
        uvicorn.Server(config).run(sockets=[sock])
        raise SystemExit(0)
    preview = TemporaryDirectory()
    site = Path(preview.name) / 'site'
    subprocess.run([sys.executable, str(ROOT / 'scripts/prepare_pages.py'), str(site)], check=True)
    handler = partial(Handler, directory=str(site))
    try:
        server = ThreadingHTTPServer(('127.0.0.1', 8000), handler)
    except OSError:
        server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    url = f'http://127.0.0.1:{server.server_port}/'
    print(f'\nSteel Inspect AI — open {url}\nPress Ctrl+C to stop.\n', flush=True)
    Timer(.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
    finally:
        server.server_close()
        preview.cleanup()
