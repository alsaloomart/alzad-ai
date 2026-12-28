/* رسم قالب إعلان وظيفي على كانفاس 1440×2560. العربية تُرسم كلمة كاملة حتى لا ينكسر الوصل. */
(function (root) {
  'use strict';
  const C = root.ZadThameenJobCore;
  if (!C) return;

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillFor(ctx, fill, grad, x, y, w, h) {
    if (grad && root.ZadColorFX) return root.ZadColorFX.gradient(ctx, x, y, w, h, grad.ang || 0, (grad.span == null ? 58 : grad.span) / 100);
    return fill;
  }

  function applyFont(ctx, st) {
    ctx.font = (st.weight || 700) + ' ' + (st.size || 36) + 'px "' + (st.font || C.FONT) + '"';
    ctx.direction = st.dir === 'ltr' ? 'ltr' : 'rtl';
    ctx.textAlign = st.align === 'left' ? 'left' : st.align === 'center' ? 'center' : 'right';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = Math.max(0, Math.min(1, (st.opacity == null ? 100 : st.opacity) / 100));
    ctx.fillStyle = st.color || '#1E2859';
  }

  function wrapLines(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = line + ' ' + words[i];
      if (ctx.measureText(next).width <= maxW) line = next;
      else { lines.push(line); line = words[i]; }
    }
    lines.push(line);
    return lines;
  }

  function drawLine(ctx, value, x, y, w, st) {
    const tracking = Number(st.tracking) || 0;
    const arabic = /[\u0600-\u06FF]/.test(value);
    const tx = st.align === 'left' ? x : st.align === 'center' ? x + w / 2 : x + w;
    if (tracking && arabic) {
      const words = value.split(/(\s+)/);
      const widths = words.map((wd) => ctx.measureText(wd).width);
      const extra = tracking * Math.max(0, words.filter((wd) => wd.trim()).length - 1);
      const total = widths.reduce((a, b) => a + b, 0) + extra;
      let cursor = st.align === 'left' ? x + total : st.align === 'center' ? x + (w - total) / 2 + total : x + w;
      ctx.textAlign = 'right';
      words.forEach((wd, i) => {
        ctx.fillText(wd, cursor, y);
        cursor -= widths[i] + (wd.trim() ? tracking : 0);
      });
      ctx.textAlign = st.align === 'left' ? 'left' : st.align === 'center' ? 'center' : 'right';
    } else {
      if (tracking && !arabic && 'letterSpacing' in ctx) ctx.letterSpacing = tracking + 'px';
      ctx.fillText(value, tx, y);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
  }

  function drawText(ctx, text, x, y, w, h, st) {
    const value = String(text || '');
    if (!value) return { overflow: false, lines: 0 };
    applyFont(ctx, st);
    if (st.colorGrad && root.ZadColorFX) ctx.fillStyle = root.ZadColorFX.gradient(ctx, x, y, w, h || st.size, st.colorGrad.ang || 0, (st.colorGrad.span == null ? 58 : st.colorGrad.span) / 100);
    const lines = wrapLines(ctx, value, Math.max(20, w));
    const leading = (st.leading || 1.25) * (st.size || 36);
    const block = lines.length * leading;
    let top = y;
    if (st.valign === 'bottom') top = y + Math.max(0, (h || block) - block);
    else if (st.valign !== 'top') top = y + Math.max(0, ((h || block) - block) / 2);
    const widest = lines.reduce((m, line) => Math.max(m, ctx.measureText(line).width), 0);
    lines.forEach((line, i) => drawLine(ctx, line, x, top + leading * i + leading / 2, w, st));
    ctx.globalAlpha = 1;
    return { overflow: widest > w + 1 || block > (h || block) + 1, lines: lines.length, block };
  }

  function drawBullet(ctx, x, y, b) {
    const s = b.size || 18;
    ctx.save();
    ctx.fillStyle = b.colorGrad && root.ZadColorFX
      ? root.ZadColorFX.gradient(ctx, x - s / 2, y - s / 2, s, s, b.colorGrad.ang || 0, (b.colorGrad.span == null ? 58 : b.colorGrad.span) / 100)
      : (b.color || C.COLORS.orange);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(x, y, s / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(x, y - s / 2);
      ctx.lineTo(x + s / 2, y);
      ctx.lineTo(x, y + s / 2);
      ctx.lineTo(x - s / 2, y);
      ctx.closePath();
      ctx.fill();
    } else {
      roundRect(ctx, x - s / 2, y - s / 2, s, s, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  const QR_SLOT = { x: 118, y: 2202, w: 266, h: 252 };
  const FOOTER_GREEN = '#5F8671';

  function qrAtDefault(box) {
    const d = C.defaultState().boxes.qr;
    return Math.abs(box.x - d.x) < 1.5 && Math.abs(box.y - d.y) < 1.5 && Math.abs(box.w - d.w) < 1.5 && Math.abs(box.h - d.h) < 1.5;
  }

  function coverQrSlot(ctx) {
    ctx.save();
    ctx.fillStyle = FOOTER_GREEN;
    ctx.fillRect(QR_SLOT.x, QR_SLOT.y, QR_SLOT.w, QR_SLOT.h);
    ctx.restore();
  }

  function drawQrFrame(ctx, box) {
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 250, 244, 0.96)';
    ctx.lineWidth = 2.4;
    roundRect(ctx, box.x + 1.2, box.y + 1.2, box.w - 2.4, box.h - 2.4, Math.max(8, (box.radius || 36) - 1));
    ctx.stroke();
    ctx.restore();
  }

  function drawQr(ctx, box, qrImg, matrix) {
    const pad = Math.max(10, box.padT || 14);
    const s = Math.min(box.w, box.h) - pad * 2;
    const x = box.x + (box.w - s) / 2;
    const y = box.y + (box.h - s) / 2;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, y, s, s, 8);
    ctx.fill();
    if (qrImg) {
      ctx.drawImage(qrImg, x, y, s, s);
    } else if (matrix) {
      const n = matrix.length;
      const quiet = 4;
      const cell = s / (n + quiet * 2);
      ctx.fillStyle = '#111111';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (matrix[r][c]) ctx.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, cell + 0.35, cell + 0.35);
      }
    }
    ctx.restore();
  }

  function makeMatrix(link) {
    const qrcode = root.qrcode;
    if (!qrcode || !link) return null;
    try {
      const q = qrcode(0, 'M');
      q.addData(String(link));
      q.make();
      const n = q.getModuleCount();
      const m = [];
      for (let r = 0; r < n; r++) {
        m[r] = [];
        for (let c = 0; c < n; c++) m[r][c] = q.isDark(r, c);
      }
      return m;
    } catch (e) {
      return null;
    }
  }

  function measureItem(ctx, it, box, section) {
    const st = it.style || C.textStyle();
    applyFont(ctx, st);
    const textRight = box.x + box.w - box.padR - section.bullets.size - section.bullets.gap;
    const textLeft = box.x + box.padL;
    const maxW = Math.max(20, textRight - textLeft);
    const lines = wrapLines(ctx, it.text, maxW);
    const leading = (st.leading || 1.25) * (st.size || 32);
    const block = Math.max(leading, lines.length * leading);
    return { lines, leading, block, rowH: Math.ceil(block + (st.para || 0)), maxW, textLeft, textRight, st };
  }

  function itemBand(ctx, state, key, boxes) {
    const items = C.visibleItems(state[key]);
    const box = boxes[key];
    const section = state.sections[key];
    const top = box.y + box.padT + section.headToItems;
    const bottom = box.y + box.h - box.padB;
    const rows = items.map((it) => measureItem(ctx, it, box, section));
    let y = top;
    const placed = rows.map((row, i) => {
      const slot = { row, y, h: row.rowH };
      y += row.rowH + (i < rows.length - 1 ? section.itemGap : 0);
      return slot;
    });
    return { items, box, section, top, placed, overflow: y > bottom + 2 || box.y + box.h > C.FOOTER_TOP - 8 };
  }

  function drawSection(ctx, state, key, boxes) {
    const show = key === 'conditions' ? state.showConditions : state.showBenefits;
    if (!show) return false;
    const box = boxes[key];
    const head = boxes[key === 'conditions' ? 'condHead' : 'benHead'];
    const headStyle = state.styles[key === 'conditions' ? 'condHead' : 'benHead'];
    ctx.save();
    ctx.shadowColor = 'rgba(30, 40, 70, 0.12)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = fillFor(ctx, box.fill, box.fillGrad, box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 0.55;
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 2;
    roundRect(ctx, box.x + 1.2, box.y + 1.2, box.w - 2.4, box.h - 2.4, Math.max(0, box.radius - 1));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 230, 236, 0.7)';
    ctx.lineWidth = 1.25;
    roundRect(ctx, box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, box.radius);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = fillFor(ctx, head.fill, head.fillGrad, head.x, head.y, head.w, head.h);
    roundRect(ctx, head.x, head.y, head.w, head.h, head.radius);
    ctx.fill();
    ctx.restore();
    drawText(ctx, key === 'conditions' ? 'الشروط' : 'المميزات', head.x, head.y, head.w, head.h, headStyle);

    const band = itemBand(ctx, state, key, boxes);
    ctx.save();
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.clip();
    band.placed.forEach((slot, i) => {
      const it = band.items[i];
      const cy = slot.y + slot.row.block / 2 + (it.dy || 0);
      const bulletX = box.x + box.w - box.padR - (band.section.bullets.size / 2);
      drawBullet(ctx, bulletX, cy, band.section.bullets);
      const st = slot.row.st;
      drawText(ctx, it.text, slot.row.textLeft + (it.dx || 0), slot.y, slot.row.maxW, slot.row.block, Object.assign({}, st, { valign: 'top' }));
    });
    ctx.restore();
    return band.overflow;
  }

  function hitTest(state, x, y, ctx) {
    const boxes = C.layoutBoxes(state);
    const inside = (b) => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h;
    if (state.showQr && inside(boxes.qr)) return 'qr';
    if (state.showEmail && inside(boxes.email)) return 'email';
    if (state.showJob && inside(boxes.job)) return 'job';
    if (state.showConditions && inside(boxes.condHead)) return 'condHead';
    if (state.showBenefits && inside(boxes.benHead)) return 'benHead';
    for (const key of ['conditions', 'benefits']) {
      if (!(key === 'conditions' ? state.showConditions : state.showBenefits)) continue;
      if (!inside(boxes[key])) continue;
      if (!ctx) return key;
      const band = itemBand(ctx, state, key, boxes);
      for (let i = 0; i < band.placed.length; i++) {
        const slot = band.placed[i];
        const y0 = slot.y + (band.items[i].dy || 0);
        if (y >= y0 && y <= y0 + slot.h) return band.items[i].id;
      }
      return key;
    }
    return null;
  }

  function selectedBox(state, boxes, id, ctx) {
    if (boxes[id]) return boxes[id];
    const hit = C.findItem(state, id);
    if (!hit) return null;
    const box = boxes[hit.key];
    if (!ctx) return box;
    const band = itemBand(ctx, state, hit.key, boxes);
    const i = band.items.findIndex((it) => it.id === id);
    if (i < 0) return box;
    const slot = band.placed[i];
    return { x: box.x + 8, y: slot.y, w: box.w - 16, h: slot.h, radius: 12 };
  }

  function render(ctx, state, assets) {
    const boxes = C.layoutBoxes(state);
    ctx.clearRect(0, 0, C.W, C.H);
    if (assets && assets.base) ctx.drawImage(assets.base, 0, 0, C.W, C.H);
    else {
      ctx.fillStyle = '#F4F4F4';
      ctx.fillRect(0, 0, C.W, C.H);
    }
    let overflow = C.overflow(state);
    if (state.showJob) {
      const b = boxes.job;
      ctx.save();
      ctx.fillStyle = fillFor(ctx, b.fill, b.fillGrad, b.x, b.y, b.w, b.h);
      roundRect(ctx, b.x, b.y, b.w, b.h, b.radius);
      ctx.fill();
      ctx.restore();
      const drawn = drawText(ctx, state.jobTitle, b.x + b.padL, b.y + b.padT, b.w - b.padL - b.padR, b.h - b.padT - b.padB, state.styles.job);
      if (drawn.overflow) overflow = overflow.concat(['المسمى الوظيفي']);
    }
    if (drawSection(ctx, state, 'benefits', boxes)) overflow = overflow.concat(['المميزات']);
    if (drawSection(ctx, state, 'conditions', boxes)) overflow = overflow.concat(['الشروط']);
    if (state.showEmail) {
      const b = boxes.email;
      const drawn = drawText(ctx, state.email, b.x, b.y, b.w, b.h, state.styles.email);
      if (drawn.overflow) overflow = overflow.concat(['البريد الإلكتروني']);
    }
    if (!state.showQr || !qrAtDefault(boxes.qr)) coverQrSlot(ctx);
    if (state.showQr) {
      if (!qrAtDefault(boxes.qr)) drawQrFrame(ctx, boxes.qr);
      if (state.qr.image || state.qr.link) drawQr(ctx, boxes.qr, assets && assets.qrImage, assets && assets.matrix);
    }
    if (assets && assets.selected) {
      const box = selectedBox(state, boxes, assets.selected, ctx);
      if (box) {
        ctx.save();
        ctx.strokeStyle = '#951A41';
        ctx.lineWidth = 4;
        roundRect(ctx, box.x - 4, box.y - 4, box.w + 8, box.h + 8, (box.radius || 12) + 2);
        ctx.stroke();
        if (assets.handles && boxes[assets.selected]) {
          ctx.fillStyle = '#FFFFFF';
          [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].forEach(([hx, hy]) => {
            ctx.beginPath();
            ctx.arc(hx, hy, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        }
        ctx.restore();
      }
    }
    return { boxes, overflow: [...new Set(overflow)] };
  }

  root.ZadThameenJobRender = { render, hitTest, makeMatrix, roundRect, selectedBox, itemBand };
})(typeof globalThis !== 'undefined' ? globalThis : this);
