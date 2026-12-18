/* Estado do protótipo: localStorage com reserva em memória (alguns navegadores bloqueiam o localStorage em file://).
   Se gravar falhar no meio do uso, passa a usar só a memória e avisa (E0-R1-CHK-01).
   Outras abas do mesmo navegador são avisadas pelo evento "storage". Simula o carrinho anônimo (onda 2, Δ12). */
window.PG = window.PG || {};
(function () {
  'use strict';
  var PREFIXO = 'pg-prototipo:';
  var memoria = {}, ouvintes = [];
  var persistente = (function () {
    try { var k = PREFIXO + '__teste'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; }
    catch (e) { return false; }
  })();

  function avisar(chave, valor, deOutraAba) {
    ouvintes.slice().forEach(function (f) { try { f(chave, valor, !!deOutraAba); } catch (e) { /* ouvinte com erro não derruba o estado */ } });
  }
  function cairParaMemoria() {
    if (!persistente) return;
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PREFIXO) === 0) memoria[k.slice(PREFIXO.length)] = localStorage.getItem(k); }); } catch (e) { /* sem acesso */ }
    persistente = false;
    PG.Estado.persistente = false;
    avisar('__armazenamento', 'memoria');
  }

  function ler(chave, padrao) {
    var bruto;
    try { bruto = persistente ? localStorage.getItem(PREFIXO + chave) : memoria[chave]; } catch (e) { cairParaMemoria(); bruto = memoria[chave]; }
    if (bruto == null) return padrao;
    try { return JSON.parse(bruto); } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    var bruto = JSON.stringify(valor);
    if (persistente) {
      try { localStorage.setItem(PREFIXO + chave, bruto); }
      catch (e) { cairParaMemoria(); memoria[chave] = bruto; }
    } else memoria[chave] = bruto;
    avisar(chave, valor);
  }
  function apagar(chave) {
    if (persistente) { try { localStorage.removeItem(PREFIXO + chave); } catch (e) { cairParaMemoria(); } }
    delete memoria[chave];
    avisar(chave, undefined);
  }

  window.addEventListener('storage', function (ev) {
    if (!ev.key || ev.key.indexOf(PREFIXO) !== 0) return;
    var v = null; try { v = ev.newValue == null ? undefined : JSON.parse(ev.newValue); } catch (e) { /* ignora */ }
    avisar(ev.key.slice(PREFIXO.length), v, true);
  });

  PG.Estado = {
    persistente: persistente,
    ler: ler, gravar: gravar, apagar: apagar,
    aoMudar: function (f) { ouvintes.push(f); return function () { var i = ouvintes.indexOf(f); if (i >= 0) ouvintes.splice(i, 1); }; },
    novoId: function (prefixo) { return (prefixo || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); },
    limparTudo: function () {
      if (persistente) { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PREFIXO) === 0) localStorage.removeItem(k); }); } catch (e) { /* ignora */ } }
      memoria = {};
    }
  };
})();
