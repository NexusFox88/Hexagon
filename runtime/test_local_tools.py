"""Exercise actual local tool execution without a control-plane mailbox consumer."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import time
import unittest
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class LocalToolTests(unittest.TestCase):
    def test_execution_and_deduplication_without_control_plane(self):
        calls = []
        class Endpoint(BaseHTTPRequestHandler):
            def do_GET(self):
                calls.append(self.headers.get('Authorization'))
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"answer":"LOCAL_TOOL_OK"}')
            def log_message(self, *_args):
                pass
        endpoint = ThreadingHTTPServer(('127.0.0.1', 0), Endpoint)
        threading.Thread(target=endpoint.serve_forever, daemon=True).start()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copy(Path(__file__).with_name('server.py'), root / 'server.py')
            shutil.copy(os.environ['HEXAGON_TEST_TOOL_BUNDLE'], root / 'tool-executor.mjs')
            spec = importlib.util.spec_from_file_location('local_runtime', root / 'server.py')
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            runtime = module.Runtime(root / 'state')
            definitions = [{'name': 'lookup__read', 'binding': 'lookup', 'operation': 'read', 'description': 'Read', 'inputSchema': {'type': 'object'}}]
            config = {'base_url': f'http://127.0.0.1:{endpoint.server_port}', 'operations': {'read': {'path': '/read', 'method': 'GET', 'description': 'Read'}}}
            try:
                runtime.start({'id': 'local-run', 'command': [sys.executable, '-c', 'import time;time.sleep(60)'], 'tools': {'token': 't' * 32, 'definitions': definitions, 'executors': {'lookup': {'provider': 'http-json', 'config': config, 'credential': 'fixture-key'}}}})
                call = {'id': str(uuid.uuid4()), 'name': 'lookup__read', 'arguments': {}}
                runtime.tool_call('local-run', call)
                deadline = time.time() + 10
                while time.time() < deadline:
                    row = runtime.tool_call('local-run', call)
                    if row['state'] == 'completed':
                        break
                    time.sleep(.05)
                self.assertEqual(row['state'], 'completed')
                self.assertIn('LOCAL_TOOL_OK', json.dumps(row['result']))
                self.assertEqual(calls, ['Bearer fixture-key'])
                self.assertEqual(runtime.pending_tools('local-run'), {'calls': []})
                self.assertEqual(runtime.tool_call('local-run', call)['result'], row['result'])
                self.assertEqual(len(calls), 1)
            finally:
                runtime.cancel('local-run')
                endpoint.shutdown()
                endpoint.server_close()

if __name__ == '__main__':
    unittest.main()
