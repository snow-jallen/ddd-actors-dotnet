// Scene player: each failure from the book, played twice in lockstep.
// A lane is an SVG built from a few primitives; a step is a list of actions applied now,
// shortly after ("then") and a beat later ("last"). Jumping to step k rebuilds the lane and
// applies steps 0..k instantly, so Previous works and nothing depends on timers having run.

const NS = "http://www.w3.org/2000/svg";
const W = 520, H = 300;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- SVG primitives (strings) ----------

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function box(id, x, y, w, h, title, sub = "") {
  return `<g class="box" data-id="${id}">
    <rect class="frame" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>
    <text class="title" x="${x + 12}" y="${y + 22}">${esc(title)}</text>
    <text class="sub" data-id="${id}-sub" x="${x + 12}" y="${y + 41}">${esc(sub)}</text>
  </g>`;
}

function actor(id, cx, cy, r, label, sub = "") {
  return `<g class="actor" data-id="${id}">
    <circle class="body" cx="${cx}" cy="${cy}" r="${r}"/>
    <circle class="core" cx="${cx}" cy="${cy}" r="6"/>
    <text class="title" text-anchor="middle" x="${cx}" y="${cy + r + 18}" font-weight="600" font-size="13">${esc(label)}</text>
    <text class="sub" data-id="${id}-sub" text-anchor="middle" x="${cx}" y="${cy + r + 34}" font-size="12.5" fill="#3c4c86">${esc(sub)}</text>
  </g>`;
}

function pill(id, text, kind) {
  const w = Math.round(text.length * 6.6 + 20);
  return `<g class="pill ${kind}" data-id="${id}" style="transform:translate(-200px,-200px)">
    <rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="12"/>
    <text text-anchor="middle" y="4">${esc(text)}</text>
  </g>`;
}

const wire = (x1, y1, x2, y2, dash = false) =>
  `<line class="wire${dash ? " dash" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

const label = (x, y, text, anchor = "start", id = "") =>
  `<text class="label"${id ? ` data-id="${id}"` : ""} x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;

const callout = (id, x, y, text, kind, anchor = "middle") =>
  `<g class="callout ${kind}" data-id="${id}"><text x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text></g>`;

const crash = (id, x, y) =>
  `<g class="crash" data-id="${id}" transform="translate(${x},${y})">
    <circle r="13" fill="#cc3329"/>
    <path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
  </g>`;

const bar = (id, x, y, w, h) =>
  `<rect fill="#e6ebfa" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>
   <rect class="bar" data-id="${id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3" style="transform:scaleY(0)"/>`;

// ---------- Scene definitions ----------

// Shared layout for the power scene: five connector bars, a site meter and a limit line.
const P = { base: 262, full: 160, kwFull: 60, meterX: 452, meterW: 40, meterTop: 52, meterH: 210, siteFull: 300 };
const barScale = (kw) => kw / P.kwFull;
const meterScale = (kw) => kw / P.siteFull;
const limitY = (kw) => P.meterTop + P.meterH - (kw / P.siteFull) * P.meterH;
const connectors = ["0041/1", "0041/2", "0042/1", "0042/2", "0043/1"];
const barX = (i) => 26 + i * 52;

function powerStage(middle) {
  let s = "";
  connectors.forEach((c, i) => {
    s += bar(`b${i}`, barX(i), P.base - P.full, 36, P.full);
    s += label(barX(i) + 18, P.base + 16, c, "middle");
    s += `<text class="label" data-id="v${i}" x="${barX(i) + 18}" y="${P.base - P.full - 8}" text-anchor="middle" font-weight="600"></text>`;
  });
  s += `<rect fill="#e6ebfa" x="${P.meterX}" y="${P.meterTop}" width="${P.meterW}" height="${P.meterH}" rx="3"/>`;
  s += `<rect class="bar" data-id="meter" x="${P.meterX}" y="${P.meterTop}" width="${P.meterW}" height="${P.meterH}" rx="3" style="transform:scaleY(0)"/>`;
  s += label(P.meterX + P.meterW / 2, P.base + 16, "site", "middle");
  s += `<g class="limit" data-id="limit" style="transform:translateY(0px)">
      <line x1="${P.meterX - 52}" x2="${P.meterX + P.meterW + 6}" y1="${limitY(190)}" y2="${limitY(190)}"/>
      <text data-id="limit-t" x="${P.meterX - 54}" y="${limitY(190) - 6}" text-anchor="start">190 kW</text>
    </g>`;
  s += `<text data-id="total" x="26" y="30" font-weight="700" font-size="15"></text>`;
  return s + middle;
}

const SCENES = [
  {
    id: "race",
    tab: "Two drivers, one connector",
    title: "Two drivers, one connector",
    where: "Chapters 1, 7, 10 and 12",
    intro: "A connector hosts at most one session. When stateless API nodes read and write a database row, two requests that arrive together can both see Available.",
    lanes: {
      naive: {
        label: "Stateless API over a shared table",
        svg: () =>
          wire(128, 68, 196, 68) + wire(128, 232, 196, 232) + wire(324, 68, 380, 128) + wire(324, 232, 380, 172) +
          box("card", 16, 40, 112, 56, "Card tap", "driver A") +
          box("app", 16, 204, 112, 56, "Driver app", "driver B") +
          box("api1", 196, 40, 128, 56, "API node 1", "idle") +
          box("api2", 196, 204, 128, 56, "API node 2", "idle") +
          box("db", 380, 112, 128, 76, "connectors", "0042/1 Available") +
          pill("pA", "Start A", "a") + pill("pB", "Start B", "b") +
          pill("wA", "write A", "a") + pill("wB", "write B", "b") +
          callout("c", 260, 292, "Two cars charging, one session recorded", "bad"),
        steps: [
          { say: "08:00:00. Driver A taps a card while driver B presses Start in the app. The load balancer sends them to different API nodes.",
            do: [["place", "pA", 72, 24], ["place", "pB", 72, 188]], then: [["go", "pA", 260, 24], ["go", "pB", 260, 188]] },
          { say: "Each node loads connector 0042/1 from the database. Both read Available, because neither has written yet.",
            do: [["hide", "pA"], ["hide", "pB"], ["text", "api1-sub", "read: Available"], ["text", "api2-sub", "read: Available"], ["cls", "api1", "warn"], ["cls", "api2", "warn"]] },
          { say: "Both decide the start is allowed. Both write Occupied, each with its own session.",
            do: [["place", "wA", 350, 52], ["place", "wB", 350, 250]], then: [["go", "wA", 444, 98], ["go", "wB", 444, 202]] },
          { say: "The second write overwrites the first. The row says B, both cars are charging, and nothing crashed. No log line explains it.",
            do: [["hide", "wA"], ["text", "db-sub", "0042/1 Occupied (B)"], ["cls", "db", "bad"]],
            then: [["hide", "wB"], ["show", "c"], ["verdict", "bad", "Invariant broken"]] },
        ],
      },
      ddd: {
        label: "One actor per aggregate",
        svg: () =>
          wire(128, 68, 249, 122) + wire(128, 232, 249, 178) + wire(308, 150, 330, 150) + wire(404, 150, 428, 150) +
          box("card", 16, 40, 112, 56, "Card tap", "driver A") +
          box("app", 16, 204, 112, 56, "Driver app", "driver B") +
          box("region", 190, 122, 118, 56, "Shard region", "routes by id") +
          `<g class="box" data-id="mb"><rect class="frame" x="330" y="96" width="74" height="108" rx="8"/>
           <text class="title" x="367" y="116" text-anchor="middle">Mailbox</text></g>` +
          actor("cp", 466, 150, 36, "OHM-SLC-0042", "Available") +
          pill("pA", "Start A", "a") + pill("pB", "Start B", "b") +
          pill("rA", "Accepted", "ok") + pill("rB", "Rejected: in use", "warn"),
        steps: [
          { say: "08:00:00. The same two requests. Both go to the shard region, which knows where each charge point's actor lives in the cluster.",
            do: [["place", "pA", 72, 24], ["place", "pB", 72, 188]], then: [["go", "pA", 249, 108], ["go", "pB", 249, 192]] },
          { say: "Both commands name OHM-SLC-0042, so both go to the one actor that owns it. They wait in its mailbox, in order.",
            do: [["go", "pA", 367, 142], ["go", "pB", 367, 178]] },
          { say: "The actor takes A first. Decide sees Available, so the actor persists SessionStarted, then replies Accepted.",
            do: [["go", "pA", 466, 150]],
            then: [["hide", "pA"], ["text", "cp-sub", "Occupied (A)"], ["cls", "cp", "ok"], ["place", "rA", 440, 98]],
            last: [["go", "rA", 72, 24]] },
          { say: "Then B. The connector is no longer Available, so Decide rejects the command with a reason the app can show the driver.",
            do: [["hide", "rA"], ["go", "pB", 466, 150]],
            then: [["hide", "pB"], ["place", "rB", 440, 206]],
            last: [["go", "rB", 80, 282], ["verdict", "ok", "One session"]] },
        ],
      },
    },
  },

  {
    id: "power",
    tab: "190 kW to share",
    title: "190 kW to share",
    where: "Chapters 7, 8, 12 and 16",
    intro: "The bus depot's grid connection allows 200 kW, less a 10 kW safety margin. Each connector can draw up to 50 kW. When the grid operator asks the site to cut back, something has to own the total.",
    lanes: {
      naive: {
        label: "Each session decides for itself",
        svg: () => powerStage(box("load", 286, 112, 110, 60, "site_load row", "90 kW used")),
        init: [["scale", "b0", barScale(45)], ["scale", "b1", barScale(45)], ["text", "v0", "45"], ["text", "v1", "45"],
          ["scale", "meter", meterScale(90)], ["text", "total", "Site draws 90 kW"]],
        steps: [
          { say: "07:52. Three more cars plug in. Each new session reads the site_load row: 90 kW of 190 kW used.",
            do: [["text", "v2", "sees 90"], ["text", "v3", "sees 90"], ["text", "v4", "sees 90"], ["cls", "load", "warn"]] },
          { say: "Each sees 100 kW of room and takes its full 50 kW. Three readers, one stale number: the site now draws 240 kW.",
            do: [["scale", "b2", barScale(50)], ["scale", "b3", barScale(50)], ["scale", "b4", barScale(50)],
              ["text", "v2", "50"], ["text", "v3", "50"], ["text", "v4", "50"], ["cls", "meter", "bad"],
              ["scale", "meter", meterScale(240)], ["text", "total", "Site draws 240 kW"], ["text", "load-sub", "240 kW used"], ["cls", "load", "bad"]] },
          { say: "08:15. Northgate Grid asks the site to shed 40 kW. No component owns the site's total, so nothing acts on it.",
            do: [["shift", "limit", limitY(150) - limitY(190)], ["text", "limit-t", "150 kW"]] },
          { say: "240 kW against a 150 kW limit. The main breaker trips and all five cars stop charging.",
            do: [0, 1, 2, 3, 4].flatMap((i) => [["scale", `b${i}`, 0], ["text", `v${i}`, "0"]])
              .concat([["scale", "meter", 0], ["text", "total", "Breaker tripped"], ["cls", "load", "bad"]]),
            then: [["verdict", "bad", "Site offline"]] },
        ],
      },
      ddd: {
        label: "One SitePowerBudget actor per site",
        svg: () => powerStage(actor("budget", 330, 128, 30, "SitePowerBudget", "slc-depot") +
          pill("q2", "power?", "msg") + pill("q3", "power?", "msg") + pill("q4", "power?", "msg") +
          pill("g", "Shed 40 kW", "ink")),
        init: [["scale", "b0", barScale(50)], ["scale", "b1", barScale(50)], ["text", "v0", "50"], ["text", "v1", "50"],
          ["scale", "meter", meterScale(100)], ["text", "total", "Site draws 100 kW"]],
        steps: [
          { say: "07:52. The same three cars. Each session asks the site's SitePowerBudget actor for power, and the requests queue in its mailbox.",
            do: [["place", "q2", barX(2) + 18, 92], ["place", "q3", barX(3) + 18, 70], ["place", "q4", barX(4) + 18, 48]],
            then: [["go", "q2", 330, 128], ["go", "q3", 330, 128], ["go", "q4", 330, 128]] },
          { say: "One actor owns the 190 kW. Fair share over five sessions is 38 kW each, and every charge point gets a new charging profile.",
            do: [["hide", "q2"], ["hide", "q3"], ["hide", "q4"], ["cls", "budget", "ok"], ["text", "budget-sub", "5 × 38 kW"]]
              .concat([0, 1, 2, 3, 4].flatMap((i) => [["scale", `b${i}`, barScale(38)], ["text", `v${i}`, "38"], ["cls", `b${i}`, "ok"]]))
              .concat([["scale", "meter", meterScale(190)], ["cls", "meter", "ok"], ["text", "total", "Site draws 190 kW"]]) },
          { say: "08:15. Northgate's signal passes through the grid operator's anticorruption layer and arrives as a curtailment command for the same actor.",
            do: [["place", "g", 330, 30], ["shift", "limit", limitY(150) - limitY(190)], ["text", "limit-t", "150 kW"]],
            then: [["go", "g", 330, 92]] },
          { say: "Effective capacity is now 150 kW. Every allocation is recomputed to 30 kW. The cars charge more slowly, and the breaker stays on.",
            do: [["hide", "g"], ["text", "budget-sub", "5 × 30 kW"]]
              .concat([0, 1, 2, 3, 4].flatMap((i) => [["scale", `b${i}`, barScale(30)], ["text", `v${i}`, "30"]]))
              .concat([["scale", "meter", meterScale(150)], ["text", "total", "Site draws 150 kW"]]),
            then: [["verdict", "ok", "Within the limit"]] },
        ],
      },
    },
  },

  {
    id: "outbox",
    tab: "A crash between two writes",
    title: "A crash between two writes",
    where: "Chapters 13 and 16",
    intro: "When a session ends, Billing must hear about it exactly once, or the driver's USD 40 hold is never settled. Writing to a database and then to a broker is two writes with no transaction around them.",
    lanes: {
      naive: {
        label: "Save, then publish",
        svg: () =>
          wire(150, 140, 200, 80) + wire(150, 160, 200, 225) + wire(330, 230, 380, 230) +
          box("svc", 20, 118, 130, 62, "Charging service", "session 81") +
          box("db", 200, 44, 140, 60, "Database", "session 81 charging") +
          box("broker", 200, 200, 130, 60, "Message broker", "") +
          box("bill", 380, 200, 128, 60, "Billing", "hold USD 40.00") +
          pill("e1", "SessionEnded", "msg") + pill("e2", "SessionEnded", "msg") + crash("x", 150, 118) +
          callout("c", 260, 292, "Two stores, two stories", "bad"),
        steps: [
          { say: "09:05. The driver unplugs. The service saves the ended session to its database.",
            do: [["place", "e1", 85, 104]], then: [["go", "e1", 270, 28]], last: [["hide", "e1"], ["text", "db-sub", "session 81 ended"], ["cls", "db", "ok"]] },
          { say: "Next it publishes SessionEnded to the broker for Billing. The node crashes between the two writes.",
            do: [["place", "e2", 85, 196]], then: [["go", "e2", 172, 200]], last: [["hide", "e2"], ["show", "x"], ["cls", "svc", "bad"], ["text", "svc-sub", "crashed"]] },
          { say: "It restarts. The database already says ended, so nothing retries. Billing never hears about session 81, and the hold stays open.",
            do: [["hide", "x"], ["cls", "svc", ""], ["text", "svc-sub", "restarted"], ["cls", "bill", "bad"], ["text", "bill-sub", "hold still open"]] },
          { say: "Publish first instead, and the same crash tells Billing about a session the database never recorded. Either order, the two stores disagree.",
            do: [["show", "c"]], then: [["verdict", "bad", "Billing out of sync"]] },
        ],
      },
      ddd: {
        label: "The journal is the outbox",
        svg: () =>
          wire(100, 140, 170, 80) + wire(245, 104, 245, 200) + wire(320, 230, 380, 230) +
          actor("s", 70, 150, 30, "Session 81", "charging") +
          box("journal", 170, 44, 150, 60, "Journal", "811 MeterReading") +
          box("relay", 170, 200, 150, 60, "Relay projection", "offset 811") +
          box("bill", 380, 200, 128, 60, "Billing", "hold USD 40.00") +
          pill("e1", "SessionEnded", "msg") + pill("e2", "read 812", "ink") + pill("e3", "SessionCompleted", "msg") +
          crash("x", 320, 200),
        steps: [
          { say: "09:05. The session actor persists SessionEnded. The journal is its only write, and it doubles as the outbox.",
            do: [["place", "e1", 70, 104]], then: [["go", "e1", 245, 28]], last: [["hide", "e1"], ["text", "journal-sub", "812 SessionEnded"], ["cls", "journal", "ok"], ["text", "s-sub", "ended"]] },
          { say: "A relay reads event 812. It will write the integration event and its new offset in one transaction, but the node crashes first.",
            do: [["place", "e2", 245, 120]], then: [["go", "e2", 245, 184]], last: [["hide", "e2"], ["show", "x"], ["cls", "relay", "bad"], ["text", "relay-sub", "crashed at 811"]] },
          { say: "On restart the relay resumes from its stored offset, 811, and reads 812 again. Nothing was half-written, so nothing is lost.",
            do: [["hide", "x"], ["cls", "relay", "ok"], ["text", "relay-sub", "offset 812"], ["place", "e3", 245, 184]], then: [["go", "e3", 444, 186]] },
          { say: "Billing de-duplicates by event id, captures USD 16.59 and releases the other USD 23.41 of the hold.",
            do: [["hide", "e3"], ["text", "bill-sub", "captured USD 16.59"], ["cls", "bill", "ok"]], then: [["verdict", "ok", "Settled once"]] },
        ],
      },
    },
  },

  {
    id: "offline",
    tab: "No signal in the car park",
    title: "No signal in the car park",
    where: "Chapter 19",
    intro: "Two floors underground, a request can reach the server and its answer can still be lost. To the phone, that looks exactly like a request that never arrived.",
    lanes: {
      naive: {
        label: "Retry with a new request",
        svg: () =>
          `<rect x="0" y="0" width="520" height="62" fill="#f1f5ff"/><line x1="0" y1="62" x2="520" y2="62" stroke="#9fb0e3" stroke-width="2"/>` +
          label(16, 52, "street level") + label(16, 250, "level −2, bay 12") +
          wire(136, 150, 380, 150, true) + label(258, 140, "one bar of signal", "middle") +
          box("phone", 16, 110, 120, 80, "Driver app", "bay 12") +
          box("server", 380, 110, 128, 80, "Server", "0042/1 Available") +
          pill("s1", "Start", "a") + pill("s2", "Start", "a") + pill("r1", "202 Accepted", "ok") + pill("r2", "409 Conflict", "bad") +
          crash("x", 258, 206),
        steps: [
          { say: "06:52, bay 12 of an underground car park. She taps Start charging, and the request crawls out on one bar of signal.",
            do: [["place", "s1", 76, 94]], then: [["go", "s1", 444, 94]] },
          { say: "The server starts session 1 and answers 202 Accepted. The answer is lost on the way back.",
            do: [["hide", "s1"], ["text", "server-sub", "session 1 started"], ["cls", "server", "ok"], ["place", "r1", 444, 206]],
            then: [["go", "r1", 258, 206]], last: [["hide", "r1"], ["show", "x"]] },
          { say: "After 30 seconds the app says Network error. Upstairs she taps again, and the app sends a brand-new request.",
            do: [["hide", "x"], ["text", "phone-sub", "Network error"], ["cls", "phone", "warn"], ["place", "s2", 76, 94]], then: [["go", "s2", 444, 94]] },
          { say: "To the server it is a second start on an occupied connector: 409 Conflict. Her car is charging, but her app says it failed.",
            do: [["hide", "s2"], ["place", "r2", 444, 206]], then: [["go", "r2", 76, 206]],
            last: [["text", "phone-sub", "Start failed"], ["cls", "phone", "bad"], ["verdict", "bad", "App and car disagree"]] },
        ],
      },
      ddd: {
        label: "Commands you can send twice",
        svg: () =>
          `<rect x="0" y="0" width="520" height="62" fill="#f1f5ff"/><line x1="0" y1="62" x2="520" y2="62" stroke="#9fb0e3" stroke-width="2"/>` +
          label(16, 52, "street level") + label(16, 250, "level −2, bay 12") +
          wire(136, 150, 380, 150, true) + label(258, 140, "one bar of signal", "middle") +
          box("phone", 16, 110, 120, 80, "Driver app", "outbox empty") +
          box("server", 380, 110, 128, 80, "Server", "0042/1 Available") +
          pill("s1", "c-01 Start", "a") + pill("s2", "c-01 Start", "a") + pill("r1", "202 Accepted", "ok") + pill("r2", "202, version 1", "ok") +
          crash("x", 258, 206),
        steps: [
          { say: "At the tap, the app creates command id c-01 and saves the command in its outbox before it sends anything.",
            do: [["text", "phone-sub", "outbox: c-01"], ["place", "s1", 76, 94]], then: [["go", "s1", 444, 94]] },
          { say: "The server starts session 1 and answers 202 Accepted. The answer is lost on the way back, just as before.",
            do: [["hide", "s1"], ["text", "server-sub", "c-01: session 1"], ["cls", "server", "ok"], ["place", "r1", 444, 206]],
            then: [["go", "r1", 258, 206]], last: [["hide", "r1"], ["show", "x"]] },
          { say: "No answer, so the outbox sends the same command again, with the same id, c-01.",
            do: [["hide", "x"], ["text", "phone-sub", "outbox: c-01 (retry)"], ["cls", "phone", "warn"], ["place", "s2", 76, 94]], then: [["go", "s2", 444, 94]] },
          { say: "The server has already handled c-01, so it returns the first answer again: 202, version 1. The app shows Charging.",
            do: [["hide", "s2"], ["place", "r2", 444, 206]], then: [["go", "r2", 76, 206]],
            last: [["text", "phone-sub", "Charging"], ["cls", "phone", "ok"], ["verdict", "ok", "One session"]] },
        ],
      },
    },
  },

  {
    id: "lag",
    tab: "The screen that lags",
    title: "The screen that lags",
    where: "Chapters 13 and 14",
    intro: "Reads come from a projection of the journal, which runs a moment behind the writes. A screen that reloads straight after a command can show the world before the command.",
    lanes: {
      naive: {
        label: "Reload and hope",
        svg: () =>
          wire(136, 130, 420, 72) + wire(136, 170, 360, 222) + wire(436, 106, 436, 190, true) + label(444, 160, "lag") +
          box("phone", 16, 110, 120, 80, "Driver app", "Charging, 30 kW") +
          actor("s", 436, 72, 28, "Session 81", "v6 charging") +
          box("rm", 360, 190, 148, 64, "Read model", "v6 Charging") +
          pill("c1", "Stop", "a") + pill("q", "reload", "ink") + pill("a1", "Charging (v6)", "warn") + pill("c2", "Stop", "a") + pill("r2", "already-ended", "bad"),
        steps: [
          { say: "She taps Stop. The session actor accepts the command and persists SessionEnded as version 7.",
            do: [["place", "c1", 76, 94]], then: [["go", "c1", 400, 72]], last: [["hide", "c1"], ["text", "s-sub", "v7 ended"], ["cls", "s", "ok"]] },
          { say: "The app reloads the session at once. The projection is a second behind, so the read model still says version 6, Charging.",
            do: [["place", "q", 150, 214]], then: [["go", "q", 340, 222]], last: [["hide", "q"], ["place", "a1", 340, 222], ["go", "a1", 76, 206]] },
          { say: "The screen still says Charging, so she taps Stop again. The actor rejects it as already ended, and the app shows an error for a charge that went fine.",
            do: [["hide", "a1"], ["place", "c2", 76, 94]], then: [["go", "c2", 400, 72]],
            last: [["hide", "c2"], ["place", "r2", 76, 94], ["text", "phone-sub", "Error"], ["cls", "phone", "bad"], ["verdict", "bad", "Confused driver"]] },
        ],
      },
      ddd: {
        label: "Read your own writes",
        svg: () =>
          wire(136, 130, 420, 72) + wire(136, 170, 360, 222) + wire(436, 106, 436, 190, true) + label(444, 160, "lag") +
          box("phone", 16, 110, 120, 80, "Driver app", "Charging, 30 kW") +
          actor("s", 436, 72, 28, "Session 81", "v6 charging") +
          box("rm", 360, 190, 148, 64, "Read model", "v6 Charging") +
          pill("c1", "Stop", "a") + pill("r1", "Accepted, v7", "ok") + pill("push", "v7 Ended", "ok"),
        steps: [
          { say: "She taps Stop. The reply carries the version the command produced: 7.",
            do: [["place", "c1", 76, 94]], then: [["go", "c1", 400, 72]],
            last: [["hide", "c1"], ["text", "s-sub", "v7 ended"], ["cls", "s", "ok"], ["place", "r1", 400, 72], ["go", "r1", 76, 94]] },
          { say: "The app shows Stopping and waits for the read model to reach version 7, instead of trusting whatever it reads first.",
            do: [["hide", "r1"], ["text", "phone-sub", "Stopping…"], ["cls", "phone", "warn"]] },
          { say: "The projection reaches version 7 and the hub pushes it. The screen says Ended: 27.6 kWh, USD 16.59.",
            do: [["text", "rm-sub", "v7 Ended"], ["cls", "rm", "ok"], ["place", "push", 340, 222]], then: [["go", "push", 76, 206]],
            last: [["hide", "push"], ["text", "phone-sub", "Ended, USD 16.59"], ["cls", "phone", "ok"], ["verdict", "ok", "Screen tells the truth"]] },
        ],
      },
    },
  },

  {
    id: "forever",
    tab: "Events are forever",
    title: "Events are forever",
    where: "Chapter 20",
    intro: "An event-sourced aggregate rebuilds itself from every event it ever wrote. Changing an event's shape changes how years of stored rows are read back.",
    lanes: {
      naive: {
        label: "Change the record and ship",
        svg: () =>
          wire(216, 222, 300, 100) + wire(216, 230, 300, 210) +
          box("code", 16, 30, 200, 62, "SessionStarted", "+ int? PhaseCount") +
          box("journal", 16, 196, 200, 64, "Journal", "rows written before lunch") +
          actor("a1", 330, 100, 22, "", "") + actor("a2", 430, 100, 22, "", "") +
          actor("a3", 330, 210, 22, "", "") + actor("a4", 430, 210, 22, "", "") +
          ["e1", "e2", "e3", "e4"].map((e) => pill(e, "SessionStarted", "msg")).join("") +
          callout("c", 380, 160, "required property missing", "bad"),
        steps: [
          { say: "Site Energy wants to know how many phases each car charges on, so a developer adds int? PhaseCount to SessionStarted. The build is green.",
            do: [["cls", "code", "warn"]] },
          { say: "A node restarts, and each session actor replays its events from the journal.",
            do: [["place", "e1", 116, 210], ["place", "e2", 116, 222], ["place", "e3", 116, 234], ["place", "e4", 116, 246]],
            then: [["go", "e1", 330, 70], ["go", "e2", 430, 70], ["go", "e3", 330, 180], ["go", "e4", 430, 180]] },
          { say: "System.Text.Json refuses every old row: a nullable parameter without a default is still required. Every session that started before the deploy stops.",
            do: [["hide", "e1"], ["hide", "e2"], ["hide", "e3"], ["hide", "e4"], ["cls", "a1", "bad"], ["cls", "a2", "bad"], ["cls", "a3", "bad"], ["cls", "a4", "bad"], ["cls", "code", "bad"], ["show", "c"]],
            then: [["verdict", "bad", "Sessions stopped"]] },
        ],
      },
      ddd: {
        label: "Tolerant readers and a golden corpus",
        svg: () =>
          wire(216, 222, 300, 100) + wire(216, 230, 300, 210) +
          box("code", 16, 30, 200, 62, "SessionStarted", "+ int? PhaseCount = null") +
          box("corpus", 16, 112, 200, 62, "Golden corpus", "every stored shape") +
          box("journal", 16, 196, 200, 64, "Journal", "rows written before lunch") +
          actor("a1", 330, 100, 22, "", "") + actor("a2", 430, 100, 22, "", "") +
          actor("a3", 330, 210, 22, "", "") + actor("a4", 430, 210, 22, "", "") +
          ["e1", "e2", "e3", "e4"].map((e) => pill(e, "SessionStarted", "msg")).join(""),
        steps: [
          { say: "The same request, but the new field goes last, with a default. A missing value means the domain's assumed three phases.",
            do: [["cls", "code", "ok"]] },
          { say: "In the build, the golden corpus deserializes every event shape Ohmline has stored. The old SessionStarted still reads, so the build stays green.",
            do: [["cls", "corpus", "ok"], ["text", "corpus-sub", "old shapes still read"]] },
          { say: "The node restarts and replays. Old events read with the default, and every session carries on.",
            do: [["place", "e1", 116, 210], ["place", "e2", 116, 222], ["place", "e3", 116, 234], ["place", "e4", 116, 246]],
            then: [["go", "e1", 330, 100], ["go", "e2", 430, 100], ["go", "e3", 330, 210], ["go", "e4", 430, 210]],
            last: [["hide", "e1"], ["hide", "e2"], ["hide", "e3"], ["hide", "e4"], ["cls", "a1", "ok"], ["cls", "a2", "ok"], ["cls", "a3", "ok"], ["cls", "a4", "ok"], ["verdict", "ok", "Every session resumes"]] },
        ],
      },
    },
  },
];

// ---------- Engine ----------

class Lane {
  constructor(root, def) {
    this.root = root;
    this.def = def;
    this.svgHost = root.querySelector(".lane-stage");
    this.caption = root.querySelector(".caption");
    this.verdict = root.querySelector(".verdict");
    this.timers = [];
  }

  build() {
    this.clearTimers();
    this.svgHost.innerHTML = `<svg class="stage" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">${this.def.svg()}</svg>`;
    this.svg = this.svgHost.firstElementChild;
    this.verdict.className = "verdict";
    this.verdict.textContent = "";
    this.svg.classList.add("instant");
    (this.def.init || []).forEach((a) => this.apply(a));
    this.svg.getBoundingClientRect();
    this.svg.classList.remove("instant");
  }

  el(id) { return this.svg.querySelector(`[data-id="${id}"]`); }

  apply([op, id, a, b]) {
    if (op === "verdict") {
      this.verdict.textContent = a;
      this.verdict.className = `verdict show ${id}`;
      return;
    }
    const el = this.el(id);
    if (!el) return;
    switch (op) {
      case "place":
        el.style.transition = "none";
        el.style.transform = `translate(${a}px, ${b}px)`;
        el.getBoundingClientRect();
        el.style.transition = "";
        el.classList.add("on");
        break;
      case "go": el.style.transform = `translate(${a}px, ${b}px)`; el.classList.add("on"); break;
      case "show": el.classList.add("on"); break;
      case "hide": el.classList.remove("on"); break;
      case "text": el.textContent = a; break;
      case "cls": el.classList.remove("ok", "warn", "bad", "dim"); if (a) el.classList.add(a); break;
      case "scale": el.style.transform = `scaleY(${a})`; break;
      case "shift": el.style.transform = `translateY(${a}px)`; break;
    }
  }

  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }

  // Apply step k: instantly when jumping, or animated in three beats.
  step(k, animate) {
    const s = this.def.steps[Math.min(k, this.def.steps.length - 1)];
    if (k >= this.def.steps.length) return; // this lane finished earlier; hold its last frame
    const all = [...(s.do || []), ...(s.then || []), ...(s.last || [])];
    if (!animate) { all.forEach((a) => this.apply(a)); return; }
    (s.do || []).forEach((a) => this.apply(a));
    if (s.then) this.timers.push(setTimeout(() => s.then.forEach((a) => this.apply(a)), 420));
    if (s.last) this.timers.push(setTimeout(() => s.last.forEach((a) => this.apply(a)), 1350));
  }

  render(k, animate) {
    // k = number of steps shown; 0 = initial frame.
    this.build();
    if (k === 0) { this.caption.textContent = "Press Play, or step through with Next."; return; }
    this.svg.classList.add("instant");
    for (let i = 0; i < k - 1; i++) this.step(i, false);
    this.svg.getBoundingClientRect();
    this.svg.classList.remove("instant");
    this.step(k - 1, animate && !reduceMotion);
    const s = this.def.steps[Math.min(k, this.def.steps.length) - 1];
    this.caption.textContent = s.say;
  }
}

function initScenes() {
  const root = document.getElementById("scene-player");
  if (!root) return;
  const picker = root.querySelector(".scene-picker");
  const title = root.querySelector(".scene-title");
  const where = root.querySelector(".where");
  const intro = root.querySelector(".scene-text");
  const lanes = { naive: new Lane(root.querySelector('[data-lane="naive"]'), null), ddd: new Lane(root.querySelector('[data-lane="ddd"]'), null) };
  const playBtn = root.querySelector('[data-act="play"]');
  const prevBtn = root.querySelector('[data-act="prev"]');
  const nextBtn = root.querySelector('[data-act="next"]');
  const restartBtn = root.querySelector('[data-act="restart"]');
  const stepsEl = root.querySelector(".steps");
  const stepsLabel = root.querySelector(".steps-label");
  const live = root.querySelector(".sr-live");

  let scene = SCENES[0];
  let k = 0;
  let total = 0;
  let playing = false;
  let timer = null;
  let started = false;
  const STEP_MS = 6200;

  SCENES.forEach((s, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.id = `tab-${s.id}`;
    b.textContent = s.tab;
    b.addEventListener("click", () => select(i, true));
    b.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const j = (i + (e.key === "ArrowRight" ? 1 : SCENES.length - 1)) % SCENES.length;
        select(j, true);
        picker.querySelectorAll("button")[j].focus();
      }
    });
    li.appendChild(b);
    picker.appendChild(li);
  });

  function setLaneDefs() {
    lanes.naive.def = scene.lanes.naive;
    lanes.ddd.def = scene.lanes.ddd;
    lanes.naive.root.querySelector(".lane-label").textContent = scene.lanes.naive.label;
    lanes.ddd.root.querySelector(".lane-label").textContent = scene.lanes.ddd.label;
    total = Math.max(scene.lanes.naive.steps.length, scene.lanes.ddd.steps.length);
    stepsEl.innerHTML = "";
    for (let i = 0; i < total; i++) stepsEl.appendChild(document.createElement("span"));
  }

  function draw(animate) {
    lanes.naive.render(k, animate);
    lanes.ddd.render(k, animate);
    [...stepsEl.children].forEach((s, i) => s.classList.toggle("done", i < k));
    stepsLabel.textContent = k === 0 ? `${total} steps` : `Step ${k} of ${total}`;
    prevBtn.disabled = k === 0;
    nextBtn.disabled = k >= total;
    if (k > 0) live.textContent = `Step ${k}. Naive design: ${lanes.naive.caption.textContent} With the book's design: ${lanes.ddd.caption.textContent}`;
  }

  function select(i, user) {
    stop();
    scene = SCENES[i];
    picker.querySelectorAll("button").forEach((b, j) => {
      b.setAttribute("aria-selected", String(i === j));
      b.tabIndex = i === j ? 0 : -1;
    });
    title.textContent = scene.title;
    where.textContent = scene.where;
    intro.textContent = scene.intro;
    setLaneDefs();
    k = 0;
    draw(false);
    if (user && !reduceMotion) play();
  }

  function tick() {
    if (k >= total) { stop(); return; }
    k += 1;
    draw(true);
    if (k >= total) { stop(); playBtn.textContent = "Replay"; return; }
    timer = setTimeout(tick, STEP_MS);
  }

  function play() {
    if (k >= total) k = 0;
    playing = true;
    playBtn.textContent = "Pause";
    playBtn.setAttribute("aria-pressed", "true");
    clearTimeout(timer);
    tick();
  }

  function stop() {
    playing = false;
    clearTimeout(timer);
    playBtn.textContent = k >= total && total > 0 ? "Replay" : "Play";
    playBtn.setAttribute("aria-pressed", "false");
  }

  playBtn.addEventListener("click", () => (playing ? stop() : play()));
  nextBtn.addEventListener("click", () => { stop(); if (k < total) { k += 1; draw(true); } stop(); });
  prevBtn.addEventListener("click", () => { stop(); if (k > 0) { k -= 1; draw(false); } stop(); });
  restartBtn.addEventListener("click", () => { stop(); k = 0; draw(false); });

  select(0, false);

  // Start the first scene once the player scrolls into view (never with reduced motion).
  if (!reduceMotion && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !started) {
        started = true;
        play();
        io.disconnect();
      }
    }, { threshold: 0.45 });
    io.observe(root.querySelector(".lanes"));
  }
}

initScenes();
