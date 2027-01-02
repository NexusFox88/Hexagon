"""Use only with the disposable cluster created by postgres.sh."""

from concurrent.futures import ThreadPoolExecutor
from psycopg_pool import ConnectionPool
from hexagon import EffectStore

with ConnectionPool(min_size=2, max_size=8) as pool:
    store = EffectStore.from_postgres(pool, scope="store")
    sends = []

    def run(i):
        return store.execute(
            "invoice",
            intent="v1",
            execute=sends.append,
            lookup=lambda g: (
                dict(sends[0], receipt_id="r", reply="paid") if sends else None
            ),
        )

    with ThreadPoolExecutor(max_workers=12) as threads:
        results = list(threads.map(run, range(25)))
    assert len(sends) == 1 and any(r.get("reply") == "paid" for r in results)
    store.close()
    with pool.connection() as db:
        assert db.execute("select count(*) from hx_effects_v1").fetchone()[0] == 1
    print("PostgreSQL 25 Python calls, one send")
