/** Scoped real-cloud observations. Updating execution semantics requires a new contract version. */
export interface ExecutionEvidence {
  fingerprint:string;
  checked_at:string;
  clients:Array<'python'|'typescript'>;
  scenarios:string[];
  reference:string;
}
export const executionEvidence:ExecutionEvidence[]=[
  {
    "fingerprint": "848b65c6bfc949f5e9281e4bf68c5d12f5fc3a402becd216ff60eece27c3b148",
    "checked_at": "2026-11-29T13:19:37.087Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-execution-contracts.md"
  },
  {
    "fingerprint": "2f4e797b36c1480eeed139e425f454c9f1618c3e11ab2bc155bd9ebae697e872",
    "checked_at": "2026-11-29T13:23:23.422Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-execution-contracts.md"
  },
  {
    "fingerprint": "1beadb2ddf37ca65cdf1111b10554e3fa5e6c73861a2e4ec1d5f2b8d5f098412",
    "checked_at": "2026-11-29T13:32:17.075Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-execution-contracts.md"
  },
  {
    "fingerprint": "6b68536b794326180cb0ae25a78d4b6135b17575a4b1458534b42455dfcb6a90",
    "checked_at": "2026-11-29T13:37:00.706Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-execution-contracts.md"
  },
  {
    "fingerprint": "bc673e7fc6752f81935b8640d56c73466068bb10d20bff9a5f48cf3443b9ed1a",
    "checked_at": "2026-11-29T14:04:15.091Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "bc673e7fc6752f81935b8640d56c73466068bb10d20bff9a5f48cf3443b9ed1a",
    "checked_at": "2026-11-29T14:07:54.678Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "2700d63c71592d402f75a1fe05e9d77dbfe66bc9e6fe38de3e1f4bfa88f74c86",
    "checked_at": "2026-11-29T14:12:13.815Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "2700d63c71592d402f75a1fe05e9d77dbfe66bc9e6fe38de3e1f4bfa88f74c86",
    "checked_at": "2026-11-29T14:16:02.729Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "d1588c900d6fff865c28280c7860c8aa0270b44b9fdb217fb38c43d38614dcd1",
    "checked_at": "2026-11-29T14:21:21.461Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "d1588c900d6fff865c28280c7860c8aa0270b44b9fdb217fb38c43d38614dcd1",
    "checked_at": "2026-11-29T14:26:39.594Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "365236d55f8034ed931ea1b6a5dde4d78d9894f34ae61ffba69485015e4ab913",
    "checked_at": "2026-11-29T14:32:24.413Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "365236d55f8034ed931ea1b6a5dde4d78d9894f34ae61ffba69485015e4ab913",
    "checked_at": "2026-11-29T14:37:57.188Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6371dd84b6810173bfce1896b60dee500ad6e6f6d0e9f8bac0c6161bc9a81c08",
    "checked_at": "2026-11-29T16:06:52.648Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6371dd84b6810173bfce1896b60dee500ad6e6f6d0e9f8bac0c6161bc9a81c08",
    "checked_at": "2026-11-29T16:10:55.773Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8cebf5509201291912c528a1cb50dc2ae4cf2847c3011c056e6c5120ef5a05f7",
    "checked_at": "2026-11-30T02:11:06.083Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8cebf5509201291912c528a1cb50dc2ae4cf2847c3011c056e6c5120ef5a05f7",
    "checked_at": "2026-11-30T02:18:04.373Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "5fc2d536e6daec4e4b583fc7fb183ba39bc722f37b4f809b06c9f8b6d7e4782b",
    "checked_at": "2026-11-30T02:24:55.066Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "5fc2d536e6daec4e4b583fc7fb183ba39bc722f37b4f809b06c9f8b6d7e4782b",
    "checked_at": "2026-11-30T02:31:41.416Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6c42394bc77a3a4d5354c2035d4f4c0329817dcddf2a8d8206c2e9f8d2abe207",
    "checked_at": "2026-11-30T02:03:33.151Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6c42394bc77a3a4d5354c2035d4f4c0329817dcddf2a8d8206c2e9f8d2abe207",
    "checked_at": "2026-11-30T02:11:49.362Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "a4a816dcc0d243b16e96c940e4703341a25f70f73729018e304ac4a3b4acbb65",
    "checked_at": "2026-11-30T02:19:51.924Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "a4a816dcc0d243b16e96c940e4703341a25f70f73729018e304ac4a3b4acbb65",
    "checked_at": "2026-11-30T02:28:04.919Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ab6f4eb2c62bfcfb2662adc2aadb479567e39b02de76361ab9ed74aac1f56e7b",
    "checked_at": "2026-11-29T16:08:19.747Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "d066c65aa3af13759b5f75db4bdfa31d376fe0be68ed4fb28d2e62cab15f3f5a",
    "checked_at": "2026-11-29T16:19:03.768Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f0ec090c33c55de98f2a7a7ed266c71bed55011235cb770420db7334665691ab",
    "checked_at": "2026-11-29T14:43:54.988Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "03e51457fa51e5bbeb5d501e2774fdc5d57cfa14d63929260c787b0fc7845633",
    "checked_at": "2026-11-29T14:52:36.614Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "74e27042cb9f8d2629099c28bb9d2de9bade063d20f9deb539aa31bf3d7ede11",
    "checked_at": "2026-11-29T15:02:25.623Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "b48bd26c3b819dad107ef2bc3d6903dd755199472b82b28acd10ddb842902484",
    "checked_at": "2026-11-29T15:11:27.149Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "57689da49922129385d71d65a3821215aef09d673a23e4d72a676b65f18d6c31",
    "checked_at": "2026-11-29T15:20:27.310Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "5df16eaa77d77109d72a41c3a9c49b0777f1bd157aaf1a2418a3f68b298eadf0",
    "checked_at": "2026-11-29T15:29:13.303Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "da875978ef129393a731ddff50986cc1f520e2c96280c38c219d4b167a94a46d",
    "checked_at": "2026-11-29T16:26:45.910Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f95038a2ae56e9b4b17ed03682edc59468cd64f83b17e94300216e0a2ce43c6b",
    "checked_at": "2026-11-29T16:34:21.503Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "b65154edffda89b5d62e731a7896049dcbf55cfb13215f0b1585c52d66bf80c0",
    "checked_at": "2026-11-30T01:52:04.373Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "439d73bdc3e2eac1ecde65805c18ac354500b3d91d1ef2c4f61c010f90c93068",
    "checked_at": "2026-11-30T01:59:08.246Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "b80fb8dc94da629e83f2ad7251f2d64421ebb4153f7925786fa6c716c5be665f",
    "checked_at": "2026-11-30T02:37:59.184Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "b80fb8dc94da629e83f2ad7251f2d64421ebb4153f7925786fa6c716c5be665f",
    "checked_at": "2026-11-30T02:45:08.846Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ddce0e199dfe228daa47deed2d3c44e9739ce525c7a4dee84b7861324c9122de",
    "checked_at": "2026-11-29T16:29:54.208Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ddce0e199dfe228daa47deed2d3c44e9739ce525c7a4dee84b7861324c9122de",
    "checked_at": "2026-11-29T16:33:49.288Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "9aaec9f52b94a55d2fd938fdda18232fa4cb8f99646318f3ebf373853d551031",
    "checked_at": "2026-11-29T16:37:40.652Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "9aaec9f52b94a55d2fd938fdda18232fa4cb8f99646318f3ebf373853d551031",
    "checked_at": "2026-11-30T01:51:22.558Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ada022081b167f61d61ce9980455cf3ae61d47e17c5dcc8d70d3db4b1f1452f1",
    "checked_at": "2026-11-29T16:05:16.435Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ada022081b167f61d61ce9980455cf3ae61d47e17c5dcc8d70d3db4b1f1452f1",
    "checked_at": "2026-11-29T16:11:26.630Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "cabcb97cdc7d47d09cfc3fd05dee5a65061859c499cbdd91ca9a8a8e6535f5b6",
    "checked_at": "2026-11-29T16:16:02.219Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "cabcb97cdc7d47d09cfc3fd05dee5a65061859c499cbdd91ca9a8a8e6535f5b6",
    "checked_at": "2026-11-29T16:21:33.287Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "0602ebcb1adab941781759b7ac7f2d511a9d6cf61f5d88c4b4e1ddcbe2064f69",
    "checked_at": "2026-11-30T01:54:49.752Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "0602ebcb1adab941781759b7ac7f2d511a9d6cf61f5d88c4b4e1ddcbe2064f69",
    "checked_at": "2026-11-30T01:59:41.959Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "933ba81556d17c493857645f264d5232d8d734e6bd6b922ccafd1606fe5a6626",
    "checked_at": "2026-11-30T01:57:36.297Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "933ba81556d17c493857645f264d5232d8d734e6bd6b922ccafd1606fe5a6626",
    "checked_at": "2026-11-30T02:04:38.606Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "a3eb0eecaa03c047e56ec4a771a2496fe846d5777d7970e13b2ec40fdff6602d",
    "checked_at": "2026-11-30T02:13:20.756Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "a3eb0eecaa03c047e56ec4a771a2496fe846d5777d7970e13b2ec40fdff6602d",
    "checked_at": "2026-11-30T02:21:12.832Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "31328f2c31ed269eb5365386b471276558910225583114f89f3564e1bf2dd9a7",
    "checked_at": "2026-11-29T16:13:13.552Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "31328f2c31ed269eb5365386b471276558910225583114f89f3564e1bf2dd9a7",
    "checked_at": "2026-11-29T16:22:33.277Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "e556fc9f733201c85341f948cadd5c77b1b34f38bfba140ac9dc71642841994a",
    "checked_at": "2026-11-30T02:46:36.989Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "63193252c8d46cc694aadeab71da69a97dbf28babd0801b994358a7dc1861ac3",
    "checked_at": "2026-11-30T02:29:09.316Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "63193252c8d46cc694aadeab71da69a97dbf28babd0801b994358a7dc1861ac3",
    "checked_at": "2026-11-30T02:37:15.708Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "848b65c6bfc949f5e9281e4bf68c5d12f5fc3a402becd216ff60eece27c3b148",
    "checked_at": "2026-11-30T02:04:29.124Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "2f4e797b36c1480eeed139e425f454c9f1618c3e11ab2bc155bd9ebae697e872",
    "checked_at": "2026-11-30T02:09:10.969Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "fba99efbbc63e8096e7afe70471832f4974674e91fe33189310dc39ec5b9fabe",
    "checked_at": "2026-11-29T16:35:49.973Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "fba99efbbc63e8096e7afe70471832f4974674e91fe33189310dc39ec5b9fabe",
    "checked_at": "2026-11-30T01:51:35.466Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "685e084fc9ac4bc3909cc6527f2087ffe39ce839dfaa506a799e14f1e3c86ad0",
    "checked_at": "2026-11-30T01:55:45.354Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "685e084fc9ac4bc3909cc6527f2087ffe39ce839dfaa506a799e14f1e3c86ad0",
    "checked_at": "2026-11-30T02:00:06.143Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f2747818cfb8505c07737a23a0932667a1a90523374b67c15e6416ea8d9b30d4",
    "checked_at": "2026-11-29T16:16:16.572Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "182977cd8f4feb24a52a4eb706dd453595867401690c45bd4dc8f9ed9372df6b",
    "checked_at": "2026-11-29T16:23:39.356Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "1760476ea321462d91675196e3ec29e04b7aa34a0547167029eb83e756b54164",
    "checked_at": "2026-11-29T16:04:20.434Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "721b1f564096037314339c39a8c81af9c8d7a54fac4bbfd5a71aacd7e717712f",
    "checked_at": "2026-11-29T16:08:36.832Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "7147775f3abfe065360e879c13a83e11e4fdc5ff8fa1d08f39c112af8d0a7c4b",
    "checked_at": "2026-11-29T15:37:54.936Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "0d715a68d1d7c583ce793a1b3f966cb3eb7acf3dbc37ac806c2a39eef45cf8c5",
    "checked_at": "2026-11-29T15:42:48.284Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "eab23741b009d698c96052150fc3c30420ae0ba17af65c14e64cbac6ad9a302b",
    "checked_at": "2026-11-29T15:47:15.549Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "ee32588afccb53ff01cb9e198276c7eccdb9a08757d29cb00793faa590487cea",
    "checked_at": "2026-11-29T15:51:55.007Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "97483744827b6c65e2b51b248d70c850b353b60ca484c85310d17742dcf27758",
    "checked_at": "2026-11-29T16:28:00.390Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8e0f4be2c52e809972115ba7088d9c8c489d948febb9bbc1e1a07c8237970f08",
    "checked_at": "2026-11-29T16:33:43.846Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "263d7abd537fdf85b58d313986d576b2cf0107b57d37722f985c811d134f3c5b",
    "checked_at": "2026-11-29T16:37:49.029Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "9c954d484f20dc08f1060e53286db63c14d47608139bda5b3bf7ab52bfefc7e9",
    "checked_at": "2026-11-30T01:51:01.918Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "97b264236c9eabe9f8845a62e07dd1f00c80ff37d77b8514b03d1fe6079f6d6c",
    "checked_at": "2026-11-30T02:12:35.721Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "97b264236c9eabe9f8845a62e07dd1f00c80ff37d77b8514b03d1fe6079f6d6c",
    "checked_at": "2026-11-30T02:16:46.622Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c7ad7a6fda7daa8981505784861497acd5031b5f9fb43684ae7bdc3a836594dd",
    "checked_at": "2026-11-30T02:07:18.718Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c7ad7a6fda7daa8981505784861497acd5031b5f9fb43684ae7bdc3a836594dd",
    "checked_at": "2026-11-30T02:12:50.387Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "579867204a456b91a566f565c87efec9dea74d2d4d1b0e77e23f2fca7204fe93",
    "checked_at": "2026-11-30T02:11:53.739Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "579867204a456b91a566f565c87efec9dea74d2d4d1b0e77e23f2fca7204fe93",
    "checked_at": "2026-11-30T02:17:41.182Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "842c24b4fffe4afafd12bb1ab3a4631f65dc9d1b0da1ec4c38685312844395b7",
    "checked_at": "2026-11-29T16:36:54.088Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "842c24b4fffe4afafd12bb1ab3a4631f65dc9d1b0da1ec4c38685312844395b7",
    "checked_at": "2026-11-30T01:49:23.918Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "4d28474b04ba4acbc8648d35157f275ff7bfcf7ba51529c5941138e4a1bc27d4",
    "checked_at": "2026-11-30T01:55:05.616Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "4d28474b04ba4acbc8648d35157f275ff7bfcf7ba51529c5941138e4a1bc27d4",
    "checked_at": "2026-11-30T02:00:52.646Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c8c98850c068e43ea0931dd5acf766db87e3307fe2905c2ec06552c53b777868",
    "checked_at": "2026-11-30T01:58:49.558Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "27e4ebab5dc1880be3bcccf9a5b22de7735c9e4908edc006167c18d18bbc08b4",
    "checked_at": "2026-11-30T02:08:03.333Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "e9120db9af506cdb17e73831e1e968e556766bfb6c174b9a3b4fe8c67a0cfde2",
    "checked_at": "2026-11-29T16:27:05.703Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "1984313a953ae0fbafb7ccdcc6e0f06a482a757623fc107682778604db666f61",
    "checked_at": "2026-11-29T16:33:07.002Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "15ec3b1c00f7bb33b956d3d3d89e22fc015919c95e0ae960348077a980428f30",
    "checked_at": "2026-11-29T15:57:04.522Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "77da38dc80b13cb29039704ffda18bdbd1d30e096b55bfcceae82e6d2fc13f77",
    "checked_at": "2026-11-29T16:06:50.858Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c8a186e7cb1b92c78cd0c8c21c94c53a2fa33ee99b6c63ff1b6db875178c763c",
    "checked_at": "2026-11-29T16:13:02.882Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "4832839d102166c9b24f895b6f0756bea4315b3a729ad5145a3611013afe2443",
    "checked_at": "2026-11-29T16:20:30.321Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "950806c2a5722cd23f3e8bbc0de20ed34643b4c466c9b71fcb1c1a8d3fd90038",
    "checked_at": "2026-11-30T02:13:44.844Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "2b73cef2b8dd019f0c9694bb7af9fa866ff4e392418e9b7d4af41e9265999e8a",
    "checked_at": "2026-11-30T02:19:35.117Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8a0b4852f50204c100ce5ab35dbf05a3854b31963f8167248e688e4b99860dc0",
    "checked_at": "2026-11-30T02:25:49.132Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "e9ea6e835f7b18fb8d2081dbb15daf9fa4ff3eab3e54eae13efb16b929a0d88f",
    "checked_at": "2026-11-30T02:31:57.442Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8197ef8eccda10588c1ffa083d70f3fe704b3edd1b6382ced6b3a42661c385ee",
    "checked_at": "2026-11-30T02:22:55.231Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8197ef8eccda10588c1ffa083d70f3fe704b3edd1b6382ced6b3a42661c385ee",
    "checked_at": "2026-11-30T02:28:48.974Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f94bf17c61259d1f07846e3989cc066d0f950bff90ef244650283491472f5041",
    "checked_at": "2026-11-30T01:57:07.266Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f94bf17c61259d1f07846e3989cc066d0f950bff90ef244650283491472f5041",
    "checked_at": "2026-11-30T02:01:18.771Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f2da32993b93e3bc7f8922070bd7685a06290836a0b3abc1920866989f46f8ad",
    "checked_at": "2026-11-30T02:05:57.126Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f2da32993b93e3bc7f8922070bd7685a06290836a0b3abc1920866989f46f8ad",
    "checked_at": "2026-11-30T02:10:14.633Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8d04204f9e980e0771fa8c700784b28777abc5dac5e4caef21c183b99ad4ff5f",
    "checked_at": "2026-11-29T16:17:55.663Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8d04204f9e980e0771fa8c700784b28777abc5dac5e4caef21c183b99ad4ff5f",
    "checked_at": "2026-11-29T16:23:51.235Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6d5456346781326ffe5c2fc127864c03c2acb4d9e00e71c16b6591294d157254",
    "checked_at": "2026-11-29T16:29:57.630Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6d5456346781326ffe5c2fc127864c03c2acb4d9e00e71c16b6591294d157254",
    "checked_at": "2026-11-30T01:51:25.016Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "3a4c1abd83ae90e0daa96e03c7d6c0986ad6646d6f2b86e3dac75ee61791bd63",
    "checked_at": "2026-11-30T02:14:50.346Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "3a4c1abd83ae90e0daa96e03c7d6c0986ad6646d6f2b86e3dac75ee61791bd63",
    "checked_at": "2026-11-30T02:19:32.060Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "87f8115a03fbe925bfa9a4aee201202b05965da44f5e067a047a1af58a1029dc",
    "checked_at": "2026-11-29T16:26:58.794Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "87f8115a03fbe925bfa9a4aee201202b05965da44f5e067a047a1af58a1029dc",
    "checked_at": "2026-11-29T16:30:40.721Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "e8a2acc9da7d496e4dfcd7ae2455b5f67d04b8cd969ece9a56fc1f9618710aa4",
    "checked_at": "2026-11-29T16:34:34.861Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "e8a2acc9da7d496e4dfcd7ae2455b5f67d04b8cd969ece9a56fc1f9618710aa4",
    "checked_at": "2026-11-29T16:38:18.398Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "1beadb2ddf37ca65cdf1111b10554e3fa5e6c73861a2e4ec1d5f2b8d5f098412",
    "checked_at": "2026-11-29T16:16:48.869Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6b68536b794326180cb0ae25a78d4b6135b17575a4b1458534b42455dfcb6a90",
    "checked_at": "2026-11-29T16:21:49.297Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "10416c52997de2635d4c9d89a5a33e732f1e3bcdb3ddf3bc1a677aa0499fb742",
    "checked_at": "2026-11-30T01:51:19.398Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "10416c52997de2635d4c9d89a5a33e732f1e3bcdb3ddf3bc1a677aa0499fb742",
    "checked_at": "2026-11-30T01:55:34.568Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6184131ba25a25e1cb649641c460917c74fee620ed936401c5586c1b5b5d514e",
    "checked_at": "2026-11-29T16:38:20.793Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "6184131ba25a25e1cb649641c460917c74fee620ed936401c5586c1b5b5d514e",
    "checked_at": "2026-11-30T02:04:57.146Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "26abfb31b759bdf7439b09a3e6fc0f54f9fc0e0ac911c64e8c328f499cdb0aa3",
    "checked_at": "2026-11-30T02:09:28.293Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "26abfb31b759bdf7439b09a3e6fc0f54f9fc0e0ac911c64e8c328f499cdb0aa3",
    "checked_at": "2026-11-30T02:13:56.734Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "830dc18fb636838967273636b38061a5bf4de64c359e61edefc87b1d2b69b333",
    "checked_at": "2026-11-29T16:17:07.323Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "830dc18fb636838967273636b38061a5bf4de64c359e61edefc87b1d2b69b333",
    "checked_at": "2026-11-29T16:22:18.635Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8c4c239e17c49f274b3e8424b5136783a42ac750243a5f64efec3d74fcd97b91",
    "checked_at": "2026-11-29T16:27:58.791Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8c4c239e17c49f274b3e8424b5136783a42ac750243a5f64efec3d74fcd97b91",
    "checked_at": "2026-11-29T16:33:22.363Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f8605fdd2fe54fdc992a522d329045f56e962e460fd321c3d8d3fc93228e7ec9",
    "checked_at": "2026-11-30T02:18:31.346Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "f8605fdd2fe54fdc992a522d329045f56e962e460fd321c3d8d3fc93228e7ec9",
    "checked_at": "2026-11-30T02:30:19.741Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8b26a82f0ed63b635da3c63a03b5099e93b70088b8b436d98864b1efe6c20c33",
    "checked_at": "2026-11-30T02:24:18.976Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "8b26a82f0ed63b635da3c63a03b5099e93b70088b8b436d98864b1efe6c20c33",
    "checked_at": "2026-11-30T02:34:47.242Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "99f106ea53a0607219e41966246f75a60bd8804e80d947efc0c2e6ee54d13c79",
    "checked_at": "2026-11-30T02:45:58.084Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "99f106ea53a0607219e41966246f75a60bd8804e80d947efc0c2e6ee54d13c79",
    "checked_at": "2026-11-30T03:06:51.686Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "63dce0994f7b6ff57e807521dc6099e7297e7eee631bfad16e92949497e9c7c6",
    "checked_at": "2026-11-29T16:38:16.381Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "63dce0994f7b6ff57e807521dc6099e7297e7eee631bfad16e92949497e9c7c6",
    "checked_at": "2026-11-30T01:56:50.444Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c5e3aedd4c3da4b525847ae107170831abef2c210c2ae38849936fa4ea50ffad",
    "checked_at": "2026-11-30T02:27:03.292Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "c5e3aedd4c3da4b525847ae107170831abef2c210c2ae38849936fa4ea50ffad",
    "checked_at": "2026-11-30T02:17:31.719Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "46362f302e8a1acdac4e6615821d1b74467b6d99e694a3672df6c3472ec0f8e3",
    "checked_at": "2026-11-30T02:23:42.038Z",
    "clients": [
      "typescript"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  },
  {
    "fingerprint": "46362f302e8a1acdac4e6615821d1b74467b6d99e694a3672df6c3472ec0f8e3",
    "checked_at": "2026-11-30T02:31:26.524Z",
    "clients": [
      "python"
    ],
    "scenarios": [
      "control-plane-process-offline",
      "sandbox-local-model-and-exa",
      "output-schema-object-answer-string",
      "initialization-and-execution-identity",
      "idempotent-submission",
      "event-cursor-replay",
      "repeatable-result",
      "task-boundary-pause-and-wake",
      "file-and-conversation-retained",
      "cleanup-confirmed"
    ],
    "reference": "testing/evidence/2026-11-29-expanded-autonomous-matrix.md"
  }
];
export function evidenceFor(fingerprint:string){
 const observations=executionEvidence.filter(row=>row.fingerprint===fingerprint);
 return {status:observations.length?'observed' as const:'unverified' as const,evidence:observations.map(row=>row.reference),observations};
}
