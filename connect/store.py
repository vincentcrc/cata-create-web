"""Only error helpers. Cata Connect has no project database."""


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status
        self.message = message


def require(ok, message="请求无效", status=400):
    if not ok:
        raise Problem(message, status)
