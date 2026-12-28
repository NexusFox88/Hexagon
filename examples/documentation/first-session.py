"""Run from the repository root; model and cloud provider usage may be billable."""
import json
import hashlib
import os
from pathlib import Path
import time
import uuid
from hexagon import Hexagon

sandbox = os.environ['HEXAGON_EXAMPLE_SANDBOX_ID']
model = os.environ['HEXAGON_EXAMPLE_MODEL_ID']
folder = Path(os.environ.get('HEXAGON_EXAMPLE_JOURNAL_DIR', '.local/docs-first-python'))
folder.mkdir(parents=True, exist_ok=True, mode=0o700)
journal = folder / 'journal.json'
record = {
    'input': "Use the bash tool to run this exact command in the initial workspace. It creates the requested downloadable file hello.txt. The shell already has HEXAGON_ARTIFACT_DIR set. Keep the variable as written. After the command succeeds, tell me the file size in one sentence.\n\nmkdir -p \"$HEXAGON_ARTIFACT_DIR\" && printf 'Hello from Hexagon\\n' > \"$HEXAGON_ARTIFACT_DIR/hello.txt\" && wc -c \"$HEXAGON_ARTIFACT_DIR/hello.txt\"",
    'key': str(uuid.uuid4()),
    'phase': 'before_session_creation',
    'connections': {'sandbox': sandbox, 'model': model},
}
# Exclusive creation prevents an accidental second execution of this example.
with open(journal, 'x', opener=lambda path, flags: os.open(path, flags, 0o600)) as handle:
    json.dump(record, handle)

def save():
    temporary = folder / 'journal.tmp'
    with open(temporary, 'w', opener=lambda path, flags: os.open(path, flags, 0o600)) as handle:
        json.dump(record, handle)
    temporary.replace(journal)

client = Hexagon.local()
try:
    session = client.create_session(
        harness={'id': 'pi', 'version': '1.5.2'},
        sandbox_connection_id=sandbox, model_connection_id=model,
        credential_mode='sandbox' if os.environ.get('HEXAGON_EXAMPLE_ALLOW_GUEST_MODEL_KEY') == '1' else 'provider_native',
    )
    record.update(session=session['id'], phase='before_run_submission')
    save()
    run = client.submit(session['id'], record['input'], record['key'])
    record.update(run=run['id'], phase='observing')
    save()
    print('Session:', session['id'], 'Run:', run['id'], flush=True)
    # Close the actual event subscription, then reconnect to the original Run.
    stream = client.stream(run['id'])
    try:
        first = next(stream)
        record['cursor_before_disconnect'] = first['id']
        record['phase'] = 'viewer_disconnected'
        save()
    finally:
        stream.close()
    time.sleep(3)
    stream = client.stream(run['id'], record['cursor_before_disconnect'])
    try:
        resumed = next(stream)
        if int(resumed['id']) <= int(record['cursor_before_disconnect']):
            raise RuntimeError('Replay did not advance beyond the committed cursor')
        record['cursor_after_reconnect'] = resumed['id']
        record['phase'] = 'reconnected_same_run'
        save()
    finally:
        stream.close()
    deadline = time.monotonic() + 600
    while True:
        result = client.run(run['id'])
        if result['state'] in ('completed', 'failed', 'cancelled'):
            break
        if time.monotonic() >= deadline:
            raise TimeoutError('Observation deadline reached; the Run may still be active')
        time.sleep(2)
    if result['state'] != 'completed':
        raise RuntimeError('Run did not complete successfully; inspect Console')
    print(result['output'])
    artifacts = client.artifacts(run['id'])['artifacts']
    if not artifacts:
        raise RuntimeError('Expected an exported artifact')
    contents = []
    for index, artifact in enumerate(artifacts):
        data = client.download_artifact(artifact['id'])
        if len(data) != artifact['size'] or hashlib.sha256(data).hexdigest() != artifact['sha256']:
            raise RuntimeError('Artifact integrity mismatch')
        (folder / f'artifact-{index}.bin').write_bytes(data)
        contents.append(data)
    if not any(item['name'] == 'hello.txt' and data == b'Hello from Hexagon\n' for item, data in zip(artifacts, contents)):
        raise RuntimeError('Artifact content did not match the task')
    record['output'] = result['output']
    record['artifacts'] = artifacts
    record['phase'] = 'closing'
    save()
    closed = client.close(session['id'])
    if closed.get('state') != 'closed':
        raise RuntimeError('Cleanup not confirmed; inspect the same Session')
    record['cleanup'] = closed
    # Retention is checked after sandbox cleanup.
    retained = client.download_artifact(artifacts[0]['id'])
    if retained != contents[0]:
        raise RuntimeError('Retained artifact differs after closure')
    record['phase'] = 'closed_and_retention_checked'
    save()
    print('Completed; artifacts and journal:', folder)
except BaseException:
    print('Keep the private journal and inspect the recorded Session/Run. Do not rerun with a new key.', flush=True)
    raise
