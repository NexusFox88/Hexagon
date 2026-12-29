import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import consumer


class ConsumerTests(unittest.TestCase):
    def setUp(self):
        info = {"name": consumer.NAME, "version": consumer.VERSION}
        self.pypi = {
            "info": info,
            "urls": [
                {"filename": name, "url": "https://files.pythonhosted.org/" + name}
                for name in [consumer.WHEEL, consumer.SOURCE]
            ],
        }
        self.npm = {
            **info,
            "dist": {"tarball": "https://registry.npmjs.org/example.tgz"},
        }

    def records(self):
        with patch.object(
            consumer, "fetch", side_effect=[json.dumps(self.pypi), json.dumps(self.npm)]
        ):
            return list(consumer.registry_files())

    def test_inventory(self):
        files = self.records()
        self.assertEqual(
            [f[0] for f in files], [consumer.WHEEL, consumer.SOURCE, consumer.NODE]
        )

    def test_missing_registry(self):
        with (
            patch.object(
                consumer,
                "fetch",
                side_effect=[
                    HTTPError("https://pypi.org/", 404, "Not found", {}, None),
                    json.dumps(self.npm),
                ],
            ),
            patch("sys.stderr"),
            self.assertRaises(SystemExit),
        ):
            list(consumer.registry_files())

    def test_partial_release(self):
        self.pypi["urls"].pop()
        with self.assertRaisesRegex(ValueError, "unexpected PyPI files"):
            self.records()

    def test_yanked_file(self):
        self.pypi["urls"][0]["yanked"] = True
        with self.assertRaisesRegex(ValueError, "yanked"):
            self.records()

    def test_wrong_host(self):
        with self.assertRaisesRegex(ValueError, "host"):
            consumer.fetch("https://other.invalid/file", {"files.pythonhosted.org"})

    def test_tampered_content(self):
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(consumer, "fetch", return_value=b"modified"),
        ):
            with self.assertRaisesRegex(ValueError, "unreviewed"):
                consumer.download("github", Path(folder))
            self.assertEqual(list(Path(folder).iterdir()), [])
