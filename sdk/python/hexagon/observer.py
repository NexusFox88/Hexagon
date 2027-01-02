"""Best-effort structural events. Observation never grants execution rights."""

import inspect
from collections import deque
from functools import wraps
from threading import Condition, Thread
from time import monotonic

from .agent import project


class Observer:
    """One bounded FIFO, including the in-flight event. Drop new items on overflow."""

    def __init__(self, sink, *, capacity=256, _cleanup=None):
        if not callable(sink) or type(capacity) is not int or capacity <= 0:
            raise ValueError("invalid_observer")
        self._condition = Condition()
        self._closed = False
        self._queue = deque()
        self._capacity = capacity
        self._counts = dict(delivered=0, dropped=0, failed=0)
        self._sink = sink
        self._cleanup = _cleanup
        self._thread = Thread(target=self._drain, daemon=True, name="hexagon-observer")
        self._thread.start()

    @classmethod
    def sqlite(cls, path, executor, job_id, *, scope="default", capacity=256):
        """Open a dedicated connection on the writer thread."""
        from .embedded import Embedded

        if str(path) == ":memory:":
            raise ValueError("observer_requires_file")
        store = job = None

        def save(event):
            nonlocal store, job
            if job is None:
                store = Embedded(path, scope=scope)
                job = store.track(executor, job_id)
            job.record(event)

        def cleanup():
            if store:
                store.close()

        return cls(save, capacity=capacity, _cleanup=cleanup)

    @property
    def stats(self):
        with self._condition:
            return dict(self._counts, pending=len(self._queue))

    def __call__(self, event):
        try:
            mapped = project(event)
        except Exception:
            mapped = None
        with self._condition:
            if not mapped or self._closed or len(self._queue) >= self._capacity:
                self._counts["dropped"] += 1
                return False
            self._queue.append({"type": mapped["type"][6:]})
            self._condition.notify_all()
            return True

    def _drain(self):
        try:
            while True:
                with self._condition:
                    self._condition.wait_for(lambda: self._queue or self._closed)
                    if not self._queue:
                        return
                    event = self._queue[0]
                try:
                    value = self._sink(event)
                    if inspect.isawaitable(value):
                        if inspect.iscoroutine(value):
                            value.close()
                        raise TypeError("synchronous_sink_required")
                    key = "delivered"
                except Exception:
                    key = "failed"
                with self._condition:
                    self._queue.popleft()
                    self._counts[key] += 1
                    self._condition.notify_all()
        finally:
            if self._cleanup:
                self._cleanup()

    def flush(self, timeout=1.0):
        with self._condition:
            return self._condition.wait_for(lambda: not self._queue, timeout)

    def close(self, timeout=1.0):
        end = monotonic() + timeout
        with self._condition:
            self._closed = True
            self._condition.notify_all()
        self._thread.join(max(0, end - monotonic()))
        return not self._thread.is_alive()

    def tap(self, events):
        for event in events:
            self(event)
            yield event

    def observe(self, fn):
        if inspect.isgeneratorfunction(fn) or inspect.isasyncgenfunction(fn):
            raise TypeError("use_tap_for_streams")

        @wraps(fn)
        def wrapper(*args, **kwargs):
            self({"type": "started"})
            try:
                result = fn(*args, **kwargs)
            except BaseException:
                self({"type": "error"})
                raise
            self({"type": "done"})
            return result

        @wraps(fn)
        async def async_wrapper(*args, **kwargs):
            self({"type": "started"})
            try:
                result = await fn(*args, **kwargs)
            except BaseException:
                self({"type": "error"})
                raise
            self({"type": "done"})
            return result

        return async_wrapper if inspect.iscoroutinefunction(fn) else wrapper

    def langchain(self):
        """Import LangChain only when the host opts in."""
        from langchain_core.callbacks import BaseCallbackHandler

        observer = self

        class Listener(BaseCallbackHandler):
            def on_tool_start(self, *args, **kwargs):
                observer({"type": "tool_call"})

            def on_tool_end(self, *args, **kwargs):
                observer({"type": "tool_result"})

            def on_tool_error(self, *args, **kwargs):
                observer({"type": "error"})

        return Listener()

    def agno(self, events):
        """Pass through Agno's streaming events without retaining their content."""
        labels = {
            "ToolCallStarted": "tool_call",
            "ToolCallCompleted": "tool_result",
            "RunStarted": "started",
            "RunCompleted": "done",
            "RunError": "error",
        }
        for event in events:
            name = getattr(event, "event", None)
            if isinstance(name, str) and name in labels:
                self({"type": labels[name]})
            yield event
