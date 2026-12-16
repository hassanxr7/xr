// Libdex admin — sidebar, rank picker, staff autofill, invoice lines, confirmations.
(function () {
  var side = document.getElementById('side'), tog = document.querySelector('.side-toggle');
  if (side && tog) tog.addEventListener('click', function () { side.classList.toggle('open'); });

  // Rank picker: select a rank, or "Other" to type one.
  function bindPos(root) {
    root.querySelectorAll('select[data-pos-for]').forEach(function (sel) {
      var input = sel.parentNode.querySelector('.pos-input');
      sel.addEventListener('change', function () {
        if (sel.value === '__other') { input.classList.add('show'); input.value = ''; input.focus(); }
        else { input.classList.remove('show'); input.value = sel.value; }
      });
    });
  }
  bindPos(document);
  function setPos(name, value) {
    var input = document.querySelector('input.pos-input[name="' + name + '"]');
    if (!input) return;
    var sel = input.parentNode.querySelector('select');
    input.value = value || '';
    var found = false;
    for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === value) { sel.selectedIndex = i; found = true; }
    if (!found && value) { sel.value = '__other'; input.classList.add('show'); }
    if (!value) { sel.value = ''; input.classList.remove('show'); }
  }

  // Staff picker fills name / title / position / department.
  document.querySelectorAll('select[data-staff-fill]').forEach(function (sel) {
    sel.addEventListener('change', function () {
      var o = sel.options[sel.selectedIndex];
      if (!o || !o.value) return;
      var f = sel.form;
      if (f.person_name) f.person_name.value = o.dataset.name || '';
      if (f.person_title) f.person_title.value = o.dataset.title || '';
      if (f.department) f.department.value = o.dataset.dept || '';
      if (f.id_number && o.dataset.idno) f.id_number.value = o.dataset.idno;
      if (f.start_date && o.dataset.start && !f.start_date.value && f.dataset.type !== 'leave_approval' && f.dataset.type !== 'leave_notice') f.start_date.value = o.dataset.start;
      setPos('person_position', o.dataset.pos || '');
    });
  });

  // Signer: choosing a leader fills the matching title.
  document.querySelectorAll('input[data-signer]').forEach(function (inp) {
    inp.addEventListener('change', function () {
      var map = JSON.parse(inp.dataset.signer || '{}');
      if (map[inp.value]) setPos(inp.dataset.titleField || 'signer_title', map[inp.value]);
    });
  });

  // Confirm dangerous buttons.
  document.querySelectorAll('[data-confirm]').forEach(function (b) {
    b.addEventListener('click', function (e) { if (!confirm(b.dataset.confirm)) e.preventDefault(); });
  });

  // Invoice line items.
  var lines = document.getElementById('lines');
  if (lines) {
    var tpl = document.getElementById('line-tpl');
    function recalc() {
      var sub = 0;
      lines.querySelectorAll('tr').forEach(function (tr) {
        var q = parseFloat(tr.querySelector('[name="qty[]"]').value) || 0;
        var p = parseFloat(tr.querySelector('[name="price[]"]').value) || 0;
        tr.querySelector('.amt').textContent = (q * p).toFixed(2);
        sub += q * p;
      });
      var rate = parseFloat(document.querySelector('[name="tax_rate"]').value) || 0;
      var tax = sub * rate / 100;
      document.getElementById('sub').textContent = sub.toFixed(2);
      document.getElementById('tax').textContent = tax.toFixed(2);
      document.getElementById('tot').textContent = (sub + tax).toFixed(2);
    }
    document.getElementById('add-line').addEventListener('click', function () {
      lines.appendChild(tpl.content.cloneNode(true)); recalc();
    });
    lines.addEventListener('input', recalc);
    lines.addEventListener('click', function (e) {
      if (e.target.closest('.del-line')) { e.target.closest('tr').remove(); recalc(); }
    });
    document.querySelector('[name="tax_rate"]').addEventListener('input', recalc);
    recalc();
  }
})();
