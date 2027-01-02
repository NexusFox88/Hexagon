# Exercise the SDK in an existing host

These are opt-in integration checks. They use upstream code with local data. No project has to take a dependency to run them. Use disposable clones at the commits below. Run Python with assertions enabled and use a private scratch directory for host logs. Keep credentials out of the test environment.

Install the wheel from sdk-v0.6.0 in the test environments. The Node test uses the unscoped GitHub release tarball in a scratch project alongside pg 8.23.1 and @langchain/core 1.5.7. Copy the scripts there. The package on npm uses the name @hexagon_ai/sdk instead. Set TESTS to the absolute path to this folder. Set EX to a checkout of [the fixture helpers](https://github.com/NexusFox88/hexagon-recovery-examples/tree/1081ec596a657e9098e2ea269f84af926fd0f07a).

| Test | Host and setup | What should happen |
| --- | --- | --- |
| devpilot.py | [DevPilot](https://github.com/itsmeavanish/Neo--DevPilot-Agent/tree/34c8ce672734c2388b789c3890e2063e249bcdda) installed in its own venv | The real file tool reads a private temporary order. The second reader sees the result after its cursor without seeing the file contents. |
| twring.py | [Twring](https://github.com/saasagelabs/twring/tree/a039f0314f698f75c3587a5fadc3bf85f507af0e), langgraph 1.3.6, langchain-core 1.9.8, aiohttp | The train query works with the callback attached and removed. |
| spiral.py | [Spiral](https://github.com/masoudghanbarii/spiral/tree/a1f63c5eb2c4558c7e9c33b6894083a6cdeb93cf), Rust runner and local Git | Reopen in the middle of a passing and a failing task. Import the same final spans twice. |
| moved.py | [agent-cost-checks](https://github.com/szymonsheng2045/agent-cost-checks/tree/425d59c16a1425622d8097f994c7aed22baa503d) and OpenSSL | A missing export path stays on hold until a matching consumer receipt arrives over loopback TLS. |
| payment.py | agno 3.3.7, openai 3.16.2, httpx | A dropped HTTP reply and an injected model failure cause the framework to call the payment tool twice. The guarded path records one payment. |
| postgres.sh | Local PostgreSQL binaries, psycopg 3 with pool, Node dependencies above | A disposable database tests competing claims, replays Python's receipt in Node and invokes a LangChain tool. |
| measure.py | opentelemetry-sdk | Measure the observer with a no-op sink and import a span twice. |

~~~sh
python "$TESTS/devpilot.py"
PYTHONPATH="$TWRING/examples/langgraph-agent" python "$TESTS/twring.py"
PYTHONPATH="$CHECKS:$CHECKS/tests" python "$TESTS/moved.py"
PYTHONPATH="$EX/recovery050" python "$TESTS/payment.py"
python "$TESTS/measure.py"
bash postgres.sh
~~~

For Spiral, add the fixture binary to the disposable checkout. Four additional configuration fields in this revision take their defaults.

~~~sh
cd "$SPIRAL/rust"
mkdir -p crates/spiral-exec/examples
sed '/let config = RunnerConfig {/a\
        paused_models: Default::default(), instructions: Default::default(), relay: Default::default(), min_cli_versions: Default::default(),
' "$EX/spiral/run_bridge.rs" > crates/spiral-exec/examples/run_bridge.rs
cargo build --locked -p spiral-exec --example run_bridge
PYTHONPATH="$EX/spiral" python "$TESTS/spiral.py" "$PWD/target/debug/examples/run_bridge"
~~~

The release gate separately runs [Agent Recovery Bench](https://github.com/ankitgoelcmu/agent-recovery-bench/tree/91ea449e9465872464ca64ef28d31a490c171142) against the installed clients. Run bash tooling/verify-release-consumer.sh registries from the product repository after publication. It creates an isolated cluster and uses disposable refund records.
