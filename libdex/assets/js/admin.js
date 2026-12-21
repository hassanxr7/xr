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
      // salary from the staff record (Payslips → staff pay), only into an empty field
      if (f.salary && o.dataset.salary && !f.salary.value.trim()) {
        if (f.currency && f.currency.tagName === 'SELECT') {
          f.salary.value = o.dataset.salary;
          if (o.dataset.cur && f.currency.querySelector('option[value="' + o.dataset.cur + '"]')) f.currency.value = o.dataset.cur;
        } else {
          f.salary.value = (o.dataset.cur || 'USD') + ' ' + Number(o.dataset.salary).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
        }
        f.salary.dispatchEvent(new Event('input', {bubbles: true}));
      }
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

  // Payslip lines: add/remove earnings and deductions, live totals and net pay.
  var sheet = document.getElementById('paysheet');
  if (sheet) {
    function sum(kind) {
      var t = 0;
      sheet.querySelectorAll('[name="' + kind + '_amount[]"]').forEach(function (i) { t += parseFloat(i.value) || 0; });
      return Math.round(t * 100) / 100;
    }
    function fmt(n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function payCalc() {
      var g = sum('earn'), d = sum('ded'), n = g - d;
      sheet.querySelector('[data-total="earn"]').textContent = fmt(g);
      sheet.querySelector('[data-total="ded"]').textContent = fmt(d);
      var net = sheet.querySelector('[data-total="net"]');
      net.textContent = fmt(n);
      net.parentNode.classList.toggle('neg', n < 0);
      var cur = sheet.querySelector('[name="currency"]');
      if (cur) sheet.querySelector('[data-cur]').textContent = cur.value;
    }
    sheet.addEventListener('click', function (e) {
      var add = e.target.closest('.add-pay');
      if (add) {
        var k = add.getAttribute('data-kind');
        sheet.querySelector('table.pay-lines[data-kind="' + k + '"] tbody').appendChild(document.getElementById(k + '-tpl').content.cloneNode(true));
        payCalc();
      }
      if (e.target.closest('.del-pay')) { e.target.closest('tr').remove(); payCalc(); }
    });
    sheet.addEventListener('input', payCalc);
    sheet.addEventListener('change', payCalc);
    payCalc();
  }

  // Enquiry reply: ready answers fill the message box.
  var tp = document.getElementById('tpl-pick');
  if (tp) tp.addEventListener('change', function () {
    var o = tp.options[tp.selectedIndex], box = document.querySelector('textarea[name="body"]');
    if (!o || !o.value || !box) return;
    if (box.value.replace(/\s+/g, '').length > 80 && !confirm('Replace the text you have written?')) { tp.value = ''; return; }
    box.value = o.dataset.text; box.focus();
  });

  // Character counters for SEO titles and descriptions: <input data-count="60">
  document.querySelectorAll('[data-count]').forEach(function (f) {
    var max = +f.dataset.count, out = document.createElement('small'); out.className = 'counter';
    f.parentNode.appendChild(out);
    function upd() { var n = f.value.length; out.textContent = n + ' / ' + max + ' characters' + (n > max ? ' — too long for Google' : ''); out.classList.toggle('over', n > max); var pv = document.querySelector('[data-preview="' + f.name + '"]'); if (pv) pv.textContent = f.value || pv.dataset.fallback || ''; }
    f.addEventListener('input', upd); upd();
  });

  // Slug follows the title until it is edited by hand.
  var title = document.querySelector('input[data-slug-src]'), slug = document.querySelector('input[name="slug"]');
  if (title && slug) {
    var manual = slug.value !== '';
    slug.addEventListener('input', function () { manual = true; });
    title.addEventListener('input', function () {
      if (manual) return;
      slug.value = title.value.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 80);
    });
  }

  // Copy buttons (media library).
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.copy;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { prompt('Copy this:', t); });
    });
  });

  // Letter forms: fields shown only for some answers (data-show='{"confirm_as":["Director"]}')
  var conds = document.querySelectorAll('.cond[data-show]');
  if (conds.length) {
    var form = conds[0].closest('form');
    var refresh = function () {
      conds.forEach(function (c) {
        var rule = JSON.parse(c.dataset.show), ok = true;
        Object.keys(rule).forEach(function (k) {
          var el = form.querySelector('[name="' + k + '"]');
          if (!el || rule[k].indexOf(el.value) < 0) { ok = false; }
        });
        c.style.display = ok ? 'contents' : 'none';
        c.querySelectorAll('input,select,textarea').forEach(function (i) { i.disabled = !ok; });
      });
    };
    form.addEventListener('change', refresh);
    refresh();
  }
})();
