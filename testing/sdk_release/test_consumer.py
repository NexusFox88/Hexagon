import base64
import gzip
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import consumer
import pypi_sync
import release_files as files


class ConsumerTests(unittest.TestCase):
    def setUp(self):
        self.digests = files.github_manifest()
        self.pypi = {
            "info": {"name": files.NAME, "version": files.VERSION},
            "urls": [
                {
                    "filename": name,
                    "url": "https://files.pythonhosted.org/" + name,
                    "digests": {"sha256": self.digests[name]},
                }
                for name in (files.WHEEL, files.SOURCE)
            ],
        }
        self.npm = {
            "name": files.NPM, "version": files.VERSION,
            "dist": {"tarball": "https://registry.npmjs.org/example.tgz"},
        }

    def test_default_installs_match_the_verified_archives(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / files.SCOPED).write_bytes(b"reviewed")
            sri = "sha512-" + base64.b64encode(hashlib.sha512(b"reviewed").digest()).decode()
            entry = {"version": files.VERSION, "integrity": sri}
            packages = {"": {}, "node_modules/" + files.NPM: entry}
            hashes = {"sha256": self.digests[files.WHEEL]}
            installed = [{"metadata": {"version": files.VERSION},
                          "download_info": {"archive_info": {"hashes": hashes}}}]

            def check():
                (root / "installed.json").write_text(json.dumps({"install": installed}))
                (root / "package-lock.json").write_text(json.dumps({"packages": packages}))
                consumer.verify_installs(root)

            check()
            with patch.dict(entry, version="wrong"), self.assertRaisesRegex(ValueError, "npm installation"):
                check()
            with patch.dict(entry, integrity="bad"), self.assertRaisesRegex(ValueError, "npm resolved"):
                check()
            with patch.dict(hashes, sha256="bad"), self.assertRaisesRegex(ValueError, "pip resolved"):
                check()

    def test_partial_release_stages_only_the_missing_file(self):
        self.pypi["urls"].pop()
        self.digests[files.SOURCE] = hashlib.sha256(b"source").hexdigest()
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(files, "fetch", return_value=json.dumps(self.pypi)),
            patch.object(pypi_sync, "github_manifest", return_value=self.digests),
            patch.object(pypi_sync, "fetch", return_value=b"source") as fetch,
        ):
            target = Path(folder) / "dist"
            self.assertEqual(pypi_sync.stage(target), [files.SOURCE])
            fetch.assert_called_once_with(files.GITHUB + "/" + files.SOURCE, files.ASSET_HOSTS)
            self.assertEqual(list(target.iterdir()), [target / files.SOURCE])
            with self.assertRaisesRegex(ValueError, "incomplete"):
                consumer.download("registries", Path(folder))

    def test_matching_files_do_not_upload(self):
        with (
            patch.object(files, "fetch", return_value=json.dumps(self.pypi)),
            patch.object(pypi_sync, "fetch") as fetch,
        ):
            self.assertEqual(pypi_sync.stage(), [])
            fetch.assert_not_called()

    def test_only_404_is_a_missing_release(self):
        for code in (404, 403, 503):
            with patch.object(files, "fetch", side_effect=HTTPError("https://pypi.org/", code, "error", {}, None)):
                if code == 404:
                    self.assertEqual(pypi_sync.stage(), [files.WHEEL, files.SOURCE])
                else:
                    with self.assertRaises(HTTPError):
                        pypi_sync.stage()

    def test_conflicts_never_stage_files(self):
        for change in [
            {"yanked": True}, {"filename": files.SOURCE}, {"digests": {"sha256": "bad"}},
            {"url": "https://other.invalid/file"}, {"filename": "../bad"},
        ]:
            with self.subTest(change=change), patch.dict(self.pypi["urls"][0], change):
                with (
                    patch.object(files, "fetch", return_value=json.dumps(self.pypi)),
                    patch.object(pypi_sync, "fetch") as fetch,
                    self.assertRaises(ValueError),
                ):
                    pypi_sync.stage()
                fetch.assert_not_called()

    def test_reconciliation_waits_without_upload(self):
        with (
            patch.object(pypi_sync, "stage", side_effect=[TimeoutError(), [files.WHEEL], []]) as check,
            patch.object(pypi_sync.time, "sleep"),
        ):
            pypi_sync.reconcile()
            self.assertEqual(check.call_count, 3)
            self.assertTrue(all(not c.args for c in check.call_args_list))

    def test_unconfirmed_upload_fails(self):
        with (
            patch.object(pypi_sync, "stage", return_value=[files.SOURCE]),
            patch.object(pypi_sync.time, "sleep"),
            self.assertRaises(SystemExit),
        ):
            pypi_sync.reconcile()

    def test_npm_scope_integrity_and_reviewed_content(self):
        tar = b"approved SDK tar stream"
        archive = gzip.compress(tar)
        self.npm["dist"]["integrity"] = "sha512-" + base64.b64encode(hashlib.sha512(archive).digest()).decode()
        expected = {files.SCOPED[:-4] + ".tar": hashlib.sha256(tar).hexdigest()}
        with patch.object(consumer, "manifest", return_value=expected):
            for name, data, err in [
                (files.NPM, archive, None), (files.NAME, archive, "unexpected npm"),
                (files.NPM, b"modified", "integrity"),
            ]:
                self.npm["name"] = name
                with patch.object(consumer, "fetch", side_effect=[json.dumps(self.npm), data]) as fetch:
                    if err:
                        with self.assertRaisesRegex(ValueError, err):
                            consumer.npm_archive()
                    else:
                        self.assertEqual(consumer.npm_archive(), archive)
                    self.assertIn("@hexagon_ai%2Fsdk/", fetch.call_args_list[0].args[0])
            expected[files.SCOPED[:-4] + ".tar"] = "bad"
            with patch.object(consumer, "fetch", side_effect=[json.dumps(self.npm), archive]):
                with self.assertRaisesRegex(ValueError, "unreviewed"):
                    consumer.npm_archive()

    def test_wrong_host(self):
        with self.assertRaisesRegex(ValueError, "host"):
            files.fetch("https://other.invalid/file", {"files.pythonhosted.org"})

    def test_tampered_content(self):
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(consumer, "fetch", return_value=b"modified"),
        ):
            with self.assertRaisesRegex(ValueError, "unreviewed"):
                consumer.download("github", Path(folder))
            self.assertEqual(list(Path(folder).iterdir()), [])
