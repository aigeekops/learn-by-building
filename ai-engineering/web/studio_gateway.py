"""Serve the workbench and proxy its explicit Chat Completions requests on localhost."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/"practicum"))
from studio_model import MAX_REQUEST, ModelError, native_call, native_config


def gateway(config, port):
    authority = f"127.0.0.1:{port}"

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def end_headers(self):
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Content-Security-Policy","frame-ancestors 'none'")
            super().end_headers()

        def allowed_host(self):
            return self.headers.get("Host") == authority

        def send_head(self):
            if not self.allowed_host():
                self.send_error(403)
                return None
            path = unquote(urlsplit(self.path).path)
            if any(part.startswith(".") for part in path.split("/")) or not Path(self.translate_path(path)).resolve().is_relative_to(ROOT):
                self.send_error(404)
                return None
            return super().send_head()

        def list_directory(self, path):
            self.send_error(404)
            return None

        def send_json(self, status, result):
            raw = json.dumps(result,ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type","application/json; charset=utf-8")
            self.send_header("Content-Length",str(len(raw)))
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            try:
                self.wfile.write(raw)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_POST(self):
            if (not self.allowed_host() or self.headers.get("Origin") != "http://"+authority
                    or self.path != "/__ai_lab/infer" or self.headers.get_content_type() != "application/json"):
                self.send_json(403,{"error":"model_gateway_origin"})
                return
            try:
                length = int(self.headers.get("Content-Length","0"))
                if not 0 < length <= MAX_REQUEST + 2500:
                    raise ModelError("model_input_limit")
                data = json.loads(self.rfile.read(length))
                if not isinstance(data,dict):
                    raise ModelError("model_bad_request")
                if not config:
                    raise ModelError("model_unconfigured")
                task = data.get("task")
                if task != "probe" and data.get("binding") != config["binding"]:
                    raise ModelError("model_changed")
                reply = native_call(config,task,data.get("input"))
                if task == "probe":
                    reply.update(binding=config["binding"],label=config["model"])
                self.send_json(200,reply)
            except ModelError as error:
                self.send_json(503,{"error":error.code})
            except (ValueError,UnicodeError):
                self.send_json(400,{"error":"model_bad_request"})

    return partial(Handler,directory=str(ROOT))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=8183)
    options = parser.parse_args()
    config = native_config()
    with ThreadingHTTPServer(("127.0.0.1",options.port),gateway(config,options.port)) as server:
        print(f"http://127.0.0.1:{options.port}/#/studio",flush=True)
        server.serve_forever()


if __name__=="__main__":
    main()
