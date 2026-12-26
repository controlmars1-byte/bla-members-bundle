(function () {
  const apply = (offer) => {
    if (!offer || typeof offer !== "object") return;
    const plans = Array.isArray(offer.plans) ? offer.plans : [];
    for (const plan of plans) {
      if (!plan || !plan.id) continue;
      document.querySelectorAll(`[data-whop-checkout="${plan.id}"]`).forEach((el) => {
        el.setAttribute("href", plan.checkoutPath || `/membership/checkout/${plan.id}`);
      });
      if (plan.priceLabel) {
        document.querySelectorAll(`[data-plan-price="${plan.id}"]`).forEach((el) => {
          el.textContent = plan.priceLabel;
        });
      }
      if (plan.detail) {
        document.querySelectorAll(`[data-plan-detail="${plan.id}"]`).forEach((el) => {
          el.textContent = plan.detail;
        });
      }
    }
  };

  fetch("/api/membership", { credentials: "same-origin" })
    .then((res) => (res.ok ? res.json() : null))
    .then(apply)
    .catch(() => {});
})();
