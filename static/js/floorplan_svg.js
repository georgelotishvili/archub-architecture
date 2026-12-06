// ===== ARCHUB - CAD სქემატური სართულის გეგმების SVG რენდერერი =====
// აგენერირებს სუფთა ესკიზურ არქიტექტურულ სქემას: მხოლოდ გაბარიტული ზომები + ოთახების ფართობები (მ²)

(function () {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const ZONE_STYLES = {
        living:  { fill: 'rgba(255, 102, 51, 0.08)',  accent: '#FF6633' },
        kitchen: { fill: 'rgba(234, 179, 8, 0.09)',   accent: '#CA8A04' },
        bedroom: { fill: 'rgba(59, 130, 246, 0.08)',  accent: '#2563EB' },
        bath:    { fill: 'rgba(20, 184, 166, 0.11)',  accent: '#0D9488' },
        hall:    { fill: 'rgba(148, 163, 184, 0.11)', accent: '#64748B' },
        terrace: { fill: 'rgba(34, 197, 94, 0.09)',   accent: '#16A34A' },
        utility: { fill: 'rgba(100, 116, 139, 0.10)', accent: '#475569' },
        garage:   { fill: 'rgba(71, 85, 105, 0.13)',   accent: '#334155' },
        office:   { fill: 'rgba(168, 85, 247, 0.08)',  accent: '#7C3AED' },
        basement: { fill: 'rgba(100, 116, 139, 0.14)', accent: '#475569' },
    };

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

    function renderSchematicFloorplanSVG(floor, options = {}) {
        const fp = floor && typeof floor === 'object' ? floor : {};
        const rooms = Array.isArray(fp.rooms) ? fp.rooms : [];
        const widthM = Number(fp.overall_width_m) || 12.0;
        const depthM = Number(fp.overall_depth_m) || 9.5;
        const totalArea = fp.total_area_sqm || fp.area || rooms.reduce((s, r) => s + (Number(r.area_sqm) || 0), 0);
        const floorTitle = String(fp.title || (fp.floor ? `სართული ${fp.floor}` : 'სართულის გეგმა'));

        const W = 560;
        const H = 390;
        const svg = svgEl('svg', {
            class: 'cad-floorplan-svg',
            viewBox: `0 0 ${W} ${H}`,
            role: 'img',
            'aria-label': `${floorTitle} — ${fmtNum(widthM, '12')}მ × ${fmtNum(depthM, '9.5')}მ (${fmtNum(totalArea, '100')} მ²)`,
        });

        // Subtle CAD drafting grid pattern
        const patId = `cadGrid_${Math.random().toString(36).slice(2, 9)}`;
        const defs = svgEl('defs');
        const pat = svgEl('pattern', {
            id: patId,
            width: 20,
            height: 20,
            patternUnits: 'userSpaceOnUse',
        });
        pat.appendChild(svgEl('path', {
            d: 'M 20 0 L 0 0 0 20',
            fill: 'none',
            class: 'cad-fp-grid-line',
            'stroke-width': 0.7,
        }));
        defs.appendChild(pat);
        svg.appendChild(defs);

        // Background plate
        svg.appendChild(svgEl('rect', {
            x: 0,
            y: 0,
            width: W,
            height: H,
            class: 'cad-fp-bg',
        }));
        svg.appendChild(svgEl('rect', {
            x: 0,
            y: 0,
            width: W,
            height: H,
            fill: `url(#${patId})`,
        }));

        // Architectural outer sheet border
        svg.appendChild(svgEl('rect', {
            x: 8,
            y: 8,
            width: W - 16,
            height: H - 16,
            fill: 'none',
            class: 'cad-fp-frame',
            'stroke-width': 1,
        }));

        // Compute proportional drawing area inside sheet (preserve aspect ratio cleanly)
        const availLeft = 72;
        const availTop = 64;
        const availW = W - 108;
        const availH = H - 122;
        const ratio = Math.max(0.55, Math.min(2.0, widthM / depthM));

        let drawW = availW;
        let drawH = drawW / ratio;
        if (drawH > availH) {
            drawH = availH;
            drawW = drawH * ratio;
        }
        const ox = availLeft + (availW - drawW) / 2;
        const oy = availTop + (availH - drawH) / 2;

        // Top overall width dimension line (ONLY exterior overall dimension!)
        const dimTopY = oy - 22;
        const tick = 5;
        svg.appendChild(svgEl('line', { x1: ox, y1: oy - 6, x2: ox, y2: dimTopY - 6, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: ox + drawW, y1: oy - 6, x2: ox + drawW, y2: dimTopY - 6, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: ox - 6, y1: dimTopY, x2: ox + drawW + 6, y2: dimTopY, class: 'cad-fp-dim-line' }));
        // 45-degree architectural ticks
        svg.appendChild(svgEl('line', { x1: ox - tick, y1: dimTopY + tick, x2: ox + tick, y2: dimTopY - tick, class: 'cad-fp-dim-tick' }));
        svg.appendChild(svgEl('line', { x1: ox + drawW - tick, y1: dimTopY + tick, x2: ox + drawW + tick, y2: dimTopY - tick, class: 'cad-fp-dim-tick' }));

        const topDimPill = svgEl('rect', {
            x: ox + drawW / 2 - 34,
            y: dimTopY - 12,
            width: 68,
            height: 20,
            class: 'cad-fp-dim-pill',
        });
        svg.appendChild(topDimPill);
        const topDimText = svgEl('text', {
            x: ox + drawW / 2,
            y: dimTopY + 3,
            'text-anchor': 'middle',
            class: 'cad-fp-dim-text',
        });
        topDimText.textContent = `${fmtNum(widthM, '12')} მ`;
        svg.appendChild(topDimText);

        // Left overall depth dimension line (ONLY exterior overall dimension!)
        const dimLeftX = ox - 24;
        svg.appendChild(svgEl('line', { x1: ox - 6, y1: oy, x2: dimLeftX - 6, y2: oy, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: ox - 6, y1: oy + drawH, x2: dimLeftX - 6, y2: oy + drawH, class: 'cad-fp-dim-ext' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX, y1: oy - 6, x2: dimLeftX, y2: oy + drawH + 6, class: 'cad-fp-dim-line' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX - tick, y1: oy + tick, x2: dimLeftX + tick, y2: oy - tick, class: 'cad-fp-dim-tick' }));
        svg.appendChild(svgEl('line', { x1: dimLeftX - tick, y1: oy + drawH + tick, x2: dimLeftX + tick, y2: oy + drawH - tick, class: 'cad-fp-dim-tick' }));

        const leftDimG = svgEl('g', {
            transform: `translate(${dimLeftX}, ${oy + drawH / 2}) rotate(-90)`,
        });
        leftDimG.appendChild(svgEl('rect', {
            x: -32,
            y: -11,
            width: 64,
            height: 20,
            class: 'cad-fp-dim-pill',
        }));
        const leftDimText = svgEl('text', {
            x: 0,
            y: 3,
            'text-anchor': 'middle',
            class: 'cad-fp-dim-text',
        });
        leftDimText.textContent = `${fmtNum(depthM, '9.5')} მ`;
        leftDimG.appendChild(leftDimText);
        svg.appendChild(leftDimG);

        // Building footprint shadow / base
        svg.appendChild(svgEl('rect', {
            x: ox,
            y: oy,
            width: drawW,
            height: drawH,
            class: 'cad-fp-footprint-base',
        }));

        // Rooms inside footprint
        rooms.forEach((room) => {
            const rx = ox + (Math.max(0, Math.min(100, Number(room.x) || 0)) / 100) * drawW;
            const ry = oy + (Math.max(0, Math.min(100, Number(room.y) || 0)) / 100) * drawH;
            const rw = (Math.max(4, Math.min(100, Number(room.w) || 20)) / 100) * drawW;
            const rh = (Math.max(4, Math.min(100, Number(room.h) || 20)) / 100) * drawH;
            const zone = ZONE_STYLES[String(room.zone || '').toLowerCase()] || ZONE_STYLES.living;

            const isTerrace = String(room.zone || '').toLowerCase() === 'terrace';
            svg.appendChild(svgEl('rect', {
                x: rx,
                y: ry,
                width: rw,
                height: rh,
                fill: zone.fill,
                class: isTerrace ? 'cad-fp-room-terrace' : 'cad-fp-room-wall',
                'stroke-width': 1.7,
                'stroke-dasharray': isTerrace ? '5 4' : undefined,
            }));

            // Room name & area centered cleanly if box is wide/tall enough
            const cx = rx + rw / 2;
            const cy = ry + rh / 2;
            if (rw >= 46 && rh >= 32) {
                const maxChars = Math.max(7, Math.floor(rw / 6.8));
                const nameText = svgEl('text', {
                    x: cx,
                    y: cy - 3,
                    'text-anchor': 'middle',
                    class: 'cad-fp-room-name',
                    'font-size': rw < 78 ? '9.5' : '11',
                });
                nameText.textContent = truncateLabel(room.name || 'ოთახი', maxChars);
                svg.appendChild(nameText);

                if (room.area_sqm) {
                    const areaText = svgEl('text', {
                        x: cx,
                        y: cy + 12,
                        'text-anchor': 'middle',
                        class: 'cad-fp-room-area',
                        'font-size': rw < 78 ? '9.5' : '10.5',
                    });
                    areaText.textContent = `${fmtNum(room.area_sqm, '')} მ²`;
                    svg.appendChild(areaText);
                }
            } else if (room.area_sqm && rw >= 26 && rh >= 18) {
                const areaText = svgEl('text', {
                    x: cx,
                    y: cy + 4,
                    'text-anchor': 'middle',
                    class: 'cad-fp-room-area',
                    'font-size': '9',
                });
                areaText.textContent = `${fmtNum(room.area_sqm, '')} მ²`;
                svg.appendChild(areaText);
            }
        });

        // Thick exterior architectural perimeter wall (drawn on top of partitions)
        svg.appendChild(svgEl('rect', {
            x: ox,
            y: oy,
            width: drawW,
            height: drawH,
            fill: 'none',
            class: 'cad-fp-outer-wall',
            'stroke-width': 4.2,
        }));

        // Subtle North compass badge (top-right inside frame)
        const northG = svgEl('g', { transform: `translate(${W - 34}, 32)` });
        northG.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 12, fill: 'none', class: 'cad-fp-compass', 'stroke-width': 1 }));
        northG.appendChild(svgEl('polygon', { points: '0,-9 3.5,3 0,0.5 -3.5,3', class: 'cad-fp-compass-arrow' }));
        const nTxt = svgEl('text', { x: 0, y: 22, 'text-anchor': 'middle', class: 'cad-fp-compass-label' });
        nTxt.textContent = 'N';
        northG.appendChild(nTxt);
        svg.appendChild(northG);

        // Bottom architectural title block strip
        const stripY = H - 40;
        svg.appendChild(svgEl('line', {
            x1: 8,
            y1: stripY,
            x2: W - 8,
            y2: stripY,
            class: 'cad-fp-frame',
            'stroke-width': 1,
        }));

        const leftTitle = svgEl('text', {
            x: 18,
            y: stripY + 19,
            class: 'cad-fp-sheet-title',
        });
        leftTitle.textContent = `${floorTitle.toUpperCase()} · ესკიზური სქემა`;
        svg.appendChild(leftTitle);

        const rightMeta = svgEl('text', {
            x: W - 18,
            y: stripY + 19,
            'text-anchor': 'end',
            class: 'cad-fp-sheet-meta',
        });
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
                stage.appendChild(renderSchematicFloorplanSVG(fp, options));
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
            const label = fp.title || (fp.floor ? `სართული ${fp.floor}` : `გეგმა ${idx + 1}`);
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
