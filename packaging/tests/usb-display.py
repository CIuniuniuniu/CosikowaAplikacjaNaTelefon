from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class PanelHandler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != '/api/display' or self.headers.get('Authorization') != 'Bearer ' + 'a' * 64:
            self.send_error(403)
            return
        Path('display-confirmed').touch()
        self.send_response(204)
        self.end_headers()

ThreadingHTTPServer(('127.0.0.1', 43871), PanelHandler).serve_forever()
