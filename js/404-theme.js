/* 404: apply the saved theme for visual consistency. */
(function () {
  "use strict";
  try { var t = localStorage.getItem("theme"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) {}
})();

/* عرض المسار المطلوب */
(function () {
  var el = document.getElementById("tried");
  if (el) el.textContent = "المسار: " + location.pathname;
})();
