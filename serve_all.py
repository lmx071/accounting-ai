<<<<<<< HEAD
"""把「网页」和「接口」挂在同一个端口上，方便用一条隧道发给别人。

用法（在仓库根目录）：

    .venv\\Scripts\\python.exe -m uvicorn serve_all:app --host 127.0.0.1 --port 8090

然后浏览器打开 http://localhost:8090 就能同时用到前端页面和 /parse/text 等接口
（同源，不会再有跨域 / IP 写死的问题）。main.py 本身不需要改动。
"""

from pathlib import Path

from fastapi.staticfiles import StaticFiles

from main import app

FRONTEND_DIR = Path(__file__).resolve().with_name("frontend")


# 注意：必须在 import main 之后再 mount，否则会盖住 /parse/text 等接口
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")

