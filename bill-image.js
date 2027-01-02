// Rent / water bill as a picture, drawn on the phone (nothing is uploaded).
// drawBill(b) returns a canvas. b = {
//   title, month,
//   rent:  [[label, value, strong]] or null,   rows of the blue box
//   water: [[label, value, strong]] or null,   rows of the green box
//   total, totalLabel,
//   pay, ebill,   own text for the two boxes at the bottom (undefined = standard text, "" = no box)
//   notes }       extra lines, shown in a box of their own
// billFromText(b, was, now) returns b changed the way the message was edited.
(() => {
  const W = 1254, NAVY = "#04305f", INK = "#0b1b3f", RED = "#cc0808";
  const FONT = "'Plus Jakarta Sans','Noto Sans',Arial,sans-serif";

  function box(c, x, y, w, h, r, fill) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    c.fillStyle = fill; c.fill();
  }
  // One line that shrinks until it fits `max`
  function text(c, t, x, y, size, max, color, weight = 700, align = "left") {
    c.fillStyle = color; c.textAlign = align; c.textBaseline = "middle";
    do c.font = `${weight} ${size}px ${FONT}`; while (c.measureText(t).width > max && --size > 14);
    c.fillText(t, x, y);
    return c.measureText(t).width;
  }
  function shape(c, x, y, k, parts) {   // parts: [svg path, fill, stroke, line width]
    c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = c.lineJoin = "round";
    parts.forEach(([d, fill, stroke, lw]) => {
      const p = new Path2D(d);
      if (fill) { c.fillStyle = fill; c.fill(p); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(p); }
    });
    c.restore();
  }
  const bar = (c, x, y, h, color, w = 4) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

  const HOUSE = [
    ["M8 182h206a8 8 0 0 1 0 16H8a8 8 0 0 1 0-16z", "#8cc924"],
    ["M35 56c20 0 32 20 32 42s-12 38-32 38S3 120 3 98s12-42 32-42z", "#9ad62b"],
    ["M35 190V126", null, "#7a4a1d", 6],
    ["M172 20h22v46h-22z", "#2f80ed"],
    ["M64 82l66-60 74 62v104H64z", "#ffffff"],
    ["M48 92l80-72 88 74", null, "#2f86f2", 17],
    ["M104 104h24v24h-24zM134 104h24v24h-24zM104 134h24v24h-24zM134 134h24v24h-24z", "#1f5fae"]
  ];
  const RENT = [["M112 14h20v34h-20z", "#0b5cc4"], ["M80 6L160 70H146V140a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V70H0z", "#0b5cc4"]];
  const DROP = [
    ["M0 150a80 24 0 1 0 160 0a80 24 0 1 0-160 0", null, "#1b8fe0", 5],
    ["M26 146a54 15 0 1 0 108 0a54 15 0 1 0-108 0", null, "#1b8fe0", 5],
    ["M80 0C98 38 134 66 134 100a54 54 0 0 1-108 0C26 66 62 38 80 0z", "#0d93e8"],
    ["M42 92c-3 16 4 28 14 33 5 2 7-3 4-7-7-8-9-16-9-25 0-7-8-8-9-1z", "#a9dcff"]
  ];
  const BAG = [["M34 6c10 6 14-6 28-6s18 12 28 6c6-2 8 4 4 9L82 32H42L30 15c-4-5-2-11 4-9z", NAVY],
    ["M42 38h40c26 20 42 46 42 68 0 20-14 28-62 28S0 126 0 106c0-22 16-48 42-68z", NAVY]];
  const PHONE = [["M12 0h90a12 12 0 0 1 12 12v176a12 12 0 0 1-12 12H12a12 12 0 0 1-12-12V12A12 12 0 0 1 12 0z", NAVY],
    ["M8 18h98v150H8z", "#ffffff"], ["M50 184a7 7 0 1 0 14 0a7 7 0 1 0-14 0", "#ffffff"], ["M42 9h30", null, "#5f86b3", 4]];
  const EBILL = [["M10 2h126a8 8 0 0 1 8 8v186a8 8 0 0 1-8 8H10a8 8 0 0 1-8-8V10a8 8 0 0 1 8-8z", "#fff0b8", "#e79a0c", 6],
    ["M80 84L50 122h20l-9 28 34-40H74z", "#f29a0b"], ["M24 160h98M24 180h42M82 180h40", null, "#eda52b", 6]];

  // Rows with label, colon and value. colon = x of the ":"
  function rows(c, list, y, h, colon) {
    const step = h / list.length;
    list.forEach(([label, value, strong], i) => {
      const cy = y + step * (i + .5);
      text(c, label, 288, cy, 41, colon - 312, INK);
      text(c, ":", colon, cy, 41, 30, INK);
      text(c, value, colon + 38, cy, strong ? 56 : 42, 1212 - colon - 38, strong ? RED : INK, strong ? 800 : 700);
    });
  }

  // Lines of `t` at most `max` wide in the current font; a word longer than a line is cut
  function wrap(c, t, max) {
    const out = [];
    t.split("\n").forEach(part => {
      let line = "";
      part.split(/\s+/).filter(Boolean).forEach(word => {
        if (line && c.measureText(line + " " + word).width <= max) { line += " " + word; return; }
        if (line) out.push(line);
        line = "";
        for (const ch of word) {
          if (line && c.measureText(line + ch).width > max) { out.push(line); line = ""; }
          line += ch;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }
  // Wrapped text centred on cy, shrunk until it fits the height
  function para(c, t, x, cy, max, height, size) {
    let l;
    do { c.font = `700 ${size}px ${FONT}`; l = wrap(c, t, max); } while (l.length * size * 1.35 > height && --size > 14);
    l.forEach((s, i) => text(c, s, x, cy + (i - (l.length - 1) / 2) * size * 1.35, size, max + 2, INK));
  }

  // ── Edited message to picture ──
  // was = the message as the app wrote it, now = as the user left it. Lines that did not
  // change keep their place and look; a changed line changes its row, a deleted line
  // removes it, a new "name: amount" line becomes a row and any other new line a note.
  // Rows of b carry the name(s) of their message line as 4th item.
  const plain = s => s.replace(/\*([^*]+)\*/g, "$1").trim();
  function readMessage(msg) {
    const m = { head: [], items: [], other: [], total: null, foot: [] };
    let started = false;
    msg.split("\n").map(s => s.trim()).filter(Boolean).forEach(raw => {
      const s = plain(raw), kv = s.match(/^([^:]+?)\s*:\s*(.*\d.*)$/);
      if (m.total) m.foot.push(s);
      else if (kv && /total/i.test(kv[1])) m.total = { label: kv[1], value: kv[2] };
      else if (kv) { started = true; m.items.push({ label: kv[1], value: kv[2] }); }
      else if (/^(meter reading|amount)$/i.test(s)) started = true;
      else if (started) m.other.push(s);
      else m.head.push({ s, bold: /^\*.*\*$/.test(raw) });
    });
    return m;
  }

  window.billFromText = function (b, was, now) {
    if (now.trim() === was.trim() || !now.trim()) return b;
    const o = readMessage(was), n = readMessage(now), out = { ...b, notes: [] };

    // Heading: "Title - Month"
    const headOf = m => m.head.find(x => x.bold) || (m.head.length > 1 ? m.head[m.head.length - 1] : null);
    const oh = headOf(o), nh = headOf(n);
    if (nh && nh.s !== oh.s) {   // no heading left: the picture keeps the standard one
      const cut = s => { const k = s.match(/^(.*\S)\s+[-–—]\s+(.+)$/); return k ? [k[1], k[2]] : [s, ""]; };
      const [t, mon] = cut(nh.s);
      out.title = t;
      if (mon !== cut(oh.s)[1]) out.month = mon;
    }
    n.head.forEach(x => { if (x !== nh && !o.head.some(y => y.s === x.s)) out.notes.push(x.s); });

    // Pair every old line with its new one: same name first, then same amount
    const used = new Set(), pair = new Map();
    ["label", "value"].forEach(k => o.items.forEach(x => {
      if (pair.has(x)) return;
      const y = n.items.find(z => !used.has(z) && z[k] === x[k]);
      if (y) { pair.set(x, y); used.add(y); }
    }));
    const drawn = new Set();   // new lines already in the picture
    const find = name => { const x = o.items.find(i => i.label === name); return { x, y: pair.get(x) }; };
    const redo = list => list && list.map(row => {
      const [label, value, strong, src] = row;
      if (!src) return row;
      if (Array.isArray(src)) {   // meter reading: two lines in one row
        const two = src.map(find);
        two.forEach(t => t.y && drawn.add(t.y));
        const v = two.filter(t => t.y).map(t => t.y.value).join(" – ");
        return v ? [label, v, strong, src] : null;
      }
      const { x, y } = find(src);
      if (!y) return null;
      const same = y.value === x.value;
      if (!same && drawn.has(y)) return null;   // "Already Paid" of both boxes: a new amount is shown once
      drawn.add(y);
      return [y.label === x.label ? label : y.label, same ? value : (/^−/.test(value) ? "− " : "") + y.value.replace(/^[-−]\s*/, /^−/.test(value) ? "" : "$&"), strong, src];
    }).filter(Boolean);
    out.rent = redo(b.rent); out.water = redo(b.water);

    // New lines, and changed lines the picture normally leaves out ("Used")
    n.items.forEach(y => {
      if (drawn.has(y) || o.items.some(x => x.label === y.label && x.value === y.value)) return;
      let to = /water|meter|litre|liter/i.test(y.label + y.value) ? "water" : "rent";
      if (!b[to]) to = to === "rent" ? "water" : "rent";
      out[to] = (out[to] || []).filter(r => r[3]).concat([[y.label, y.value, false, y.label]]);
    });
    ["rent", "water"].forEach(k => { if (out[k] && !out[k].length) out[k] = null; });
    n.other.forEach(s => { if (!o.other.includes(s)) out.notes.push(s); });

    out.total = n.total ? n.total.value : "";
    if (n.total) out.totalLabel = n.total.label;

    // Below the total: electricity box, how-to-pay box, the rest are notes.
    // Without a total line the same sentences are found in `other`.
    const foot = n.foot.concat(n.total ? [] : n.other), isE = s => /electric/i.test(s), isPay = s => !isE(s) && /\b(upi|cash|pay|gpay|phonepe|paytm)\b/i.test(s);
    const slot = (key, test, room) => {
      const old = o.foot.filter(test), mine = foot.filter(test), keep = [];
      let len = 0;
      mine.forEach(s => { if (!keep.length || len + s.length <= room) { keep.push(s); len += s.length; } else out.notes.push(s); });
      if (keep.join("\n") !== old.join("\n")) out[key] = keep.join("\n");
    };
    slot("pay", isPay, 110); slot("ebill", isE, 220);
    const boxed = s => isE(s) || isPay(s);
    if (!n.total) out.notes = out.notes.filter(s => !boxed(s) || !foot.includes(s));
    foot.forEach(s => { if (!boxed(s) && !o.foot.includes(s) && !out.notes.includes(s)) out.notes.push(s); });
    if (!n.total) out.notes = out.notes.filter(s => !o.foot.includes(s));
    return out;
  };

  window.drawBill = function (b) {
    const rh = b.rent ? Math.max(184, 62 + b.rent.length * 71) : 0, wh = b.water ? Math.max(204, 40 + b.water.length * 71) : 0;
    const cv = document.createElement("canvas"), c = cv.getContext("2d");
    c.font = `700 40px ${FONT}`;
    const notes = b.notes && b.notes.length ? wrap(c, b.notes.join("\n"), 1130) : [], nh = notes.length && notes.length * 56 + 52;
    const hasPay = b.pay !== "", hasE = b.ebill !== "", hasTotal = !!b.total;
    const H = 264 + (rh && rh + 18) + (wh && wh + 18) + (hasTotal ? 162 + 26 : 0) + (hasPay || hasE ? 260 + 16 : 0) + (nh && nh + 16);
    cv.width = W; cv.height = H;   // also resets the context
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);

    // Heading
    box(c, 14, 14, 1226, 232, 38, NAVY);
    shape(c, 62, 34, 1, HOUSE);
    bar(c, 330, 42, 180, "#ffffff", 6);
    text(c, b.title, 785, b.month ? 90 : 130, 92, 830, "#ffffff", 800, "center");
    if (b.month) {
      const mw = text(c, `– ${b.month} –`, 785, 182, 68, 520, "#ffe000", 800, "center");
      c.fillStyle = "#5fb0ff";
      [[392, 785 - mw / 2 - 24], [785 + mw / 2 + 24, 1180]].forEach(([a, z]) => c.fillRect(a, 180, Math.max(0, z - a), 4));
    }

    let y = 264;
    if (b.rent) {
      box(c, 16, y, 1222, rh, 30, "#d6ebff");
      shape(c, 45, y + rh / 2 - 74, 1, RENT);
      text(c, "RENT", 125, y + rh / 2 + 24, 38, 120, "#ffffff", 800, "center");
      bar(c, 242, y + 30, rh - 60, NAVY);
      rows(c, b.rent, y + 26, rh - 52, 935);
      y += rh + 18;
    }
    if (b.water) {
      box(c, 16, y, 1222, wh, 30, "#e3f5e1");
      shape(c, 46, y + wh / 2 - 88, 1, DROP);
      bar(c, 242, y + 26, wh - 52, NAVY);
      rows(c, b.water, y + 18, wh - 36, 775);
      y += wh + 18;
    }

    // Total
    if (hasTotal) {
      box(c, 16, y, 1222, 162, 30, "#ffe47c");
      shape(c, 88, y + 14, 1, BAG);
      text(c, "₹", 150, y + 106, 62, 80, "#ffffff", 800, "center");
      text(c, b.totalLabel || "Total Payable", 288, y + 84, 68, 480, INK, 800);
      text(c, ":", 800, y + 84, 62, 30, INK);
      text(c, b.total, 1204, y + 84, 88, 360, RED, 800, "right");
      y += 162 + 26;
    }

    // How to pay + electricity bill; one alone takes the full width
    if (hasPay) {
      const w = hasE ? 536 : 1222;
      box(c, 16, y, w, 260, 30, "#ddd6fb");
      shape(c, 62, y + 30, 1, PHONE);
      text(c, "UPI", 119, y + 124, 40, 80, NAVY, 800, "center");
      bar(c, 212, y + 40, 180, NAVY);
      if (b.pay) para(c, b.pay, 244, y + 130, w - 246, 216, 42);
      else ["Pay Via UPI", "Or Cash."].forEach((t, i) => text(c, t, 244, y + 98 + i * 64, 42, 290, INK));
    }
    if (hasE) {
      const x = hasPay ? 567 : 16;
      box(c, x, y, 1238 - x, 260, 30, "#c9f1e5");
      shape(c, x + 39, y + 27, 1, EBILL);
      ["ELECTRICITY", "BILL"].forEach((t, i) => text(c, t, x + 112, y + 62 + i * 27, 21, 122, NAVY, 800, "center"));
      bar(c, x + 216, y + 30, 200, NAVY);
      if (b.ebill) para(c, b.ebill, x + 251, y + 130, 1214 - x - 251, 220, 36);
      else ["Collect the electricity", "bill from my home and", "pay before the due date", "to avoid disconnection."]
        .forEach((t, i) => text(c, t, x + 251, y + 54 + i * 51, 36, 396, INK));
    }
    if (hasPay || hasE) y += 260 + 16;

    if (nh) {
      box(c, 16, y, 1222, nh, 30, "#eef1f6");
      notes.forEach((t, i) => text(c, t, 62, y + 26 + 28 + i * 56, 40, 1132, INK));
    }
    return cv;
  };
})();
