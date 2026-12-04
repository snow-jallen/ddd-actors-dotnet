// The cover's grid of actors, drawn faintly behind the hero. It does not move: the scenes
// further down are where things happen.
(function () {
  const svg = document.getElementById("hero-grid");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const GAP = 46;

  // Small deterministic PRNG so the picture is the same on every visit.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  let drawn = false;
  function draw() {
    seed = 7;
    const w = svg.clientWidth || window.innerWidth;
    const h = svg.clientHeight || 600;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = "";
    const cols = Math.ceil(w / GAP) + 1;
    const rows = Math.ceil(h / GAP) + 1;
    const pt = (c, r) => [c * GAP + GAP / 2, r * GAP + GAP / 2];

    const g = el("g", {}, svg);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [x, y] = pt(c, r);
        el("circle", { cx: x, cy: y, r: 8.5, fill: "none", stroke: "rgba(255,255,255,.13)", "stroke-width": 1.4 }, g);
        el("circle", { cx: x, cy: y, r: 2, fill: "rgba(255,255,255,.16)" }, g);
      }
    }

    drawn = true;
  }

  draw();
  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 200); });
})();
