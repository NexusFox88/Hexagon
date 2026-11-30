import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import prepare_tool_node as engine


class ToolEngineTests(unittest.TestCase):
    def test_selects_official_musl_binary_and_rejects_unavailable_platform(self):
        self.assertEqual(engine.archive_target('x86_64', True)[0], 'x64-musl')
        self.assertEqual(engine.archive_target('aarch64', False)[0], 'arm64')
        with self.assertRaisesRegex(ValueError, 'tool_runtime_platform_unsupported'):
            engine.archive_target('aarch64', True)

    def test_reuses_compatible_native_node_without_downloading(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            candidate = root / 'existing-node'
            candidate.write_text('fixture')
            with patch.object(engine, 'ROOT', root / 'runtime'), patch.object(engine.shutil, 'which', return_value=str(candidate)), patch.object(engine, 'compatible', side_effect=lambda p: p == str(candidate)), patch.object(engine, 'urlopen') as download:
                engine.prepare()
                self.assertEqual((root / 'runtime/bin/node').resolve(), candidate.resolve())
                download.assert_not_called()

    def test_rejects_download_with_wrong_integrity_without_installing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(engine, 'ROOT', root), patch.object(engine, 'compatible', return_value=False), patch.object(engine.platform, 'machine', return_value='x86_64'), patch.object(engine, 'urlopen', return_value=io.BytesIO(b'not-the-pinned-node')):
                with self.assertRaisesRegex(ValueError, 'tool_runtime_integrity_failed'):
                    engine.prepare()
                self.assertFalse((root / 'bin/node').exists())


if __name__ == '__main__':
    unittest.main()
