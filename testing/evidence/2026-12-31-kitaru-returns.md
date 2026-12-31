# Refund comparison with Kitaru 0.31.0

The [consumer example](../../examples/integrations/kitaru_returns/README.md) used the released Python SDK 0.3.0, a local Kitaru server backed by PostgreSQL and four fresh E2B sessions with Pi 1.5.2. One configured remote model handled all four synthetic inputs.

| CSV | Arm | Returned cents | Kitaru verdict |
| --- | --- | ---: | --- |
| duplicate | baseline | 5675 | fail |
| duplicate | candidate | 3275 | pass |
| distinct | baseline | 1900 | pass |
| distinct | candidate | 1900 | pass |

For every row a worker exited with status 71 immediately after the service accepted the job. A second process repeated the original submission, checked the structured output and stored the score. That process exited with status 72 before saving its local acknowledgement. The third process resolved the same key and read back the evaluation.

The verification driver listed Runs after each exit and checked for one per session. A separate reader then repeated ingest against the running Kitaru server and checked four distinct external Run IDs, four Kitaru sessions on one agent and exactly one evaluation per session. The control plane reported four closed sessions and eight completed resource operations. Resource identifiers stayed in private evidence.

The evaluator ran through Kitaru's Python evaluator helper in the client process. Scores were persisted with the manual evaluation API. No Kitaru server plugin, upstream change or production rollout was involved.

`python test_compare.py` passed five local checks. Timeout, explicit cancellation and malformed results used test doubles. No cloud cancellation was required for these four jobs.
