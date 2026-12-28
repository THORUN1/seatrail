/* Yalnızca görünüm: ana sayfa / form ekranı başlık durumu. Veriye dokunmaz. */
(function () {
  var form = document.getElementById("viewForm");
  function sync() { document.body.classList.toggle("form-open", !form.classList.contains("hidden")); }
  new MutationObserver(sync).observe(form, { attributes: true, attributeFilter: ["class"] });
  sync();
})();
