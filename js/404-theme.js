/* 404: apply the saved theme for visual consistency. */
(function () {
  "use strict";
  try { var t = localStorage.getItem("theme"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) {}
})();
