// ===== ARCHUB - მთავარი JavaScript ფაილი =====
// ეს ფაილი შეიცავს მთავარი გვერდის ფუნქციონალს
// ავტორიზაცია, პროექტების ჩატვირთვა, კონტაქტ ფორმა

// API-დან მოსული სურათები მხოლოდ აპლიკაციის upload საქაღალდეებიდან ჩაიტვირთოს.
function getSafeUploadedImageUrl(value) {
    if (typeof value !== 'string') return null;

    const rawValue = value.trim().replace(/\\/g, '/');
    if (!rawValue || rawValue.startsWith('//')) return null;

    try {
        const decodedRawPath = decodeURIComponent(rawValue).split(/[?#]/, 1)[0];
        if (decodedRawPath.split('/').includes('..')) return null;

        const candidate = new URL(rawValue, window.location.origin);
        if (candidate.origin !== window.location.origin || candidate.username || candidate.password) {
            return null;
        }

        const pathname = decodeURIComponent(candidate.pathname);
        const allowedUpload = /^\/static\/uploads\/(?:main|gallery|carousel|generated)\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|gif|webp)$/i;
        return allowedUpload.test(pathname) ? pathname : null;
    } catch (error) {
        return null;
    }
}

window.getSafeUploadedImageUrl = getSafeUploadedImageUrl;

function createUploadedImage(value, altText, className = '', loading = 'lazy') {
    const safeUrl = getSafeUploadedImageUrl(value);
    if (!safeUrl) return null;

    const image = document.createElement('img');
    image.src = safeUrl;
    image.alt = String(altText || '');
    image.loading = loading;
    if (className) image.className = className;
    if (className === 'cad-slide-image') {
        image.addEventListener('load', () => {
            image.style.setProperty('--photo-aspect', image.naturalWidth / image.naturalHeight);
            image.classList.add('cad-object');
        }, { once: true });
    }
    image.addEventListener('error', () => {
        if (image.parentNode) {
            image.replaceWith(createImagePlaceholder('ფოტო ვერ ჩაიტვირთა'));
        }
    }, { once: true });
    return image;
}

function createImagePlaceholder(message = 'ფოტო არ არის') {
    const placeholder = document.createElement('div');
    placeholder.className = 'image-placeholder cad-object';
    placeholder.textContent = message;
    placeholder.style.cssText = 'width: 100%; min-height: 160px; display: flex; align-items: center; justify-content: center; background: #f5f5f5; color: #777;';
    return placeholder;
}

function replaceWithMessage(container, message) {
    const messageElement = document.createElement('div');
    messageElement.style.cssText = 'width: 100%; text-align: center; color: #666; padding: 40px;';
    messageElement.textContent = String(message || '');
    container.replaceChildren(messageElement);
    return messageElement;
}

function createLikeButton(className, projectId, isLiked, iconSize = 20) {
    const numericProjectId = Number(projectId);
    if (!Number.isSafeInteger(numericProjectId) || numericProjectId < 1) return null;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.classList.toggle('liked', Boolean(isLiked));
    button.dataset.projectId = String(numericProjectId);
    button.setAttribute('aria-label', 'პროექტის მოწონება');
    button.setAttribute('aria-pressed', String(Boolean(isLiked)));

    const svgNamespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('width', String(iconSize));
    svg.setAttribute('height', String(iconSize));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', isLiked ? '#ffffff' : 'none');
    svg.setAttribute('stroke', '#ffffff');
    svg.setAttribute('stroke-width', '2');

    const path = document.createElementNS(svgNamespace, 'path');
    path.setAttribute('d', 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3');
    svg.appendChild(path);
    button.appendChild(svg);
    return button;
}

// ===== Toast Notification სისტემა =====
const Toast = {
    container: null,
    
    init() {
        if (this.container) return;
        this.container = document.createElement('div');
        this.container.className = 'toast-container';
        document.body.appendChild(this.container);
    },
    
    show(message, type = 'info', duration = 4000) {
        this.init();
        
        const icons = {
            success: '✓',
            error: '✕',
            warning: '⚠',
            info: 'ℹ'
        };
        const safeType = Object.prototype.hasOwnProperty.call(icons, type) ? type : 'info';
        
        const toast = document.createElement('div');
        toast.className = `toast cad-object ${safeType}`;

        const icon = document.createElement('span');
        icon.className = 'toast-icon';
        icon.textContent = icons[safeType];

        const messageElement = document.createElement('span');
        messageElement.className = 'toast-message';
        messageElement.textContent = String(message ?? '');

        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.className = 'toast-close';
        closeButton.textContent = '×';
        closeButton.addEventListener('click', () => toast.remove());

        toast.append(icon, messageElement, closeButton);
        
        this.container.appendChild(toast);
        
        // ავტომატური წაშლა
        if (duration > 0) {
            setTimeout(() => {
                toast.classList.add('hiding');
                setTimeout(() => toast.remove(), 300);
            }, duration);
        }
        
        return toast;
    },
    
    success(message, duration) { return this.show(message, 'success', duration); },
    error(message, duration) { return this.show(message, 'error', duration); },
    warning(message, duration) { return this.show(message, 'warning', duration); },
    info(message, duration) { return this.show(message, 'info', duration); }
};

// გლობალურად ხელმისაწვდომი
window.Toast = Toast;

function cadSnapPoints(object, bounds) {
    const probes = object.querySelectorAll(':scope > .cad-corner');
    const corners = probes.length
        ? Array.from(probes, probe => probe.getBoundingClientRect())
        : [
            { x: bounds.left, y: bounds.top }, { x: bounds.right, y: bounds.top },
            { x: bounds.right, y: bounds.bottom }, { x: bounds.left, y: bounds.bottom }
        ];
    return corners.flatMap((corner, index) => {
        const end = corners[(index + 1) % corners.length];
        return [
            { kind: 'endpoint', x: corner.x, y: corner.y },
            { kind: 'midpoint', x: (corner.x + end.x) / 2, y: (corner.y + end.y) / 2 }
        ];
    });
}

function cadPointVisible(object, point, bounds) {
    const hit = document.elementFromPoint(point.x, point.y);
    if (!hit) return false;
    const owner = hit.closest('.cad-object');
    if (owner === object) return true;
    if (owner && !owner.contains(object)) return false;
    // At an outer edge the hit may belong to the surrounding surface. Sample
    // two pixels inward to distinguish that edge from a clipped or covered one.
    const dx = bounds.left + bounds.width / 2 - point.x;
    const dy = bounds.top + bounds.height / 2 - point.y;
    const scale = 2 / Math.max(1, Math.hypot(dx, dy));
    return document.elementFromPoint(point.x + dx * scale, point.y + dy * scale)?.closest('.cad-object') === object;
}

function nearestCadSnap(surface, hovered, x, y) {
    const radius = 12;
    let bestDistance = radius;
    let nearest = null;
    const scope = hovered && !hovered.contains(surface) ? hovered : surface;
    const candidates = scope.getElementsByClassName('cad-object');
    const nearby = hovered ? [hovered, ...candidates] : candidates;
    for (const object of nearby) {
        const bounds = object.getBoundingClientRect();
        if (!bounds.width || x < bounds.left - radius || x > bounds.right + radius ||
            y < bounds.top - radius || y > bounds.bottom + radius) continue;

        for (const point of cadSnapPoints(object, bounds)) {
            const distance = Math.hypot(x - point.x, y - point.y);
            if (distance > bestDistance) continue;
            if (!cadPointVisible(object, point, bounds)) continue;
            bestDistance = distance;
            nearest = { object, ...point };
        }
    }
    return nearest;
}

function initCadTheme() {
    const modeBtns = Array.from(document.querySelectorAll('[data-view-mode]'));
    const MODE_KEY = 'archub_view_mode';
    const VALID_MODES = new Set(['cad', 'dark', 'blueprint', 'plain']);

    const syncMetaTheme = (mode) => {
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (!metaTheme) return;
        if (mode === 'blueprint') {
            metaTheme.setAttribute('content', '#09213E');
        } else if (mode === 'dark') {
            metaTheme.setAttribute('content', '#0E1117');
        } else {
            metaTheme.setAttribute('content', '#FF6633');
        }
    };

    const resolveSavedMode = () => {
        try {
            const saved = localStorage.getItem(MODE_KEY);
            if (VALID_MODES.has(saved)) return saved;
            if (sessionStorage.getItem('archub_cad_blueprint') === 'true') return 'blueprint';
            if (localStorage.getItem('archub_cad_theme') === 'dark') return 'dark';
            if (localStorage.getItem('archub_cad_enabled') === 'false') return 'plain';
        } catch {
            // Fall through to DOM classes
        }
        const root = document.documentElement;
        if (root.classList.contains('cad-blueprint')) return 'blueprint';
        if (root.classList.contains('cad-dark')) return 'dark';
        if (root.classList.contains('cad-plain')) return 'plain';
        return 'cad';
    };

    const applyViewMode = (requestedMode, persist = true) => {
        const mode = VALID_MODES.has(requestedMode) ? requestedMode : 'cad';
        const root = document.documentElement;
        root.classList.toggle('cad-dark', mode === 'dark');
        root.classList.toggle('cad-blueprint', mode === 'blueprint');
        root.classList.toggle('cad-plain', mode === 'plain');
        root.dataset.viewMode = mode;

        modeBtns.forEach((btn) => {
            const isActive = btn.dataset.viewMode === mode;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
        });

        if (persist) {
            try {
                localStorage.setItem(MODE_KEY, mode);
                localStorage.setItem('archub_cad_theme', mode === 'dark' ? 'dark' : 'light');
                localStorage.setItem('archub_cad_enabled', mode === 'plain' ? 'false' : 'true');
                sessionStorage.setItem('archub_cad_blueprint', mode === 'blueprint' ? 'true' : 'false');
            } catch {
                // Ignore storage errors in restricted browsing modes.
            }
        }

        syncMetaTheme(mode);
        window.dispatchEvent(new CustomEvent('archub:viewModeChange', { detail: { mode } }));
    };

    window.setArchubViewMode = (mode) => applyViewMode(mode, true);
    applyViewMode(resolveSavedMode(), false);

    modeBtns.forEach((btn) => {
        btn.addEventListener('click', (event) => {
            event.stopPropagation();
            const targetMode = btn.dataset.viewMode;
            if (targetMode) {
                applyViewMode(targetMode, true);
            }
        });
    });
}

function initArchDecorations() {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    // 1. Hero Carousel: Architectural Registration Frame + Live PLATE 01 / 04 Indicator
    const carousel = document.querySelector('.main > .carousel');
    const carouselTrack = document.getElementById('carouselContainer');
    if (carousel && carouselTrack && !carousel.querySelector('.cad-plate-stamp')) {
        const vignette = document.createElement('div');
        vignette.className = 'carousel-vignette';
        vignette.setAttribute('aria-hidden', 'true');
        carousel.appendChild(vignette);

        const plate = document.createElement('div');
        plate.className = 'cad-plate-stamp';
        plate.setAttribute('aria-hidden', 'true');
        plate.innerHTML =
            '<span class="cad-plate-dot"></span>' +
            '<span class="cad-plate-code">PLATE 01 / 04</span>' +
            '<span class="cad-plate-track"><span class="cad-plate-fill"></span></span>';
        carousel.appendChild(plate);

        const plateCode = plate.querySelector('.cad-plate-code');
        const syncPlate = () => {
            const slides = carouselTrack.querySelectorAll('.carousel-slide');
            if (!slides.length || !plateCode) return;
            let activeIdx = 0;
            slides.forEach((slide, idx) => {
                if (slide.classList.contains('active')) activeIdx = idx;
            });
            const cur = String(activeIdx + 1).padStart(2, '0');
            const tot = String(slides.length).padStart(2, '0');
            plateCode.textContent = `PLATE ${cur} / ${tot}`;
        };

        const observer = new MutationObserver(syncPlate);
        observer.observe(carouselTrack, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        syncPlate();
    }

    // 2. Section 1: Structural Axis Strip (A / B) + Architectural North Compass Watermark
    const section1 = document.querySelector('.section-1');
    if (section1 && !section1.querySelector('.cad-axis-strip')) {
        const axisStrip = document.createElement('div');
        axisStrip.className = 'cad-axis-strip';
        axisStrip.setAttribute('aria-hidden', 'true');
        axisStrip.innerHTML =
            '<span class="cad-axis-bubble" data-arch-axis="A">A</span>' +
            '<span class="cad-axis-rule"></span>' +
            '<span class="cad-axis-scale">1:100 · ARCHUB</span>' +
            '<span class="cad-axis-rule"></span>' +
            '<span class="cad-axis-bubble" data-arch-axis="B">B</span>';
        section1.appendChild(axisStrip);

        const bubbleA = axisStrip.querySelector('[data-arch-axis="A"]');
        const bubbleB = axisStrip.querySelector('[data-arch-axis="B"]');
        const leftCol = section1.querySelector('.section-1-left');
        const rightCol = section1.querySelector('.section-1-right');

        if (leftCol && bubbleA) {
            leftCol.addEventListener('pointerenter', () => bubbleA.classList.add('is-active'));
            leftCol.addEventListener('pointerleave', () => bubbleA.classList.remove('is-active'));
        }
        if (rightCol && bubbleB) {
            rightCol.addEventListener('pointerenter', () => bubbleB.classList.add('is-active'));
            rightCol.addEventListener('pointerleave', () => bubbleB.classList.remove('is-active'));
        }

        // Delicate North-Arrow & Elevation Crosshair Watermark SVG
        const compass = document.createElementNS(SVG_NS, 'svg');
        compass.setAttribute('class', 'cad-compass-watermark');
        compass.setAttribute('viewBox', '0 0 120 120');
        compass.setAttribute('fill', 'none');
        compass.setAttribute('aria-hidden', 'true');
        compass.innerHTML =
            '<circle cx="60" cy="60" r="46" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 3"/>' +
            '<circle cx="60" cy="60" r="32" stroke="currentColor" stroke-width="0.8"/>' +
            '<line x1="60" y1="4" x2="60" y2="116" stroke="currentColor" stroke-width="0.8"/>' +
            '<line x1="4" y1="60" x2="116" y2="60" stroke="currentColor" stroke-width="0.8"/>' +
            '<polygon points="60,14 66,44 60,38 54,44" fill="currentColor"/>' +
            '<text x="60" y="11" text-anchor="middle" font-size="8" font-family="monospace" fill="currentColor">N</text>';
        section1.appendChild(compass);
    }

    // 3. Section 2: Structural Elevation Axis Tag (C-01 / C-02)
    const section2 = document.getElementById('section2');
    if (section2 && !section2.querySelector('.cad-section-axis')) {
        const tag = document.createElement('div');
        tag.className = 'cad-section-axis';
        tag.setAttribute('aria-hidden', 'true');
        tag.innerHTML =
            '<span class="cad-axis-bubble" data-arch-axis="C">C</span>' +
            '<span class="cad-section-axis-code">SEC · 02</span>';
        section2.appendChild(tag);

        const bubbleC = tag.querySelector('[data-arch-axis="C"]');
        section2.addEventListener('pointerenter', () => bubbleC?.classList.add('is-active'));
        section2.addEventListener('pointerleave', () => bubbleC?.classList.remove('is-active'));
    }
}

function initCadCursor() {
    initCadTheme();
    initArchDecorations();

    const cursor = document.getElementById('cadCursor');
    if (!cursor) return;

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const CAD_KEY = 'archub_cad_enabled';
    const GRID_STEP = 24;
    const SUPPRESS_SELECTOR = [
        'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"])',
        'textarea',
        'select',
        '[contenteditable="true"]',
        'iframe',
        'video',
        '.auth-modal.active',
        '.auth-modal.active *',
        'dialog.cabinet-dialog[open]',
        'dialog.cabinet-dialog[open] *',
        '.ai-arch-drawer.is-open',
        '.ai-arch-drawer.is-open *',
        '.ai-arch-trigger',
        '.ai-arch-trigger *',
        '.ai-arch-lightbox:not([hidden])',
        '.ai-arch-lightbox:not([hidden]) *',
    ].join(', ');
    const INTERACTIVE_SELECTOR = 'a, button, label, summary, [role="button"], .project-card, .like-btn, .dot, .close-icon, .nav-icon';

    const inspectGroup = cursor.querySelector('.cad-inspect-group');
    const inspectDim = cursor.querySelector('.cad-inspect-dim');
    const crosshairX = cursor.querySelector('.cad-crosshair-x');
    const crosshairY = cursor.querySelector('.cad-crosshair-y');
    const pickbox = cursor.querySelector('.cad-pickbox');
    const rulerX = cursor.querySelector('.cad-ruler-x');
    const rulerY = cursor.querySelector('.cad-ruler-y');
    const hud = cursor.querySelector('.cad-hud');
    const marker = cursor.querySelector('.cad-snap');
    const distSvg = cursor.querySelector('.cad-dist-svg');
    const distLine = cursor.querySelector('.cad-dist-line');
    const distStart = cursor.querySelector('.cad-dist-start');
    const distEnd = cursor.querySelector('.cad-dist-end');
    const distLabel = cursor.querySelector('.cad-dist-label');
    const toggleBtn = document.getElementById('cadToggleBtn');

    const mouseAvailable = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const padCoord = (value) => String(Math.max(0, Math.round(value))).padStart(4, '0');

    const isCadEnabled = () => !document.documentElement.classList.contains('cad-plain');

    let activeObject = null;
    let activeSnapKind = '';
    let hasPointer = false;
    let suppressed = false;
    let rawX = 0;
    let rawY = 0;
    let isShift = false;
    let measuring = false;
    let startX = 0;
    let startY = 0;
    let frame = 0;

    const isDesktop = () => window.innerWidth >= 768 && mouseAvailable.matches && !reducedMotion.matches;

    const syncRootCursor = () => {
        const active = isCadEnabled() && isDesktop() && hasPointer && !suppressed && !cursor.hidden;
        document.documentElement.classList.toggle('cad-cursor-active', active);
        document.body.classList.toggle('cad-cursor-active', active);
    };

    const stopMeasuring = () => {
        if (!measuring) return;
        measuring = false;
        distSvg?.classList.remove('is-active');
        distLabel?.classList.remove('is-active');
    };

    const clearInspectOverlay = () => {
        if (inspectGroup) inspectGroup.replaceChildren();
        if (inspectDim) {
            inspectDim.classList.remove('is-active');
            inspectDim.textContent = '';
        }
    };

    const paintInspectOverlay = (object) => {
        if (!inspectGroup || !inspectDim) return;
        inspectGroup.replaceChildren();

        if (!object || measuring || suppressed || !isCadEnabled()) {
            inspectDim.classList.remove('is-active');
            return;
        }

        // Never draw CAD corner grip squares over buttons, form controls, or open modals
        if (object.matches('button, input, textarea, select, .cabinet-btn, .contact-submit-btn') || object.closest('.auth-modal, dialog, form')) {
            inspectDim.classList.remove('is-active');
            return;
        }

        const bounds = object.getBoundingClientRect();
        if (bounds.width < 28 || bounds.height < 22) {
            inspectDim.classList.remove('is-active');
            return;
        }

        const svgEl = (tag, attrs) => {
            const el = document.createElementNS(SVG_NS, tag);
            Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
            return el;
        };

        // 1. AutoCAD Selection Grip Squares at all 4 actual corners (including rotated .photo-1..4!)
        const probes = object.querySelectorAll(':scope > .cad-corner');
        const corners = probes.length === 4
            ? Array.from(probes, (p) => {
                const r = p.getBoundingClientRect();
                return { x: r.left, y: r.top };
            })
            : [
                { x: bounds.left, y: bounds.top },
                { x: bounds.right, y: bounds.top },
                { x: bounds.right, y: bounds.bottom },
                { x: bounds.left, y: bounds.bottom },
            ];

        corners.forEach((pt) => {
            inspectGroup.appendChild(svgEl('rect', {
                class: 'cad-grip-square',
                x: (pt.x - 3).toFixed(1),
                y: (pt.y - 3).toFixed(1),
                width: 6,
                height: 6,
            }));
        });

        // 2. Architectural Dimension Line with 45-degree Drafting Tick Slashes on larger objects
        const showDimLine = bounds.width >= 115 && bounds.height >= 42 && !object.closest('.header');
        if (!showDimLine) {
            inspectDim.classList.remove('is-active');
            return;
        }

        const w = Math.round(bounds.width);
        const h = Math.round(bounds.height);
        const placeBelow = bounds.top < 158;
        const dimY = placeBelow ? bounds.bottom + 12 : bounds.top - 12;
        const extStart = placeBelow ? bounds.bottom + 3 : bounds.top - 3;
        const extEnd = placeBelow ? dimY + 4 : dimY - 4;
        const x1 = Math.max(8, bounds.left);
        const x2 = Math.min(window.innerWidth - 8, bounds.right);

        if (x2 - x1 < 72 || dimY < 86 || dimY > window.innerHeight - 28) {
            inspectDim.classList.remove('is-active');
            return;
        }

        // Extension lines
        inspectGroup.appendChild(svgEl('line', { class: 'cad-dim-ext', x1, y1: extStart, x2: x1, y2: extEnd }));
        inspectGroup.appendChild(svgEl('line', { class: 'cad-dim-ext', x1: x2, y1: extStart, x2, y2: extEnd }));
        // Main dimension rule
        inspectGroup.appendChild(svgEl('line', { class: 'cad-dim-line', x1: x1 - 4, y1: dimY, x2: x2 + 4, y2: dimY }));
        // Authentic 45-degree architectural tick slashes at endpoints
        inspectGroup.appendChild(svgEl('line', { class: 'cad-dim-tick', x1: x1 - 3.5, y1: dimY + 3.5, x2: x1 + 3.5, y2: dimY - 3.5 }));
        inspectGroup.appendChild(svgEl('line', { class: 'cad-dim-tick', x1: x2 - 3.5, y1: dimY + 3.5, x2: x2 + 3.5, y2: dimY - 3.5 }));

        let labelText = `${w} × ${h}`;
        if (object.matches('.photo-1, .photo-2, .photo-3, .photo-4')) {
            labelText = `∠23° · ${w}×${h}`;
        } else if (object.classList.contains('energy-banner')) {
            labelText = `E-01 · ${w} × ${h}`;
        }

        inspectDim.textContent = labelText;
        const midX = Math.max(48, Math.min(window.innerWidth - 60, (x1 + x2) / 2));
        inspectDim.style.transform = `translate3d(${midX}px, ${dimY}px, 0) translate(-50%, -50%)`;
        inspectDim.classList.add('is-active');
    };

    const spawnCadPing = (x, y) => {
        if (!isCadEnabled() || !isDesktop() || suppressed) return;
        const ping = document.createElement('span');
        ping.className = 'cad-click-ping';
        ping.setAttribute('aria-hidden', 'true');
        ping.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        const host = document.querySelector('dialog[open]') || document.body;
        host.appendChild(ping);
        window.setTimeout(() => ping.remove(), 380);
    };

    const syncToggleUi = () => {
        const enabled = isCadEnabled();
        cursor.classList.toggle('is-disabled', !enabled);
        if (toggleBtn) {
            toggleBtn.classList.toggle('is-disabled', !enabled);
            toggleBtn.setAttribute('aria-pressed', String(enabled));
        }
        if (!enabled) {
            hideCursor();
        }
        syncRootCursor();
    };

    function getCoords() {
        if (!isShift) {
            return { x: rawX, y: rawY };
        }
        const scrollX = window.scrollX || 0;
        const scrollY = window.scrollY || 0;
        const docX = Math.round((rawX + scrollX) / GRID_STEP) * GRID_STEP;
        const docY = Math.round((rawY + scrollY) / GRID_STEP) * GRID_STEP;
        return {
            x: Math.max(0, Math.min(window.innerWidth, docX - scrollX)),
            y: Math.max(0, Math.min(window.innerHeight, docY - scrollY)),
        };
    }

    function paintCursor() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const { x, y } = getCoords();

        if (crosshairX) crosshairX.style.transform = `translate3d(0, ${y}px, 0)`;
        if (crosshairY) crosshairY.style.transform = `translate3d(${x}px, 0, 0)`;
        if (pickbox) pickbox.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        if (rulerX) rulerX.style.transform = `translate3d(${x}px, 0, 0)`;
        if (rulerY) rulerY.style.transform = `translate3d(0, ${y}px, 0)`;

        cursor.classList.toggle('is-snapping', isShift || Boolean(activeSnapKind));

        if (hud) {
            const docX = x + (window.scrollX || 0);
            const docY = y + (window.scrollY || 0);
            const tag = activeSnapKind
                ? (activeSnapKind === 'endpoint' ? 'END' : 'MID')
                : (isShift ? 'SNAP' : '');
            hud.innerHTML = tag
                ? `<span class="cad-x-tag">X</span>:${padCoord(docX)} <span class="cad-y-tag">Y</span>:${padCoord(docY)} · <span class="cad-snap-tag">${tag}</span>`
                : `<span class="cad-x-tag">X</span>:${padCoord(docX)} <span class="cad-y-tag">Y</span>:${padCoord(docY)}`;

            const flipX = x > vw - 165;
            const flipY = y > vh - 48;
            const hudX = flipX ? Math.max(8, x - 134) : x + 14;
            const hudY = flipY ? Math.max(8, y - 28) : y + 14;
            hud.style.transform = `translate3d(${hudX}px, ${hudY}px, 0)`;
        }

        if (measuring && distLine && distStart && distEnd && distLabel) {
            const dx = x - startX;
            const dy = y - startY;
            const dist = Math.hypot(dx, dy);
            const angle = Math.round((Math.atan2(-dy, dx) * 180) / Math.PI);

            distLine.setAttribute('x1', String(startX));
            distLine.setAttribute('y1', String(startY));
            distLine.setAttribute('x2', String(x));
            distLine.setAttribute('y2', String(y));
            distStart.setAttribute('cx', String(startX));
            distStart.setAttribute('cy', String(startY));
            distEnd.setAttribute('cx', String(x));
            distEnd.setAttribute('cy', String(y));

            const midX = Math.max(12, Math.min(vw - 185, (startX + x) / 2 + 8));
            const midY = Math.max(12, Math.min(vh - 36, (startY + y) / 2 - 22));
            distLabel.textContent = `L:${Math.round(dist)}px · ΔX:${Math.round(Math.abs(dx))} ΔY:${Math.round(Math.abs(dy))} · ${angle}°`;
            distLabel.style.transform = `translate3d(${midX}px, ${midY}px, 0)`;
        }
    }

    function paintSnap(object, point) {
        if (activeObject !== object) {
            activeObject?.classList.remove('is-cad-active');
            object?.classList.add('is-cad-active');
            activeObject = object;
        }
        activeSnapKind = point ? point.kind : '';
        if (point && marker) {
            marker.dataset.kind = point.kind;
            marker.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
        } else if (marker) {
            marker.removeAttribute('data-kind');
        }
        paintInspectOverlay(object);
    }

    function updateSnap() {
        frame = 0;
        if (cursor.hidden || suppressed || !isCadEnabled()) return;
        const { x, y } = getCoords();
        const hit = document.elementFromPoint(x, y);
        const hovered = hit?.closest('.cad-object') || null;
        const surface = hit?.closest('[data-cad-surface]') || hovered;
        if (!surface) {
            paintSnap(null, null);
            return;
        }
        const point = nearestCadSnap(surface, hovered, x, y);
        let target = point?.object || hovered;
        if (!point && target?.hasAttribute('data-cad-perimeter')) {
            const { left, right, top, bottom } = target.getBoundingClientRect();
            if (Math.min(x - left, right - x, y - top, bottom - y) > 4) target = null;
        }
        paintSnap(target, point);
        paintCursor();
    }

    function scheduleSnap() {
        if (!cursor.hidden && !suppressed && isCadEnabled() && !frame) {
            frame = requestAnimationFrame(updateSnap);
        }
    }

    function hideCursor() {
        hasPointer = false;
        suppressed = false;
        cursor.hidden = true;
        cursor.classList.remove('is-interactive', 'is-pressing', 'is-snapping', 'is-suppressed');
        paintSnap(null, null);
        clearInspectOverlay();
        stopMeasuring();
        syncRootCursor();
    }

    // A native modal sits above the page, including fixed-position elements.
    function syncCursorLayer() {
        const host = document.querySelector('dialog[open]') || document.body;
        if (cursor.parentElement !== host) host.append(cursor);
        scheduleSnap();
    }

    function positionCursor(event) {
        if ((event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') || !isDesktop() || !isCadEnabled()) {
            hideCursor();
            return;
        }
        rawX = Math.round(event.clientX);
        rawY = Math.round(event.clientY);
        isShift = Boolean(event.shiftKey);
        hasPointer = true;

        const target = event.target instanceof Element ? event.target : null;
        const shouldSuppress = Boolean(target && target.closest(SUPPRESS_SELECTOR));
        suppressed = shouldSuppress;
        cursor.classList.toggle('is-suppressed', shouldSuppress);

        if (shouldSuppress) {
            cursor.classList.remove('is-interactive', 'is-pressing');
            paintSnap(null, null);
            clearInspectOverlay();
            stopMeasuring();
            syncRootCursor();
            return;
        }

        const overInteractive = Boolean(target && target.closest(INTERACTIVE_SELECTOR));
        cursor.classList.toggle('is-interactive', overInteractive);

        if (cursor.hidden) {
            syncCursorLayer();
            cursor.hidden = false;
        }
        syncRootCursor();
        paintCursor();
        scheduleSnap();
    }

    function handlePointerDown(event) {
        if (!isCadEnabled() || !isDesktop() || suppressed) return;
        const target = event.target instanceof Element ? event.target : null;
        if (event.button === 0) {
            cursor.classList.add('is-pressing');
            if (!target?.closest(`${SUPPRESS_SELECTOR}, .header-mode-switch, .mobile-mode-switch`)) {
                spawnCadPing(Math.round(event.clientX), Math.round(event.clientY));
            }
        }
        positionCursor(event);
        if (!event.altKey || event.button !== 0) return;

        if (target && target.closest(`${SUPPRESS_SELECTOR}, a, button`)) return;

        event.preventDefault();
        clearInspectOverlay();
        const snapped = getCoords();
        startX = snapped.x;
        startY = snapped.y;
        measuring = true;
        distSvg?.classList.add('is-active');
        distLabel?.classList.add('is-active');
        paintCursor();
    }

    function handlePointerUp() {
        cursor.classList.remove('is-pressing');
        stopMeasuring();
    }

    window.addEventListener('archub:viewModeChange', syncToggleUi);

    const modalObserver = new MutationObserver(syncCursorLayer);
    document.querySelectorAll('dialog').forEach(dialog => {
        modalObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    });
    document.addEventListener('pointermove', positionCursor, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    document.addEventListener('scroll', scheduleSnap, { passive: true, capture: true });
    window.addEventListener('resize', () => {
        syncRootCursor();
        scheduleSnap();
    }, { passive: true });
    document.addEventListener('pointerout', event => {
        if (!event.relatedTarget) hideCursor();
    });
    document.addEventListener('pointercancel', hideCursor);
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Shift' && hasPointer && !suppressed && isCadEnabled()) {
            isShift = event.shiftKey;
            paintCursor();
        }
        if (event.key === 'Escape') {
            stopMeasuring();
        }
    }, { passive: true });
    window.addEventListener('keyup', (event) => {
        if (event.key === 'Shift' && hasPointer && !suppressed && isCadEnabled()) {
            isShift = event.shiftKey;
            paintCursor();
        }
    }, { passive: true });
    document.addEventListener('visibilitychange', hideCursor);
    window.addEventListener('blur', hideCursor);
    mouseAvailable.addEventListener('change', hideCursor);
    reducedMotion.addEventListener('change', hideCursor);
    syncToggleUi();
}

document.addEventListener('DOMContentLoaded', function() {
    initCadCursor();

    // ===== CSRF Token-ის წამოღება =====
    const csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute('content');

    // ===== უსაფრთხო fetch ფუნქცია =====
    const secureFetch = async (url, options = {}) => {
        // ჰედერების დამატება
        const headers = {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrfToken,
            ...options.headers,
        };
        
        // მოთხოვნის გაგზავნა
        return fetch(url, { ...options, headers });
    };
    
    // ===== კარუსელის ფოტოების ჩატვირთვა =====
    loadCarouselImages();
    
    // ===== ელემენტების არჩევა =====
    const loginModal = document.getElementById('loginModal');
    const registerModal = document.getElementById('registerModal');
    const forgotPasswordModal = document.getElementById('forgotPasswordModal');
    const resetPasswordModal = document.getElementById('resetPasswordModal');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const forgotPasswordForm = document.getElementById('forgotPasswordForm');
    const resetPasswordForm = document.getElementById('resetPasswordForm');
    const authBtn = document.getElementById('authBtn');
    const mobileAuthBtn = document.getElementById('mobileAuthBtn');
    const myPageBtn = document.getElementById('myPageBtn');
    const mobileMyPageBtn = document.getElementById('mobileMyPageBtn');
    const showRegisterModalLink = document.getElementById('showRegisterModal');
    const showLoginModalLink = document.getElementById('showLoginModal');
    const showForgotPasswordLink = document.getElementById('showForgotPasswordModal');
    const backToLoginFromForgotLink = document.getElementById('backToLoginFromForgot');
    
    // ===== გლობალური ცვლადები =====
    // ავტორიზაციის სტატუსის თვალყურის დევნება
    let userAuthenticated = false;
    let currentUser = null;
    
    // --- ავტორიზაციის სტატუსის შემოწმება ---
    async function checkAuthStatus() {
        try {
            const response = await fetch('/api/status');
            const data = await response.json();
            
            userAuthenticated = data.logged_in;
            currentUser = data.logged_in ? data.user : null;
            updateAuthButtons(data.logged_in ? 'logout' : 'login');
            window.userAuthenticated = userAuthenticated;
            window.currentUser = currentUser;
            window.dispatchEvent(new CustomEvent('archubAuthChanged', { detail: { logged_in: userAuthenticated, user: currentUser } }));
            
            // სექცია 2 და 3-ის განახლება
            if (typeof loadCardsFromAPI === 'function') {
                try {
                    await loadCardsFromAPI();
                    renderProjectsCards();
                } catch (e) { /* ignore */ }
            }
            if (typeof initSection3Projects === 'function') {
                initSection3Projects().catch(() => {});
            }
        } catch (error) {
            userAuthenticated = false;
            currentUser = null;
            updateAuthButtons('login');
            window.userAuthenticated = false;
            window.currentUser = null;
            window.dispatchEvent(new CustomEvent('archubAuthChanged', { detail: { logged_in: false, user: null } }));
        }
    }
    
    // --- ავტორიზაციის ღილაკების განახლება ---
    function updateAuthButtons(state) {
        const userStatus = document.getElementById('userStatus');
        const mobileUserStatus = document.getElementById('mobileUserStatus');
        
        if (state === 'logout') {
            if (authBtn) {
                authBtn.textContent = 'გასვლა';
                authBtn.onclick = handleLogout;
            }
            if (mobileAuthBtn) {
                mobileAuthBtn.textContent = 'გასვლა';
                mobileAuthBtn.onclick = handleLogout;
            }
            // ჩემი გვერდის ღილაკების ჩვენება შესვლისას
            if (myPageBtn) {
                myPageBtn.classList.remove('hidden');
                myPageBtn.onclick = () => window.location.href = '/my-page';
            }
            if (mobileMyPageBtn) {
                mobileMyPageBtn.classList.remove('hidden');
                mobileMyPageBtn.onclick = () => window.location.href = '/my-page';
            }
            // მომხმარებლის სახელის ჩვენება
            if (userStatus && currentUser) {
                userStatus.textContent = currentUser.username;
                userStatus.classList.remove('is-guest');
            }
            if (mobileUserStatus && currentUser) {
                mobileUserStatus.textContent = currentUser.username;
            }
        } else {
            if (authBtn) {
                authBtn.textContent = 'შესვლა';
                authBtn.onclick = () => openModal('loginModal');
            }
            if (mobileAuthBtn) {
                mobileAuthBtn.textContent = 'შესვლა';
                mobileAuthBtn.onclick = () => openModal('loginModal');
            }
            // ჩემი გვერდის ღილაკების დამალვა გამოსვლისას
            if (myPageBtn) {
                myPageBtn.classList.add('hidden');
            }
            if (mobileMyPageBtn) {
                mobileMyPageBtn.classList.add('hidden');
            }
            if (userStatus) {
                userStatus.textContent = '';
                userStatus.classList.add('is-guest');
            }
            if (mobileUserStatus) {
                mobileUserStatus.textContent = '';
            }
        }
    }
    
    // --- გასვლის დამუშავება ---
    async function handleLogout() {
        // გაფრთხილება გასვლის წინ
        if (!confirm('ნამდვილად გსურთ სისტემიდან გასვლა?')) {
            return;
        }
        
        try {
            const response = await secureFetch('/api/logout', { method: 'POST' });
            const data = await response.json();
            
            if (data.success) {
                userAuthenticated = false;
                currentUser = null;
                window.userAuthenticated = false;
                window.currentUser = null;
                window.dispatchEvent(new CustomEvent('archubAuthChanged', { detail: { logged_in: false, user: null } }));
                updateAuthButtons('login');
                await loadCardsFromAPI();
                renderProjectsCards();
                if (typeof initSection3Projects === 'function') {
                    initSection3Projects().catch(() => {});
                }
                Toast.success('წარმატებით გამოხვედით სისტემიდან!');
                setTimeout(() => window.location.href = '/', 1500);
            } else {
                Toast.error('შეცდომა გასვლისას: ' + (data.error || 'უცნობი შეცდომა'));
            }
        } catch (error) {
            Toast.error('შეცდომა სერვერთან კავშირისას.');
        }
    }
    
    // --- მოდალური ფანჯრების მართვა ---
    function setAuthError(boxId, message) {
        const box = document.getElementById(boxId);
        if (!box) return;
        if (message) {
            box.textContent = String(message);
            box.hidden = false;
        } else {
            box.textContent = '';
            box.hidden = true;
        }
    }

    function clearModalState(modal) {
        if (!modal) return;
        modal.querySelectorAll('.auth-inline-error').forEach((box) => {
            box.textContent = '';
            box.hidden = true;
        });
        const form = modal.querySelector('form');
        if (form && modal.id !== 'resetPasswordModal') {
            form.reset();
        }
        modal.querySelectorAll('.pwd-toggle-btn').forEach((btn) => {
            const target = document.getElementById(btn.dataset.pwdTarget || '');
            if (target) target.type = 'password';
            btn.textContent = 'ჩვენება';
            btn.setAttribute('aria-pressed', 'false');
        });
    }

    function closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('active');
            clearModalState(modal);
        }
        if (!document.querySelector('.auth-modal.active')) {
            document.body.style.overflow = '';
        }
    }

    function openModal(modalId) {
        document.querySelectorAll('.auth-modal.active').forEach((openEl) => {
            if (openEl.id !== modalId) {
                openEl.classList.remove('active');
                clearModalState(openEl);
            }
        });
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.querySelectorAll('.auth-inline-error').forEach((box) => {
                box.textContent = '';
                box.hidden = true;
            });
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            const firstInput = modal.querySelector('input:not([type="hidden"])');
            if (firstInput) setTimeout(() => firstInput.focus(), 60);
        }
    }
    window.openAuthModal = openModal;
    window.closeAuthModal = closeModal;

    // პაროლის ჩვენება/დამალვის ღილაკები (მთავარ და კაბინეტის გვერდებზე)
    document.querySelectorAll('.pwd-toggle-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const input = document.getElementById(btn.dataset.pwdTarget || '');
            if (!input) return;
            const reveal = input.type === 'password';
            input.type = reveal ? 'text' : 'password';
            btn.textContent = reveal ? 'დამალვა' : 'ჩვენება';
            btn.setAttribute('aria-pressed', String(reveal));
            btn.setAttribute('aria-label', reveal ? 'პაროლის დამალვა' : 'პაროლის ჩვენება');
        });
    });

    // ყველა დახურვის ღილაკზე, backdrop-ზე და Escape-ზე დახურვა
    document.querySelectorAll('.auth-modal-close').forEach(btn => {
        btn.addEventListener('click', () => {
            const modal = btn.closest('.auth-modal');
            if (modal) {
                closeModal(modal.id);
            }
        });
    });

    document.querySelectorAll('.auth-modal').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) closeModal(modal.id);
        });
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            const activeModal = document.querySelector('.auth-modal.active');
            if (activeModal) closeModal(activeModal.id);
        }
    });

    // --- ავტორიზაციის ღილაკების მოვლენები ---
    // ეს განისაზღვრება updateAuthButtons ფუნქციით ავტორიზაციის სტატუსის მიხედვით

    // --- მოდალური ფანჯრების გადართვა ---
    if (showRegisterModalLink) {
        showRegisterModalLink.addEventListener('click', (e) => {
            e.preventDefault();
            closeModal('loginModal');
            openModal('registerModal');
        });
    }

    if (showLoginModalLink) {
        showLoginModalLink.addEventListener('click', (e) => {
            e.preventDefault();
            closeModal('registerModal');
            openModal('loginModal');
        });
    }
    
    // --- შესვლის ფორმის გაგზავნა ---
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setAuthError('loginErrorBox', '');
            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;
            const submitBtn = loginForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.textContent = 'შესვლა...';

            try {
                const response = await secureFetch('/api/login', {
                    method: 'POST',
                    body: JSON.stringify({ email, password })
                });
                const result = await response.json();

                if (result.success) {
                    userAuthenticated = true;
                    currentUser = result.user;
                    window.userAuthenticated = true;
                    window.currentUser = currentUser;
                    window.dispatchEvent(new CustomEvent('archubAuthChanged', { detail: { logged_in: true, user: currentUser } }));
                    updateAuthButtons('logout');
                    await loadCardsFromAPI();
                    renderProjectsCards();
                    if (typeof initSection3Projects === 'function') {
                        initSection3Projects().catch(() => {});
                    }
                    if (result.user && result.user.is_admin) {
                        const adminLinkContainer = document.getElementById('adminLinkContainer');
                        if (adminLinkContainer) {
                            adminLinkContainer.classList.remove('hidden');
                        }
                    }
                    Toast.success('წარმატებით შეხვედით სისტემაში!');
                    closeModal('loginModal');
                } else {
                    setAuthError('loginErrorBox', result.error || 'ავტორიზაცია ვერ მოხერხდა');
                    Toast.error('შეცდომა: ' + (result.error || 'ავტორიზაცია ვერ მოხერხდა'));
                }
            } catch (error) {
                setAuthError('loginErrorBox', 'სერვერთან დაკავშირების შეცდომა.');
                Toast.error('სერვერთან დაკავშირების შეცდომა.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'შესვლა';
            }
        });
    }

    // --- რეგისტრაციის ფორმის გაგზავნა (ავტომატური შესვლით) ---
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setAuthError('registerErrorBox', '');
            const first_name = document.getElementById('registerFirstName').value;
            const last_name = document.getElementById('registerLastName').value;
            const email = document.getElementById('registerEmail').value;
            const phone = document.getElementById('registerPhone').value;
            const password = document.getElementById('registerPassword').value;
            const submitBtn = registerForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.textContent = 'რეგისტრაცია...';

            try {
                const response = await secureFetch('/api/register', {
                    method: 'POST',
                    body: JSON.stringify({ first_name, last_name, email, phone, password })
                });
                const result = await response.json();

                if (result.success) {
                    if (result.user) {
                        userAuthenticated = true;
                        currentUser = result.user;
                        window.userAuthenticated = true;
                        window.currentUser = currentUser;
                        window.dispatchEvent(new CustomEvent('archubAuthChanged', { detail: { logged_in: true, user: currentUser } }));
                        updateAuthButtons('logout');
                        await loadCardsFromAPI();
                        renderProjectsCards();
                        if (typeof initSection3Projects === 'function') {
                            initSection3Projects().catch(() => {});
                        }
                        Toast.success('რეგისტრაცია წარმატებით დასრულდა — კეთილი იყოს თქვენი მობრძანება!');
                        closeModal('registerModal');
                    } else {
                        Toast.success(result.message);
                        closeModal('registerModal');
                        openModal('loginModal');
                    }
                } else {
                    setAuthError('registerErrorBox', result.error || 'რეგისტრაცია ვერ მოხერხდა');
                    Toast.error('შეცდომა: ' + (result.error || 'რეგისტრაცია ვერ მოხერხდა'));
                }
            } catch (error) {
                setAuthError('registerErrorBox', 'სერვერთან დაკავშირების შეცდომა.');
                Toast.error('სერვერთან დაკავშირების შეცდომა.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'რეგისტრაცია';
            }
        });
    }

    // --- პაროლის აღდგენის მოდალის გახსნა ---
    if (showForgotPasswordLink) {
        showForgotPasswordLink.addEventListener('click', (e) => {
            e.preventDefault();
            closeModal('loginModal');
            openModal('forgotPasswordModal');
        });
    }

    // --- უკან შესვლაზე დაბრუნება ---
    if (backToLoginFromForgotLink) {
        backToLoginFromForgotLink.addEventListener('click', (e) => {
            e.preventDefault();
            closeModal('forgotPasswordModal');
            openModal('loginModal');
        });
    }

    // --- პაროლის აღდგენის მოთხოვნის ფორმა ---
    if (forgotPasswordForm) {
        forgotPasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setAuthError('forgotErrorBox', '');
            const email = document.getElementById('forgotEmail').value;
            const submitBtn = forgotPasswordForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.textContent = 'იგზავნება...';

            try {
                const response = await secureFetch('/api/forgot-password', {
                    method: 'POST',
                    body: JSON.stringify({ email })
                });
                const result = await response.json();

                if (result.success) {
                    Toast.success(result.message);
                    closeModal('forgotPasswordModal');
                    document.getElementById('forgotEmail').value = '';
                } else {
                    setAuthError('forgotErrorBox', result.error || 'მოთხოვნა ვერ გაიგზავნა');
                    Toast.error('შეცდომა: ' + result.error);
                }
            } catch (error) {
                setAuthError('forgotErrorBox', 'სერვერთან დაკავშირების შეცდომა.');
                Toast.error('სერვერთან დაკავშირების შეცდომა.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'გაგზავნა';
            }
        });
    }

    // --- პაროლის შეცვლის ფორმა (reset token-ით) ---
    if (resetPasswordForm) {
        resetPasswordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setAuthError('resetErrorBox', '');
            const token = document.getElementById('resetToken').value;
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            const submitBtn = resetPasswordForm.querySelector('button[type="submit"]');

            if (newPassword !== confirmPassword) {
                setAuthError('resetErrorBox', 'პაროლები არ ემთხვევა');
                Toast.error('პაროლები არ ემთხვევა');
                return;
            }

            if (newPassword.length < 8 || newPassword.length > 128) {
                setAuthError('resetErrorBox', 'პაროლი უნდა შეიცავდეს 8-დან 128-მდე სიმბოლოს');
                Toast.error('პაროლი უნდა შეიცავდეს 8-დან 128-მდე სიმბოლოს');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'შეცვლა...';

            try {
                const response = await secureFetch('/api/reset-password', {
                    method: 'POST',
                    body: JSON.stringify({ token, password: newPassword })
                });
                const result = await response.json();

                if (result.success) {
                    Toast.success('პაროლი წარმატებით შეიცვალა!');
                    closeModal('resetPasswordModal');
                    window.history.replaceState({}, document.title, window.location.pathname);
                    openModal('loginModal');
                } else {
                    setAuthError('resetErrorBox', result.error || 'პაროლის შეცვლა ვერ მოხერხდა');
                    Toast.error('შეცდომა: ' + result.error);
                }
            } catch (error) {
                setAuthError('resetErrorBox', 'სერვერთან დაკავშირების შეცდომა.');
                Toast.error('სერვერთან დაკავშირების შეცდომა.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'შეცვლა';
            }
        });
    }

    // --- Reset token-ის შემოწმება URL-დან ---
    const urlParams = new URLSearchParams(window.location.search);
    const resetToken = urlParams.get('token');
    const resetError = document.body.dataset.resetError || '';
    if (resetError) {
        Toast.error(resetError);
        window.history.replaceState({}, document.title, window.location.pathname);
    } else if (resetToken) {
        document.getElementById('resetToken').value = resetToken;
        openModal('resetPasswordModal');
    }

    // --- მობილური მენიუ ---
    const burger = document.getElementById('burgerMenu');
    const panel = document.getElementById('mobileNavPanel');
    if (burger && panel) {
        burger.addEventListener('click', () => {
            burger.focus({ preventScroll: true });
            panel.showModal();
            burger.setAttribute('aria-expanded', 'true');
            document.body.classList.add('nav-open');
        });
        panel.addEventListener('click', (event) => {
            if (event.target.closest('a, button')) panel.close();
        }, true);
        panel.addEventListener('close', () => {
            burger.setAttribute('aria-expanded', String(panel.open));
            document.body.classList.toggle('nav-open', panel.open);
        });
        window.matchMedia('(max-width: 900px)').addEventListener('change', (event) => {
            if (!event.matches && panel.open) panel.close();
        });
    }


    // --- პროექტების კარუსელი ---
let projectsCards = [];
let currentCardIndex = 0;
let projectsIsTransitioning = false;
let cardsContainer = null;
let totalCards = 0;

// Lazy loading observer სურათებისთვის
const lazyImageObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const element = entry.target;
            const bgImage = getSafeUploadedImageUrl(element.dataset.bgImage);
            if (bgImage) {
                element.style.backgroundImage = `url("${bgImage}")`;
            }
            element.removeAttribute('data-bg-image');
            lazyImageObserver.unobserve(element);
        }
    });
}, {
    rootMargin: '100px', // იწყებს ჩატვირთვას 100px-ით ადრე
    threshold: 0.01
});

window.initProjectsCarousel = async function initProjectsCarousel() {
    // Use the existing Section 2 container directly
    cardsContainer = document.getElementById('cardsWrapper');
    if (!cardsContainer) return;

    await loadCardsFromAPI();
    renderProjectsCards();
    
    // Initialize Section 2 arrows
    initSection2Arrows();
}

// ===== ერთიანი არქიტექტურული პორტფოლიო (2 ფლაგმანი + 3×2 სიმეტრიული ბადე) =====

function buildProjectGalleryPayload(project) {
    let allPhotos = [];
    const mainUrl = getSafeUploadedImageUrl(project.main_image_url);
    const projectPhotos = Array.isArray(project.photos)
        ? project.photos.map(item => getSafeUploadedImageUrl(typeof item === 'string' ? item : item?.url)).filter(Boolean)
        : [];

    if (projectPhotos.length > 0) {
        if (mainUrl && projectPhotos.includes(mainUrl)) {
            allPhotos.push({ url: mainUrl, title: 'მთავარი ფოტო' });
            projectPhotos.forEach(url => {
                if (url !== mainUrl) allPhotos.push({ url, title: 'პროექტის ფოტო' });
            });
        } else {
            allPhotos = projectPhotos.map(url => ({ url, title: 'პროექტის ფოტო' }));
        }
    } else if (mainUrl) {
        allPhotos.push({ url: mainUrl, title: 'მთავარი ფოტო' });
    }

    return {
        id: project.id,
        title: project.title || '',
        area: project.area || '',
        location: project.location || '',
        category: project.category || 'other',
        category_label: project.category_label || 'არქიტექტურული პროექტი',
        main_image_url: mainUrl,
        photos: allPhotos,
        is_liked: Boolean(project.is_liked),
        likes_count: Number(project.likes_count || 0),
    };
}

function renderUnifiedPortfolioGrid(projectsList) {
    const projectsGrid = document.getElementById('projectsGrid');
    const countBadge = document.getElementById('portfolioCount');
    if (!projectsGrid) return;

    const items = Array.isArray(projectsList) ? projectsList : [];
    const total = items.length;
    if (countBadge) {
        countBadge.textContent = String(total).padStart(2, '0');
    }

    const isDefaultUnfiltered = activePortfolioCategory === 'all' && !currentSearchTerm;
    projectsGrid.classList.remove('is-flagship', 'is-pair', 'is-trio', 'is-single');
    if (total === 1) {
        projectsGrid.classList.add('is-single');
    } else if (isDefaultUnfiltered && total >= 5 && (total - 2) % 3 === 0) {
        projectsGrid.classList.add('is-flagship');
    } else if (total === 2 || total === 4) {
        projectsGrid.classList.add('is-pair');
    } else {
        projectsGrid.classList.add('is-trio');
    }

    projectsGrid.replaceChildren();

    if (total === 0) {
        const empty = document.createElement('div');
        empty.className = 'portfolio-empty-state';
        const msg = document.createElement('p');
        msg.textContent = currentSearchTerm
            ? `„${currentSearchTerm}“-ისთვის პროექტი ვერ მოიძებნა.`
            : 'ამ კატეგორიაში პროექტი ჯერ არ არის დამატებული.';
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'portfolio-empty-reset';
        resetBtn.textContent = 'ყველა პროექტის ნახვა';
        resetBtn.addEventListener('click', () => {
            if (typeof window.resetPortfolioFilters === 'function') {
                window.resetPortfolioFilters();
            }
        });
        empty.append(msg, resetBtn);
        projectsGrid.appendChild(empty);
        return;
    }

    const frag = document.createDocumentFragment();
    items.forEach((project, idx) => {
        frag.appendChild(createSection3CardElement(project, idx));
    });
    projectsGrid.appendChild(frag);
}

function syncPortfolioCategoryBar(projectsList) {
    const filterGroup = document.getElementById('portfolioCategoryFilters');
    if (!filterGroup) return;
    const usedCategories = new Set(
        (Array.isArray(projectsList) ? projectsList : [])
            .map((p) => p.category)
            .filter((cat) => cat && cat !== 'other')
    );
    const hasCategories = usedCategories.size > 0;
    filterGroup.hidden = !hasCategories;
    if (!hasCategories) {
        activePortfolioCategory = 'all';
        return;
    }
    filterGroup.querySelectorAll('.portfolio-filter-btn').forEach((btn) => {
        const cat = btn.dataset.category || 'all';
        btn.hidden = cat !== 'all' && !usedCategories.has(cat);
    });
}

window.initSection3Projects = async function initSection3Projects() {
    const projectsGrid = document.getElementById('projectsGrid');
    if (!projectsGrid) return;
    
    try {
        const response = await fetch('/api/projects');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success && Array.isArray(data.projects)) {
            allProjects = data.projects.map(buildProjectGalleryPayload);
            projectsCards = allProjects;
            syncPortfolioCategoryBar(allProjects);
            applyPortfolioFilters();
        } else {
            replaceWithMessage(projectsGrid, 'პროექტები ვერ ჩაიტვირთა');
        }
    } catch (error) {
        replaceWithMessage(projectsGrid, 'შეცდომა პროექტების ჩატვირთვისას');
    }
};

function applyPortfolioFilters() {
    const searchStatus = document.getElementById('projectSearchStatus');
    const term = currentSearchTerm.trim().toLowerCase();
    const areaTerm = term.replace(/\s+/g, '');

    filteredProjects = allProjects.filter((p) => {
        const matchesCategory = activePortfolioCategory === 'all' || p.category === activePortfolioCategory;
        if (!matchesCategory) return false;
        if (!term) return true;
        return (
            String(p.title || '').toLowerCase().includes(term) ||
            String(p.location || '').toLowerCase().includes(term) ||
            String(p.category_label || '').toLowerCase().includes(term) ||
            String(p.area || '').toLowerCase().replace(/\s+/g, '').includes(areaTerm) ||
            String(p.id || '').includes(areaTerm)
        );
    });

    renderUnifiedPortfolioGrid(filteredProjects);

    if (searchStatus) {
        if (term) {
            searchStatus.textContent = filteredProjects.length > 0
                ? `ნაპოვნია ${filteredProjects.length} პროექტი`
                : `„${term}“-ისთვის შედეგი არ მოიძებნა`;
        } else {
            searchStatus.textContent = '';
        }
    }
}
window.applyPortfolioFilters = applyPortfolioFilters;

function createGalleryButton(project) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'portfolio-card-trigger';
    const description = [project.title, project.location, project.area].filter(Boolean).join(' · ') || `პროექტი №${project.id}`;
    button.setAttribute('aria-label', `გალერეის გახსნა — ${description}`);
    button.setAttribute('aria-haspopup', 'dialog');
    return button;
}

// Create luxury architectural portfolio plate card
function createSection3CardElement(project, index = 0) {
    const cardElement = document.createElement('article');
    cardElement.className = 'project-card cad-object';
    cardElement.setAttribute('data-project-id', project.id);

    const openButton = createGalleryButton(project);

    const media = document.createElement('div');
    media.className = 'portfolio-card-media';
    const image = createUploadedImage(
        project.main_image_url,
        project.title || project.area || `პროექტი №${project.id}`,
        'card-image',
        index < 2 ? 'eager' : 'lazy'
    );
    media.appendChild(image || createImagePlaceholder());

    const indexBadge = document.createElement('span');
    indexBadge.className = 'portfolio-card-index';
    indexBadge.textContent = `№ ${String(index + 1).padStart(2, '0')}`;
    media.appendChild(indexBadge);

    const photoCount = Array.isArray(project.photos) ? project.photos.length : 0;
    if (photoCount > 0) {
        const photosBadge = document.createElement('span');
        photosBadge.className = 'portfolio-card-photos';
        photosBadge.textContent = `${photoCount} ფოტო ↗`;
        media.appendChild(photosBadge);
    }

    const footer = document.createElement('div');
    footer.className = 'portfolio-card-footer';

    const metaTop = document.createElement('div');
    metaTop.className = 'portfolio-card-meta-top';

    const rawTitle = String(project.title || '').trim();
    const rawArea = String(project.area || '').trim();
    const isGenericArea = !rawArea || rawArea === 'ახალი პროექტი';
    const plateNum = String(index + 1).padStart(2, '0');

    const catEl = document.createElement('span');
    catEl.className = 'portfolio-card-cat';
    const dotEl = document.createElement('span');
    dotEl.className = 'portfolio-card-dot';
    dotEl.setAttribute('aria-hidden', 'true');
    const catLabel = document.createElement('span');
    catLabel.textContent = rawTitle
        ? (project.category_label || 'არქიტექტურული პროექტი')
        : (isGenericArea ? 'არქიტექტურული პროექტი' : `პროექტი № ${plateNum}`);
    catEl.append(dotEl, catLabel);

    metaTop.appendChild(catEl);
    if (rawTitle && !isGenericArea) {
        const areaEl = document.createElement('span');
        areaEl.className = 'portfolio-card-area';
        areaEl.textContent = rawArea;
        metaTop.appendChild(areaEl);
    }
    footer.appendChild(metaTop);

    const titleEl = document.createElement('h3');
    titleEl.className = 'portfolio-card-title';
    titleEl.textContent = rawTitle || (!isGenericArea ? rawArea : `პროექტი № ${plateNum}`);
    footer.appendChild(titleEl);

    if (project.location) {
        const locEl = document.createElement('span');
        locEl.className = 'portfolio-card-location';
        locEl.textContent = project.location;
        footer.appendChild(locEl);
    }

    openButton.append(media, footer);
    cardElement.appendChild(openButton);

    if (window.userAuthenticated) {
        const likeButton = createLikeButton('like-btn cad-object', project.id, project.is_liked);
        if (likeButton) cardElement.appendChild(likeButton);
    }
    
    openButton.addEventListener('click', () => {
        openGalleryForCard(buildProjectGalleryPayload(project), openButton);
    });
    
    const likeBtn = cardElement.querySelector('.like-btn');
    if (likeBtn) {
        likeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleLikeClick(project.id, likeBtn);
        });
    }
    
    return cardElement;
}

    // ქარდების ჩატვირთვა API-დან (legacy carousel only)
async function loadCardsFromAPI() {
    if (!document.getElementById('cardsWrapper')) return;
    try {
        const response = await fetch('/api/projects');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success && data.projects) {
            projectsCards = data.projects.map(project => {
                // ფოტოების მასივის აწყობა - მთავარი ფოტო ყოველთვის პირველი
                let allPhotos = [];
                const mainUrl = getSafeUploadedImageUrl(project.main_image_url);
                const projectPhotos = Array.isArray(project.photos)
                    ? project.photos.map(getSafeUploadedImageUrl).filter(Boolean)
                    : [];
                
                if (projectPhotos.length > 0) {
                    // ჯერ მთავარი ფოტო (თუ არის და photos-ში შედის)
                    if (mainUrl && projectPhotos.includes(mainUrl)) {
                        allPhotos.push({ url: mainUrl, title: 'მთავარი ფოტო' });
                        // დანარჩენი ფოტოები (მთავარის გარდა)
                        projectPhotos.forEach(url => {
                            if (url !== mainUrl) {
                                allPhotos.push({ url, title: 'პროექტის ფოტო' });
                            }
                        });
                    } else {
                        // თუ main_image_url არ არის photos-ში, უბრალოდ photos
                        allPhotos = projectPhotos.map(url => ({ url, title: 'პროექტის ფოტო' }));
                    }
                } else if (mainUrl) {
                    allPhotos.push({ url: mainUrl, title: 'მთავარი ფოტო' });
                }
                
                return {
                    id: project.id,
                    title: project.title || '',
                    description: project.description || '',
                    area: project.area,
                    image: mainUrl,
                    link: `card-detail.html?id=${project.id}`,
                    is_liked: project.is_liked,
                    likes_count: project.likes_count,
                    photos: allPhotos
                };
            });
            
            allProjects = [...projectsCards];
            totalCards = projectsCards.length;
        } else {
            createRandomCards();
        }
    } catch (error) {
        createRandomCards();
    }
}

function createRandomCards() {
    // პროექტები არ არის - ცარიელი მასივი
    projectsCards = [];
    allProjects = [];
    totalCards = 0;
    
    // შეტყობინების ჩვენება
    const container = document.getElementById('cardsWrapper');
    if (container) {
        replaceWithMessage(container, 'პროექტები ჯერ არ არის დამატებული');
    }
}

function renderProjectsCards() {
    if (!cardsContainer || !projectsCards.length) return;
    cardsContainer.replaceChildren();
    projectsCards.forEach((card, index) => {
        cardsContainer.appendChild(createCardElement(card, index));
    });
    const searchInput = document.getElementById('projectSearchInput');
    if (searchInput?.value.trim()) searchInput.dispatchEvent(new Event('input'));
}

function createCardElement(card, index) {
    const cardElement = document.createElement('div');
    cardElement.className = 'project-card cad-object';
    cardElement.setAttribute('data-original-index', index);
    cardElement.setAttribute('data-project-id', card.id);
    
    // Lazy loading - სურათი ჩაიტვირთება როცა ხილული გახდება
    const safeBackgroundUrl = getSafeUploadedImageUrl(card.image);
    if (safeBackgroundUrl) {
        cardElement.dataset.bgImage = safeBackgroundUrl;
        cardElement.style.backgroundSize = 'cover';
        cardElement.style.backgroundPosition = 'center';
        cardElement.style.backgroundRepeat = 'no-repeat';
        cardElement.style.backgroundColor = '#e0e0e0'; // placeholder ფერი
        lazyImageObserver.observe(cardElement);
    }

    const cardInfo = document.createElement('span');
    cardInfo.className = 'card-info cad-object';

    const cardArea = document.createElement('span');
    cardArea.className = 'card-area';
    cardArea.textContent = String(card.area || '');
    cardInfo.appendChild(cardArea);

    if (card.title) {
        const title = document.createElement('span');
        title.className = 'card-title';
        title.hidden = true;
        title.textContent = String(card.title);
        cardInfo.appendChild(title);
    }
    if (card.description) {
        const description = document.createElement('span');
        description.className = 'card-description';
        description.hidden = true;
        description.textContent = String(card.description);
        cardInfo.appendChild(description);
    }
    const openButton = createGalleryButton(card);
    openButton.appendChild(cardInfo);
    cardElement.appendChild(openButton);
    if (window.userAuthenticated) {
        const likeButton = createLikeButton('like-btn cad-object', card.id, card.is_liked);
        if (likeButton) cardElement.appendChild(likeButton);
    }
    
    openButton.addEventListener('click', () => {
        // Store the original index of the card
        card.originalIndex = index;
        
        // Navigate to gallery page with card data
        openGalleryForCard(card, openButton);
    });
    
    // Add like button click event listener
    const likeBtn = cardElement.querySelector('.like-btn');
    if (likeBtn) {
        likeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleLikeClick(card.id, likeBtn);
        });
    }
    
    return cardElement;
}

function moveCarousel(direction) {
    if (!cardsContainer) return;
    const projectCards = cardsContainer.querySelectorAll('.project-card');
    if (!projectCards.length) return;
    
    // მარტივი ნავიგაცია - ინდექსი შემოფარგლული ქარდების რაოდენობით
    currentCardIndex = Math.max(0, Math.min(projectCards.length - 1, currentCardIndex + direction));
    projectCards[currentCardIndex].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

// ძებნის რეჟიმში შემდეგ/წინა ნაპოვნ პროექტზე გადასვლა
function moveToNextFoundProject(direction) {
    if (filteredProjects.length === 0) return;
    
    // მიმდინარე ნაპოვნი პროექტის ინდექსის განახლება
    searchCurrentIndex += direction;
    
    // ციკლური ნავიგაცია
    if (searchCurrentIndex >= filteredProjects.length) {
        searchCurrentIndex = 0;
    } else if (searchCurrentIndex < 0) {
        searchCurrentIndex = filteredProjects.length - 1;
    }
    
    // შემდეგი ნაპოვნი პროექტის ქარდის პოვნა
    const targetProject = filteredProjects[searchCurrentIndex];
    const cardsContainer = document.querySelector('.cards-container');
    const projectCards = cardsContainer.querySelectorAll('.project-card');
    
    const targetCard = Array.from(projectCards).find(card => 
        card.dataset.projectId == targetProject.id
    );
    
    if (targetCard) {
        scrollToCard(targetCard);
    }
    
    setTimeout(() => {
        projectsIsTransitioning = false;
    }, 500);
}

// resetCarouselPositionIfNeeded წაშლილია - აღარ არის საჭირო მარტივი კარუსელისთვის

function updateCarouselPosition() {
    if (!cardsContainer) return;
    const cards = cardsContainer.querySelectorAll('.project-card');
    if (!cards.length) return;
    // center by direct scrollLeft math to avoid unexpected snapping
    const card = cards[currentCardIndex];
    const cardRect = card.getBoundingClientRect();
    const containerRect = cardsContainer.getBoundingClientRect();
    const delta = (cardRect.left + cardRect.width / 2) - (containerRect.left + containerRect.width / 2);
    cardsContainer.scrollLeft += delta;
}

function updateCarouselButtons() {
    const prevBtn = document.getElementById('carouselPrev');
    const nextBtn = document.getElementById('carouselNext');
    
    if (prevBtn && nextBtn) {
        prevBtn.disabled = false;
        nextBtn.disabled = false;
    }
}

    // --- გალერიის ფუნქციონალი ---
let galleryOpener = null;

function openGalleryForCard(card, opener) {
    const modal = document.getElementById('galleryModal');
    if (!modal || modal.open) return;
    galleryOpener = opener;
    window.selectedCard = card;
    const number = `№${card.id}`;
    const title = String(card.title ?? '').trim();
    const areaRaw = String(card.area ?? '').trim();
    const area = areaRaw === 'ახალი პროექტი' ? '' : areaRaw;
    const areaField = document.getElementById('galleryProjectArea');
    document.getElementById('galleryProjectNumber').textContent = title ? `${number} · ${title}` : number;
    areaField.textContent = area;
    areaField.parentElement.hidden = !area;
    const projectLabel = [title || `პროექტი ${number}`, area].filter(Boolean).join(' · ');
    document.getElementById('galleryInquiry').search = '?subject=' + encodeURIComponent('Archub — ' + projectLabel);
    loadGalleryPhotosForModal();
    modal.showModal();
    document.body.style.overflow = 'hidden';
}

    // --- გალერიის მოდალური ფანჯრის ფუნქციონალი ---
let galleryCurrentSlide = 0;
let gallerySlides = [];
let galleryDots = [];
let galleryTotalSlides = 0;

function initGalleryModal() {
    const galleryModal = document.getElementById('galleryModal');
    const galleryCloseBtn = document.getElementById('galleryCloseBtn');
    const galleryPrevBtn = document.getElementById('galleryPrevBtn');
    const galleryNextBtn = document.getElementById('galleryNextBtn');
    
    if (!galleryModal) return;
    
    galleryCloseBtn.addEventListener('click', () => galleryModal.close());
    galleryPrevBtn.addEventListener('click', () => changeGallerySlide(-1));
    galleryNextBtn.addEventListener('click', () => changeGallerySlide(1));
    galleryModal.addEventListener('click', (e) => {
        if (e.target === galleryModal) galleryModal.close();
    });
    galleryModal.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            changeGallerySlide(e.key === 'ArrowLeft' ? -1 : 1);
        }
    });
    galleryModal.addEventListener('close', () => {
        document.body.style.overflow = '';
        window.selectedCard = null;
        if (galleryOpener?.isConnected) galleryOpener.focus({ preventScroll: true });
        galleryOpener = null;
    });
}

// Load gallery photos for modal
function loadGalleryPhotosForModal() {
    const gallery = document.getElementById('gallery');
    const noPhotos = document.getElementById('galleryNoPhotos');

    try {
        if (displayGalleryPhotos(window.selectedCard.photos) > 0) {
            gallery.style.display = 'block';
            noPhotos.classList.add('hidden');
            return;
        }
        gallery.style.display = 'none';
        noPhotos.classList.remove('hidden');
    } catch (error) {
        gallery.style.display = 'none';
        noPhotos.classList.remove('hidden');
    }
}

// Display photos in gallery
function displayGalleryPhotos(photos) {
    const carouselContainer = document.getElementById('galleryCarouselContainer');
    const dotsContainer = document.getElementById('galleryDots');
    
    if (!carouselContainer || !dotsContainer) return 0;

    carouselContainer.replaceChildren();
    dotsContainer.replaceChildren();

    const safePhotos = (Array.isArray(photos) ? photos : [])
        .map(photo => getSafeUploadedImageUrl(typeof photo === 'string' ? photo : photo?.url))
        .filter(Boolean);

    safePhotos.forEach((photoUrl, index) => {
        const slide = document.createElement('div');
        slide.className = `slide ${index === 0 ? 'active' : ''}`;
        slide.inert = index !== 0;

        const image = createUploadedImage(
            photoUrl,
            `პროექტის ფოტო ${index + 1} / ${safePhotos.length}`,
            'cad-slide-image',
            'eager'
        );
        if (!image) return;
        slide.appendChild(image);

        if (window.userAuthenticated && window.selectedCard) {
            const likeButton = createLikeButton(
                'gallery-like-btn',
                window.selectedCard.id,
                window.selectedCard.is_liked,
                24
            );
            if (likeButton) {
                likeButton.addEventListener('click', (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    handleLikeClick(window.selectedCard.id, likeButton);
                });
                slide.appendChild(likeButton);
            }
        }

        carouselContainer.appendChild(slide);
        
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `dot cad-object ${index === 0 ? 'active' : ''}`;
        dot.setAttribute('aria-label', `ფოტო ${index + 1} / ${safePhotos.length}`);
        dot.setAttribute('aria-current', String(index === 0));
        dot.addEventListener('click', () => goToGallerySlide(index));
        dotsContainer.appendChild(dot);
    });
    
    gallerySlides = document.querySelectorAll('#galleryCarouselContainer .slide');
    galleryDots = document.querySelectorAll('#galleryDots .dot');
    galleryTotalSlides = safePhotos.length;
    galleryCurrentSlide = 0;
    document.getElementById('galleryPrevBtn').hidden = galleryTotalSlides < 2;
    document.getElementById('galleryNextBtn').hidden = galleryTotalSlides < 2;
    dotsContainer.hidden = galleryTotalSlides < 2;
    const counterEl = document.getElementById('galleryCounter');
    if (counterEl) {
        counterEl.textContent = galleryTotalSlides > 0 ? `1 / ${galleryTotalSlides}` : '';
        counterEl.hidden = galleryTotalSlides < 1;
    }
    return galleryTotalSlides;
}

// Show specific slide
function showGallerySlide(index) {
    if (!gallerySlides || gallerySlides.length === 0) return;
    
    gallerySlides.forEach((slide, i) => {
        if (slide.contains(document.activeElement) && i !== index) {
            document.getElementById('galleryNextBtn').focus();
        }
        slide.inert = i !== index;
        slide.classList.toggle('active', i === index);
    });
    
    if (galleryDots && galleryDots.length > 0) {
        galleryDots.forEach((dot, i) => {
            dot.classList.toggle('active', i === index);
            dot.setAttribute('aria-current', String(i === index));
        });
    }
    
    galleryCurrentSlide = index;
    const counterEl = document.getElementById('galleryCounter');
    if (counterEl && galleryTotalSlides > 0) {
        counterEl.textContent = `${index + 1} / ${galleryTotalSlides}`;
    }
}

// Change slide (previous/next)
function changeGallerySlide(direction) {
    if (galleryTotalSlides === 0) return;
    
    galleryCurrentSlide += direction;
    if (galleryCurrentSlide >= galleryTotalSlides) {
        galleryCurrentSlide = 0;
    } else if (galleryCurrentSlide < 0) {
        galleryCurrentSlide = galleryTotalSlides - 1;
    }
    showGallerySlide(galleryCurrentSlide);
}

// Go to specific slide
function goToGallerySlide(index) {
    if (index >= 0 && index < galleryTotalSlides) {
        showGallerySlide(index);
    }
}

    // --- მოწონების ფუნქციონალი (Optimistic UI) ---
async function handleLikeClick(projectId, likeButton) {
    if (!window.userAuthenticated) {
        Toast.warning('შესვლა გჭირდებათ პროექტის მოსაწონებლად.');
        return;
    }
    
    // მიმდინარე მდგომარეობა (revert-ისთვის)
    const wasLiked = likeButton.classList.contains('liked');
    const newLikedState = !wasLiked;
    
    // 🚀 Optimistic Update - მაშინვე ვიზუალური განახლება
    updateAllLikeButtonsForProject(projectId, newLikedState);
    
    try {
        const response = await secureFetch(`/api/projects/${projectId}/like`, { method: 'POST' });
        const data = await response.json();
        
        if (response.ok && data.success) {
            // სერვერის პასუხით განახლება (likes_count სწორი იქნება)
            updateProjectCardData(projectId, data.liked, data.likes_count);
            
            const eventName = data.liked ? 'projectLiked' : 'projectUnliked';
            const storageKey = data.liked ? 'projectLiked' : 'projectUnliked';
            
            localStorage.setItem(storageKey, JSON.stringify({ projectId, timestamp: Date.now() }));
            window.dispatchEvent(new CustomEvent(eventName, { detail: { projectId } }));
        } else {
            // ❌ შეცდომა - დავაბრუნოთ წინა მდგომარეობა
            updateAllLikeButtonsForProject(projectId, wasLiked);
            
            if (response.status === 401) {
                Toast.warning('შესვლა გჭირდებათ პროექტის მოსაწონებლად.');
            } else {
                Toast.error(`შეცდომა: ${data.error || 'შეცდომა მოწონებისას'}`);
            }
        }
    } catch (error) {
        // ❌ შეცდომა - დავაბრუნოთ წინა მდგომარეობა
        updateAllLikeButtonsForProject(projectId, wasLiked);
        Toast.error('შეცდომა სერვერთან კავშირისას.');
    }
}

// ყველა ლაიქის ღილაკის განახლება იგივე პროექტისთვის
function updateAllLikeButtonsForProject(projectId, isLiked) {
    const expectedProjectId = String(projectId);
    document.querySelectorAll('[data-project-id]').forEach(button => {
        if (button.dataset.projectId !== expectedProjectId) return;
        if (button.classList.contains('like-btn') || button.classList.contains('gallery-like-btn')) {
            const svg = button.querySelector('svg');
            if (svg) {
                button.classList.toggle('liked', isLiked);
                button.setAttribute('aria-pressed', String(Boolean(isLiked)));
                svg.setAttribute('fill', isLiked ? '#ffffff' : 'none');
                svg.setAttribute('stroke', '#ffffff');
            }
        }
    });
}

// მოწონების ღილაკის ვიზუალური მდგომარეობის განახლება
function updateLikeButton(likeButton, isLiked, likesCount) {
    updateAllLikeButtonsForProject(likeButton.getAttribute('data-project-id'), isLiked);
}

// პროექტის ქარდის მონაცემების განახლება projectsCards მასივში
function updateProjectCardData(projectId, isLiked, likesCount) {
    projectsCards.forEach(card => {
        if (card.id == projectId) {
            card.is_liked = isLiked;
            card.likes_count = likesCount;
        }
    });
    
    // ასევე განაახლოს window.selectedCard (თუ ეს იგივე პროექტია)
    if (window.selectedCard && window.selectedCard.id == projectId) {
        window.selectedCard.is_liked = isLiked;
        window.selectedCard.likes_count = likesCount;
    }
    
    // სინქრონიზაცია ახლა updateLikeButton ფუნქციით ხდება
}


    // --- რეალ-ტაიმ განახლების ფუნქციონალი ---
    function setupRealtimeUpdates() {
        window.addEventListener('storage', (e) => {
            if (e.key === 'projectLiked' || e.key === 'projectUnliked') {
                const data = JSON.parse(e.newValue);
                updateAllLikeButtonsForProject(data.projectId, e.key === 'projectLiked');
            }
        });
        
        window.addEventListener('projectLiked', (e) => updateAllLikeButtonsForProject(e.detail.projectId, true));
        window.addEventListener('projectUnliked', (e) => updateAllLikeButtonsForProject(e.detail.projectId, false));
    }

    // --- სწრაფი საკონტაქტო ფორმა (#quickContactForm) ---
    const quickContactForm = document.getElementById('quickContactForm');
    if (quickContactForm) {
        const contactEmail = document.getElementById('contactEmail');
        const contactMessage = document.getElementById('contactMessage');
        const contactStatus = document.getElementById('contactFormStatus');
        const contactSubmitBtn = document.getElementById('contactSubmitBtn');

        document.querySelectorAll('#contactQuickChips .contact-topic-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
                const topic = chip.dataset.topic || '';
                if (!contactMessage || !topic) return;
                const current = contactMessage.value.trim();
                if (!current) {
                    contactMessage.value = topic;
                } else if (!current.startsWith(topic)) {
                    contactMessage.value = `${topic}${current}`;
                }
                contactMessage.focus();
            });
        });

        quickContactForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (contactStatus) {
                contactStatus.textContent = '';
                contactStatus.className = 'contact-form-status';
            }
            const senderEmail = (contactEmail?.value || '').trim();
            const message = (contactMessage?.value || '').trim();
            if (!senderEmail || !senderEmail.includes('@')) {
                if (contactStatus) {
                    contactStatus.textContent = 'მიუთითეთ სწორი ელ-ფოსტის მისამართი';
                    contactStatus.classList.add('is-err');
                }
                contactEmail?.focus();
                return;
            }
            if (!message) {
                if (contactStatus) {
                    contactStatus.textContent = 'ჩაწერეთ შეტყობინების ტექსტი';
                    contactStatus.classList.add('is-err');
                }
                contactMessage?.focus();
                return;
            }

            if (contactSubmitBtn) {
                contactSubmitBtn.disabled = true;
                contactSubmitBtn.textContent = 'იგზავნება...';
            }
            try {
                const response = await secureFetch('/api/contact', {
                    method: 'POST',
                    body: JSON.stringify({ senderEmail, message }),
                });
                const result = await response.json();
                if (response.ok && result.success) {
                    quickContactForm.reset();
                    if (contactStatus) {
                        contactStatus.textContent = 'შეტყობინება მიღებულია — არქიტექტორი მალე დაგიკავშირდებათ.';
                        contactStatus.classList.add('is-ok');
                    }
                    Toast.success('თქვენი შეტყობინება წარმატებით გაიგზავნა!');
                } else {
                    const errText = result.error || 'შეტყობინების გაგზავნა ვერ მოხერხდა';
                    if (contactStatus) {
                        contactStatus.textContent = errText;
                        contactStatus.classList.add('is-err');
                    }
                    Toast.error(errText);
                }
            } catch {
                if (contactStatus) {
                    contactStatus.textContent = 'სერვერთან დაკავშირების შეცდომა.';
                    contactStatus.classList.add('is-err');
                }
                Toast.error('სერვერთან დაკავშირების შეცდომა.');
            } finally {
                if (contactSubmitBtn) {
                    contactSubmitBtn.disabled = false;
                    contactSubmitBtn.textContent = 'შეტყობინების გაგზავნა ↗';
                }
            }
        });
    }

    // --- ყველაფრის ინიციალიზაცია ---
    checkAuthStatus();
    initProjectsCarousel().catch(() => {});
    initSection3Projects().catch(() => {});
    if (!document.getElementById('likedProjectsGrid')) {
        initGalleryModal();
    }
    setupRealtimeUpdates();
    initSearchFunctionality();
});

// ადმინის პანელის გახსნა
function openAdminPanel() {
    // გახსნას ადმინის გვერდი იგივე ფანჯარაში
    window.location.href = '/admin';
}

// ===== კარუსელის ფოტოების ჩატვირთვის ფუნქცია =====
async function loadCarouselImages() {
    try {
        const response = await fetch('/api/carousel');
        if (!response.ok) throw new Error('API error');
        
        const data = await response.json();
        if (data.success && data.images?.length > 0) {
            renderCarouselImages(data.images);
        }
        // თუ ფოტოები არ არის, კარუსელი უბრალოდ ცარიელი რჩება
    } catch (error) {
        // შეცდომის შემთხვევაში არაფერი არ ვაკეთოთ
    }
}

// კარუსელის ფოტოების რენდერი API-დან
function renderCarouselImages(images) {
    const carouselContainer = document.getElementById('carouselContainer');
    if (!carouselContainer) return;

    const sortedImages = (Array.isArray(images) ? images : [])
        .map(image => ({ image, safeUrl: getSafeUploadedImageUrl(image?.url) }))
        .filter(item => item.safeUrl)
        .sort((a, b) => Number(a.image.order || 0) - Number(b.image.order || 0));

    carouselContainer.replaceChildren();
    sortedImages.forEach(({ safeUrl }, index) => {
        const slide = document.createElement('div');
        slide.className = 'carousel-slide';
        slide.classList.toggle('active', index === 0);
        slide.dataset.src = safeUrl;

        const image = createUploadedImage(
            safeUrl,
            `არქიტექტურული პროექტი — ბანერი ${index + 1}`,
            'hero-slide-image',
            'eager'
        );
        if (image) slide.appendChild(image);
        carouselContainer.appendChild(slide);
    });
    
    // კარუსელის 3D კუბიკების ტალღოვანი ინიციალიზაცია
    initMainCarousel();
}

// მთავარი კარუსელის ინიციალიზაცია (3D Flipping Cube-Wave Transition)
let carouselTimer = null;
let carouselWaveCleanup = null;

function getCarouselCoverMetrics(boxW, boxH, natW, natH) {
    const boxRatio = boxW / Math.max(1, boxH);
    const imgRatio = (natW && natH) ? (natW / natH) : 3;
    let drawW, drawH;
    if (boxRatio > imgRatio) {
        drawW = boxW;
        drawH = boxW / imgRatio;
    } else {
        drawH = boxH;
        drawW = boxH * imgRatio;
    }
    return {
        drawW,
        drawH,
        offsetX: (boxW - drawW) / 2,
        offsetY: (boxH - drawH) / 2,
    };
}

function initMainCarousel() {
    const carousel = document.querySelector('.main > .carousel');
    const slides = Array.from(document.querySelectorAll('#carouselContainer .carousel-slide'));
    if (!carousel) return;

    if (carouselTimer) {
        clearTimeout(carouselTimer);
        carouselTimer = null;
    }
    if (carouselWaveCleanup) {
        carouselWaveCleanup();
        carouselWaveCleanup = null;
    }

    const oldNav = carousel.querySelector('.cad-carousel-nav');
    if (oldNav) oldNav.remove();
    if (slides.length < 2) return;

    const DWELL_MS = 4500;
    const TOTAL_WAVE_MS = 5000;
    const WAVE_WIDTH_RATIO = 0.25;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let currentSlide = Math.max(0, slides.findIndex(s => s.classList.contains('active')));
    let isAnimating = false;
    let isHovered = false;

    carousel.style.setProperty('--carousel-dwell', `${DWELL_MS}ms`);

    // Build CAD Plate Navigation HUD (‹ 01 02 03 04 ›)
    const nav = document.createElement('div');
    nav.className = 'cad-carousel-nav';
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'ბანერის სლაიდების მართვა');

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'cad-carousel-btn';
    prevBtn.textContent = '‹';
    prevBtn.setAttribute('aria-label', 'წინა ბანერი');
    nav.appendChild(prevBtn);

    const indexButtons = slides.map((_, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cad-carousel-btn';
        btn.textContent = String(idx + 1).padStart(2, '0');
        btn.setAttribute('aria-label', `ბანერი ${idx + 1}`);
        btn.classList.toggle('is-active', idx === currentSlide);
        btn.setAttribute('aria-pressed', idx === currentSlide ? 'true' : 'false');
        btn.addEventListener('click', () => {
            if (idx === currentSlide && !isAnimating) return;
            const dir = idx > currentSlide ? 1 : -1;
            goToSlide(idx, dir, true);
        });
        nav.appendChild(btn);
        return btn;
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'cad-carousel-btn';
    nextBtn.textContent = '›';
    nextBtn.setAttribute('aria-label', 'შემდეგი ბანერი');
    nav.appendChild(nextBtn);

    carousel.appendChild(nav);

    function syncHud(activeIdx) {
        indexButtons.forEach((btn, i) => {
            const active = i === activeIdx;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        const plateCode = carousel.querySelector('.cad-plate-code');
        if (plateCode) {
            plateCode.textContent = `PLATE ${String(activeIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
        }
    }

    function restartProgress() {
        const fill = carousel.querySelector('.cad-plate-fill');
        if (!fill) return;
        fill.classList.remove('is-running');
        void fill.offsetWidth;
        if (!reducedMotion.matches) {
            fill.classList.add('is-running');
        }
    }

    function scheduleNext() {
        if (carouselTimer) clearTimeout(carouselTimer);
        restartProgress();
        carouselTimer = setTimeout(() => {
            if (document.hidden || isHovered || reducedMotion.matches) {
                scheduleNext();
                return;
            }
            goToSlide((currentSlide + 1) % slides.length, 1);
        }, DWELL_MS);
    }

    function commitSlide(nextIdx) {
        slides.forEach((slide, i) => slide.classList.toggle('active', i === nextIdx));
        currentSlide = nextIdx;
        syncHud(currentSlide);
    }

    function goToSlide(targetIdx, direction = 1, interruptActive = false) {
        if (isAnimating) {
            if (!interruptActive) return;
            if (carouselWaveCleanup) {
                carouselWaveCleanup(false);
            }
            commitSlide(targetIdx);
            scheduleNext();
            return;
        }
        if (targetIdx === currentSlide) return;

        const fromSlide = slides[currentSlide];
        const toSlide = slides[targetIdx];
        const fromImg = fromSlide?.querySelector('img');
        const toImg = toSlide?.querySelector('img');
        const fromSrc = fromSlide?.dataset.src || fromImg?.getAttribute('src') || '';
        const toSrc = toSlide?.dataset.src || toImg?.getAttribute('src') || '';

        const rect = carousel.getBoundingClientRect();
        const boxW = Math.round(rect.width);
        const boxH = Math.round(rect.height);

        // Fallback if reduced motion, hidden tab, or tiny dimensions
        if (reducedMotion.matches || document.hidden || !fromSrc || !toSrc || boxW < 80 || boxH < 80) {
            commitSlide(targetIdx);
            scheduleNext();
            return;
        }

        isAnimating = true;
        if (carouselTimer) {
            clearTimeout(carouselTimer);
            carouselTimer = null;
        }
        syncHud(targetIdx);

        // Strictly 4 square tiles vertically across the banner height
        const rows = 4;
        const targetSquare = boxH / rows;
        const cols = Math.max(8, Math.round(boxW / targetSquare));
        const tileW = boxW / cols;
        const tileH = boxH / rows;

        // Exact 45° wavefront in screen pixels (s = x + y), horizontal wave band = 25% of photo width,
        // sweeping end-to-end across the entire banner in exactly TOTAL_WAVE_MS (5000ms).
        const waveBandPx = boxW * WAVE_WIDTH_RATIO;
        const minS = 0.5 * tileW + 0.5 * tileH;
        const maxS = (cols - 0.5) * tileW + (rows - 0.5) * tileH;
        const spanS = Math.max(1, maxS - minS);
        const waveSpeedPxPerMs = (spanS + waveBandPx) / TOTAL_WAVE_MS;
        const flipMs = Math.round(waveBandPx / waveSpeedPxPerMs);

        const fromCover = getCarouselCoverMetrics(boxW, boxH, fromImg?.naturalWidth, fromImg?.naturalHeight);
        const toCover = getCarouselCoverMetrics(boxW, boxH, toImg?.naturalWidth, toImg?.naturalHeight);

        const stage = document.createElement('div');
        stage.className = 'cad-cube-stage';
        stage.style.setProperty('--tile-flip-ms', `${flipMs}ms`);

        const frag = document.createDocumentFragment();
        let maxDelay = 0;

        for (let r = 0; r < rows; r += 1) {
            const y0 = Math.round((r * boxH) / rows);
            const y1 = Math.round(((r + 1) * boxH) / rows);
            const cellH = y1 - y0;
            const centerY = y0 + cellH * 0.5;

            for (let c = 0; c < cols; c += 1) {
                const x0 = Math.round((c * boxW) / cols);
                const x1 = Math.round(((c + 1) * boxW) / cols);
                const cellW = x1 - x0;

                const cell = document.createElement('div');
                cell.className = 'cad-cube-cell';
                cell.style.left = `${x0}px`;
                cell.style.top = `${y0}px`;
                cell.style.width = `${cellW}px`;
                cell.style.height = `${cellH}px`;

                const inner = document.createElement('div');
                inner.className = 'cad-cube-inner';
                if (direction < 0) inner.classList.add('is-reverse');

                const centerX = direction >= 0
                    ? x0 + cellW * 0.5
                    : boxW - (x0 + cellW * 0.5);
                const s = centerX + centerY;
                const delay = Math.max(0, Math.round((s - minS) / waveSpeedPxPerMs));
                if (delay > maxDelay) maxDelay = delay;
                inner.style.setProperty('--tile-delay', `${delay}ms`);

                const front = document.createElement('div');
                front.className = 'cad-cube-face is-front';
                front.style.backgroundImage = `url("${fromSrc}")`;
                front.style.backgroundSize = `${fromCover.drawW}px ${fromCover.drawH}px`;
                front.style.backgroundPosition = `${fromCover.offsetX - x0}px ${fromCover.offsetY - y0}px`;

                const back = document.createElement('div');
                back.className = 'cad-cube-face is-back';
                back.style.backgroundImage = `url("${toSrc}")`;
                back.style.backgroundSize = `${toCover.drawW}px ${toCover.drawH}px`;
                back.style.backgroundPosition = `${toCover.offsetX - x0}px ${toCover.offsetY - y0}px`;

                inner.addEventListener('animationstart', (evt) => {
                    if (evt.target === inner) {
                        cell.classList.add('is-active-flip');
                    }
                });
                inner.addEventListener('animationend', (evt) => {
                    if (evt.target === inner) {
                        cell.classList.remove('is-active-flip');
                        cell.classList.add('is-landed');
                    }
                });

                inner.append(front, back);
                cell.appendChild(inner);
                frag.appendChild(cell);
            }
        }

        stage.appendChild(frag);
        carousel.appendChild(stage);

        // Hide static slides & vignette once stage is mounted so live CAD grid shines through cube gaps
        requestAnimationFrame(() => {
            carousel.classList.add('is-cube-wave');
            stage.querySelectorAll('.cad-cube-inner').forEach((inner) => {
                inner.classList.add('is-flipping');
            });
        });

        const finishTimer = setTimeout(() => {
            commitSlide(targetIdx);
            carousel.classList.remove('is-cube-wave');
            stage.remove();
            isAnimating = false;
            carouselWaveCleanup = null;
            scheduleNext();
        }, maxDelay + flipMs + 40);

        carouselWaveCleanup = (shouldCommit = false) => {
            clearTimeout(finishTimer);
            carousel.classList.remove('is-cube-wave');
            stage.remove();
            isAnimating = false;
            carouselWaveCleanup = null;
            if (shouldCommit) {
                commitSlide(targetIdx);
                scheduleNext();
            }
        };
    }

    let lastBannerW = Math.round(carousel.getBoundingClientRect().width);
    window.addEventListener('resize', () => {
        const nextW = Math.round(carousel.getBoundingClientRect().width);
        if (Math.abs(nextW - lastBannerW) > 12) {
            lastBannerW = nextW;
            if (carouselWaveCleanup) {
                carouselWaveCleanup(true);
            }
        }
    });

    prevBtn.addEventListener('click', () => {
        goToSlide((currentSlide - 1 + slides.length) % slides.length, -1, true);
    });

    nextBtn.addEventListener('click', () => {
        goToSlide((currentSlide + 1) % slides.length, 1, true);
    });

    carousel.addEventListener('mouseenter', () => {
        isHovered = true;
        carousel.classList.add('is-paused');
    });

    carousel.addEventListener('mouseleave', () => {
        isHovered = false;
        carousel.classList.remove('is-paused');
    });

    syncHud(currentSlide);
    scheduleNext();
}

// ===== ძებნის და კატეგორიის ფილტრის ფუნქციონალი =====
let allProjects = [];
let filteredProjects = [];
let activePortfolioCategory = 'all';
let currentSearchTerm = '';
let searchMode = false;
let searchCurrentIndex = 0;

function initSearchFunctionality() {
    const searchInput = document.getElementById('projectSearchInput');
    const searchBtn = document.getElementById('searchBtn');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const filterGroup = document.getElementById('portfolioCategoryFilters');
    if (!searchInput || !searchBtn || !clearSearchBtn) return;

    function syncSearchButtons() {
        const hasText = searchInput.value.trim().length > 0;
        searchBtn.classList.toggle('hidden', hasText);
        clearSearchBtn.classList.toggle('hidden', !hasText);
    }

    function runPortfolioFilter() {
        if (typeof window.applyPortfolioFilters === 'function') {
            window.applyPortfolioFilters();
        }
    }

    function performSearch() {
        currentSearchTerm = searchInput.value.trim().toLowerCase();
        searchMode = Boolean(currentSearchTerm);
        syncSearchButtons();
        runPortfolioFilter();
    }

    function clearSearch() {
        searchInput.value = '';
        currentSearchTerm = '';
        searchMode = false;
        syncSearchButtons();
        runPortfolioFilter();
        if (document.activeElement === clearSearchBtn) searchInput.focus();
    }

    window.resetPortfolioFilters = function resetPortfolioFilters() {
        activePortfolioCategory = 'all';
        if (filterGroup) {
            filterGroup.querySelectorAll('.portfolio-filter-btn').forEach((btn) => {
                const isAll = btn.dataset.category === 'all';
                btn.classList.toggle('is-active', isAll);
                btn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
            });
        }
        clearSearch();
    };

    if (filterGroup) {
        filterGroup.addEventListener('click', (event) => {
            const btn = event.target.closest('.portfolio-filter-btn');
            if (!btn) return;
            activePortfolioCategory = btn.dataset.category || 'all';
            filterGroup.querySelectorAll('.portfolio-filter-btn').forEach((item) => {
                const active = item === btn;
                item.classList.toggle('is-active', active);
                item.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            runPortfolioFilter();
        });
    }

    searchBtn.addEventListener('click', performSearch);
    clearSearchBtn.addEventListener('click', clearSearch);
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            performSearch();
        }
    });
    searchInput.addEventListener('input', performSearch);
}

// კონკრეტულ ქარდზე სქროლვის ფუნქცია (გლობალური)
function scrollToCard(targetCard) {
    const container = document.getElementById('cardsWrapper');
    if (!container || !targetCard) return;
    
    // იყენებს კონტეინერის scrollLeft-ს გვერდის სქროლვის ნაცვლად
    const containerRect = container.getBoundingClientRect();
    const cardRect = targetCard.getBoundingClientRect();
    const scrollLeft = cardRect.left - containerRect.left + container.scrollLeft - (containerRect.width / 2) + (cardRect.width / 2);
    
    container.scrollTo({
        left: scrollLeft,
        behavior: 'smooth'
    });
}

// სექცია 2-ის ისრების ფუნქციონალი
function initSection2Arrows() {
    const prevBtn = document.getElementById('section2PrevBtn');
    const nextBtn = document.getElementById('section2NextBtn');
    const container = document.getElementById('cardsWrapper');
    
    if (!prevBtn || !nextBtn || !container) return;
    
    // ყველაზე ახლო ქარდის პოვნა ცენტრთან
    function findClosestCard(cards) {
        const containerRect = container.getBoundingClientRect();
        const containerCenter = containerRect.left + containerRect.width / 2;
        let closestCard = null, minDistance = Infinity;
        
        cards.forEach(card => {
            const cardRect = card.getBoundingClientRect();
            const distance = Math.abs(cardRect.left + cardRect.width / 2 - containerCenter);
            if (distance < minDistance) {
                minDistance = distance;
                closestCard = card;
            }
        });
        return closestCard;
    }
    
    // ნავიგაცია მითითებული მიმართულებით
    function navigate(direction) {
        const cards = Array.from(container.querySelectorAll('.project-card'))
            .filter(card => card.style.display !== 'none');
        if (cards.length === 0) return;
        
        const closestCard = findClosestCard(cards);
        if (!closestCard) return;
        
        const currentIndex = cards.indexOf(closestCard);
        const newIndex = direction === -1 
            ? (currentIndex > 0 ? currentIndex - 1 : cards.length - 1)
            : (currentIndex < cards.length - 1 ? currentIndex + 1 : 0);
        
        scrollToCard(cards[newIndex]);
    }
    
    prevBtn.addEventListener('click', () => navigate(-1));
    nextBtn.addEventListener('click', () => navigate(1));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"'`=\/]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','`':'&#x60;','=':'&#x3D;'}[c]));
}

// ===== ენერგოეფექტურობის CAD ქარდის ინტერაქტიული A+–G სკალა =====
function initEnergyCard() {
  const scaleContainer = document.getElementById('energyScaleBars');
  if (!scaleContainer) return;

  const rows = Array.from(scaleContainer.querySelectorAll('.energy-grade-row'));
  const badgeEl = document.getElementById('energyActiveBadge');
  const gradeEl = document.getElementById('energyReadoutGrade');
  const textEl = document.getElementById('energyReadoutText');
  if (rows.length === 0) return;

  function activateRow(targetRow, moveFocus = false) {
    const grade = targetRow.dataset.grade || 'A+';
    const summary = targetRow.dataset.summary || '';

    rows.forEach((row) => {
      const isCurrent = row === targetRow;
      row.classList.toggle('is-active', isCurrent);
      row.setAttribute('aria-checked', isCurrent ? 'true' : 'false');
    });

    if (badgeEl) {
      badgeEl.textContent = grade;
      badgeEl.dataset.grade = grade;
    }
    if (gradeEl) {
      gradeEl.textContent = `კლასი ${grade}`;
      gradeEl.dataset.grade = grade;
    }
    if (textEl) {
      textEl.textContent = summary;
    }
    if (moveFocus) {
      targetRow.focus();
    }
  }

  const supportsHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  rows.forEach((row, index) => {
    row.addEventListener('click', () => activateRow(row));
    if (supportsHover) {
      row.addEventListener('mouseenter', () => activateRow(row));
    }
    row.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        activateRow(rows[(index + 1) % rows.length], true);
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        activateRow(rows[(index - 1 + rows.length) % rows.length], true);
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', initEnergyCard);

// ===== CAD Caliper Navigation + Architectural Scroll Ruler & Live Section Telemetry =====
function initCadHeader() {
  const header = document.getElementById('siteHeader');
  const navList = document.getElementById('headerNavList');
  const caliper = document.getElementById('headerNavCaliper');
  const progressBar = document.getElementById('headerRulerProgress');
  const secCodeEl = document.getElementById('headerSecCode');
  const secLabelEl = document.getElementById('headerSecLabel');
  if (!header) return;

  const navLinks = navList ? Array.from(navList.querySelectorAll('.nav-link[data-nav-section]')) : [];
  const isCabinetPage = Boolean(document.querySelector('.cabinet-shell'));
  let activeLink = isCabinetPage
    ? null
    : (navLinks.find((link) => link.classList.contains('is-active')) || navLinks[0] || null);
  let hoveredLink = null;

  function moveCaliper(targetLink) {
    if (!caliper || !navList) return;
    if (!targetLink || targetLink.offsetWidth === 0) {
      caliper.classList.remove('is-ready');
      return;
    }
    const listRect = navList.getBoundingClientRect();
    const linkRect = targetLink.getBoundingClientRect();
    const x = Math.round(linkRect.left - listRect.left);
    const w = Math.round(linkRect.width);
    caliper.style.width = `${w}px`;
    caliper.style.transform = `translateX(${x}px)`;
    caliper.classList.add('is-ready');
  }

  function setActiveNav(link) {
    if (!link) return;
    activeLink = link;
    navLinks.forEach((item) => item.classList.toggle('is-active', item === link));
    if (!hoveredLink) {
      moveCaliper(activeLink);
    }
    if (secCodeEl && link.dataset.navNum) {
      secCodeEl.textContent = `SEC ${link.dataset.navNum}`;
    }
    if (secLabelEl && link.dataset.navLabel) {
      secLabelEl.textContent = link.dataset.navLabel;
    }
  }

  navLinks.forEach((link) => {
    link.addEventListener('mouseenter', () => {
      hoveredLink = link;
      moveCaliper(link);
    });
    link.addEventListener('focus', () => {
      hoveredLink = link;
      moveCaliper(link);
    });
    link.addEventListener('click', (evt) => {
      if (!isCabinetPage && link.dataset.navSection === 'home') {
        evt.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (history.replaceState) history.replaceState(null, '', '#home');
      }
      setActiveNav(link);
    });
  });

  if (navList) {
    navList.addEventListener('mouseleave', () => {
      hoveredLink = null;
      moveCaliper(activeLink);
    });
    navList.addEventListener('focusout', (evt) => {
      if (!navList.contains(evt.relatedTarget)) {
        hoveredLink = null;
        moveCaliper(activeLink);
      }
    });
  }

  // Track sections on homepage for live telemetry + sliding caliper
  const trackedSections = isCabinetPage
    ? []
    : navLinks
      .map((link) => ({
        link,
        id: link.dataset.navSection,
        el: document.getElementById(link.dataset.navSection),
      }))
      .filter((entry) => entry.el);

  let rafPending = false;
  function updateHeaderOnScroll() {
    rafPending = false;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollY / maxScroll) * 100)) : 0;

    header.classList.toggle('is-scrolled', scrollY > 18);
    if (progressBar) {
      progressBar.style.setProperty('--scroll-pct', `${pct.toFixed(2)}%`);
    }

    if (trackedSections.length > 0) {
      let current = trackedSections[0];
      const lastItem = trackedSections[trackedSections.length - 1];
      const lastTop = lastItem.el.getBoundingClientRect().top;
      if (maxScroll > 0 && scrollY >= maxScroll - 24 && lastTop < window.innerHeight * 0.85) {
        current = lastItem;
      } else {
        const probeY = scrollY + 180;
        for (let i = 0; i < trackedSections.length; i += 1) {
          const item = trackedSections[i];
          const top = item.el.getBoundingClientRect().top + scrollY;
          if (probeY >= top) {
            current = item;
          }
        }
      }
      if (current && current.link !== activeLink) {
        setActiveNav(current.link);
      }
    }
  }

  function scheduleHeaderUpdate() {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(updateHeaderOnScroll);
    }
  }

  window.addEventListener('scroll', scheduleHeaderUpdate, { passive: true });
  window.addEventListener('resize', () => {
    moveCaliper(hoveredLink || activeLink);
    scheduleHeaderUpdate();
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => moveCaliper(hoveredLink || activeLink));
  }

  updateHeaderOnScroll();
  requestAnimationFrame(() => moveCaliper(activeLink));
}

document.addEventListener('DOMContentLoaded', initCadHeader);
