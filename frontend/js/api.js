/* 后端接口封装：全部网络请求都从这里走。
   适配的是小组后端（FastAPI）真实的接口形状：
     POST /parse/text?text=…         → {success:true, data:{records:[…]}}
     POST /record/commit  (JSON 平铺) → {success:true, data:{id,amount,category,…}}
     GET  /query?question=…           → {success:true, answer:"…"}
   统一处理：超时、HTTP 错误码、后端 {detail:"…"} 文案。 */

const API = (() => {
  const base = (window.LEDGER_API || '').replace(/\/+$/, '');
  const TIMEOUT = 20000;   // 后端要调大模型，给足 20 秒

  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }

  async function request(path, { method = 'GET', body } = {}) {
    const url = base + path;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);

    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        throw new ApiError(`请求超时（${TIMEOUT / 1000}s），后端没响应`, 0);
      }
      throw new ApiError(`连不上后端 ${base}，确认服务已启动、地址和端口正确`, 0);
    }
    clearTimeout(timer);

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      if (!res.ok) throw new ApiError(`后端返回 ${res.status}，且响应不是 JSON`, res.status);
    }

    if (!res.ok) {
      // FastAPI 把错误放在 detail 里；可能是字符串，也可能是数组（校验错误）
      let detail = data && (data.detail || data.message || data.error);
      if (Array.isArray(detail)) detail = detail.map((d) => d.msg || JSON.stringify(d)).join('；');
      throw new ApiError(detail ? String(detail) : `后端返回 ${res.status}`, res.status);
    }
    return data;
  }

  return {
    base,
    ApiError,
    /** 预解析一句话（不入库）：text 走 query 参数，和 main.py 的 parse_text(text: str) 对齐 */
    parseText: (text) => request('/parse/text?text=' + encodeURIComponent(text), { method: 'POST' }),
    /** 确认入库：单条，字段平铺在 JSON body 里 */
    commit: (record) => request('/record/commit', { method: 'POST', body: record }),
    /** 自然语言查账：question 走 query 参数 */
    query: (question) => request('/query?question=' + encodeURIComponent(question)),
    /** 设置预算 */
    setBudget: (budget) => request('/budget/set', { method: 'POST', body: budget }),
    /** 获取指定月份的预算报告 */
    getBudgetReport: (month) => request('/budget/report?month=' + encodeURIComponent(month)),
    /** 健康检查 */
    health: () => request('/health'),
  };
})();
