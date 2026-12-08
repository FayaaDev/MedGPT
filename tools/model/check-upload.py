import asyncio
import io
import json
from pathlib import Path
from tempfile import SpooledTemporaryFile
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.testclient import TestClient
from open_webui.config import UPLOAD_DIR
from open_webui.models.files import FileModelResponse
from open_webui.routers.files import FileUploadRoute, get_verified_user, router, upload_file, upload_file_handler

app = FastAPI()
app.include_router(router, prefix='/api/v1/files')
# The same endpoint with FastAPI's default form parsing for error parity checks.
app.add_api_route('/baseline', upload_file, methods=['POST'], response_model=FileModelResponse)
user = SimpleNamespace(id='test', email='test@example.invalid', name='Tester', role='admin')
app.dependency_overrides[get_verified_user] = lambda: user
url = '/api/v1/files/'
cap = 1024 * 1024  # Run with RAG_FILE_MAX_SIZE=1.
assert [route.name for route in router.routes if isinstance(route, FileUploadRoute)] == ['upload_file']

with TestClient(app) as client:
    boundary = 'test-boundary'
    head = (
        f'--{boundary}\r\n'
        'Content-Disposition: form-data; name="file"; filename="test.txt"\r\n'
        'Content-Type: text/plain\r\n\r\n'
    ).encode()
    for content_type, data in (
        ('multipart/form-data', b''),
        (f'multipart/form-data; boundary={boundary}', b'--wrong-boundary\r\n'),
        (f'multipart/form-data; boundary={boundary}', head + b'incomplete file'),
    ):
        headers = {'Content-Type': content_type}
        baseline = client.post('/baseline', headers=headers, content=data)
        limited = client.post(url, headers=headers, content=data)
        assert limited.status_code == baseline.status_code and limited.json() == baseline.json(), limited.text

    accepted = client.post(url + '?process=false', files={'file': ('limit.txt', b'a' * cap, 'text/plain')})
    assert accepted.status_code == 200, accepted.text
    before = set(Path(UPLOAD_DIR).iterdir())
    oversized = client.post(url + '?process=false', files={'file': ('over.txt', b'a' * (cap + 1), 'text/plain')})
    assert oversized.status_code == 413, oversized.text

    file = UploadFile(io.BytesIO(b'a' * (cap + 1)), filename='over.txt')
    try:
        client.portal.call(upload_file_handler, None, file, None, False, False, user)
    except HTTPException as error:
        assert error.status_code == 413, error
    else:
        raise AssertionError('Accepted oversized internal upload without size metadata')
    assert file.file.tell() == 0 and set(Path(UPLOAD_DIR).iterdir()) == before


async def disconnect_during_upload(path):
    files = []
    sent = []

    def spool(*args, **kwargs):
        file = SpooledTemporaryFile(*args, **kwargs)
        files.append(file)
        return file

    incoming = iter(
        [
            {'type': 'http.request', 'body': head + b'partial text', 'more_body': True},
            {'type': 'http.disconnect'},
        ]
    )

    async def receive():
        return next(incoming)

    async def send(message):
        sent.append(message)

    scope = {
        'type': 'http',
        'http_version': '1.1',
        'method': 'POST',
        'scheme': 'http',
        'path': path,
        'query_string': b'',
        'headers': [(b'content-type', f'multipart/form-data; boundary={boundary}'.encode())],
    }
    with patch('starlette.formparsers.SpooledTemporaryFile', spool):
        await app(scope, receive, send)
    assert len(files) == 1 and files[0].closed, files
    return sent[0]['status'], json.loads(sent[1]['body'])


assert asyncio.run(disconnect_during_upload(url)) == asyncio.run(disconnect_during_upload('/baseline'))
print('Verified size boundary, size-less fallback, malformed form parity, and disconnect spool cleanup.')
