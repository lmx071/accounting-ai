
/**
 * 后端地址 —— 换环境时只改这一个文件。
 */
window.LEDGER_API = (function () {
  if (location.port === '8080') {
    return location.protocol + '//' + location.hostname + ':8000';
  }
  return '';
})();
