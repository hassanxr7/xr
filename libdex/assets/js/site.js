// Libdex — small site script: mobile menu.
(function () {
  var t = document.querySelector('.nav-toggle'), n = document.getElementById('nav');
  if (t && n) {
    t.addEventListener('click', function () {
      var o = n.classList.toggle('open');
      t.setAttribute('aria-expanded', o ? 'true' : 'false');
    });
    n.querySelectorAll('.has-sub > a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (window.matchMedia('(max-width:960px)').matches && !a.parentNode.classList.contains('open')) {
          e.preventDefault();
          a.parentNode.classList.add('open');
        }
      });
    });
  }
})();
