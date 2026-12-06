
# Accounting AI (纸间账本) - 个人记账与消费分析 AI 助手

> **在线体验地址 (Demo)**：[点击此处访问公网部署版本] http://81.71.2.146:8000

## 1. 项目介绍
本项目是一款基于大语言模型（LLM）与多模态技术的智能记账 Web 应用。面向个人日常消费场景，系统采用原生 WebGL 提供沉浸式交互体验；后端基于 FastAPI 构建，并创新性地引入了**阿里云千问与本地 Ollama 双模型容灾架构**。用户可以通过自然语言或上传消费截图生成记账草稿，系统自动提取金额、分类等信息，经用户核对确认后保存到账本，降低手动记账的操作成本。

### 项目展示

项目答辩 PPT：

- [下载项目答辩 PPT（PPTX）](<第3组智能体记账答辩PPT.pptx>)
- 
- [下载项目答辩 PDF](<第3组智能体记账答辩PPT.pdf>)
## 2. 项目技术栈与架构简述

**核心技术栈：**
- **前端**：HTML5, CSS3, Vanilla JS, WebGL 
- **后端**：Python, FastAPI
- **大模型**：
  - 云端主力：阿里云千问 `qwen-plus` (文本), `qwen3-vl-plus` (视觉)
  - 本地备用：`qwen2.5:7b` (文本), `qwen2.5vl:7b` (视觉) via Ollama
- **数据库**：SQLite
- **部署**：Docker / Docker Compose

**系统架构简述（四层架构设计）：**

本项目采用前后端职责分离、同源部署的架构。前端负责页面展示和用户交互，后端基于 FastAPI 提供业务 API，并通过serve_all.py导入后端 main.py 文件中的 FastAPI 应用，将 frontend/ 挂载到网站根路径，这样就能让FastAPI同时提供网页和后端API，整体分为四个核心层级：

1. **表现层（前端交互）**：采用原生 HTML/JS 与 WebGL 技术，为用户提供高沉浸感、极简的视觉与操作体验。
2. **服务层（API 路由）**：基于 FastAPI 构建高性能后端服务，通过 `serve_all.py` 将前端静态资源与后端接口深度整合并挂载至同一根路径（**同源架构**），在当前同源部署方式下，前端访问后端 API 无需额外配置跨域资源共享（CORS）。
3. **智能引擎层（AI 解析与容灾）**：默认调用阿里云千问大模型；当云端模型调用异常时，在本地 Ollama 服务和对应模型已正常部署的前提下，尝试切换至本地模型，提高 AI 解析服务的连续性。同时通过代码层强清洗剔除 Markdown 标记，强制输出标准 JSON。
4. **数据持久层（存储）**：采用参数化 SQL 语句防范注入风险，将确认后的账单数据持久化存储至 SQLite 数据库。

## 3. 项目目录说明
- `frontend/`: 前端代码
  - `css/`：样式表文件
    -`styles.css`: 页面颜色、布局、字体、动画样式等
  - `js/`：核心交互脚本（含 `api.js` 接口请求与 `ocean-core.js` WebGL 动画）
    -`js/ocean-core.js`：海洋背景动画效果
    -`site.js`：页面滚动、记账演示、输入解析和交互
    -`config.js`：配置后端地址
    -`api.js`：	封装前后端通信
  - `index.html`：前端入口页面
- `backend/`：后端核心业务逻辑
  - `_init_.py`：backend包初始化文件，声明Python模块
  - `main.py`：FastAPI 接口主入口
  - `llm.py`：大模型调用、Prompt 约束、异常降级逻辑
  - `account_service.py`：两步确认与核心业务处理层
  - `db.py`：SQLite 数据库初始化与基础操作
  - `check_budget.py`：预算模块功能校验与超支提醒逻辑
- `data/`：SQLite 数据库存放目录（本地运行时自动生成 db 文件）
- `docs/`：项目设计文档和演示PPT
  -`docs`：项目设计文档
  -`Accounting-AI-Presentation.pptx`：演示PPT
- `第3组智能体记账答辩PPT.pptx`
- `第3组智能体记账答辩PPT.pdf`
- `serve_all.py`：前后端同源挂载启动脚本
- `Dockerfile`：制作 Docker 镜像
- `compose.yaml`：定义容器运行方式
- `.env.example`：环境变量配置模板
- `.gitignore`：控制哪些文件不上传 GitHub
- `requirements.txt`：记录 Python 项目依赖
- `.dockerignore`：排除不需要参与镜像构建的文件

## 4. 本地运行与 Docker 容器部署

**本地运行**

1.环境要求

- Python 3.12
- pip（Python 包管理工具）
- Git（用于获取项目代码）

2.获取项目代码
```bash
- git clone https://github.com/lmx071/accounting-ai.git
- cd accounting-ai
```
3.创建并激活 Python 虚拟环境

- Windows PowerShell：
```bash
python -m venv .venv
.venv\Scripts\Activate.ps1
```
- Linux / macOS：
```bash
python3 -m venv .venv
source .venv/bin/activate
```
4.安装项目依赖

激活虚拟环境后，执行：
```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```
安装完成后，可以执行以下命令检查依赖：
```bash
pip list
```
5.配置环境变量

复制 .env.example 文件并重命名为 .env，根据实际情况填写所需的模型配置和 API Key。
(其中，使用千问云端模型时需要配置有效的 DASHSCOPE_API_KEY；使用 Ollama 本地模型时，需要确保 Ollama 服务已启动，并正确配置模型服务地址及模型名称。)

说明：*本项目的 .gitignore 已做严格配置，忽略本地 .env 文件，避免敏感配置信息（如真实API Key）被意外提交至 GitHub。

6.**本地备用大模型配置 (Ollama)**：
   如果需要在断网环境下测试本地降级，请前往Ollama官网安装，并拉取所需模型：
   ```bash
   ollama pull qwen2.5:7b
   ollama pull qwen2.5vl:7b
   ```

7. **启动服务**
```bash
python serve_all.py
```
启动后访问：http://127.0.0.1:8000即可使用。

**Docker容器部署**

1.在项目根目录下执行：
```bash
docker compose up -d --build
```
2.查看容器运行状态：
```bash
docker compose ps
```
3.查看运行日志：
```bash
docker compose logs -f
```
4.停止服务：
```bash
docker compose down
```
## 5. MVP核心功能与技术保障
- **MVP核心功能**
- [x] **自然语言记账**
  - **功能说明**：支持一句话快捷记账，AI自动提取并入库。
  - **验证方式**：在前端输入“午餐花了25元”，页面应弹出待确认卡片；点击确认后，底层通过 `/parse/text` 解析后，由 `/record/commit` 写入数据库。
- [x] **小票 / 支付截图 OCR 录入**
  - **功能说明**：对接多模态大模型，自动识别金额与商户。
  - **验证方式**：前端上传图片，调用 `/parse/image` 接口，验证是否能成功解析出金额和分类，并允许用户二次修改。
- [x] **消费自动分类与统计**
  - **功能说明**：内置8大分类白名单，自动生成聚合统计。
  - **验证方式**：在输入框中输入无法识别的分类（如“买了个高达”），系统需通过白名单校验强制将其归入“其他”，否则报错拦截。
- [x] **自然语言查账**
  - **功能说明**：支持“我这个月餐饮花了多少”等复杂语义查询。
  - **验证方式**：在查账输入框输入上述问题，后端通过 `/query` 解析时间范围及分类，返回SQL聚合后的金额结果。
- [x] **预算设置与超支提醒**
  - **功能说明**：支持设定月度预算，实时计算超支比例并预警。
  - **验证方式**：设置本月餐饮预算为100元，再记一笔90元的餐饮消费；前端会读取 `/budget/report` 接口，返回 `warning` 状态并弹出提醒。
- **技术保障与防呆设计**
- [x] **两步确认机制**
  - **验证方式**：观察前端交互，输入文本后会生成“待确认”状态卡片，只有点击“确认入账”后，数据库的记录才会真正生成（也可通过Swagger的parse与commit接口分离测试）。
- [x] **云端+本地双模型容灾（核心验证点）**
  - **验证方式**：在 `.env` 中填入错误的 `DASHSCOPE_API_KEY` （模拟云端故障），或在断网环境下操作。前端依然能成功记账，说明系统已自动触发Failover降级，无缝切换至本地Ollama模型。

## 6. 团队分工
- **李铭轩（组长）**：负责整体架构统筹，编写`serve_all.py`实现前后端同端口（同源）运行；主导前后端全链路联调测试，完成Docker容器化打包及公网云服务器部署。
- **成伟林**：负责核心模块的大模型解析与自然语言查询逻辑；主导实现云端与本地Ollama的自动降级容灾策略；并为预算报表模块提供相应板块。
- **朱铭瑶**：负责预算报表模块的开发，实现消费数据统计、分类展示及预算监控的可视化呈现。
- **卢泽荣**：负责前端页面的整体开发，基于原生WebGL技术实现高沉浸感的视觉交互。
- **黄靖娴**：负责README及项目文档的撰写，制作答辩PPT并担任线下主讲人。
