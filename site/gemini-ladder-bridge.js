/* Dashboard ladder hashes open Challenge Center. The member Rocket Ladder stays visible. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  const hash = location.hash || "";
  if (PATH === "/dashboard" && /member=ladder/.test(hash)) {
    location.replace("/challenge-center");
  }
})();
