"""Offline checks for the application-owned SQLite example; no Hexagon service."""
import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    'backend_intents', Path(__file__).with_name('backend-intents.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FakeClient:
    """Persist remote acceptance in memory and optionally lose its response."""

    def __init__(self):
        self.calls = []
        self.runs = {}
        self.queries = []
        self.lose_response = False
        self.session_state = "open"
        self.close_calls = []
        self.close_error = None
        self.lose_close_response = False
        self.exports = []
        self.downloads = []
        self.content = b"verified result\n"

    def submit(self, session, text, key, *, origin):
        intent = (session, text, key, dict(origin))
        self.calls.append(intent)
        identity = (session, key)
        if identity not in self.runs:
            self.runs[identity] = {
                'id': f'fake-run-{len(self.runs) + 1}',
                'session_id': session, 'state': 'queued',
            }
        if self.lose_response:
            self.lose_response = False
            raise TimeoutError('Simulated response loss after acceptance')
        return dict(self.runs[identity])

    def run(self, run_id):
        self.queries.append(run_id)
        return next(dict(run) for run in self.runs.values() if run['id'] == run_id)


    def session(self, session_id):
        return {'id': session_id, 'state': self.session_state}

    def close(self, session_id):
        self.close_calls.append(session_id)
        if self.close_error:
            raise self.close_error
        self.session_state = 'closed'
        if self.lose_close_response:
            self.lose_close_response = False
            raise TimeoutError('Private diagnostic should not be persisted')
        return {'state': 'closed'}

    def artifacts(self, run_id):
        return {'artifacts': list(self.exports)}

    def download_artifact(self, artifact_id):
        self.downloads.append(artifact_id)
        return self.content


class DurableIntentChecks(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.path = Path(self.directory.name) / 'intents.sqlite'
        self.store = module.IntentStore(self.path)
        self.client = FakeClient()
        self.store.bind('alice', 'session-a')
        self.store.prepare('alice', 'request-a', 'session-a', 'Keep exact input.\n')

    def tearDown(self):
        self.store.close()
        self.directory.cleanup()

    def test_response_loss_and_restart_preserve_exact_intent(self):
        self.client.lose_response = True
        with self.assertRaises(TimeoutError):
            self.store.submit(self.client, 'alice', 'request-a')
        self.assertIsNone(self.store.get('alice', 'request-a')['run_id'])
        self.store.close()
        self.store = module.IntentStore(self.path)
        result = self.store.submit(self.client, 'alice', 'request-a')
        self.assertEqual(self.client.calls[0], self.client.calls[1])
        self.assertEqual(len(self.client.runs), 1)
        self.assertEqual(self.store.get('alice', 'request-a')['run_id'], result['id'])

    def test_known_run_is_queried_without_resubmission(self):
        first = self.store.submit(self.client, 'alice', 'request-a')
        self.assertEqual(self.store.submit(self.client, 'alice', 'request-a'), first)
        self.assertEqual(len(self.client.calls), 1)
        self.assertEqual(self.client.queries, [first['id']])

    def test_status_without_run_does_not_submit(self):
        self.assertEqual(self.store.status(self.client, 'alice', 'request-a')['state'],
                         'submission_not_confirmed')
        self.assertEqual(self.client.calls, [])

    def test_another_user_cannot_submit_or_read(self):
        for action in (self.store.submit, self.store.status):
            with self.assertRaises(PermissionError):
                action(self.client, 'bob', 'request-a')
        self.assertEqual(self.client.calls, [])
        self.assertEqual(self.client.queries, [])

    def test_bind_cannot_transfer_existing_ownership(self):
        with self.assertRaises(PermissionError):
            self.store.bind('bob', 'session-a')
        self.assertEqual(self.store.get('alice', 'request-a')['session_id'], 'session-a')

    def test_repeated_prepare_keeps_key_and_rejects_changed_input(self):
        key = self.store.get('alice', 'request-a')['key']
        self.store.prepare('alice', 'request-a', 'session-a', 'Keep exact input.\n')
        self.assertEqual(self.store.get('alice', 'request-a')['key'], key)
        with self.assertRaises(ValueError):
            self.store.prepare('alice', 'request-a', 'session-a', 'Different input')


    def completed_export(self):
        result = self.store.submit(self.client, 'alice', 'request-a')
        next(iter(self.client.runs.values()))['state'] = 'completed'
        self.client.exports = [{'id': 'artifact-a', 'run_id': result['id'],
                                'session_id': 'session-a', 'name': '../untrusted.txt',
                                'size': len(self.client.content),
                                'sha256': hashlib.sha256(self.client.content).hexdigest()}]

    def test_delivery_after_restart_verifies_bytes(self):
        self.completed_export()
        self.store.close()
        self.store = module.IntentStore(self.path)
        self.assertEqual(self.store.deliver_artifact(self.client, 'alice', 'request-a',
                                                    'artifact-a'), self.client.content)
        self.assertEqual(self.client.downloads, ['artifact-a'])
        self.assertEqual(len(self.client.calls), 1)

    def test_delivery_rejects_other_user_and_unrelated_artifact(self):
        self.completed_export()
        with self.assertRaises(PermissionError):
            self.store.deliver_artifact(self.client, 'bob', 'request-a', 'artifact-a')
        with self.assertRaises(LookupError):
            self.store.deliver_artifact(self.client, 'alice', 'request-a', 'artifact-other')
        self.client.exports[0]['session_id'] = 'session-other'
        with self.assertRaises(ValueError):
            self.store.deliver_artifact(self.client, 'alice', 'request-a', 'artifact-a')
        self.assertEqual(self.client.downloads, [])

    def test_delivery_rejects_active_run_and_corrupt_bytes(self):
        self.completed_export()
        remote = next(iter(self.client.runs.values()))
        remote['state'] = 'running'
        with self.assertRaises(ValueError):
            self.store.deliver_artifact(self.client, 'alice', 'request-a', 'artifact-a')
        self.assertEqual(self.client.downloads, [])
        remote['state'] = 'completed'
        self.client.content = b'wrong bytes'
        with self.assertRaises(ValueError):
            self.store.deliver_artifact(self.client, 'alice', 'request-a', 'artifact-a')

    def test_read_rejects_wrong_remote_session(self):
        self.completed_export()
        next(iter(self.client.runs.values()))['session_id'] = 'session-other'
        for action in (self.store.status, self.store.submit):
            with self.assertRaises(ValueError):
                action(self.client, 'alice', 'request-a')
        self.assertEqual(len(self.client.calls), 1)


    def test_cleanup_intent_survives_restart_and_blocks_new_work(self):
        self.store.request_cleanup('alice', 'session-a')
        self.store.close()
        self.store = module.IntentStore(self.path)
        self.assertEqual(self.store.cleanup_status('alice', 'session-a')['state'], 'requested')
        with self.assertRaises(ValueError):
            self.store.prepare('alice', 'request-b', 'session-a', 'New work')
        with self.assertRaises(ValueError):
            self.store.submit(self.client, 'alice', 'request-a')
        self.assertEqual(self.client.calls, [])
        result = self.store.cleanup_step(self.client, 'alice', 'session-a')
        self.assertEqual(result['state'], 'confirmed')
        self.assertEqual(self.client.close_calls, ['session-a'])

    def test_lost_close_response_is_recovered_by_query(self):
        self.store.request_cleanup('alice', 'session-a')
        self.client.lose_close_response = True
        with self.assertRaises(TimeoutError):
            self.store.cleanup_step(self.client, 'alice', 'session-a')
        pending = self.store.cleanup_status('alice', 'session-a')
        self.assertEqual(pending['state'], 'requested')
        self.assertEqual(pending['last_error'], 'TimeoutError')
        self.store.close()
        self.store = module.IntentStore(self.path)
        self.assertEqual(self.store.cleanup_step(self.client, 'alice', 'session-a')['state'], 'confirmed')
        self.assertEqual(len(self.client.close_calls), 1)
        self.store.request_cleanup('alice', 'session-a')
        self.assertEqual(self.store.cleanup_status('alice', 'session-a')['state'], 'confirmed')

    def test_cleanup_error_retains_intent_and_never_cancels_work(self):
        self.store.request_cleanup('alice', 'session-a')
        self.client.close_error = RuntimeError('session_busy')
        with self.assertRaises(RuntimeError):
            self.store.cleanup_step(self.client, 'alice', 'session-a')
        self.assertEqual(self.store.cleanup_status('alice', 'session-a')['state'], 'requested')
        self.assertEqual(self.client.session_state, 'open')
        self.assertEqual(self.client.calls, [])

    def test_cleanup_denies_other_user_before_remote_calls(self):
        self.store.request_cleanup('alice', 'session-a')
        for action in (self.store.request_cleanup, self.store.cleanup_status):
            with self.assertRaises(PermissionError):
                action('bob', 'session-a')
        with self.assertRaises(PermissionError):
            self.store.cleanup_step(self.client, 'bob', 'session-a')
        self.assertEqual(self.client.close_calls, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
