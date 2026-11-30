(() => {
  "use strict";

  const refreshMs = 60_000;
  const count = document.getElementById("count");
  const announced = document.getElementById("announced-count");
  const broadcast = document.getElementById("broadcast");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const format = new Intl.NumberFormat("es-ES");
  let confirmed = null;
  let publishedAt = 0;
  let frame = 0;

  function setStatus(state, message) {
    if (broadcast.dataset.state === state) return;
    broadcast.dataset.state = state;
    broadcast.textContent = message;
  }

  function showCounter(total, stale = false) {
    if (!Number.isSafeInteger(total) || total < 0) {
      cancelAnimationFrame(frame);
      if (confirmed !== null) count.textContent = format.format(confirmed);
      setStatus("stale", "Marcador pendiente de actualizar");
      return;
    }

    if (stale) setStatus("stale", "Marcador pendiente de actualizar");
    else setStatus("live", "REBELIÓN EN DIRECTO");
    if (total === confirmed) return;
    cancelAnimationFrame(frame);
    const previous = confirmed;
    confirmed = total;
    const formatted = format.format(total);
    count.toggleAttribute("data-wide", formatted.length > 10);
    announced.textContent = `${formatted} en el contador mundial de indignación`;

    if (previous === null || total <= previous || motion.matches) {
      count.textContent = formatted;
      return;
    }

    const started = performance.now();
    function animate(now) {
      const progress = Math.min((now - started) / 600, 1);
      count.textContent = format.format(Math.round(previous + (total - previous) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }

  // Opt-in visual preview with fictitious figures and no network access.
  const preview = new URLSearchParams(location.search);
  if (preview.get("vista") === "demo") {
    document.getElementById("demo-note").hidden = false;
    const simulateFailure = preview.get("fallo") === "1";
    let sample = 128_430;
    showCounter(sample);
    setInterval(() => {
      if (document.hidden) return;
      sample += 27;
      showCounter(simulateFailure ? null : sample);
    }, refreshMs);
    return;
  }

  function getEndpoint() {
    if (preview.get("vista") === "local" && ["localhost", "127.0.0.1"].includes(location.hostname)) {
      return "http://127.0.0.1:8787/contador.json";
    }
    const configured = document.querySelector('meta[name="counter-url"]').content.trim();
    if (!configured) return null;
    const url = URL.parse(configured);
    if (url?.protocol === "https:" && url.hostname === "rebelion-marcador.rebelion-panel-web.workers.dev" &&
        url.pathname === "/contador.json" && !url.search && !url.hash && !url.username && !url.password && !url.port) {
      return url.href;
    }
    return null;
  }

  const endpoint = getEndpoint();
  if (!endpoint) return;

  async function refresh() {
    if (document.hidden) return;
    try {
      const response = await fetch(endpoint, {
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("Marcador no disponible");
      const copy = await response.json();
      if (!Number.isSafeInteger(copy.published_at) || copy.published_at <= 0 || copy.published_at < publishedAt ||
          !Number.isSafeInteger(copy.total_clicks) || copy.total_clicks < 0 || typeof copy.stale !== "boolean") {
        throw new Error("Copia no válida");
      }
      publishedAt = copy.published_at;
      showCounter(copy.total_clicks, copy.stale);
    } catch {
      showCounter(null);
    }
  }

  refresh();
  setInterval(refresh, refreshMs);
})();
