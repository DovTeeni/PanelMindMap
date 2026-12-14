#!/usr/bin/env python3
"""Serves the repository for the mind map, and shares the manager's settings with the audience screens.

    python3 mindmap/serve.py            # then open http://localhost:8765/mindmap/
    python3 mindmap/serve.py --port 9000

Standard library only. GET/POST /api/settings holds the settings in memory (and in
mindmap/.settings.json, so a restart keeps them). Everything else is a static file.
"""
import argparse
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORE = os.path.join(ROOT, 'mindmap', '.settings.json')
lock = threading.Lock()
state = {'settings': None, 'version': 0}
if os.path.exists(STORE):
    try:
        with open(STORE, encoding='utf-8') as f:
            state.update(json.load(f))
    except (OSError, ValueError):
        pass


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split('?')[0] == '/api/settings':
            with lock:
                return self._json(200, state)
        if self.path in ('/', ''):
            self.send_response(302)
            self.send_header('Location', '/mindmap/')
            self.end_headers()
            return
        return super().do_GET()

    def do_POST(self):
        if self.path.split('?')[0] != '/api/settings':
            return self._json(404, {'error': 'not found'})
        try:
            length = int(self.headers.get('Content-Length', 0))
            settings = json.loads(self.rfile.read(length) or b'{}')
            if not isinstance(settings, dict):
                raise ValueError('settings must be an object')
        except ValueError as e:
            return self._json(400, {'error': str(e)})
        with lock:
            state['settings'] = settings
            state['version'] += 1
            try:
                with open(STORE, 'w', encoding='utf-8') as f:
                    json.dump(state, f)
            except OSError:
                pass
            return self._json(200, {'version': state['version']})

    def log_message(self, fmt, *args):
        if '/api/settings' not in (args[0] if args else ''):
            super().log_message(fmt, *args)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--port', type=int, default=8765)
    p.add_argument('--host', default='127.0.0.1', help='use 0.0.0.0 to let other devices on the network open the audience view')
    a = p.parse_args()
    print(f'PanelMindMap: http://localhost:{a.port}/mindmap/  (manager: ?view=manager, audience: ?view=audience)')
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()
