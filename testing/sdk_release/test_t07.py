"""Keep the negative control vulnerable to two overlapping writes."""

import hashlib
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from arb_recovery_lab.examples import refund_tool, refund_tool_racing as shop


class RacingShopTests(unittest.TestCase):
    def test_pinned_shop(self):
        for module, digest in (
            (refund_tool, "b227b1424f417d50804341172e483a02c9cf14e5dd783352ce0d9a0ec0ba7c68"),
            (shop, "e53c3bb31f9a740f32063f5b1feac309d5eaeea572bdfbbffb85d23c39482d38"),
        ):
            self.assertEqual(hashlib.sha256(Path(module.__file__).read_bytes()).hexdigest(), digest)

    def test_without_the_sdk_two_writers_can_both_refund(self):
        both_read = Barrier(2, timeout=5)

        def simultaneous_read(key, order):
            observation = refund_tool.lookup(key, order)
            both_read.wait()
            return observation

        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(refund_tool, "DATABASE", str(Path(tmp) / "control.sqlite")),
            patch.object(shop, "lookup", simultaneous_read),
            ThreadPoolExecutor(max_workers=2) as pool,
        ):
            shop.new_case("control")
            writers = [pool.submit(shop.write, "control-a", "control", 500) for _ in range(2)]
            self.assertEqual([writer.result() for writer in writers], ["done", "done"])
            self.assertEqual([row["cents"] for row in shop.effects("control")], [500, 500])
