'use strict';
window.WiciLayers = (() => {
  const panel = document.getElementById('layer-panel');
  const selector = 'input[type="checkbox"][data-wici-layer][id]:not([data-layer-base])';
  function update() {
    const active = [...panel.querySelectorAll(selector)].filter(control => control.checked && !control.disabled);
    const count = active.length;
    const suffix = count === 1 ? 'aktywna' : count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14) ? 'aktywne' : 'aktywnych';
    document.getElementById('layer-selection').textContent = `· ${count} ${suffix}`;
  }
  function register() {
    const names = Object.fromEntries([...panel.querySelectorAll(selector)].map(control => [control.id, control.dataset.wiciLayer]));
    window.WiciRegion?.initProgress(names);
    update();
  }
  panel.addEventListener('change', update);
  const hasLayer = node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector));
  const observer = new MutationObserver(records => {
    if (records.some(row => row.type === 'childList' &&
      ([...row.addedNodes].some(hasLayer) || [...row.removedNodes].some(hasLayer)))) register();
    else if (records.some(row => row.type === 'attributes' && row.target.matches(selector))) update();
  });
  observer.observe(panel, {subtree:true, childList:true, attributes:true, attributeFilter:['checked', 'disabled']});
  register();
  return {update};
})();
