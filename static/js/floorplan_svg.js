// ===== ARCHUB - არქიტექტურული ესკიზური გეგმების CAD SVG ძრავა =====
// ხატავს რეალურ არქიტექტურულ ფორმას (L/საფეხუროვანი სილუეტი), კედლებს,
// კარებს (გაღების რკალით), ფანჯრებს/ვიტრაჟებს, კიბეებს, ავეჯს,
// ქართულ ოთახების ფართობებს (მ²) და გარე გაბარიტულ ზომებს (მ).

(function () {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const ZONE_FILLS = {
        living:   'rgba(255, 102, 51, 0.045)',
        kitchen:  'rgba(234, 179, 8, 0.055)',
        bedroom:  'rgba(59, 130, 246, 0.045)',
        bath:     'rgba(20, 184, 166, 0.075)',
        hall:     'rgba(148, 163, 184, 0.065)',
        stairs:   'rgba(148, 163, 184, 0.08)',
        terrace:  'rgba(180, 138, 86, 0.11)',
        utility:  'rgba(100, 116, 139, 0.06)',
        garage:   'rgba(71, 85, 105, 0.08)',
        office:   'rgba(168, 85, 247, 0.045)',
        basement: 'rgba(100, 116, 139, 0.075)',
        pool:     'rgba(14, 165, 233, 0.22)',
    };

    const OUTDOOR_ZONES = new Set(['terrace', 'pool']);

    function svgEl(tag, attrs = {}) {
        const el = document.createElementNS(SVG_NS, tag);
        Object.entries(attrs).forEach(([k, v]) => {
            if (v !== undefined && v !== null) el.setAttribute(k, String(v));
        });
        return el;
    }

    function fmtNum(val, fallback) {
        const num = Number(val);
        if (!Number.isFinite(num) || num <= 0) return fallback;
        return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, '');
    }

    function truncateLabel(text, maxChars) {
        const clean = String(text || '').trim();
        if (clean.length <= maxChars) return clean;
        return clean.slice(0, Math.max(4, maxChars - 1)).trimEnd() + '…';
    }

    // Subtract covered intervals [s, e] from base interval [a, b]
    function subtractIntervals(a, b, covers) {
        if (!covers.length) return [[a, b]];
        const sorted = covers
            .map(([s, e]) => [Math.max(a, s), Math.min(b, e)])
            .filter(([s, e]) => e - s > 1.5)
            .sort((p, q) => p[0] - q[0]);
        const result = [];
        let cursor = a;
        for (const [s, e] of sorted) {
            if (s > cursor + 1.5) result.push([cursor, s]);
            cursor = Math.max(cursor, e);
        }
        if (b > cursor + 1.5) result.push([cursor, b]);
        return result;
    }

    // ===== Architectural Wall / Opening Helpers =====
    function drawWindowSymbol(layer, orient, pos, start, end, isPanoramic) {
        const len = end - start;
        if (len < 16) return;
        const frac = isPanoramic ? 0.72 : 0.52;
        const winLen = Math.min(len - 10, Math.max(16, len * frac));
        const mid = (start + end) / 2;
        const s = mid - winLen / 2;
        const e = mid + winLen / 2;
        const cutW = isPanoramic ? 7.6 : 7.0;

        if (orient === 'h') {
            layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-wall-cut', 'stroke-width': cutW }));
            layer.appendChild(svgEl('line', { x1: s, y1: pos - 2.6, x2: e, y2: pos - 2.6, class: 'cad-fp-window-frame', 'stroke-width': 1 }));
            layer.appendChild(svgEl('line', { x1: s, y1: pos + 2.6, x2: e, y2: pos + 2.6, class: 'cad-fp-window-frame', 'stroke-width': 1 }));
            if (isPanoramic) {
                layer.appendChild(svgEl('line', { x1: s + 2, y1: pos - 0.8, x2: mid + 5, y2: pos - 0.8, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
                layer.appendChild(svgEl('line', { x1: mid - 5, y1: pos + 0.9, x2: e - 2, y2: pos + 0.9, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
            } else {
                layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
            }
            // Jamb ticks
            layer.appendChild(svgEl('line', { x1: s, y1: pos - 3.2, x2: s, y2: pos + 3.2, class: 'cad-fp-window-frame', 'stroke-width': 1.2 }));
            layer.appendChild(svgEl('line', { x1: e, y1: pos - 3.2, x2: e, y2: pos + 3.2, class: 'cad-fp-window-frame', 'stroke-width': 1.2 }));
        } else {
            layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-wall-cut', 'stroke-width': cutW }));
            layer.appendChild(svgEl('line', { x1: pos - 2.6, y1: s, x2: pos - 2.6, y2: e, class: 'cad-fp-window-frame', 'stroke-width': 1 }));
            layer.appendChild(svgEl('line', { x1: pos + 2.6, y1: s, x2: pos + 2.6, y2: e, class: 'cad-fp-window-frame', 'stroke-width': 1 }));
            if (isPanoramic) {
                layer.appendChild(svgEl('line', { x1: pos - 0.8, y1: s + 2, x2: pos - 0.8, y2: mid + 5, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
                layer.appendChild(svgEl('line', { x1: pos + 0.9, y1: mid - 5, x2: pos + 0.9, y2: e - 2, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
            } else {
                layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-window-glass', 'stroke-width': 1.4 }));
            }
            layer.appendChild(svgEl('line', { x1: pos - 3.2, y1: s, x2: pos + 3.2, y2: s, class: 'cad-fp-window-frame', 'stroke-width': 1.2 }));
            layer.appendChild(svgEl('line', { x1: pos - 3.2, y1: e, x2: pos + 3.2, y2: e, class: 'cad-fp-window-frame', 'stroke-width': 1.2 }));
        }
    }

    function drawGarageDoor(layer, orient, pos, start, end) {
        const len = end - start;
        if (len < 28) return;
        const doorLen = Math.min(len - 12, len * 0.72);
        const mid = (start + end) / 2;
        const s = mid - doorLen / 2;
        const e = mid + doorLen / 2;
        if (orient === 'h') {
            layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-wall-cut', 'stroke-width': 7.5 }));
            layer.appendChild(svgEl('line', { x1: s, y1: pos - 1.5, x2: e, y2: pos - 1.5, class: 'cad-fp-door-leaf', 'stroke-width': 1.4, 'stroke-dasharray': '6 3' }));
            layer.appendChild(svgEl('line', { x1: s, y1: pos + 1.5, x2: e, y2: pos + 1.5, class: 'cad-fp-door-leaf', 'stroke-width': 1.4, 'stroke-dasharray': '6 3' }));
        } else {
            layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-wall-cut', 'stroke-width': 7.5 }));
            layer.appendChild(svgEl('line', { x1: pos - 1.5, y1: s, x2: pos - 1.5, y2: e, class: 'cad-fp-door-leaf', 'stroke-width': 1.4, 'stroke-dasharray': '6 3' }));
            layer.appendChild(svgEl('line', { x1: pos + 1.5, y1: s, x2: pos + 1.5, y2: e, class: 'cad-fp-door-leaf', 'stroke-width': 1.4, 'stroke-dasharray': '6 3' }));
        }
    }

    // Draw an authentic CAD door: clean wall cut + perpendicular door leaf + 90-degree swing arc
    function drawDoorSymbol(layer, orient, pos, center, width, swingDir, isEntrance) {
        const r = Math.max(12, Math.min(26, width));
        const s = center - r / 2;
        const e = center + r / 2;
        const cutW = isEntrance ? 8.2 : 4.8;

        if (orient === 'h') {
            // Cut opening in horizontal wall at y=pos, hinge at (s, pos), latch at (e, pos), swings along y + swingDir*r
            layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-wall-cut', 'stroke-width': cutW }));
            const tipY = pos + swingDir * r;
            const sweep = swingDir > 0 ? 0 : 1;
            layer.appendChild(svgEl('line', {
                x1: s, y1: pos, x2: s, y2: tipY,
                class: isEntrance ? 'cad-fp-door-entry' : 'cad-fp-door-leaf',
                'stroke-width': isEntrance ? 2.2 : 1.6,
            }));
            layer.appendChild(svgEl('path', {
                d: `M ${e} ${pos} A ${r} ${r} 0 0 ${sweep} ${s} ${tipY}`,
                fill: 'none',
                class: isEntrance ? 'cad-fp-door-arc-entry' : 'cad-fp-door-arc',
                'stroke-width': 1.0,
            }));
            if (isEntrance) {
                const arrowY = pos - swingDir * 10;
                const p1 = `${center},${pos - swingDir * 3}`;
                const p2 = `${center - 5},${arrowY}`;
                const p3 = `${center + 5},${arrowY}`;
                layer.appendChild(svgEl('polygon', { points: `${p1} ${p2} ${p3}`, class: 'cad-fp-entry-arrow' }));
            }
        } else {
            // Vertical wall at x=pos, hinge at (pos, s), latch at (pos, e), swings along x + swingDir*r
            layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-wall-cut', 'stroke-width': cutW }));
            const tipX = pos + swingDir * r;
            const sweep = swingDir > 0 ? 1 : 0;
            layer.appendChild(svgEl('line', {
                x1: pos, y1: s, x2: tipX, y2: s,
                class: isEntrance ? 'cad-fp-door-entry' : 'cad-fp-door-leaf',
                'stroke-width': isEntrance ? 2.2 : 1.6,
            }));
            layer.appendChild(svgEl('path', {
                d: `M ${pos} ${e} A ${r} ${r} 0 0 ${sweep} ${tipX} ${s}`,
                fill: 'none',
                class: isEntrance ? 'cad-fp-door-arc-entry' : 'cad-fp-door-arc',
                'stroke-width': 1.0,
            }));
            if (isEntrance) {
                const arrowX = pos - swingDir * 10;
                const p1 = `${pos - swingDir * 3},${center}`;
                const p2 = `${arrowX},${center - 5}`;
                const p3 = `${arrowX},${center + 5}`;
                layer.appendChild(svgEl('polygon', { points: `${p1} ${p2} ${p3}`, class: 'cad-fp-entry-arrow' }));
            }
        }
    }

    function drawOpenPassage(layer, orient, pos, start, end) {
        const len = end - start;
        if (len < 24) return;
        const passLen = Math.min(len - 14, Math.max(22, len * 0.55));
        const mid = (start + end) / 2;
        const s = mid - passLen / 2;
        const e = mid + passLen / 2;
        if (orient === 'h') {
            layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-wall-cut', 'stroke-width': 5.0 }));
            layer.appendChild(svgEl('line', { x1: s, y1: pos, x2: e, y2: pos, class: 'cad-fp-passage-dash', 'stroke-width': 0.9, 'stroke-dasharray': '4 4' }));
        } else {
            layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-wall-cut', 'stroke-width': 5.0 }));
            layer.appendChild(svgEl('line', { x1: pos, y1: s, x2: pos, y2: e, class: 'cad-fp-passage-dash', 'stroke-width': 0.9, 'stroke-dasharray': '4 4' }));
        }
    }

    // ===== Architectural Staircase Vector =====
    function drawStaircase(layer, box, floorNum) {
        const pad = 7;
        const availW = box.w - pad * 2;
        const availH = box.h - pad * 2;
        if (availW < 24 || availH < 24) return;

        // Place staircase neatly along one edge (top-left or right side) so room label stays clear
        let sx, sy, sw, sh, horizontal;
        if (availW >= availH * 1.15) {
            horizontal = true;
            sw = Math.min(availW * 0.62, 74);
            sh = Math.min(availH * 0.44, 34);
            sx = box.x + pad;
            sy = box.y + pad;
        } else {
            horizontal = false;
            sw = Math.min(availW * 0.48, 34);
            sh = Math.min(availH * 0.58, 74);
            sx = box.x + box.w - pad - sw;
            sy = box.y + pad;
        }

        const g = svgEl('g', { class: 'cad-fp-stairs-group' });
        g.appendChild(svgEl('rect', { x: sx, y: sy, width: sw, height: sh, class: 'cad-fp-furn-fill cad-fp-stairs-box', 'stroke-width': 1.15 }));

        const steps = 9;
        if (horizontal) {
            const stepW = sw / steps;
            for (let i = 1; i < steps; i++) {
                const lx = sx + i * stepW;
                g.appendChild(svgEl('line', { x1: lx, y1: sy, x2: lx, y2: sy + sh, class: 'cad-fp-stairs-tread', 'stroke-width': 0.85 }));
            }
            // Centerline directional arrow
            const cy = sy + sh / 2;
            g.appendChild(svgEl('line', { x1: sx + 5, y1: cy, x2: sx + sw - 6, y2: cy, class: 'cad-fp-stairs-arrow', 'stroke-width': 1.1 }));
            g.appendChild(svgEl('polyline', {
                points: `${sx + sw - 11},${cy - 4} ${sx + sw - 5},${cy} ${sx + sw - 11},${cy + 4}`,
                fill: 'none', class: 'cad-fp-stairs-arrow', 'stroke-width': 1.2,
            }));
            g.appendChild(svgEl('circle', { cx: sx + 5, cy: cy, r: 2, class: 'cad-fp-stairs-dot' }));
        } else {
            const stepH = sh / steps;
            for (let i = 1; i < steps; i++) {
                const ly = sy + i * stepH;
                g.appendChild(svgEl('line', { x1: sx, y1: ly, x2: sx + sw, y2: ly, class: 'cad-fp-stairs-tread', 'stroke-width': 0.85 }));
            }
            const cx = sx + sw / 2;
            const goingUp = floorNum < 2;
            const yStart = goingUp ? sy + sh - 5 : sy + 5;
            const yEnd = goingUp ? sy + 6 : sy + sh - 6;
            const dir = goingUp ? -1 : 1;
            g.appendChild(svgEl('line', { x1: cx, y1: yStart, x2: cx, y2: yEnd, class: 'cad-fp-stairs-arrow', 'stroke-width': 1.1 }));
            g.appendChild(svgEl('polyline', {
                points: `${cx - 4},${yEnd - dir * 5} ${cx},${yEnd} ${cx + 4},${yEnd - dir * 5}`,
                fill: 'none', class: 'cad-fp-stairs-arrow', 'stroke-width': 1.2,
            }));
            g.appendChild(svgEl('circle', { cx: cx, cy: yStart, r: 2, class: 'cad-fp-stairs-dot' }));
        }

        layer.appendChild(g);
    }

    // ===== Architectural Top-Down Furniture Library =====
    function drawRoomFurniture(layer, room, box, hasStairsHere, floorNum) {
        const zone = room.zone;
        const pad = 9;
        const ix = box.x + pad;
        const iy = box.y + pad;
        const iw = box.w - pad * 2;
        const ih = box.h - pad * 2;
        if (iw < 24 || ih < 22) return;

        const g = svgEl('g', { class: 'cad-fp-furniture-layer' });

        if (zone === 'pool') {
            // Coping inner basin + water shimmer + corner entry steps
            g.appendChild(svgEl('rect', {
                x: box.x + 5, y: box.y + 5, width: box.w - 10, height: box.h - 10, rx: 2,
                fill: 'none', class: 'cad-fp-pool-edge', 'stroke-width': 1.2,
            }));
            for (let s = 1; s <= 3; s++) {
                const st = 7 + s * 5;
                g.appendChild(svgEl('line', {
                    x1: box.x + 6, y1: box.y + st, x2: box.x + Math.min(box.w - 10, 26), y2: box.y + st,
                    class: 'cad-fp-pool-edge', 'stroke-width': 0.9,
                }));
            }
            const midY = box.y + box.h * 0.62;
            const waveW = Math.max(16, (box.w - 26) * 0.55);
            const wx = box.x + (box.w - waveW) / 2;
            g.appendChild(svgEl('path', {
                d: `M ${wx} ${midY} q ${waveW * 0.25} -4 ${waveW * 0.5} 0 t ${waveW * 0.5} 0`,
                fill: 'none', class: 'cad-fp-pool-wave', 'stroke-width': 1.1,
            }));
            layer.appendChild(g);
            return;
        }

        if (zone === 'terrace') {
            // Subtle architectural timber deck slats
            const step = 9;
            for (let x = box.x + step; x < box.x2 - 4; x += step) {
                g.appendChild(svgEl('line', { x1: x, y1: box.y + 3, x2: x, y2: box.y2 - 3, class: 'cad-fp-deck-slat', 'stroke-width': 0.6 }));
            }
            // Outdoor table + 4 chairs in upper-right/center if large enough
            if (iw >= 48 && ih >= 42) {
                const tw = Math.min(34, iw * 0.36);
                const th = Math.min(20, ih * 0.24);
                const tx = box.x2 - pad - tw - 8;
                const ty = box.y + pad + 8;
                g.appendChild(svgEl('rect', { x: tx, y: ty, width: tw, height: th, rx: 2, class: 'cad-fp-furn-fill cad-fp-furn' }));
                // 4 chairs
                const c = 6;
                g.appendChild(svgEl('rect', { x: tx + tw * 0.22 - c / 2, y: ty - c - 2, width: c, height: c, rx: 1, class: 'cad-fp-furn' }));
                g.appendChild(svgEl('rect', { x: tx + tw * 0.78 - c / 2, y: ty - c - 2, width: c, height: c, rx: 1, class: 'cad-fp-furn' }));
                g.appendChild(svgEl('rect', { x: tx + tw * 0.22 - c / 2, y: ty + th + 2, width: c, height: c, rx: 1, class: 'cad-fp-furn' }));
                g.appendChild(svgEl('rect', { x: tx + tw * 0.78 - c / 2, y: ty + th + 2, width: c, height: c, rx: 1, class: 'cad-fp-furn' }));
            }
            // Two small corner potted architectural trees with clean wall clearance
            if (iw >= 40 && ih >= 40) {
                const tr = 6.2;
                [[box.x + 16, box.y + 16], [box.x2 - 16, box.y2 - 16]].forEach(([px, py]) => {
                    g.appendChild(svgEl('circle', { cx: px, cy: py, r: tr, class: 'cad-fp-plant' }));
                    g.appendChild(svgEl('circle', { cx: px, cy: py, r: tr * 0.45, class: 'cad-fp-plant-inner' }));
                });
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'living') {
            // L-shaped sofa on left/top-left + coffee table + TV console
            const sofaW = Math.min(58, iw * 0.42);
            const sofaD = Math.min(16, ih * 0.17);
            const chaiseH = Math.min(38, ih * 0.36);
            const sx = ix + 4;
            const sy = iy + 4;
            // Rug under living seating
            g.appendChild(svgEl('rect', {
                x: sx + 4, y: sy + 4, width: sofaW + 10, height: chaiseH + 12,
                fill: 'none', class: 'cad-fp-furn-soft', 'stroke-dasharray': '3 3',
            }));
            // Main back segment of L-sofa
            g.appendChild(svgEl('rect', { x: sx, y: sy, width: sofaW, height: sofaD, rx: 2, class: 'cad-fp-furn-fill cad-fp-furn' }));
            g.appendChild(svgEl('line', { x1: sx + 2, y1: sy + 4, x2: sx + sofaW - 2, y2: sy + 4, class: 'cad-fp-furn-soft' }));
            // L-chaise wing
            g.appendChild(svgEl('rect', { x: sx, y: sy + sofaD, width: sofaD, height: Math.max(12, chaiseH - sofaD), rx: 2, class: 'cad-fp-furn-fill cad-fp-furn' }));
            // Coffee table
            const ctW = Math.min(26, sofaW * 0.5);
            const ctH = Math.min(14, ih * 0.14);
            g.appendChild(svgEl('rect', {
                x: sx + sofaD + 8, y: sy + sofaD + 7, width: ctW, height: ctH, rx: 1.5,
                class: 'cad-fp-furn-fill cad-fp-furn',
            }));
            // TV Console on bottom edge of seating area
            if (ih >= 78) {
                g.appendChild(svgEl('rect', {
                    x: sx + 12, y: box.y2 - pad - 7, width: Math.min(44, iw * 0.35), height: 6,
                    class: 'cad-fp-furn-fill cad-fp-furn',
                }));
            }
            // Dining table + 6 chairs on right side if room is wide enough
            if (iw >= 112 && ih >= 64) {
                const dw = Math.min(44, iw * 0.28);
                const dh = Math.min(24, ih * 0.24);
                const dx = box.x2 - pad - dw - 8;
                const dy = iy + 12;
                g.appendChild(svgEl('rect', { x: dx, y: dy, width: dw, height: dh, rx: 2, class: 'cad-fp-furn-fill cad-fp-furn' }));
                const ch = 6;
                [0.2, 0.5, 0.8].forEach((t) => {
                    g.appendChild(svgEl('rect', { x: dx + dw * t - ch / 2, y: dy - ch - 2, width: ch, height: ch, rx: 1, class: 'cad-fp-furn' }));
                    g.appendChild(svgEl('rect', { x: dx + dw * t - ch / 2, y: dy + dh + 2, width: ch, height: ch, rx: 1, class: 'cad-fp-furn' }));
                });
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'kitchen') {
            // L-shaped kitchen counter along top & right edges + sink + 4-burner stove + optional island
            const cd = Math.min(15, Math.min(iw, ih) * 0.22);
            // Top counter
            g.appendChild(svgEl('rect', { x: ix, y: iy, width: iw, height: cd, class: 'cad-fp-furn-fill cad-fp-furn' }));
            // Right counter leg
            if (ih > cd + 24) {
                const legH = Math.min(ih - cd, ih * 0.65);
                g.appendChild(svgEl('rect', { x: box.x2 - pad - cd, y: iy + cd, width: cd, height: legH, class: 'cad-fp-furn-fill cad-fp-furn' }));
            }
            // Double sink on top counter
            const sinkW = Math.min(22, iw * 0.28);
            const sinkX = ix + Math.min(14, iw * 0.12);
            g.appendChild(svgEl('rect', { x: sinkX, y: iy + 2.5, width: sinkW, height: cd - 5, rx: 1.5, fill: 'none', class: 'cad-fp-furn' }));
            g.appendChild(svgEl('line', { x1: sinkX + sinkW / 2, y1: iy + 3, x2: sinkX + sinkW / 2, y2: iy + cd - 3, class: 'cad-fp-furn-soft' }));
            // 4-burner cooktop
            const hobX = ix + iw * 0.54;
            const hobSize = Math.min(14, cd - 3);
            if (hobX + hobSize < box.x2 - pad - 4) {
                g.appendChild(svgEl('rect', { x: hobX, y: iy + 1.5, width: hobSize + 4, height: hobSize, fill: 'none', class: 'cad-fp-furn' }));
                const r = Math.max(1.6, hobSize * 0.16);
                [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].forEach(([fx, fy]) => {
                    g.appendChild(svgEl('circle', {
                        cx: hobX + (hobSize + 4) * fx, cy: iy + 1.5 + hobSize * fy, r: r,
                        fill: 'none', class: 'cad-fp-furn',
                    }));
                });
            }
            // Kitchen island if roomy
            if (iw >= 78 && ih >= 72) {
                const isW = Math.min(38, iw * 0.42);
                const isH = 14;
                const isX = ix + 10;
                const isY = box.y2 - pad - isH - 8;
                g.appendChild(svgEl('rect', { x: isX, y: isY, width: isW, height: isH, rx: 1.5, class: 'cad-fp-furn-fill cad-fp-furn' }));
                [0.25, 0.75].forEach((t) => {
                    g.appendChild(svgEl('circle', { cx: isX + isW * t, cy: isY + isH + 5, r: 3.2, fill: 'none', class: 'cad-fp-furn' }));
                });
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'bedroom') {
            // Double/King bed tucked near top/left wall + 2 nightstands + opposite wardrobe
            const bedW = Math.min(44, iw * 0.48);
            const bedH = Math.min(48, ih * 0.52);
            const bx = ix + (iw - bedW) / 2;
            const by = iy + 3;
            // Bed frame
            g.appendChild(svgEl('rect', { x: bx, y: by, width: bedW, height: bedH, rx: 2, class: 'cad-fp-furn-fill cad-fp-furn' }));
            // Headboard bar
            g.appendChild(svgEl('rect', { x: bx, y: by, width: bedW, height: 4, class: 'cad-fp-furn' }));
            // Two pillows
            const pw = (bedW - 9) / 2;
            g.appendChild(svgEl('rect', { x: bx + 3, y: by + 6, width: pw, height: Math.min(10, bedH * 0.22), rx: 2, fill: 'none', class: 'cad-fp-furn' }));
            g.appendChild(svgEl('rect', { x: bx + 6 + pw, y: by + 6, width: pw, height: Math.min(10, bedH * 0.22), rx: 2, fill: 'none', class: 'cad-fp-furn' }));
            // Folded blanket line
            g.appendChild(svgEl('line', { x1: bx + 1, y1: by + bedH * 0.45, x2: bx + bedW - 1, y2: by + bedH * 0.45, class: 'cad-fp-furn-soft' }));
            // Nightstands if space
            if (bx - ix >= 11) {
                g.appendChild(svgEl('rect', { x: bx - 10, y: by + 2, width: 8, height: 8, class: 'cad-fp-furn' }));
                g.appendChild(svgEl('rect', { x: bx + bedW + 2, y: by + 2, width: 8, height: 8, class: 'cad-fp-furn' }));
            }
            // Sliding Wardrobe on bottom wall if room tall enough
            if (ih >= bedH + 22) {
                const wrW = Math.min(iw * 0.65, 56);
                const wrX = ix + (iw - wrW) / 2;
                const wrY = box.y2 - pad - 9;
                g.appendChild(svgEl('rect', { x: wrX, y: wrY, width: wrW, height: 9, class: 'cad-fp-furn-fill cad-fp-furn' }));
                g.appendChild(svgEl('line', { x1: wrX + 3, y1: wrY + 4.5, x2: wrX + wrW - 3, y2: wrY + 4.5, class: 'cad-fp-furn-soft', 'stroke-dasharray': '5 3' }));
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'bath') {
            // Walk-in shower (top-left) + vanity sink (top-right) + WC (bottom-right)
            const shSize = Math.min(24, Math.min(iw, ih) * 0.46);
            g.appendChild(svgEl('rect', { x: ix, y: iy, width: shSize, height: shSize, class: 'cad-fp-furn-fill cad-fp-furn' }));
            g.appendChild(svgEl('line', { x1: ix, y1: iy, x2: ix + shSize, y2: iy + shSize, class: 'cad-fp-furn-soft' }));
            g.appendChild(svgEl('line', { x1: ix + shSize, y1: iy, x2: ix, y2: iy + shSize, class: 'cad-fp-furn-soft' }));
            g.appendChild(svgEl('circle', { cx: ix + shSize / 2, cy: iy + shSize / 2, r: 2, class: 'cad-fp-furn' }));
            // Vanity + sink basin
            if (iw >= shSize + 18) {
                const vw = Math.min(22, iw - shSize - 6);
                const vx = box.x2 - pad - vw;
                g.appendChild(svgEl('rect', { x: vx, y: iy, width: vw, height: 11, class: 'cad-fp-furn-fill cad-fp-furn' }));
                g.appendChild(svgEl('ellipse', { cx: vx + vw / 2, cy: iy + 5.5, rx: Math.min(6, vw * 0.32), ry: 3.5, fill: 'none', class: 'cad-fp-furn' }));
            }
            // Top-down WC
            if (ih >= shSize + 14) {
                const wx = box.x2 - pad - 13;
                const wy = box.y2 - pad - 15;
                g.appendChild(svgEl('rect', { x: wx, y: wy, width: 11, height: 4.5, rx: 1, class: 'cad-fp-furn-fill cad-fp-furn' }));
                g.appendChild(svgEl('ellipse', { cx: wx + 5.5, cy: wy + 9.5, rx: 4.6, ry: 5.5, class: 'cad-fp-furn-fill cad-fp-furn' }));
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'office') {
            const dw = Math.min(44, iw * 0.62);
            const dh = 14;
            const dx = ix + (iw - dw) / 2;
            const dy = iy + 6;
            g.appendChild(svgEl('rect', { x: dx, y: dy, width: dw, height: dh, rx: 1, class: 'cad-fp-furn-fill cad-fp-furn' }));
            g.appendChild(svgEl('circle', { cx: dx + dw / 2, cy: dy + dh + 7, r: 5.5, fill: 'none', class: 'cad-fp-furn' }));
            if (ih >= 52) {
                g.appendChild(svgEl('rect', { x: ix + 4, y: box.y2 - pad - 7, width: iw - 8, height: 7, class: 'cad-fp-furn-fill cad-fp-furn' }));
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'garage') {
            // Sleek top-down car silhouette centered cleanly
            const carW = Math.min(42, iw * 0.58);
            const carH = Math.min(72, ih * 0.72);
            const cx = box.x + (box.w - carW) / 2;
            const cy = box.y + (box.h - carH) / 2;
            g.appendChild(svgEl('rect', { x: cx, y: cy, width: carW, height: carH, rx: 7, class: 'cad-fp-furn-fill cad-fp-furn' }));
            // Windshield & rear window
            g.appendChild(svgEl('rect', { x: cx + 5, y: cy + carH * 0.22, width: carW - 10, height: carH * 0.16, rx: 2, fill: 'none', class: 'cad-fp-furn' }));
            g.appendChild(svgEl('rect', { x: cx + 6, y: cy + carH * 0.68, width: carW - 12, height: carH * 0.12, rx: 2, fill: 'none', class: 'cad-fp-furn' }));
            // Side mirrors
            g.appendChild(svgEl('rect', { x: cx - 3, y: cy + carH * 0.27, width: 3, height: 5, rx: 1, class: 'cad-fp-furn' }));
            g.appendChild(svgEl('rect', { x: cx + carW, y: cy + carH * 0.27, width: 3, height: 5, rx: 1, class: 'cad-fp-furn' }));
            layer.appendChild(g);
            return;
        }

        if (zone === 'utility' || zone === 'basement') {
            // Wall shelving + mechanical unit circle
            g.appendChild(svgEl('rect', { x: ix, y: iy, width: Math.min(iw, 48), height: 8, class: 'cad-fp-furn-fill cad-fp-furn' }));
            if (ih >= 34) {
                g.appendChild(svgEl('circle', { cx: box.x2 - pad - 9, cy: box.y2 - pad - 9, r: 7, fill: 'none', class: 'cad-fp-furn' }));
                g.appendChild(svgEl('line', { x1: box.x2 - pad - 14, y1: box.y2 - pad - 9, x2: box.x2 - pad - 4, y2: box.y2 - pad - 9, class: 'cad-fp-furn-soft' }));
            }
            layer.appendChild(g);
            return;
        }

        if (zone === 'hall' || zone === 'stairs') {
            if (hasStairsHere) {
                drawStaircase(layer, box, floorNum);
            } else if (iw >= 36 && ih >= 36) {
                // Entry coat wardrobe along one edge
                g.appendChild(svgEl('rect', { x: ix, y: iy, width: Math.min(34, iw * 0.5), height: 8, class: 'cad-fp-furn-fill cad-fp-furn' }));
                layer.appendChild(g);
            }
        }
    }

    // ===== Main Architectural Floorplan SVG Renderer =====
    function renderSchematicFloorplanSVG(floor, options = {}) {
        const fp = floor && typeof floor === 'object' ? floor : {};
        const rooms = Array.isArray(fp.rooms) ? fp.rooms : [];
        const widthM = Number(fp.overall_width_m) || 12.0;
        const depthM = Number(fp.overall_depth_m) || 9.5;
        const floorNum = Number.isFinite(Number(fp.floor)) ? Number(fp.floor) : 1;
        const totalFloors = Number(options.totalFloors) || 1;
        const needsStairs = Boolean(fp.has_stairs) || totalFloors > 1 || rooms.some((r) => r.zone === 'stairs' || String(r.name || '').includes('კიბე'));
        const entranceSide = String(fp.entrance_side || 'bottom').toLowerCase();
        const blindWalls = new Set(Array.isArray(fp.blind_walls) ? fp.blind_walls.map((s) => String(s).toLowerCase()) : []);

        const totalArea = fp.total_area_sqm || fp.area || rooms.filter((r) => r.zone !== 'pool').reduce((s, r) => s + (Number(r.area_sqm) || 0), 0);
        const floorTitle = String(fp.title || (floorNum === -1 ? 'სარდაფის სართული' : `სართული ${floorNum}`));

        const W = 680;
        const H = 480;
        const svg = svgEl('svg', {
            class: 'cad-floorplan-svg',
            viewBox: `0 0 ${W} ${H}`,
            role: 'img',
            'aria-label': `${floorTitle} — ${fmtNum(widthM, '12')}მ × ${fmtNum(depthM, '9.5')}მ (${fmtNum(totalArea, '100')} მ²)`,
        });

        // Subtle drafting grid pattern
        const patId = `cadGrid_${Math.random().toString(36).slice(2, 9)}`;
        const defs = svgEl('defs');
        const pat = svgEl('pattern', { id: patId, width: 20, height: 20, patternUnits: 'userSpaceOnUse' });
        pat.appendChild(svgEl('path', { d: 'M 20 0 L 0 0 0 20', fill: 'none', class: 'cad-fp-grid-line', 'stroke-width': 0.65 }));
        defs.appendChild(pat);
        svg.appendChild(defs);

        svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'cad-fp-bg' }));
        svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${patId})` }));
        svg.appendChild(svgEl('rect', { x: 8, y: 8, width: W - 16, height: H - 16, fill: 'none', class: 'cad-fp-frame', 'stroke-width': 1 }));

        // Aspect-preserving drawing area
        const availLeft = 78;
        const availTop = 66;
        const availW = W - 122;
        const availH = H - 134;
        const ratio = Math.max(0.58, Math.min(2.05, widthM / depthM));
        let drawW = availW;
        let drawH = drawW / ratio;
        if (drawH > availH) {
            drawH = availH;
            drawW = drawH * ratio;
        }
        const ox = availLeft + (availW - drawW) / 2;
        const oy = availTop + (availH - drawH) / 2;

        // Map rooms to drawing-space rectangles
        const mapped = rooms.map((r, idx) => {
            const x = ox + (Math.max(0, Math.min(100, Number(r.x) || 0)) / 100) * drawW;
            const y = oy + (Math.max(0, Math.min(100, Number(r.y) || 0)) / 100) * drawH;
            const w = (Math.max(4, Math.min(100, Number(r.w) || 20)) / 100) * drawW;
            const h = (Math.max(4, Math.min(100, Number(r.h) || 20)) / 100) * drawH;
            const zone = String(r.zone || 'living').toLowerCase();
            return {
                idx,
                room: r,
                zone,
                isOutdoor: OUTDOOR_ZONES.has(zone),
                x, y, w, h,
                x2: x + w,
                y2: y + h,
            };
        });

        // Bounding box of actual drawn rooms (for tight overall dimensions)
        const minX = mapped.length ? Math.min(...mapped.map((m) => m.x)) : ox;
        const minY = mapped.length ? Math.min(...mapped.map((m) => m.y)) : oy;
        const maxX = mapped.length ? Math.max(...mapped.map((m) => m.x2)) : ox + drawW;
        const maxY = mapped.length ? Math.max(...mapped.map((m) => m.y2)) : oy + drawH;

        // Layers in clean architectural drawing order
        const floorFillsLayer = svgEl('g');
        const furnitureLayer = svgEl('g');
        const interiorWallsLayer = svgEl('g');
        const exteriorWallsLayer = svgEl('g');
        const openingsLayer = svgEl('g');
        const labelsLayer = svgEl('g');

        // 1. Floor surface fills (outdoor first, then indoor with crisp subtle shading)
        mapped.forEach((m) => {
            const fill = ZONE_FILLS[m.zone] || ZONE_FILLS.living;
            floorFillsLayer.appendChild(svgEl('rect', {
                x: m.x, y: m.y, width: m.w, height: m.h,
                fill: m.isOutdoor ? fill : 'var(--aia-surface)',
                class: m.zone === 'terrace' ? 'cad-fp-terrace-outline' : (m.zone === 'pool' ? 'cad-fp-pool-outline' : undefined),
                'stroke-width': m.isOutdoor ? 1.3 : 0,
                'stroke-dasharray': m.zone === 'terrace' ? '6 4' : undefined,
            }));
            if (!m.isOutdoor) {
                floorFillsLayer.appendChild(svgEl('rect', {
                    x: m.x, y: m.y, width: m.w, height: m.h,
                    fill: fill,
                }));
            }
        });

        // Identify which room gets the staircase (if multi-floor/basement)
        let stairRoomIdx = -1;
        if (needsStairs) {
            const explicit = mapped.find((m) => !m.isOutdoor && (m.zone === 'stairs' || String(m.room.name || '').includes('კიბე')));
            const hallCand = mapped.find((m) => !m.isOutdoor && m.zone === 'hall');
            const fallbackCand = mapped.find((m) => !m.isOutdoor && m.w >= 46 && m.h >= 46);
            const chosen = explicit || hallCand || fallbackCand;
            if (chosen) stairRoomIdx = chosen.idx;
        }

        // 2. Furniture & Staircase linework
        mapped.forEach((m) => {
            drawRoomFurniture(furnitureLayer, m.room, m, m.idx === stairRoomIdx, floorNum);
        });

        // 3. Compute exact Exterior Wall segments vs Shared Interior Wall segments across all indoor rooms
        const indoor = mapped.filter((m) => !m.isOutdoor);
        const terraces = mapped.filter((m) => m.zone === 'terrace');
        const TOL = 3.2;

        const exteriorSegments = []; // { m, side, orient, pos, start, end, facesTerrace }
        const sharedInteriorEdges = []; // { a, b, orient, pos, start, end }
        const seenPairs = new Set();

        indoor.forEach((m) => {
            const edges = [
                { side: 'top', orient: 'h', pos: m.y, a: m.x, b: m.x2 },
                { side: 'bottom', orient: 'h', pos: m.y2, a: m.x, b: m.x2 },
                { side: 'left', orient: 'v', pos: m.x, a: m.y, b: m.y2 },
                { side: 'right', orient: 'v', pos: m.x2, a: m.y, b: m.y2 },
            ];

            edges.forEach((edge) => {
                const covers = [];
                indoor.forEach((other) => {
                    if (other.idx === m.idx) return;
                    if (edge.orient === 'h') {
                        const oppPos = edge.side === 'top' ? other.y2 : other.y;
                        if (Math.abs(oppPos - edge.pos) <= TOL) {
                            const s = Math.max(edge.a, other.x);
                            const e = Math.min(edge.b, other.x2);
                            if (e - s > 2) {
                                covers.push([s, e]);
                                const key = m.idx < other.idx ? `${m.idx}-${other.idx}-h` : `${other.idx}-${m.idx}-h`;
                                if (!seenPairs.has(key)) {
                                    seenPairs.add(key);
                                    sharedInteriorEdges.push({ a: m, b: other, orient: 'h', pos: (edge.pos + oppPos) / 2, start: s, end: e });
                                }
                            }
                        }
                    } else {
                        const oppPos = edge.side === 'left' ? other.x2 : other.x;
                        if (Math.abs(oppPos - edge.pos) <= TOL) {
                            const s = Math.max(edge.a, other.y);
                            const e = Math.min(edge.b, other.y2);
                            if (e - s > 2) {
                                covers.push([s, e]);
                                const key = m.idx < other.idx ? `${m.idx}-${other.idx}-v` : `${other.idx}-${m.idx}-v`;
                                if (!seenPairs.has(key)) {
                                    seenPairs.add(key);
                                    sharedInteriorEdges.push({ a: m, b: other, orient: 'v', pos: (edge.pos + oppPos) / 2, start: s, end: e });
                                }
                            }
                        }
                    }
                });

                const exposed = subtractIntervals(edge.a, edge.b, covers);
                exposed.forEach(([s, e]) => {
                    // Check if this exterior segment faces a terrace (for panoramic sliding glass!)
                    let facesTerrace = false;
                    for (const t of terraces) {
                        if (edge.orient === 'h') {
                            const tOpp = edge.side === 'top' ? t.y2 : t.y;
                            if (Math.abs(tOpp - edge.pos) <= TOL + 2 && Math.min(e, t.x2) - Math.max(s, t.x) > 14) {
                                facesTerrace = true;
                                break;
                            }
                        } else {
                            const tOpp = edge.side === 'left' ? t.x2 : t.x;
                            if (Math.abs(tOpp - edge.pos) <= TOL + 2 && Math.min(e, t.y2) - Math.max(s, t.y) > 14) {
                                facesTerrace = true;
                                break;
                            }
                        }
                    }
                    exteriorSegments.push({ m, side: edge.side, orient: edge.orient, pos: edge.pos, start: s, end: e, facesTerrace });
                });
            });
        });

        // Draw Interior Partition Walls
        sharedInteriorEdges.forEach((seg) => {
            interiorWallsLayer.appendChild(svgEl('line', {
                x1: seg.orient === 'h' ? seg.start : seg.pos,
                y1: seg.orient === 'h' ? seg.pos : seg.start,
                x2: seg.orient === 'h' ? seg.end : seg.pos,
                y2: seg.orient === 'h' ? seg.pos : seg.end,
                class: 'cad-fp-inner-wall',
                'stroke-width': 2.8,
                'stroke-linecap': 'square',
            }));
        });

        // Draw Thick Architectural Poché Exterior Walls (traces TRUE non-rectangular building silhouette!)
        exteriorSegments.forEach((seg) => {
            const x1 = seg.orient === 'h' ? seg.start : seg.pos;
            const y1 = seg.orient === 'h' ? seg.pos : seg.start;
            const x2 = seg.orient === 'h' ? seg.end : seg.pos;
            const y2 = seg.orient === 'h' ? seg.pos : seg.end;
            exteriorWallsLayer.appendChild(svgEl('line', {
                x1, y1, x2, y2,
                class: 'cad-fp-outer-wall',
                'stroke-width': 7.0,
                'stroke-linecap': 'square',
            }));
            exteriorWallsLayer.appendChild(svgEl('line', {
                x1, y1, x2, y2,
                class: 'cad-fp-outer-wall-core',
                'stroke-width': 1.4,
            }));
        });

        // 4. Front Entrance Door (on Ground Floor) + Garage Overhead Door + Exterior Windows
        let entranceSeg = null;
        if (floorNum === 1 || floorNum === 0) {
            const entryCandidates = exteriorSegments.filter((seg) => seg.side === entranceSide && seg.end - seg.start >= 26 && seg.m.zone !== 'garage');
            entranceSeg = entryCandidates.find((seg) => seg.m.zone === 'hall' || seg.m.zone === 'stairs')
                || entryCandidates.find((seg) => seg.m.zone === 'living')
                || entryCandidates[0]
                || null;
        }

        exteriorSegments.forEach((seg) => {
            const len = seg.end - seg.start;
            if (seg === entranceSeg) {
                const swingDir = (seg.side === 'bottom' || seg.side === 'right') ? -1 : 1;
                drawDoorSymbol(openingsLayer, seg.orient, seg.pos, (seg.start + seg.end) / 2, Math.min(24, len * 0.42), swingDir, true);
                return;
            }
            if (seg.m.zone === 'garage' && seg.side === entranceSide) {
                drawGarageDoor(openingsLayer, seg.orient, seg.pos, seg.start, seg.end);
                return;
            }
            // Respect №14-39 blind neighbor wall — NO windows on blind walls or underground basement!
            if (blindWalls.has(seg.side) || floorNum < 0) return;
            if (seg.m.zone === 'garage') return;

            const isPanoramic = seg.facesTerrace || (seg.m.zone === 'living' && seg.side === 'top');
            if (len >= 22) {
                drawWindowSymbol(openingsLayer, seg.orient, seg.pos, seg.start, seg.end, isPanoramic);
            }
        });

        // 5. Interior Doors with 90-degree Swing Arcs (smart architectural connectivity)
        const roomAdj = new Map();
        indoor.forEach((m) => roomAdj.set(m.idx, []));
        sharedInteriorEdges.forEach((edge, eIdx) => {
            if (edge.end - edge.start < 20) return;
            roomAdj.get(edge.a.idx)?.push({ edge, eIdx, to: edge.b });
            roomAdj.get(edge.b.idx)?.push({ edge, eIdx, to: edge.a });
        });

        // Pick root room (hall -> stairs -> living -> first indoor) and connect all reachable rooms cleanly
        const rootRoom = indoor.find((m) => m.zone === 'hall' || m.zone === 'stairs')
            || indoor.find((m) => m.zone === 'living')
            || indoor[0];

        const doorPlacedEdges = new Set();
        const visited = new Set();

        if (rootRoom) {
            // Pass 1: traverse through circulation & main rooms first (avoid routing through bathrooms)
            const queue = [rootRoom];
            visited.add(rootRoom.idx);
            while (queue.length) {
                const cur = queue.shift();
                if (cur.zone === 'bath' || cur.zone === 'utility') continue;
                const neighbors = (roomAdj.get(cur.idx) || []).slice().sort((x, y) => {
                    return (y.edge.end - y.edge.start) - (x.edge.end - x.edge.start);
                });
                for (const nb of neighbors) {
                    if (visited.has(nb.to.idx)) continue;
                    visited.add(nb.to.idx);
                    doorPlacedEdges.add(nb.eIdx);
                    queue.push(nb.to);
                }
            }
            // Pass 2: connect any still-unreachable rooms so no room is ever sealed
            let progress = true;
            while (progress) {
                progress = false;
                for (const m of indoor) {
                    if (!visited.has(m.idx)) continue;
                    for (const nb of (roomAdj.get(m.idx) || [])) {
                        if (!visited.has(nb.to.idx)) {
                            visited.add(nb.to.idx);
                            doorPlacedEdges.add(nb.eIdx);
                            progress = true;
                        }
                    }
                }
            }
        }

        // Also ensure living <-> kitchen gets an open architectural pass-through even if both touch hall
        sharedInteriorEdges.forEach((edge, eIdx) => {
            const pair = new Set([edge.a.zone, edge.b.zone]);
            if (pair.has('living') && pair.has('kitchen') && edge.end - edge.start >= 26) {
                doorPlacedEdges.add(eIdx);
            }
        });

        sharedInteriorEdges.forEach((edge, eIdx) => {
            if (!doorPlacedEdges.has(eIdx)) return;
            const pair = new Set([edge.a.zone, edge.b.zone]);
            if (pair.has('living') && pair.has('kitchen')) {
                drawOpenPassage(openingsLayer, edge.orient, edge.pos, edge.start, edge.end);
                return;
            }
            const len = edge.end - edge.start;
            const doorW = Math.min(20, Math.max(13, len * 0.34));
            const targetRoom = (edge.a.zone === 'hall' || edge.a.zone === 'stairs') ? edge.b : edge.a;
            // Offset vertical bathroom door slightly lower to stay well clear of top-left shower tray
            let center = (edge.start + edge.end) / 2;
            if (edge.orient === 'v' && (edge.a.zone === 'bath' || edge.b.zone === 'bath') && len >= 48) {
                center = edge.start + len * 0.62;
            }
            let swingDir = 1;
            if (edge.orient === 'h') {
                swingDir = (targetRoom.y + targetRoom.h / 2) > edge.pos ? 1 : -1;
            } else {
                swingDir = (targetRoom.x + targetRoom.w / 2) > edge.pos ? 1 : -1;
            }
            drawDoorSymbol(openingsLayer, edge.orient, edge.pos, center, doorW, swingDir, false);
        });

        // 6. Clean Legible Georgian Room Name + Area Badges
        mapped.forEach((m) => {
            const cx = m.x + m.w / 2;
            // Slightly shift label down if bedroom bed sits at top, or bottom-left if staircase at top-left
            let cy = m.y + m.h / 2;
            if (m.zone === 'bedroom' && m.h >= 72) cy = m.y + m.h * 0.62;
            if (m.idx === stairRoomIdx && m.h >= 66) cy = m.y + m.h * 0.72;

            if (m.w >= 46 && m.h >= 32) {
                const maxChars = Math.max(7, Math.floor((m.w - 10) / 6.3));
                const nameStr = truncateLabel(m.room.name || 'ოთახი', maxChars);
                const areaStr = m.room.area_sqm ? `${fmtNum(m.room.area_sqm, '')} მ²` : '';
                const pillW = Math.min(m.w - 10, Math.max(44, Math.max(nameStr.length * 6.0, areaStr.length * 6.5) + 12));
                const pillH = areaStr ? 26 : 16;

                labelsLayer.appendChild(svgEl('rect', {
                    x: cx - pillW / 2,
                    y: cy - pillH / 2,
                    width: pillW,
                    height: pillH,
                    rx: 2,
                    class: 'cad-fp-label-plate',
                }));

                const nameText = svgEl('text', {
                    x: cx,
                    y: areaStr ? cy - 2 : cy + 3.5,
                    'text-anchor': 'middle',
                    class: 'cad-fp-room-name',
                    'font-size': m.w < 82 ? '9.2' : '10.2',
                });
                nameText.textContent = nameStr;
                labelsLayer.appendChild(nameText);

                if (areaStr) {
                    const areaText = svgEl('text', {
                        x: cx,
                        y: cy + 10,
                        'text-anchor': 'middle',
                        class: 'cad-fp-room-area',
                        'font-size': m.w < 82 ? '9.2' : '10',
                    });
                    areaText.textContent = areaStr;
                    labelsLayer.appendChild(areaText);
                }
            } else if (m.room.area_sqm && m.w >= 26 && m.h >= 20) {
                const areaText = svgEl('text', {
                    x: cx, y: cy + 3, 'text-anchor': 'middle',
                    class: 'cad-fp-room-area', 'font-size': '8.8',
                });
                areaText.textContent = `${fmtNum(m.room.area_sqm, '')} მ²`;
                labelsLayer.appendChild(areaText);
            }
        });

        svg.append(floorFillsLayer, furnitureLayer, interiorWallsLayer, exteriorWallsLayer, openingsLayer, labelsLayer);

        // 7. Outer Overall Dimensions ONLY (Top width + Left depth with 45-degree architectural ticks)
        const tick = 5;
        const dimTopY = minY - 24;
        svg.appendChild(svgEl('line', { x1: minX, y1: minY - 7, x2: minX, y2: dimTopY - 6, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: maxX, y1: minY - 7, x2: maxX, y2: dimTopY - 6, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: minX - 6, y1: dimTopY, x2: maxX + 6, y2: dimTopY, class: 'cad-fp-dim-line' }));
        svg.appendChild(svgEl('line', { x1: minX - tick, y1: dimTopY + tick, x2: minX + tick, y2: dimTopY - tick, class: 'cad-fp-dim-tick' }));
        svg.appendChild(svgEl('line', { x1: maxX - tick, y1: dimTopY + tick, x2: maxX + tick, y2: dimTopY - tick, class: 'cad-fp-dim-tick' }));
        svg.appendChild(svgEl('rect', { x: (minX + maxX) / 2 - 35, y: dimTopY - 11, width: 70, height: 20, class: 'cad-fp-dim-pill' }));
        const topDimTxt = svgEl('text', { x: (minX + maxX) / 2, y: dimTopY + 3, 'text-anchor': 'middle', class: 'cad-fp-dim-text' });
        topDimTxt.textContent = `${fmtNum(widthM, '12')} მ`;
        svg.appendChild(topDimTxt);

        const dimLeftX = minX - 26;
        svg.appendChild(svgEl('line', { x1: minX - 7, y1: minY, x2: dimLeftX - 6, y2: minY, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: minX - 7, y1: maxY, x2: dimLeftX - 6, y2: maxY, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX, y1: minY - 6, x2: dimLeftX, y2: maxY + 6, class: 'cad-fp-dim-line' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX - tick, y1: minY + tick, x2: dimLeftX + tick, y2: minY - tick, class: 'cad-fp-dim-tick' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX - tick, y1: maxY + tick, x2: dimLeftX + tick, y2: maxY - tick, class: 'cad-fp-dim-tick' }));
        const leftDimG = svgEl('g', { transform: `translate(${dimLeftX}, ${(minY + maxY) / 2}) rotate(-90)` });
        leftDimG.appendChild(svgEl('rect', { x: -34, y: -11, width: 68, height: 20, class: 'cad-fp-dim-pill' }));
        const leftDimTxt = svgEl('text', { x: 0, y: 3, 'text-anchor': 'middle', class: 'cad-fp-dim-text' });
        leftDimTxt.textContent = `${fmtNum(depthM, '9.5')} მ`;
        leftDimG.appendChild(leftDimTxt);
        svg.appendChild(leftDimG);

        // 8. North Compass Badge (top-right inside frame)
        const northG = svgEl('g', { transform: `translate(${W - 34}, 32)` });
        northG.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 12, fill: 'none', class: 'cad-fp-compass', 'stroke-width': 1 }));
        northG.appendChild(svgEl('polygon', { points: '0,-9 3.5,3 0,0.5 -3.5,3', class: 'cad-fp-compass-arrow' }));
        const nTxt = svgEl('text', { x: 0, y: 22, 'text-anchor': 'middle', class: 'cad-fp-compass-label' });
        nTxt.textContent = 'N';
        northG.appendChild(nTxt);
        svg.appendChild(northG);

        // 9. Bottom Architectural Title Block Strip
        const stripY = H - 40;
        svg.appendChild(svgEl('line', { x1: 8, y1: stripY, x2: W - 8, y2: stripY, class: 'cad-fp-frame', 'stroke-width': 1 }));
        const leftTitle = svgEl('text', { x: 18, y: stripY + 20, class: 'cad-fp-sheet-title' });
        leftTitle.textContent = `${floorTitle.toUpperCase()} · ესკიზური გეგმა`;
        svg.appendChild(leftTitle);
        const rightMeta = svgEl('text', { x: W - 18, y: stripY + 20, 'text-anchor': 'end', class: 'cad-fp-sheet-meta' });
        rightMeta.textContent = `გაბარიტი: ${fmtNum(widthM, '12')} × ${fmtNum(depthM, '9.5')} მ  |  სულ ~${fmtNum(totalArea, '100')} მ²`;
        svg.appendChild(rightMeta);

        return svg;
    }

    function createFloorplansGallery(floorplans, options = {}) {
        const list = Array.isArray(floorplans) ? floorplans.filter((f) => f && typeof f === 'object') : [];
        const wrap = document.createElement('div');
        wrap.className = 'cad-fp-gallery' + (options.compact ? ' is-compact' : '');
        if (!list.length) return wrap;

        const tabsBar = document.createElement('div');
        tabsBar.className = 'cad-fp-tabs';

        const stage = document.createElement('div');
        stage.className = 'cad-fp-stage';

        const legend = document.createElement('div');
        legend.className = 'cad-fp-legend';

        let activeIdx = 0;

        function paintFloor(idx) {
            activeIdx = idx;
            const fp = list[idx];
            Array.from(tabsBar.children).forEach((btn, i) => {
                btn.classList.toggle('is-active', i === activeIdx);
                btn.setAttribute('aria-selected', String(i === activeIdx));
            });

            stage.replaceChildren();
            if (Array.isArray(fp.rooms) && fp.rooms.length) {
                stage.appendChild(renderSchematicFloorplanSVG(fp, { ...options, totalFloors: list.length }));
            } else {
                const fallback = document.createElement('div');
                fallback.className = 'cad-fp-text-fallback';
                fallback.textContent = fp.summary || fp.title || 'სართულის გეგმა';
                stage.appendChild(fallback);
            }

            legend.replaceChildren();
            (fp.rooms || []).forEach((room) => {
                const pill = document.createElement('span');
                pill.className = 'cad-fp-room-pill';
                const name = typeof room === 'string' ? room : (room.name || '');
                const area = typeof room === 'object' && room.area_sqm ? ` · ${fmtNum(room.area_sqm, '')} მ²` : '';
                if (!name) return;
                pill.textContent = `${name}${area}`;
                legend.appendChild(pill);
            });
        }

        list.forEach((fp, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cad-fp-tab-btn' + (idx === 0 ? ' is-active' : '');
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', String(idx === 0));
            const label = fp.title || (fp.floor === -1 ? 'სარდაფის სართული' : (fp.floor ? `სართული ${fp.floor}` : `გეგმა ${idx + 1}`));
            const areaTxt = fp.total_area_sqm || fp.area ? ` (${fmtNum(fp.total_area_sqm || fp.area, '')} მ²)` : '';
            btn.textContent = `${label}${areaTxt}`;
            btn.addEventListener('click', () => paintFloor(idx));
            tabsBar.appendChild(btn);
        });

        wrap.append(tabsBar, stage, legend);
        paintFloor(0);
        return wrap;
    }

    window.renderSchematicFloorplanSVG = renderSchematicFloorplanSVG;
    window.createFloorplansGallery = createFloorplansGallery;
})();
