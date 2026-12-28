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
    const paragraphs = String(text || '').split(/\n/);
    const lines = [];
    paragraphs.forEach((para, pi) => {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) {
        if (pi < paragraphs.length - 1) lines.push('');
        return;
      }
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const next = line + ' ' + words[i];
        if (ctx.measureText(next).width <= maxW) line = next;
        else { lines.push(line); line = words[i]; }
      }
      lines.push(line);
    });
    return lines;
  }

  function paragraphCount(text) {
    return String(text || '').split(/\n/).length;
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
    const leading = st.linePx || ((st.leading || 1.25) * (st.size || 36));
    const paras = Math.max(0, paragraphCount(value) - 1);
    const block = lines.length * leading + paras * (st.para || 0);
    let top = y;
    if (st.valign === 'bottom') top = y + Math.max(0, (h || block) - block);
    else if (st.valign !== 'top') top = y + Math.max(0, ((h || block) - block) / 2);
    const widest = lines.reduce((m, line) => Math.max(m, ctx.measureText(line || ' ').width), 0);
    let cursor = top;
    const rawParas = value.split(/\n/);
    let lineIndex = 0;
    rawParas.forEach((para, pi) => {
      const chunk = wrapLines(ctx, para, Math.max(20, w));
      const use = chunk.length ? chunk : [''];
      use.forEach((line) => {
        if (line) drawLine(ctx, line, x, cursor + leading / 2, w, st);
        cursor += leading;
        lineIndex += 1;
      });
      if (pi < rawParas.length - 1) cursor += st.para || 0;
    });
    ctx.globalAlpha = 1;
    return { overflow: widest > w + 1 || block > (h || block) + 1, lines: lines.length, block, width: widest };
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
    const padT = Math.max(0, box.padT || 0);
    const padR = Math.max(0, box.padR || 0);
    const padB = Math.max(0, box.padB || 0);
    const padL = Math.max(0, box.padL || 0);
    const innerW = Math.max(8, box.w - padL - padR);
    const innerH = Math.max(8, box.h - padT - padB);
    const s = Math.min(innerW, innerH);
    const x = box.x + padL + (innerW - s) / 2;
    const y = box.y + padT + (innerH - s) / 2;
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
    const rowH = Math.ceil(Math.max(block, (section.bullets.size || 18) + 8) + 10 + (st.para || 0));
    return { lines, leading, block, rowH, maxW, textLeft, textRight, st: Object.assign({}, st, { linePx: leading }) };
  }

  function itemBand(ctx, state, key, boxes) {
    const items = C.visibleItems(state[key]);
    const box = boxes[key];
    const section = state.sections[key];
    const top = box.y + box.padT + section.headToItems;
    const bottom = box.y + box.h - box.padB;
    const rows = items.map((it) => measureItem(ctx, it, box, section));
    const rowsH = rows.reduce((sum, row) => sum + row.rowH, 0);
    const gap = C.fitGap(section.itemGap, rowsH, rows.length, Math.max(0, bottom - top));
    let y = top;
    const placed = rows.map((row, i) => {
      const slot = { row, y, h: row.rowH };
      y += row.rowH + (i < rows.length - 1 ? gap : 0);
      return slot;
    });
    return { items, box, section, top, placed, gap, overflow: y > bottom + 2 || box.y + box.h > C.FOOTER_TOP - 8 };
  }

  function drawSection(ctx, state, key, boxes) {
    const show = key === 'conditions' ? state.showConditions : state.showBenefits;
    if (!show) return false;
    const box = boxes[key];
    const head = boxes[key === 'conditions' ? 'condHead' : 'benHead'];
    const headStyle = state.styles[key === 'conditions' ? 'condHead' : 'benHead'];
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, C.W, C.H);
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.clip('evenodd');
    ctx.shadowColor = 'rgba(30, 40, 70, 0.28)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#E7EBF0';
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = fillFor(ctx, box.fill, box.fillGrad, box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 0.55;
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.98)';
    ctx.lineWidth = 2.6;
    roundRect(ctx, box.x + 1.4, box.y + 1.4, box.w - 2.8, box.h - 2.8, Math.max(0, box.radius - 1));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(198, 206, 218, 0.92)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, box.x + 0.4, box.y + 0.4, box.w - 0.8, box.h - 0.8, box.radius);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = fillFor(ctx, head.fill, head.fillGrad, head.x, head.y, head.w, head.h);
    roundRect(ctx, head.x, head.y, head.w, head.h, head.radius);
    ctx.fill();
    ctx.restore();
    drawText(ctx, key === 'conditions' ? 'الشروط' : 'المميزات', head.x + head.padL, head.y + head.padT, head.w - head.padL - head.padR, head.h - head.padT - head.padB, headStyle);

    const band = itemBand(ctx, state, key, boxes);
    ctx.save();
    roundRect(ctx, box.x, box.y, box.w, box.h, box.radius);
    ctx.clip();
    band.placed.forEach((slot, i) => {
      const it = band.items[i];
      const dx = it.dx || 0;
      const dy = it.dy || 0;
      const st = slot.row.st;
      let textTop = slot.y + dy;
      if (st.valign === 'bottom') textTop = slot.y + dy + Math.max(0, slot.h - slot.row.block);
      else if (st.valign !== 'top') textTop = slot.y + dy + Math.max(0, (slot.h - slot.row.block) / 2);
      const cy = slot.y + dy + slot.h / 2;
      const bulletX = box.x + box.w - box.padR - (band.section.bullets.size / 2) + dx;
      drawBullet(ctx, bulletX, cy, band.section.bullets);
      drawText(ctx, it.text, slot.row.textLeft + dx, textTop, slot.row.maxW, slot.row.block, Object.assign({}, st, { valign: 'top', linePx: slot.row.leading }));
    });
    ctx.restore();
    return band.overflow;
  }

  function fitAutoSections(ctx, state, boxes) {
    ['conditions', 'benefits'].forEach((key) => {
      if (!(key === 'conditions' ? state.showConditions : state.showBenefits)) return;
      const box = boxes[key];
      if (!box.auto) return;
      const band = itemBand(ctx, state, key, boxes);
      const last = band.placed[band.placed.length - 1];
      const contentBottom = last ? last.y + last.h : band.top;
      const need = Math.ceil(contentBottom - box.y + box.padB);
      const maxH = Math.max(120, C.FOOTER_TOP - 18 - box.y);
      box.h = Math.min(maxH, Math.max(598, need));
      C.clampBox(box);
    });
  }

  function laidOut(state, ctx) {
    const boxes = C.layoutBoxes(state);
    if (ctx) {
      fitAutoText(ctx, state, boxes);
      fitAutoSections(ctx, state, boxes);
    }
    return boxes;
  }

  function measuredOverflow(state, ctx) {
    const boxes = laidOut(state, ctx);
    const notes = [];
    [['conditions', 'الشروط'], ['benefits', 'المميزات']].forEach(([key, label]) => {
      if (!(key === 'conditions' ? state.showConditions : state.showBenefits)) return;
      const band = itemBand(ctx, state, key, boxes);
      if (band.overflow) notes.push(label);
    });
    if (state.showJob && String(state.jobTitle || '').split('\n').some((line) => line.length > 22)) notes.push('المسمى الوظيفي');
    if (state.showEmail && String(state.email || '').length > 28) notes.push('البريد الإلكتروني');
    return notes;
  }

  function hitTest(state, x, y, ctx) {
    const boxes = laidOut(state, ctx);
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
        const sectionBox = boxes[key];
        const y0 = slot.y + (band.items[i].dy || 0);
        const x0 = sectionBox.x + (band.items[i].dx || 0);
        if (y >= y0 && y <= y0 + slot.h && x >= x0 && x <= x0 + sectionBox.w) return band.items[i].id;
      }
      return key;
    }
    return null;
  }

  function selectedBox(state, boxes, id, ctx) {
    if (!boxes) boxes = laidOut(state, ctx);
    if (boxes[id]) return boxes[id];
    const hit = C.findItem(state, id);
    if (!hit) return null;
    const box = boxes[hit.key];
    if (!ctx) return box;
    const band = itemBand(ctx, state, hit.key, boxes);
    const i = band.items.findIndex((it) => it.id === id);
    if (i < 0) return box;
    const slot = band.placed[i];
    const it = band.items[i];
    return { x: box.x + 8 + (it.dx || 0), y: slot.y + (it.dy || 0), w: box.w - 16, h: slot.h, radius: 12 };
  }

  function render(ctx, state, assets) {
    const boxes = laidOut(state, ctx);
    ctx.clearRect(0, 0, C.W, C.H);
    if (assets && assets.base) ctx.drawImage(assets.base, 0, 0, C.W, C.H);
    else {
      ctx.fillStyle = '#F4F4F4';
      ctx.fillRect(0, 0, C.W, C.H);
    }
    let overflow = measuredOverflow(state, ctx);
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
      const drawn = drawText(ctx, state.email, b.x + b.padL, b.y + b.padT, b.w - b.padL - b.padR, b.h - b.padT - b.padB, state.styles.email);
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

  function fitAutoText(ctx, state, boxes) {
    const measure = (text, st, box) => {
      applyFont(ctx, st);
      const lines = wrapLines(ctx, text, 4000);
      const width = lines.reduce((m, line) => Math.max(m, ctx.measureText(line || ' ').width), 0);
      const leading = (st.leading || 1.25) * (st.size || 36);
      const paras = Math.max(0, String(text || '').split(/\n/).length - 1);
      ctx.globalAlpha = 1;
      return { width, height: Math.max(leading, lines.length * leading + paras * (st.para || 0)) };
    };
    if (state.showJob && boxes.job.auto) {
      const m = measure(state.jobTitle, state.styles.job, boxes.job);
      const right = boxes.job.x + boxes.job.w;
      C.fitTextBox(boxes.job, m.width, m.height);
      boxes.job.x = Math.round(right - boxes.job.w);
      C.clampBox(boxes.job);
    }
    [['condHead', 'الشروط', state.showConditions], ['benHead', 'المميزات', state.showBenefits]].forEach(([key, label, show]) => {
      if (!show || !boxes[key].auto) return;
      const m = measure(label, state.styles[key], boxes[key]);
      const cx = boxes[key].x + boxes[key].w / 2;
      C.fitTextBox(boxes[key], m.width, m.height);
      boxes[key].x = Math.round(cx - boxes[key].w / 2);
      C.clampBox(boxes[key]);
    });
    if (state.showEmail && boxes.email.auto) {
      const m = measure(state.email, state.styles.email, boxes.email);
      const right = boxes.email.x + boxes.email.w;
      C.fitTextBox(boxes.email, m.width, m.height);
      boxes.email.x = Math.round(right - boxes.email.w);
      C.clampBox(boxes.email);
    }
  }

  root.ZadThameenJobRender = { render, hitTest, makeMatrix, roundRect, selectedBox, itemBand, fitAutoText, laidOut, measuredOverflow };
})(typeof globalThis !== 'undefined' ? globalThis : this);
