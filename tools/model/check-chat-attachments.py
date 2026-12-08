"""Run in the disposable MedGPT image with `docker compose config --format json` on stdin."""

import base64
import json
import os
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from queue import Queue
from tempfile import TemporaryDirectory
from threading import Event, Thread
from uuid import uuid4

import httpx
from cryptography.fernet import Fernet
from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from websockets.sync.client import connect


MODEL = 'MedGPT'
WEBUI_PORT = 8080
PDF_TEXT = 'Synthetic report marker AMBER 731'
UNREADABLE_PAGE = '[PDF page 2: no readable text extracted.]'
FAKE_REPLY = 'Synthetic provider reply'
FAKE_TITLE = 'Synthetic attachment chat'
CAPTURED = Queue()
REPLY_SENT = Event()


class FakeProvider(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/v1/models':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps({'object': 'list', 'data': [{'id': MODEL}]}).encode())

    def do_POST(self):
        if self.path != '/v1/chat/completions':
            self.send_error(404)
            return
        payload = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        CAPTURED.put(payload)
        self.send_response(200)
        if not payload.get('stream'):
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            content = json.dumps({'title': FAKE_TITLE if REPLY_SENT.is_set() else 'Title requested before reply'})
            self.wfile.write(json.dumps({'choices': [{'message': {'content': content}}]}).encode())
            return
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        for delta, finish in [({'role': 'assistant', 'content': FAKE_REPLY}, None), ({}, 'stop')]:
            chunk = {
                'id': 'chatcmpl-synthetic',
                'object': 'chat.completion.chunk',
                'model': MODEL,
                'choices': [{'index': 0, 'delta': delta, 'finish_reason': finish}],
            }
            self.wfile.write(f'data: {json.dumps(chunk)}\n\n'.encode())
        REPLY_SENT.set()
        self.wfile.write(b'data: [DONE]\n\n')


def partially_readable_pdf():
    def names(**entries):
        return DictionaryObject({NameObject(f'/{key}'): value for key, value in entries.items()})

    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = names(Type=NameObject('/Font'), Subtype=NameObject('/Type1'), BaseFont=NameObject('/Helvetica'))
    page[NameObject('/Resources')] = names(Font=names(F1=font))
    stream = DecodedStreamObject()
    stream.set_data(f'BT /F1 12 Tf 72 720 Td ({PDF_TEXT}) Tj ET'.encode())
    page.replace_contents(stream)
    writer.add_blank_page(width=612, height=792)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def check_chat(client):
    def request(method, path, **options):
        response = client.request(method, path, **options)
        assert response.is_success, f'{method} {path}: HTTP {response.status_code}: {response.text}'
        return response.json()

    def upload(name, mime, contents, process):
        uploaded = request(
            'POST',
            '/api/v1/files/',
            params={'process': str(process).lower()},
            files={'file': (name, contents, mime)},
        )
        assert not uploaded.get('error'), uploaded
        if process:
            response = client.get(f"/api/v1/files/{uploaded['id']}/process/status", params={'stream': 'true'})
            response.raise_for_status()
            statuses = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith('data: ')]
            assert statuses and statuses[-1] == {
                'status': 'completed',
                'warning': 'No readable text was extracted from these PDF pages: 2.',
            }, statuses
        return {'type': 'file', 'id': uploaded['id'], 'url': uploaded['id'], 'name': name, 'content_type': mime}

    credentials = {'email': 'smoke@example.test', 'password': 'Synthetic-check-123!'}
    request('POST', '/api/v1/auths/signup', json={**credentials, 'name': 'Synthetic Test'})
    auth = request('POST', '/api/v1/auths/signin', json=credentials)
    client.headers['Authorization'] = f"Bearer {auth['token']}"

    # Engine.IO open followed by the authenticated Socket.IO namespace connect.
    socket_url = f'ws://127.0.0.1:{WEBUI_PORT}/ws/socket.io/?EIO=4&transport=websocket'
    with connect(socket_url, proxy=None, close_timeout=1) as socket:
        opening = socket.recv(timeout=10)
        assert opening.startswith('0'), opening
        socket.send('40' + json.dumps({'token': auth['token']}))
        connected = socket.recv(timeout=10)
        assert connected.startswith('40'), connected
        session_id = json.loads(connected[2:])['sid']

        models = request('GET', '/api/models')['data']
        assert any(model['id'] == MODEL for model in models), models
        pdf = upload('synthetic-report.pdf', 'application/pdf', partially_readable_pdf(), process=True)
        buffer = BytesIO()
        Image.new('RGB', (16, 16), (24, 137, 196)).save(buffer, format='PNG')
        png = buffer.getvalue()
        image = upload('synthetic-image.png', 'image/png', png, process=False)
        expected_image_url = 'data:image/png;base64,' + base64.b64encode(png).decode()

        def turn(question, chat_id=None, parent_id=None, attachments=None, chat_files=None):
            assistant_id = str(uuid4())
            user_message = {
                'id': str(uuid4()), 'role': 'user', 'content': question, 'parentId': parent_id, 'models': [MODEL]
            }
            if attachments:
                user_message['files'] = attachments
            payload = {
                'model': MODEL,
                'stream': True,
                'session_id': session_id,
                'id': assistant_id,
                'parent_id': parent_id,
                'user_message': user_message,
                'files': chat_files,
            }
            if chat_id:
                payload['chat_id'] = chat_id
            else:
                payload['background_tasks'] = {'title_generation': True}
            result = request('POST', '/api/chat/completions', json=payload)
            assert result.get('task_ids'), f'Expected a browser chat task: {result}'
            assert not chat_id or result['chat_id'] == chat_id, result
            chat_id = result['chat_id']
            for _ in range(120):
                chat = request('GET', f'/api/v1/chats/{chat_id}')['chat']
                message = chat['history']['messages'][assistant_id]
                assert not message.get('error'), f'{question}: {message["error"]}'
                if message.get('done'):
                    break
                time.sleep(0.25)
            assert message.get('done') and message['content'] == FAKE_REPLY, f'{question}: {message}'
            assert not CAPTURED.empty(), f'{question}: no provider request arrived'
            payload = CAPTURED.get_nowait()
            assert payload['model'] == MODEL and payload['stream'], f'{question}: unexpected provider request'
            parts = [
                part
                for entry in payload['messages']
                for part in (entry['content'] if isinstance(entry['content'], list) else [{'text': entry['content']}])
            ]
            assert any(question in (part.get('text') or '') for part in parts), f'{question}: turn text missing'
            assert any(PDF_TEXT in (part.get('text') or '') for part in parts), f'{question}: PDF text missing'
            assert any(UNREADABLE_PAGE in (part.get('text') or '') for part in parts), f'{question}: PDF warning missing'
            assert any(
                entry['role'] == 'user'
                and isinstance(entry['content'], list)
                and [part['type'] for part in entry['content']] == ['image_url', 'text']
                and entry['content'][0]['image_url']['url'] == expected_image_url
                for entry in payload['messages']
            ), f'{question}: uploaded PNG bytes must precede the text in the user message'
            return chat_id, assistant_id, chat['files']

        chat_id, assistant_id, chat_files = turn(
            'Use both synthetic attachments.', attachments=[pdf, image], chat_files=[pdf]
        )
        assert [file['id'] for file in chat_files] == [pdf['id']], 'Chat did not retain the PDF reference'
        title_request = CAPTURED.get(timeout=10)
        assert not title_request.get('stream'), title_request
        for _ in range(40):
            title = request('GET', f'/api/v1/chats/{chat_id}')['title']
            if title != 'New Chat':
                break
            time.sleep(0.25)
        assert title == FAKE_TITLE, f'Expected automatic title after the reply: {title}'
        # The browser carries the saved chat-level PDF reference; the new message has no attachments.
        turn('Use the same attachments again.', chat_id, assistant_id, chat_files=chat_files)
        assert CAPTURED.empty(), 'Unexpected extra provider request'


def main():
    settings = json.load(sys.stdin)['services']['webui']['environment']
    with TemporaryDirectory() as data, ThreadingHTTPServer(('127.0.0.1', 0), FakeProvider) as provider:
        Thread(target=provider.serve_forever, daemon=True).start()
        env = {
            **os.environ, **settings,
            'DATA_DIR': data,
            'WEBUI_SECRET_KEY': Fernet.generate_key().decode(),
            'OPENAI_API_BASE_URLS': f'http://127.0.0.1:{provider.server_port}/v1',
            'ENABLE_TITLE_GENERATION': 'true',
            'HOST': '127.0.0.1',
            'PORT': str(WEBUI_PORT),
        }
        webui = subprocess.Popen(['bash', 'start.sh'], env=env)
        try:
            with httpx.Client(base_url=f'http://127.0.0.1:{WEBUI_PORT}', timeout=10, trust_env=False) as client:
                for _ in range(120):
                    assert webui.poll() is None, f'WebUI exited with status {webui.returncode}'
                    try:
                        if client.get('/ready').is_success:
                            break
                    except httpx.ConnectError:
                        pass
                    time.sleep(0.5)
                else:
                    raise AssertionError('WebUI did not become ready')
                check_chat(client)
        finally:
            webui.terminate()
            try:
                webui.wait(timeout=5)
            except subprocess.TimeoutExpired:
                webui.kill()
                webui.wait()
            provider.shutdown()
    print('Both chat turns sent the PDF text, page warning, and exact PNG bytes. Automatic titling followed the reply.')


if __name__ == '__main__':
    main()
