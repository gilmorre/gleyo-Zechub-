import logging

class NoLock:
    def acquire(self, *args, **kwargs): return True
    def release(self): pass
    def __enter__(self): return self
    def __exit__(self, *args): return False

logging.Handler.createLock = lambda self: setattr(self, "lock", NoLock())
if logging.lastResort:
    logging.lastResort.lock = NoLock()