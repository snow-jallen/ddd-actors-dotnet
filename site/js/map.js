// "One charge, seven points of view": Ohmline's bounded contexts, what each one calls the
// 07:52 charge, and what one rename costs with and without the boundaries.
(function () {
  const svg = document.getElementById("map");
  const detail = document.getElementById("map-detail");
  if (!svg || !detail) return;
  const NS = "http://www.w3.org/2000/svg";

  const COL = [16, 266, 516], ROW = [22, 162, 302], BW = 168, BH = 96;

  const CTX = [
    { id: "gateway", name: "Device Gateway", word: "a transaction", cell: [0, 0], merged: [0, 0],
      knows: ["OCPP frames from the charge point: StartTransaction, transaction id 4711", "Meter values in Wh, in each vendor's dialect", "A WebSocket connection per charge point"],
      link: "Partnership with Charging: it translates frames straight into Charging's commands.",
      rename: "touch", renameText: "Its translator maps the vendor's Faulted status to Charging's new word. Vendors keep sending what they send." },
    { id: "app", name: "Driver app", word: "a journey", cell: [1, 0], merged: [1, 0],
      knows: ["Command id c-01, made at the tap and sent again until answered", "A screen: Charging, 30 kW, 27.6 kWh so far", "An outbox that works two floors underground"],
      link: "Reads Charging's Published Language for client apps, never its domain types.",
      rename: "none", renameText: "Unaffected. It shows a rejection code's sentence, not Charging's internal names." },
    { id: "energy", name: "Site Energy", word: "a demand", cell: [2, 0], merged: [2, 0],
      knows: ["190 kW of effective capacity at slc-depot", "A fair-share allocation: 38 kW, then 30 kW after curtailment", "Northgate Grid's request to shed 40 kW"],
      link: "Customer/Supplier: Charging is its customer for allocations.",
      rename: "none", renameText: "Unaffected. It allocates power to sessions, whatever a broken connector is called." },
    { id: "accounts", name: "Driver Accounts", word: "an id token", cell: [0, 1], merged: [0, 1],
      knows: ["RFID card 04A2…, and whether it may charge here", "Which account pays", "Tokens blocked after a lost card is reported"],
      link: "Customer/Supplier: Charging asks before a session starts.",
      rename: "none", renameText: "Unaffected." },
    { id: "charging", name: "Charging", word: "a charging session", cell: [1, 1], merged: null, core: true,
      knows: ["Connector OHM-SLC-0042/1, at most one session at a time", "An energy register that never goes backwards", "A tariff snapshot and a USD 40 spend cap"],
      link: "The core domain. Every other context talks to it through a named relationship.",
      rename: "touch", renameText: "Renames ConnectorFaulted in its own model. Old events are upcast when read (section 20.7), so the journal never changes." },
    { id: "billing", name: "Billing", word: "a payment", cell: [2, 1], merged: [2, 1],
      knows: ["A hold of USD 40.00 at TallyPay", "A capture of USD 16.59 and a release of USD 23.41", "A receipt, perhaps long after the driver has left"],
      link: "Reads SessionCompleted from Charging's open host feed, a Published Language.",
      rename: "none", renameText: "Unaffected. The feed's published events do not change." },
    { id: "tariffs", name: "Tariffs", word: "a tariff snapshot", cell: [1, 2], merged: [0, 2],
      knows: ["USD 0.42 per kWh and a USD 1.00 session fee", "Idle fees of USD 0.40 a minute after 15 minutes' grace", "The version that applied at 07:52, copied into the session"],
      link: "Customer/Supplier: Charging copies a snapshot when a session starts.",
      rename: "none", renameText: "Unaffected." },
  ];

  const LINKS = [
    ["gateway", "charging", "Partnership"],
    ["app", "charging", "Published Language"],
    ["energy", "charging", "Customer/Supplier"],
    ["accounts", "charging", "Customer/|Supplier"],
    ["tariffs", "charging", "Customer/Supplier"],
    ["charging", "billing", "Open host|feed"],
  ];

  const SHARED_COLS = [
    "id  connector  status", "token_uid  authorized", "tariff_id  price_per_kwh",
    "allocation_kw  curtailed", "ocpp_tx_id  meter_wh", "hold_id  hold_usd  captured",
    "app_command_id  screen_state",
  ];

  function el(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const center = ([c, r]) => [COL[c] + BW / 2, ROW[r] + BH / 2];

  // Links (split mode) and the shared table (merged mode) sit under the boxes.
  const linkLayer = el("g", {}, svg);
  LINKS.forEach(([a, b, label]) => {
    const A = center(CTX.find((x) => x.id === a).cell), B = center(CTX.find((x) => x.id === b).cell);
    el("line", { class: "link", x1: A[0], y1: A[1], x2: B[0], y2: B[1] }, linkLayer);
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
    const vertical = Math.abs(A[0] - B[0]) < 2;
    const horizontal = Math.abs(A[1] - B[1]) < 2;
    const t = el("text", { class: "link-label", x: mx + (vertical ? 6 : 0), y: my + (vertical ? 4 : horizontal ? -22 : -6), "text-anchor": vertical ? "start" : "middle" }, linkLayer);
    // Horizontal links run through a narrow gap between boxes: two short lines above the wire.
    label.split("|").forEach((part, i) => el("tspan", { x: mx + (vertical ? 6 : 0), dy: i ? 13 : 0 }, t, part));
  });

  const shared = el("g", { class: "shared" }, svg);
  const TX = 245, TY = 140, TW = 210, TH = 268;
  CTX.filter((c) => c.merged).forEach((c) => {
    const [x, y] = center(c.merged);
    el("line", { x1: x, y1: y, x2: TX + TW / 2, y2: TY + TH / 2, stroke: "rgba(255,255,255,.55)", "stroke-width": 1.5 }, shared);
  });
  el("rect", { x: TX, y: TY, width: TW, height: TH, rx: 8 }, shared);
  el("text", { x: TX + 14, y: TY + 26, "font-weight": 700, "font-size": 16 }, shared, "sessions");
  el("text", { x: TX + 14, y: TY + 44, "font-size": 12, fill: "#b9c8fb" }, shared, "one table, every team");
  SHARED_COLS.forEach((line, i) => el("text", { class: "cols", x: TX + 14, y: TY + 72 + i * 26 }, shared, line));

  const nodes = {};
  CTX.forEach((c, i) => {
    const g = el("g", { class: "ctx", tabindex: "0", role: "button", "aria-label": `${c.name}: calls the charge ${c.word}` }, svg);
    const [x, y] = [COL[c.cell[0]], ROW[c.cell[1]]];
    el("rect", { class: "frame", x, y, width: BW, height: BH, rx: 10 }, g);
    el("text", { class: "name", x: x + 14, y: y + 26 }, g, c.name);
    el("text", { class: "word", x: x + 14, y: y + 46 }, g, `calls it ${c.word}`);
    for (let d = 0; d < 5; d++) {
      el("circle", { class: `dot${d < 2 + (i % 3) ? " lit" : ""}`, cx: x + 22 + d * 26, cy: y + 74, r: 7 }, g);
    }
    g.addEventListener("click", () => select(c.id));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(c.id); } });
    nodes[c.id] = g;
  });

  let mode = "split";
  let renamed = false;
  let current = "charging";

  function layout() {
    svg.classList.toggle("merged", mode === "merged");
    CTX.forEach((c) => {
      const g = nodes[c.id];
      if (mode === "merged") {
        if (!c.merged) { g.style.opacity = "0"; g.style.pointerEvents = "none"; return; }
        const dx = COL[c.merged[0]] - COL[c.cell[0]], dy = ROW[c.merged[1]] - ROW[c.cell[1]];
        g.style.transform = `translate(${dx}px, ${dy}px)`;
      } else {
        g.style.transform = "";
      }
      g.style.opacity = "";
      g.style.pointerEvents = "";
    });
    CTX.forEach((c) => {
      const g = nodes[c.id];
      g.classList.remove("hit", "touch");
      if (!renamed) return;
      if (mode === "merged") { if (c.merged) g.classList.add("hit"); }
      else if (c.rename === "touch") g.classList.add("touch");
    });
    if (mode === "merged" && current === "charging") current = "gateway";
    render();
  }

  function select(id) { current = id; render(); }

  function render() {
    CTX.forEach((c) => nodes[c.id].classList.toggle("sel", c.id === current));
    const c = CTX.find((x) => x.id === current);
    let html = `<h3>${c.name}</h3>`;
    if (mode === "split") {
      html += `<p class="says">Calls it ${c.word}</p><ul>${c.knows.map((k) => `<li>${k}</li>`).join("")}</ul><p>${c.link}</p>`;
      if (renamed) html += `<p class="impact ${c.rename === "touch" ? "" : "ok"}"><strong>After the rename:</strong> ${c.renameText} Two contexts change; five never notice.</p>`;
    } else {
      html += `<p class="says">Reads and writes the sessions table</p><p>Its words have become columns in a table every team shares. It owns none of the rows it depends on, and no rule says which team may change which column.</p>`;
      if (renamed) html += `<p class="impact bad"><strong>After the rename:</strong> the status column's values change for everyone. Every team must check its queries, reports and code against the new value, and they all deploy together or the data disagrees.</p>`;
    }
    detail.innerHTML = html;
  }

  document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.mode;
    document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    layout();
  }));
  const change = document.querySelector(".change-btn");
  change.addEventListener("click", () => {
    renamed = !renamed;
    change.setAttribute("aria-pressed", String(renamed));
    change.textContent = renamed ? "Undo the rename" : 'Rename "Faulted" to "Out of order"';
    layout();
  });

  layout();
})();
