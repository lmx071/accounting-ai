/* 后端接口封装：全部网络请求都从这里走。
   适配小组后端（FastAPI）的接口：
     POST /parse/text?text=…         → 文字记账预解析
     POST /parse/image               → 图片 OCR 预解析
     POST /record/commit              → 确认账单并写入数据库
     GET  /query?question=…           → 自然语言查账
     POST /budget/set                 → 设置预算
     GET  /budget/report?month=…      → 获取预算报告

   统一处理：请求超时、HTTP 错误码和后端错误信息。
*/

const API = (() => {
  const base = (window.LEDGER_API || '').replace(/\/+$/, '');
  const TIMEOUT = 20000;

  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }

  async function request(path, {
    method = 'GET',
    body,
    timeout = TIMEOUT
  } = {}) {
    const url = base + path;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    const isFormData = body instanceof FormData;

    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body && !isFormData
          ? { 'Content-Type': 'application/json' }
          : undefined,
        body: body
          ? (isFormData ? body : JSON.stringify(body))
          : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);

      if (err.name === 'AbortError') {
        throw new ApiError(
          `请求超时（${timeout / 1000}s），后端没响应`,
          0
        );
      }

      throw new ApiError(
        `连不上后端 ${base}，确认服务已启动、地址和端口正确`,
        0
      );
    }

    clearTimeout(timer);

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      if (!res.ok) {
        throw new ApiError(
          `后端返回 ${res.status}，且响应不是 JSON`,
          res.status
        );
      }
    }

    if (!res.ok) {
      let detail = data && (
        data.detail || data.message || data.error
      );

      if (Array.isArray(detail)) {
        detail = detail
          .map((d) => d.msg || JSON.stringify(d))
          .join('；');
      }

      throw new ApiError(
        detail ? String(detail) : `后端返回 ${res.status}`,
        res.status
      );
    }

    return data;
  }

  return {
    base,
    ApiError,

    // 文字记账预解析
    parseText: (text) =>
      request(
        '/parse/text?text=' + encodeURIComponent(text),
        { method: 'POST' }
      ),

    // 图片 OCR 预解析：只识别，不入库
    parseImage: (file) => {
      const formData = new FormData();
      formData.append('file', file);

      return request('/parse/image', {
        method: 'POST',
        body: formData,
        timeout: 90000
      });
    },

    // 确认入库
    commit: (record) =>
      request('/record/commit', {
        method: 'POST',
        body: record
      }),

    // 自然语言查账
    query: (question) =>
      request(
        '/query?question=' + encodeURIComponent(question)
      ),

    // 设置预算
    setBudget: (budget) =>
      request('/budget/set', {
        method: 'POST',
        body: budget
      }),

    // 获取预算报告
    getBudgetReport: (month) =>
      request(
        '/budget/report?month=' + encodeURIComponent(month)
      ),

    // 健康检查
    health: () => request('/health'),
  };
})();
