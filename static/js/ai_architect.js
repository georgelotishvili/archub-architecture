// ===== ARCHUB - AI არქიტექტორი (Slide-Out Chat Drawer Controller) =====

(function () {
    function initAiArchitectDrawer() {
        const triggerBtn = document.getElementById('aiArchitectTriggerBtn');
        const triggerLabel = document.getElementById('aiArchitectTriggerLabel');
        const drawer = document.getElementById('aiArchitectDrawer');
        const drawerTitle = document.getElementById('aiArchDrawerTitle');
        const backdrop = document.getElementById('aiArchitectBackdrop');
        const closeBtn = document.getElementById('aiArchCloseBtn');
        const newBtn = document.getElementById('aiArchNewBtn');
        const historyBtn = document.getElementById('aiArchHistoryBtn');
        const historyPanel = document.getElementById('aiArchHistoryPanel');
        const historyList = document.getElementById('aiArchHistoryList');
        const progressPctEl = document.getElementById('aiArchProgressPct');
        const progressFillEl = document.getElementById('aiArchProgressFill');
        const briefChipsEl = document.getElementById('aiArchBriefChips');
        const messagesEl = document.getElementById('aiArchMessages');
        const errorBanner = document.getElementById('aiArchErrorBanner');
        const upgradeBar = document.getElementById('aiArchUpgradeBar');
        const upgradeBtn = document.getElementById('aiArchUpgradeBtn');
        const generateBar = document.getElementById('aiArchGenerateBar');
        const generateBtn = document.getElementById('aiArchGenerateBtn');
        const quotaTextEl = document.getElementById('aiArchQuotaText');
        const composerForm = document.getElementById('aiArchComposerForm');
        const inputEl = document.getElementById('aiArchInput');
        const sendBtn = document.getElementById('aiArchSendBtn');
        const lightbox = document.getElementById('aiArchLightbox');
        const lightboxImg = document.getElementById('aiArchLightboxImg');
        const lightboxCaption = document.getElementById('aiArchLightboxCaption');
        const lightboxClose = document.getElementById('aiArchLightboxClose');

        if (!triggerBtn || !drawer) return;

        const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

        let isOpen = false;
        let isBusy = false;
        let isEnabled = true;
        let pendingOpenAfterAuth = false;
        let sessionsCache = [];
        let activeSession = null;
        let currentQuota = null;

        async function apiFetch(url, options = {}) {
            const headers = { 'X-CSRFToken': csrfToken, ...(options.headers || {}) };
            if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
                headers['Content-Type'] = 'application/json';
            }
            return fetch(url, { credentials: 'same-origin', ...options, headers });
        }

        function setError(msg) {
            if (!errorBanner) return;
            if (msg) {
                errorBanner.textContent = String(msg);
                errorBanner.hidden = false;
            } else {
                errorBanner.textContent = '';
                errorBanner.hidden = true;
            }
        }

        function setBusy(flag, statusText = '') {
            isBusy = Boolean(flag);
            if (sendBtn) sendBtn.disabled = isBusy;
            if (inputEl) inputEl.disabled = isBusy;
            if (generateBtn) generateBtn.disabled = isBusy;
            if (newBtn) newBtn.disabled = isBusy;

            const existingTyping = messagesEl?.querySelector('.ai-arch-typing');
            if (existingTyping) existingTyping.remove();

            if (isBusy && statusText && messagesEl) {
                const typing = document.createElement('div');
                typing.className = 'ai-arch-typing';
                const dots = document.createElement('span');
                dots.className = 'ai-arch-dots';
                dots.innerHTML = '<span></span><span></span><span></span>';
                const txt = document.createElement('span');
                txt.textContent = statusText;
                typing.append(dots, txt);
                messagesEl.appendChild(typing);
                messagesEl.scrollTop = messagesEl.scrollHeight;
            }
        }

        function openLightbox(url, caption) {
            if (!lightbox || !lightboxImg) return;
            const safe = typeof window.getSafeUploadedImageUrl === 'function'
                ? window.getSafeUploadedImageUrl(url)
                : null;
            if (!safe) return;
            lightboxImg.src = safe;
            if (lightboxCaption) lightboxCaption.textContent = caption || '';
            lightbox.hidden = false;
        }

        function closeLightbox() {
            if (!lightbox) return;
            lightbox.hidden = true;
            if (lightboxImg) lightboxImg.src = '';
        }

        lightboxClose?.addEventListener('click', closeLightbox);
        lightbox?.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });

        async function checkIsAuthenticated() {
            if (window.location.pathname === '/my-page') return true;
            if (window.userAuthenticated === true) return true;
            try {
                const res = await fetch('/api/status', { credentials: 'same-origin' });
                const data = await res.json();
                window.userAuthenticated = Boolean(data.logged_in);
                return window.userAuthenticated;
            } catch {
                return false;
            }
        }

        function updateQuotaUI() {
            if (!currentQuota) return;
            const exhausted = Boolean(!currentQuota.unlimited && currentQuota.remaining <= 0);
            if (quotaTextEl) {
                if (currentQuota.unlimited) {
                    quotaTextEl.textContent = 'ულიმიტო (ადმინი)';
                } else if (exhausted) {
                    quotaTextEl.textContent = `უფასო ლიმიტი ამოწურულია (${currentQuota.used} / ${currentQuota.limit})`;
                } else {
                    quotaTextEl.textContent = `უფასო ვარიანტი: ${currentQuota.remaining} / ${currentQuota.limit}`;
                }
            }
            if (upgradeBar) {
                upgradeBar.hidden = !exhausted;
            }
        }

        function renderHistoryList() {
            if (!historyList) return;
            historyList.replaceChildren();
            if (!sessionsCache.length) {
                const emp = document.createElement('div');
                emp.style.cssText = 'font-size:12px;color:var(--aia-muted);padding:4px 0;';
                emp.textContent = 'წინა დიალოგები ჯერ არ არის.';
                historyList.appendChild(emp);
                return;
            }

            sessionsCache.forEach((sess) => {
                const row = document.createElement('div');
                row.className = 'ai-arch-history-item' + (activeSession && activeSession.id === sess.id ? ' is-active' : '');

                const title = document.createElement('span');
                title.className = 'ai-arch-history-item-title';
                title.textContent = `${sess.title || 'ახალი პროექტი'}${sess.status === 'generated' ? ' ✓' : ''}`;
                row.appendChild(title);

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'ai-arch-history-del';
                delBtn.setAttribute('aria-label', 'დიალოგის წაშლა');
                delBtn.textContent = '✕';
                delBtn.addEventListener('click', async (ev) => {
                    ev.stopPropagation();
                    if (!confirm('წავშალოთ ეს დიალოგი?')) return;
                    const r = await apiFetch(`/api/ai/architect/sessions/${sess.id}`, { method: 'DELETE' });
                    if (r.ok) {
                        sessionsCache = sessionsCache.filter((item) => item.id !== sess.id);
                        if (activeSession && activeSession.id === sess.id) {
                            activeSession = null;
                            if (sessionsCache.length) {
                                await loadSessionDetail(sessionsCache[0].id);
                            } else {
                                await startNewSession();
                            }
                        } else {
                            renderHistoryList();
                        }
                    }
                });
                row.appendChild(delBtn);

                row.addEventListener('click', async () => {
                    if (historyPanel) historyPanel.hidden = true;
                    historyBtn?.setAttribute('aria-expanded', 'false');
                    await loadSessionDetail(sess.id);
                });
                historyList.appendChild(row);
            });
        }

        function buildConceptCard(project) {
            const card = document.createElement('div');
            card.className = 'ai-arch-concept-card';

            const head = document.createElement('div');
            head.className = 'ai-arch-concept-head';
            const h3 = document.createElement('h3');
            h3.textContent = project.title || 'სახლის კონცეფცია';
            head.appendChild(h3);
            card.appendChild(head);

            const renders = document.createElement('div');
            renders.className = 'ai-arch-renders-grid';
            [
                { url: project.render_1_url, label: 'რენდერი #1 · წინა ფასადი' },
                { url: project.render_2_url, label: 'რენდერი #2 · ეზო / ტერასა' },
            ].forEach((item) => {
                const safe = typeof window.getSafeUploadedImageUrl === 'function'
                    ? window.getSafeUploadedImageUrl(item.url)
                    : null;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ai-arch-render-btn';
                if (safe) {
                    const img = document.createElement('img');
                    img.src = safe;
                    img.alt = `${project.title || 'სახლი'} — ${item.label}`;
                    img.loading = 'eager';
                    btn.appendChild(img);
                    btn.addEventListener('click', () => openLightbox(safe, `${project.title || ''} · ${item.label}`));
                } else {
                    btn.textContent = item.label;
                }
                const tag = document.createElement('span');
                tag.className = 'ai-arch-render-tag';
                tag.textContent = item.label;
                btn.appendChild(tag);
                renders.appendChild(btn);
            });
            card.appendChild(renders);

            if (project.ai_summary) {
                const p = document.createElement('p');
                p.className = 'ai-arch-concept-summary';
                p.textContent = project.ai_summary;
                card.appendChild(p);
            }

            if (Array.isArray(project.floorplans) && project.floorplans.length && typeof window.createFloorplansGallery === 'function') {
                card.appendChild(window.createFloorplansGallery(project.floorplans, { compact: true }));
            }

            const actions = document.createElement('div');
            actions.className = 'ai-arch-concept-actions';

            const cabinetLink = document.createElement('a');
            cabinetLink.className = 'ai-arch-action-btn';
            cabinetLink.href = '/my-page#generated';
            cabinetLink.textContent = 'ჩემს კაბინეტში ნახვა ↗';
            actions.appendChild(cabinetLink);

            if (project.status === 'draft') {
                const quoteBtn = document.createElement('button');
                quoteBtn.type = 'button';
                quoteBtn.className = 'ai-arch-action-btn is-primary';
                quoteBtn.textContent = 'მოითხოვე ზუსტი პროექტირება';
                quoteBtn.addEventListener('click', async () => {
                    quoteBtn.disabled = true;
                    const r = await apiFetch(`/api/user/generated-projects/${project.id}/request-quote`, { method: 'POST' });
                    if (r.ok) {
                        project.status = 'quote_requested';
                        quoteBtn.textContent = 'მოთხოვნა გაგზავნილია ✓';
                        if (window.Toast) window.Toast.success('მოთხოვნა გაიგზავნა Archub-ის არქიტექტორთან!');
                        window.dispatchEvent(new CustomEvent('aiConceptGenerated'));
                    } else {
                        quoteBtn.disabled = false;
                    }
                });
                actions.appendChild(quoteBtn);
            }

            card.appendChild(actions);
            return card;
        }

        function renderActiveSession() {
            if (!activeSession || !messagesEl) return;

            const pct = Math.max(0, Math.min(100, Number(activeSession.progress_pct || 0)));
            if (progressPctEl) progressPctEl.textContent = `${pct}%`;
            if (progressFillEl) progressFillEl.style.width = `${pct}%`;

            if (briefChipsEl) {
                briefChipsEl.replaceChildren();
                const brief = activeSession.brief || {};
                Object.entries(brief).forEach(([k, v]) => {
                    if (!v || !String(v).trim()) return;
                    const chip = document.createElement('span');
                    chip.className = 'ai-arch-brief-chip';
                    chip.textContent = `${k}: ${v}`;
                    briefChipsEl.appendChild(chip);
                });
            }

            messagesEl.replaceChildren();
            const msgs = Array.isArray(activeSession.messages) ? activeSession.messages : [];
            let userMsgCount = 0;

            msgs.forEach((msg, idx) => {
                if (msg.role === 'user') userMsgCount += 1;
                const bubble = document.createElement('div');
                bubble.className = `ai-arch-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`;

                const roleEl = document.createElement('div');
                roleEl.className = 'ai-arch-msg-role';
                roleEl.textContent = msg.role === 'user' ? 'თქვენ' : 'AI არქიტექტორი';

                const bodyEl = document.createElement('div');
                bodyEl.textContent = msg.content || '';
                bubble.append(roleEl, bodyEl);
                messagesEl.appendChild(bubble);

                // Quick replies only on the very last assistant message if not yet generated
                const isLast = idx === msgs.length - 1;
                if (
                    isLast
                    && msg.role === 'assistant'
                    && activeSession.status !== 'generated'
                    && Array.isArray(msg.quick_replies)
                    && msg.quick_replies.length
                ) {
                    const qrWrap = document.createElement('div');
                    qrWrap.className = 'ai-arch-quick-replies';
                    msg.quick_replies.forEach((label) => {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'ai-arch-quick-btn';
                        btn.textContent = String(label);
                        btn.addEventListener('click', () => {
                            if (!isBusy) sendMessage(String(label));
                        });
                        qrWrap.appendChild(btn);
                    });
                    messagesEl.appendChild(qrWrap);
                }
            });

            // Show generated house concept card inline if generated!
            if (activeSession.generated_project) {
                messagesEl.appendChild(buildConceptCard(activeSession.generated_project));
            }

            // Show Generate CTA bar once user sent at least 1 message (and still has remaining allowance)
            if (generateBar && generateBtn) {
                const exhausted = Boolean(currentQuota && !currentQuota.unlimited && currentQuota.remaining <= 0);
                const canShow = userMsgCount >= 1 && activeSession.status !== 'generated' && !exhausted;
                generateBar.hidden = !canShow;
                const isReady = Boolean(activeSession.ready_to_generate) || pct >= 85;
                generateBtn.classList.toggle('is-ready', isReady);
                generateBtn.textContent = isReady
                    ? 'დააგენერირე 2 რენდერი + სართულების გეგმები ↗'
                    : 'დააგენერირე 2 რენდერი + გეგმები (ან გააგრძელე კითხვები)';
            }

            updateQuotaUI();
            renderHistoryList();
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }

        async function loadSessionDetail(sessionId) {
            setError('');
            try {
                const res = await apiFetch(`/api/ai/architect/sessions/${sessionId}`);
                const data = await res.json();
                if (res.ok && data.success && data.session) {
                    activeSession = data.session;
                    if (data.quota) currentQuota = data.quota;
                    renderActiveSession();
                } else {
                    setError(data.error || 'სესიის ჩატვირთვა ვერ მოხერხდა');
                }
            } catch {
                setError('სერვერთან კავშირი ვერ დამყარდა');
            }
        }

        async function startNewSession() {
            setError('');
            setBusy(true, 'იწყება ახალი დიალოგი...');
            try {
                const res = await apiFetch('/api/ai/architect/sessions', { method: 'POST' });
                const data = await res.json();
                if (res.ok && data.success && data.session) {
                    activeSession = data.session;
                    if (data.quota) currentQuota = data.quota;
                    sessionsCache = [data.session, ...sessionsCache.filter((s) => s.id !== data.session.id)];
                    renderActiveSession();
                } else {
                    setError(data.error || 'დიალოგის შექმნა ვერ მოხერხდა');
                }
            } catch {
                setError('სერვერთან კავშირი ვერ დამყარდა');
            } finally {
                setBusy(false);
                inputEl?.focus();
            }
        }

        async function ensureActiveSession() {
            setError('');
            setBusy(true, 'იტვირთება AI არქიტექტორი...');
            try {
                const res = await apiFetch('/api/ai/architect/sessions');
                const data = await res.json();
                if (!res.ok || !data.success) {
                    setError(data.error || 'სესიების ჩატვირთვა ვერ მოხერხდა');
                    return;
                }
                if (data.quota) currentQuota = data.quota;
                sessionsCache = Array.isArray(data.sessions) ? data.sessions : [];
                if (sessionsCache.length > 0 && sessionsCache[0].status !== 'generated') {
                    activeSession = sessionsCache[0];
                    renderActiveSession();
                } else {
                    setBusy(false);
                    await startNewSession();
                    return;
                }
            } catch {
                setError('სერვერთან კავშირი ვერ დამყარდა');
            } finally {
                setBusy(false);
            }
        }

        async function sendMessage(text) {
            const cleaned = String(text || '').trim();
            if (!cleaned || isBusy) return;
            if (!activeSession) {
                await startNewSession();
                if (!activeSession) return;
            }

            setError('');
            if (inputEl) {
                inputEl.value = '';
                inputEl.style.height = 'auto';
            }

            // Optimistically append user message to DOM immediately
            activeSession.messages = Array.isArray(activeSession.messages) ? activeSession.messages : [];
            activeSession.messages.push({ role: 'user', content: cleaned });
            renderActiveSession();
            setBusy(true, 'AI არქიტექტორი ამუშავებს პასუხს...');

            try {
                const res = await apiFetch(`/api/ai/architect/sessions/${activeSession.id}/message`, {
                    method: 'POST',
                    body: JSON.stringify({ message: cleaned }),
                });
                const data = await res.json();
                if (res.ok && data.success && data.session) {
                    activeSession = data.session;
                    if (data.quota) currentQuota = data.quota;
                    sessionsCache = [data.session, ...sessionsCache.filter((s) => s.id !== data.session.id)];
                    renderActiveSession();
                } else {
                    // Revert optimistic user bubble on error so user can resend cleanly
                    activeSession.messages.pop();
                    renderActiveSession();
                    if (inputEl) inputEl.value = cleaned;
                    setError(data.error || 'პასუხის მიღება ვერ მოხერხდა');
                }
            } catch {
                activeSession.messages.pop();
                renderActiveSession();
                if (inputEl) inputEl.value = cleaned;
                setError('სერვერთან კავშირის შეცდომა');
            } finally {
                setBusy(false);
                inputEl?.focus();
            }
        }

        async function triggerConceptGeneration() {
            if (!activeSession || isBusy) return;
            setError('');
            setBusy(true, 'იქმნება 2 არქიტექტურული რენდერი და სართულების ესკიზური გეგმები... (~15–30 წამი)');

            try {
                const res = await apiFetch(`/api/ai/architect/sessions/${activeSession.id}/generate`, {
                    method: 'POST',
                });
                const data = await res.json();
                if (res.ok && data.success && data.session) {
                    activeSession = data.session;
                    if (data.quota) currentQuota = data.quota;
                    sessionsCache = [data.session, ...sessionsCache.filter((s) => s.id !== data.session.id)];
                    renderActiveSession();
                    if (window.Toast) {
                        window.Toast.success('სახლის 2 რენდერი და სართულების გეგმები შეიქმნა და შეინახა თქვენს კაბინეტში!');
                    }
                    window.dispatchEvent(new CustomEvent('aiConceptGenerated', { detail: { project: data.project } }));
                } else {
                    if (data.quota) {
                        currentQuota = data.quota;
                        updateQuotaUI();
                    }
                    setError(data.error || 'კონცეფციის გენერაცია ვერ მოხერხდა');
                }
            } catch {
                setError('გენერაციის დროს მოხდა კავშირის შეცდომა — სცადეთ თავიდან');
            } finally {
                setBusy(false);
            }
        }

        async function openDrawer() {
            const loggedIn = await checkIsAuthenticated();
            if (!loggedIn) {
                pendingOpenAfterAuth = true;
                if (window.Toast) {
                    window.Toast.info('AI არქიტექტორით სარგებლობისთვის შედით ანგარიშში ან დარეგისტრირდით');
                }
                if (typeof window.openAuthModal === 'function') {
                    window.openAuthModal('loginModal');
                } else {
                    const loginModal = document.getElementById('loginModal');
                    if (loginModal) loginModal.classList.add('active');
                }
                return;
            }

            isOpen = true;
            drawer.classList.add('is-open');
            drawer.setAttribute('aria-hidden', 'false');
            backdrop?.classList.add('is-open');
            triggerBtn.setAttribute('aria-expanded', 'true');

            if (!activeSession) {
                await ensureActiveSession();
            } else {
                renderActiveSession();
            }
            setTimeout(() => inputEl?.focus(), 200);
        }

        function closeDrawer() {
            isOpen = false;
            drawer.classList.remove('is-open');
            drawer.setAttribute('aria-hidden', 'true');
            backdrop?.classList.remove('is-open');
            triggerBtn.setAttribute('aria-expanded', 'false');
            if (historyPanel) historyPanel.hidden = true;
            historyBtn?.setAttribute('aria-expanded', 'false');
        }

        // Expose globally so /my-page CTA button can open it too
        window.openAiArchitectDrawer = openDrawer;
        window.closeAiArchitectDrawer = closeDrawer;

        triggerBtn.addEventListener('click', () => {
            if (isOpen) closeDrawer();
            else openDrawer();
        });
        closeBtn?.addEventListener('click', closeDrawer);
        backdrop?.addEventListener('click', closeDrawer);

        newBtn?.addEventListener('click', () => {
            if (historyPanel) historyPanel.hidden = true;
            startNewSession();
        });

        historyBtn?.addEventListener('click', () => {
            if (!historyPanel) return;
            const willOpen = historyPanel.hidden;
            historyPanel.hidden = !willOpen;
            historyBtn.setAttribute('aria-expanded', String(willOpen));
            if (willOpen) renderHistoryList();
        });

        generateBtn?.addEventListener('click', triggerConceptGeneration);

        upgradeBtn?.addEventListener('click', async () => {
            if (!upgradeBtn || upgradeBtn.disabled) return;
            upgradeBtn.disabled = true;
            try {
                const res = await apiFetch('/api/ai/architect/request-upgrade', {
                    method: 'POST',
                    body: JSON.stringify({}),
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    upgradeBtn.textContent = 'მოთხოვნა გაგზავნილია — დაგიკავშირდებით ✓';
                    if (window.Toast) window.Toast.success(data.message || 'მოთხოვნა გაგზავნილია');
                } else {
                    upgradeBtn.disabled = false;
                    setError(data.error || 'მოთხოვნის გაგზავნა ვერ მოხერხდა');
                }
            } catch {
                upgradeBtn.disabled = false;
                setError('სერვერთან კავშირის შეცდომა');
            }
        });

        composerForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            sendMessage(inputEl?.value || '');
        });

        inputEl?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(inputEl.value);
            }
        });

        inputEl?.addEventListener('input', () => {
            inputEl.style.height = 'auto';
            inputEl.style.height = Math.min(110, inputEl.scrollHeight) + 'px';
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (lightbox && !lightbox.hidden) {
                    closeLightbox();
                } else if (isOpen) {
                    closeDrawer();
                }
            }
        });

        // Auto-open drawer right after login/register if the user clicked AI Architect as a guest!
        window.addEventListener('archubAuthChanged', (ev) => {
            const loggedIn = Boolean(ev?.detail?.logged_in);
            if (!loggedIn) {
                activeSession = null;
                sessionsCache = [];
                if (isOpen) closeDrawer();
                return;
            }
            if (pendingOpenAfterAuth) {
                pendingOpenAfterAuth = false;
                openDrawer();
            }
        });

        // Fetch public AI Architect config (name & enabled state)
        fetch('/api/ai/architect/config', { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (!data || !data.success || !data.config) return;
                isEnabled = Boolean(data.config.is_enabled);
                const label = data.config.display_name || 'AI არქიტექტორი';
                if (triggerLabel) triggerLabel.textContent = label;
                if (drawerTitle) drawerTitle.textContent = label;
                if (!isEnabled && !(window.currentUser && window.currentUser.is_admin)) {
                    triggerBtn.hidden = true;
                }
            })
            .catch(() => {});
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAiArchitectDrawer);
    } else {
        initAiArchitectDrawer();
    }
})();
