/* Fills the company details on the privacy and terms pages from config.js (Netlify variables). */
(function () {
  var c = self.FBC_CFG || {};
  var fill = { company: c.company, cnpj: c.cnpj, contact: c.contact, dpo: c.dpo || c.company, dpoEmail: c.dpoEmail || c.contact, city: c.city };
  document.querySelectorAll('[data-cfg]').forEach(function (el) {
    var v = fill[el.getAttribute('data-cfg')];
    if (v) { el.textContent = v; el.classList.remove('miss'); }
    if (v && el.tagName === 'A' && /@/.test(v)) el.href = 'mailto:' + v;
  });
  var w = document.getElementById('cfgw');
  if (w) w.hidden = !!(c.company && c.contact);
})();
