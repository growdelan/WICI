'use strict';
// A page export uses the same rows as the visible catalogue or graph, including
// the status at the time cursor. Never fetch extra records, notes or credentials.
(function(root) {
  const columns = ['Nazwa','Typ','Identyfikator','Źródło','Odczyt','Strefa','Stan','Wartość','Szczegóły',
    'Tryb','Od','Do','Kursor','Stan zestawu','Zakres','Środowisko'];
  function cell(value) {
    const text = String(value ?? '').replaceAll('"','""');
    // Spreadsheet readers can evaluate formulas even when CSV values are quoted.
    const unsafe = /^[\s\u0000-\u001f]*[=+@-]/.test(text);
    return '"' + (unsafe ? "'" : '') + text + '"';
  }
  function csv(rows) {
    return '\ufeff' + [columns,...rows].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
  }
  function download(rows) {
    const file = new Blob([csv(rows)],{type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.download = 'WICI-'+new Date().toISOString().slice(0,10)+'.csv';
    a.href = url; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const api = {csv,download};
  if (typeof module !== 'undefined') module.exports = api;
  root.WiciExport = api;
})(typeof window !== 'undefined'?window:globalThis);
