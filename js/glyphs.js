(() => {
  const SHAPES = [
    "fa-bahai",
    "fa-certificate",
    "fa-virus",
    "fa-snowflake",
    "fa-atom",
    "fa-sun",
    "fa-asterisk",
    "fa-dharmachakra",
  ];
  const GRID = 44;
  const OUT = 15;
  const SECONDS = 3.2;
  const FRAME_MS = 33;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function glyphChar(cls) {
    const probe = document.createElement("i");
    probe.className = `fa-solid ${cls}`;
    probe.style.cssText =
      "position:absolute;visibility:hidden;pointer-events:none";
    document.body.append(probe);
    const raw = getComputedStyle(probe, "::before").content;
    probe.remove();
    const text = raw.replace(/^["']|["']$/g, "");
    return text && text !== "none" && text !== "normal" ? text : null;
  }

  function distanceField(inside) {
    const field = new Float32Array(GRID * GRID);
    const reach = 9;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const here = inside[y * GRID + x];
        let best = reach;
        for (let dy = -reach; dy <= reach; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= GRID) continue;
          for (let dx = -reach; dx <= reach; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= GRID) continue;
            if (inside[yy * GRID + xx] !== here) {
              const d = Math.hypot(dx, dy);
              if (d < best) best = d;
            }
          }
        }
        field[y * GRID + x] = here ? best : -best;
      }
    }
    return field;
  }

  async function buildFields() {
    await document.fonts.load('900 36px "Font Awesome 6 Free"');
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GRID;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const fields = [];
    SHAPES.forEach((cls) => {
      const ch = glyphChar(cls);
      if (!ch) return;
      ctx.clearRect(0, 0, GRID, GRID);
      ctx.fillStyle = "#fff";
      ctx.font = '900 34px "Font Awesome 6 Free"';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ch, GRID / 2, GRID / 2 + 1);
      const data = ctx.getImageData(0, 0, GRID, GRID).data;
      const inside = new Uint8Array(GRID * GRID);
      for (let i = 0; i < inside.length; i++)
        inside[i] = data[i * 4 + 3] > 127 ? 1 : 0;
      if (inside.some((v) => v)) fields.push(distanceField(inside));
    });
    return fields;
  }

  function sample(field, u, v) {
    const x = clamp(u * GRID - 0.5, 0, GRID - 1.001);
    const y = clamp(v * GRID - 0.5, 0, GRID - 1.001);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const i = y0 * GRID + x0;
    return (
      field[i] * (1 - fx) * (1 - fy) +
      field[i + 1] * fx * (1 - fy) +
      field[i + GRID] * (1 - fx) * fy +
      field[i + GRID + 1] * fx * fy
    );
  }

  function makeCanvas() {
    const canvas = document.createElement("canvas");
    canvas.className = "glyph";
    const px = Math.round(OUT * Math.min(devicePixelRatio || 1, 2) * 2);
    canvas.width = canvas.height = px;
    canvas.dataset.phase = String(Math.random() * 6);
    return canvas;
  }

  async function start() {
    const fields = await buildFields();
    if (fields.length < 2) return;

    const canvases = [];
    document.querySelectorAll(".window-title").forEach((title) => {
      if (title.querySelector(".glyph")) return;
      const canvas = makeCanvas();
      title.prepend(canvas);
      canvases.push(canvas);
    });
    document.querySelectorAll(".capsule__kind .dotsq").forEach((mark) => {
      const canvas = makeCanvas();
      mark.replaceWith(canvas);
      canvases.push(canvas);
    });

    const contexts = new Map(canvases.map((c) => [c, c.getContext("2d")]));
    const colors = new Map();
    let nextColor = 0;
    let last = 0;

    const frame = (now) => {
      requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      last = now;
      const refresh = now > nextColor;
      if (refresh) nextColor = now + 600;

      canvases.forEach((canvas) => {
        if (!canvas.isConnected || canvas.offsetParent === null) return;
        if (refresh || !colors.has(canvas)) {
          const m = getComputedStyle(canvas).color.match(/[\d.]+/g) ?? [
            120, 230, 130,
          ];
          colors.set(canvas, m.slice(0, 3).map(Number));
        }
        const [r, g, b] = colors.get(canvas);
        const size = canvas.width;
        const ctx = contexts.get(canvas);
        const image = ctx.createImageData(size, size);
        const phase = Number(canvas.dataset.phase);
        const t = now / 1000 / SECONDS + phase;
        const i = Math.floor(t) % fields.length;
        const a = fields[i];
        const b2 = fields[(i + 1) % fields.length];
        const c2 = fields[(i + 2) % fields.length];
        const u = t - Math.floor(t);
        const wa = ((1 - u) * (1 - u)) / 2;
        const wb = (-2 * u * u + 2 * u + 1) / 2;
        const wc = (u * u) / 2;
        const angle = t * 0.7;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const nx = x / size - 0.5;
            const ny = y / size - 0.5;
            const su = nx * cos - ny * sin + 0.5;
            const sv = nx * sin + ny * cos + 0.5;
            const d =
              (wa * sample(a, su, sv) +
                wb * sample(b2, su, sv) +
                wc * sample(c2, su, sv)) *
              1.1;
            const alpha = clamp(d + 0.5, 0, 1);
            const p = (y * size + x) * 4;
            image.data[p] = r;
            image.data[p + 1] = g;
            image.data[p + 2] = b;
            image.data[p + 3] = alpha * 255;
          }
        }
        ctx.putImageData(image, 0, 0);
      });
    };
    requestAnimationFrame(frame);
  }

  start();
})();
