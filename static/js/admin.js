// ===== ARCHUB - ადმინ პანელის JavaScript ფაილი =====
// ეს ფაილი შეიცავს ადმინ პანელის ფუნქციონალს
// პროექტების CRUD ოპერაციები, ფოტოების ატვირთვა, API კომუნიკაცია

// ===== სურათის დამუშავება პროექტებისთვის (1280x720, 16:9, ნაცრისფერი letterboxing) =====
async function processProjectImage(file, quality = 0.85) {
    const TARGET_WIDTH = 1280;
    const TARGET_HEIGHT = 720;
    const LETTERBOX_COLOR = '#e0e0e0'; // ნაცრისფერი
    
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = TARGET_WIDTH;
                canvas.height = TARGET_HEIGHT;
                
                const ctx = canvas.getContext('2d');
                
                // შევავსოთ ნაცრისფერით (letterboxing)
                ctx.fillStyle = LETTERBOX_COLOR;
                ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
                
                // გამოვთვალოთ ფოტოს ზომა და პოზიცია 16:9 ჩარჩოში
                const imgRatio = img.width / img.height;
                const targetRatio = TARGET_WIDTH / TARGET_HEIGHT;
                
                let drawWidth, drawHeight, drawX, drawY;
                
                if (imgRatio > targetRatio) {
                    // ფოტო უფრო განიერია - letterbox ზემოთ/ქვემოთ
                    drawWidth = TARGET_WIDTH;
                    drawHeight = TARGET_WIDTH / imgRatio;
                    drawX = 0;
                    drawY = (TARGET_HEIGHT - drawHeight) / 2;
                } else {
                    // ფოტო უფრო მაღალია - pillarbox გვერდებზე
                    drawHeight = TARGET_HEIGHT;
                    drawWidth = TARGET_HEIGHT * imgRatio;
                    drawX = (TARGET_WIDTH - drawWidth) / 2;
                    drawY = 0;
                }
                
                ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
                
                canvas.toBlob((blob) => {
                    const processedFile = new File([blob], file.name, {
                        type: 'image/jpeg',
                        lastModified: Date.now()
                    });
                    resolve(processedFile);
                }, 'image/jpeg', quality);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// რამდენიმე სურათის დამუშავება პროექტებისთვის
async function processProjectImages(files) {
    return Promise.all(files.map(file => processProjectImage(file)));
}

// ===== სურათის კომპრესია ჰედერის კარუსელისთვის (ორიგინალი პროპორცია) =====
async function compressImage(file, maxWidth = 1920, quality = 0.8) {
    return new Promise((resolve) => {
        // თუ ფაილი პატარაა (500KB-ზე ნაკლები), არ დავკომპრესოთ
        if (file.size < 500 * 1024) {
            resolve(file);
            return;
        }
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                
                // შევამციროთ ზომა თუ საჭიროა
                if (width > maxWidth) {
                    height = (height * maxWidth) / width;
                    width = maxWidth;
                }
                
                canvas.width = width;
                canvas.height = height;
                
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                
                canvas.toBlob((blob) => {
                    const compressedFile = new File([blob], file.name, {
                        type: 'image/jpeg',
                        lastModified: Date.now()
                    });
                    resolve(compressedFile);
                }, 'image/jpeg', quality);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// რამდენიმე სურათის კომპრესია (ჰედერის კარუსელისთვის)
async function compressImages(files) {
    return Promise.all(files.map(file => compressImage(file)));
}

// ===== გლობალური ცვლადები =====
let projectsCards = [];  // პროექტების მასივი
let galleryPhotos = [];  // გალერეის ფოტოების მასივი

function getSafeAdminUploadedImageUrl(value) {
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

function createAdminUploadedImage(value, altText, className = '') {
    const safeUrl = getSafeAdminUploadedImageUrl(value);
    if (!safeUrl) return null;
    const image = document.createElement('img');
    image.src = safeUrl;
    image.alt = String(altText || '');
    image.loading = 'lazy';
    if (className) image.className = className;
    image.addEventListener('error', () => {
        if (image.parentNode) {
            image.replaceWith(createAdminImagePlaceholder('ფოტო ვერ ჩაიტვირთა'));
        }
    }, { once: true });
    return image;
}

function createAdminImagePlaceholder(message = 'ფოტო არ არის') {
    const placeholder = document.createElement('div');
    placeholder.className = 'image-placeholder';
    placeholder.textContent = message;
    placeholder.style.cssText = 'width: 100%; height: 100%; min-height: 120px; background: var(--adm-surface); border: 1px dashed var(--adm-border-strong); display: flex; align-items: center; justify-content: center; color: var(--adm-muted); font-size: 14.5px; box-sizing: border-box;';
    return placeholder;
}

function createAdminTextButton(text, className, clickHandler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.addEventListener('click', clickHandler);
    return button;
}

function getSafeNumericId(value) {
    const numericId = Number(value);
    return Number.isSafeInteger(numericId) && numericId > 0 ? numericId : null;
}

function createCarouselAddCard(includeDescription = false) {
    const addCard = document.createElement('div');
    addCard.className = 'carousel-add-card';
    addCard.setAttribute('role', 'button');
    addCard.tabIndex = 0;
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(svgNamespace, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1');
    const verticalLine = document.createElementNS(svgNamespace, 'line');
    verticalLine.setAttribute('x1', '12'); verticalLine.setAttribute('y1', '5');
    verticalLine.setAttribute('x2', '12'); verticalLine.setAttribute('y2', '19');
    const horizontalLine = document.createElementNS(svgNamespace, 'line');
    horizontalLine.setAttribute('x1', '5'); horizontalLine.setAttribute('y1', '12');
    horizontalLine.setAttribute('x2', '19'); horizontalLine.setAttribute('y2', '12');
    icon.append(verticalLine, horizontalLine);
    addCard.appendChild(icon);
    const title = document.createElement('h3');
    title.textContent = 'ახალი ფოტოს დამატება';
    addCard.appendChild(title);
    if (includeDescription) {
        const description = document.createElement('p');
        description.textContent = 'დააჭირეთ აქ კარუსელში ახალი ფოტოს დასამატებლად';
        addCard.appendChild(description);
    }
    const openModal = () => showCarouselUploadModal();
    addCard.addEventListener('click', openModal);
    addCard.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openModal();
        }
    });
    return addCard;
}

// ===== API კონფიგურაცია და უსაფრთხო fetch =====
const API_BASE_URL = '/api/projects';  // API-ის ძირითადი URL
const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');

async function secureFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (csrfToken) headers['X-CSRFToken'] = csrfToken;
    return fetch(url, { credentials: 'same-origin', ...options, headers });
}

// ===== პროექტების ჩატვირთვა API-დან =====
async function loadCardsFromAPI() {
    try {
        const response = await secureFetch(API_BASE_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            projectsCards = data.projects || [];
            loadCardsList();
        } else {
            projectsCards = [];
            showError('შეცდომა მონაცემების ჩატვირთვისას: ' + data.error);
        }
    } catch (error) {
        projectsCards = [];
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

function showAdminToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = 'adm-toast' + (isError ? ' is-err' : '');
    toast.textContent = String(message || '');
    document.body.appendChild(toast);
    setTimeout(() => {
        if (toast.parentNode) toast.remove();
    }, 3400);
}

// შეცდომის ჩვენება
function showError(message) {
    showAdminToast(message, true);
}

// წარმატების შეტყობინების ჩვენება
function showSuccess(message) {
    showAdminToast(message, false);
}

// ქარდების სიის ჩვენება (სრული მეტამონაცემებით + ძებნის ფილტრით)
function loadCardsList() {
    const cardsGrid = document.getElementById('cardsGrid');
    if (!cardsGrid) return;

    const searchInput = document.getElementById('adminProjectSearch');
    const term = (searchInput ? searchInput.value : '').trim().toLowerCase();
    const filtered = term
        ? projectsCards.filter((c) => (
            String(c.title || '').toLowerCase().includes(term) ||
            String(c.area || '').toLowerCase().includes(term) ||
            String(c.location || '').toLowerCase().includes(term) ||
            String(c.category_label || '').toLowerCase().includes(term) ||
            String(c.id || '').includes(term)
        ))
        : projectsCards;

    const navBadge = document.getElementById('navCountProjects');
    if (navBadge) navBadge.textContent = String(projectsCards.length);

    cardsGrid.replaceChildren();

    filtered.forEach((card, idx) => {
        const cardItem = document.createElement('div');
        cardItem.className = 'card-item';
        const projectId = getSafeNumericId(card.id);

        const preview = document.createElement('div');
        preview.className = 'card-preview';
        if (projectId) {
            preview.title = 'დააკლიკეთ რედაქტირებისთვის';
            preview.addEventListener('click', () => editCard(projectId));
        }
        const image = createAdminUploadedImage(card.main_image_url, card.title || card.area || 'პროექტი');
        preview.appendChild(image || createAdminImagePlaceholder('ფოტო არ არის'));

        const plateTag = document.createElement('span');
        plateTag.className = 'card-plate-tag';
        plateTag.textContent = `#${card.display_order || card.id || (idx + 1)}`;
        preview.appendChild(plateTag);

        const photoCnt = Array.isArray(card.photos) ? card.photos.length : 0;
        const photosTag = document.createElement('span');
        photosTag.className = 'card-photos-tag';
        photosTag.textContent = `${photoCnt} ფოტო`;
        preview.appendChild(photosTag);

        const details = document.createElement('div');
        details.className = 'card-details';

        const metaRow = document.createElement('div');
        metaRow.className = 'card-meta-row';
        const catSpan = document.createElement('span');
        catSpan.className = 'card-cat-badge';
        catSpan.textContent = card.category_label || 'არქიტექტურული პროექტი';
        const areaSpan = document.createElement('span');
        areaSpan.textContent = (card.area && card.area !== 'ახალი პროექტი') ? card.area : '';
        metaRow.append(catSpan, areaSpan);

        const titleLine = document.createElement('div');
        titleLine.className = 'card-title-line';
        const cleanArea = (card.area && card.area !== 'ახალი პროექტი') ? card.area : '';
        titleLine.textContent = card.title || cleanArea || `პროექტი №${card.id}`;

        details.append(metaRow, titleLine);
        if (card.location || card.year) {
            const locLine = document.createElement('div');
            locLine.className = 'card-loc-line';
            locLine.textContent = [card.location, card.year].filter(Boolean).join(' · ');
            details.appendChild(locLine);
        }

        const actions = document.createElement('div');
        actions.className = 'card-actions';
        if (projectId) {
            actions.append(
                createAdminTextButton('რედაქტირება', 'edit-btn', () => editCard(projectId)),
                createAdminTextButton('წაშლა', 'delete-btn', () => deleteCard(projectId))
            );
        }

        cardItem.append(preview, details, actions);
        cardsGrid.appendChild(cardItem);
    });

    const addCardItem = document.createElement('div');
    addCardItem.className = 'card-item is-add-card';
    addCardItem.setAttribute('role', 'button');
    addCardItem.tabIndex = 0;
    addCardItem.innerHTML = '<div style="font-size:32px;color:var(--adm-orange);line-height:1;">+</div><strong style="font-size:17px;">ახალი პროექტის დამატება</strong><span style="font-size:14px;color:var(--adm-muted);">შექმნის ახალ ბარათს რედაქტირებისთვის</span>';
    addCardItem.addEventListener('click', addNewCard);
    addCardItem.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addNewCard(); }
    });
    cardsGrid.appendChild(addCardItem);
}

// ქარდის წაშლა API-ით
async function deleteCard(projectId) {
    if (!confirm('ნამდვილად გსურთ ქარდის წაშლა? (გალერიის ფოტოებიც წაიშლება)')) return;
    
    try {
        const response = await secureFetch(`${API_BASE_URL}/${projectId}`, { method: 'DELETE' });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            const label = data.project_info?.title || data.project_info?.area || `#${projectId}`;
            showSuccess(`პროექტი „${label}“ წარმატებით წაიშალა`);
            await loadCardsFromAPI();
            loadAdminOverview();
            refreshMainPageIfOpen();
        } else {
            showError('შეცდომა ქარდის წაშლისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// ===== რედაქტირების მოდალის გლობალური სტეიტი =====
let editModalState = {
    projectId: null,
    originalPhotos: [],      // თავდაპირველი ფოტოები
    currentPhotos: [],       // მიმდინარე ფოტოები (რიგითობით)
    mainPhotoIndex: 0,       // მთავარი ფოტოს ინდექსი
    originalMainIndex: 0,    // თავდაპირველი მთავარი ფოტოს ინდექსი
    originalArea: '',        // თავდაპირველი ფართობი
    hasChanges: false,       // არის თუ არა ცვლილება
    draggedItem: null        // გადასათრევი ელემენტი
};

// ქარდის რედაქტირება - მოდალური ფანჯრის გახსნა
function editCard(projectId) {
    const project = projectsCards.find(p => p.id === projectId);
    if (!project) {
        showError('პროექტი ვერ მოიძებნა');
        return;
    }
    
    // სტეიტის ინიციალიზაცია
    editModalState.projectId = projectId;
    const safePhotos = (Array.isArray(project.photos) ? project.photos : [])
        .map(getSafeAdminUploadedImageUrl)
        .filter(Boolean);
    const safeMainImageUrl = getSafeAdminUploadedImageUrl(project.main_image_url);
    editModalState.originalPhotos = [...safePhotos];
    editModalState.currentPhotos = [...safePhotos];
    editModalState.mainPhotoIndex = safeMainImageUrl
        ? safePhotos.findIndex(photoUrl => photoUrl === safeMainImageUrl)
        : 0;
    if (editModalState.mainPhotoIndex === -1) editModalState.mainPhotoIndex = 0;
    editModalState.originalMainIndex = editModalState.mainPhotoIndex;
    const initialArea = project.area === 'ახალი პროექტი' ? '' : (project.area || '');
    editModalState.originalArea = initialArea;
    editModalState.hasChanges = false;
    
    const existingModal = document.getElementById('editModal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'editModal';
    modal.className = 'adm-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'პროექტის რედაქტირება');
    modal.addEventListener('click', (evt) => {
        if (evt.target === modal) closeEditModal();
    });
    
    modal.innerHTML = `
        <div class="adm-modal edit-modal-content">
            <div class="adm-modal-head">
                <h2>პროექტის რედაქტირება #${projectId}</h2>
                <button type="button" class="adm-modal-close" onclick="closeEditModal()" aria-label="დახურვა" title="დახურვა">×</button>
            </div>
            
            <div class="adm-modal-body">
                <div class="adm-modal-grid">
                    <div class="adm-field is-full">
                        <label for="editTitle">პროექტის სათაური</label>
                        <input type="text" id="editTitle" oninput="markEditModalChanged()" placeholder="მაგ: რესტორანი სანაპიროზე">
                    </div>
                    <div class="adm-field">
                        <label for="editCategory">კატეგორია</label>
                        <select id="editCategory" onchange="markEditModalChanged()">
                            <option value="other">არქიტექტურული პროექტი</option>
                            <option value="residential">კერძო სახლი</option>
                            <option value="multifamily">მრავალბინიანი</option>
                            <option value="hospitality">სასტუმრო და რესტორანი</option>
                            <option value="commercial">კომერციული</option>
                        </select>
                    </div>
                    <div class="adm-field">
                        <label for="editArea">ფართობი *</label>
                        <input type="text" id="editArea" oninput="markEditModalChanged()" placeholder="მაგ: 640 მ²">
                    </div>
                    <div class="adm-field">
                        <label for="editLocation">ქალაქი / უბანი</label>
                        <input type="text" id="editLocation" oninput="markEditModalChanged()" placeholder="მაგ: თბილისი, ვაკე">
                    </div>
                    <div class="adm-field">
                        <label for="editYear">წელი</label>
                        <input type="number" id="editYear" min="1990" max="2100" oninput="markEditModalChanged()" placeholder="2025">
                    </div>
                    <div class="adm-field">
                        <label for="editOrder">ჩვენების რიგითობა (1 = პირველი)</label>
                        <input type="number" id="editOrder" min="0" max="9999" oninput="markEditModalChanged()" placeholder="1">
                    </div>
                    <div class="adm-field is-full">
                        <label for="editDescription">მოკლე აღწერა (არასავალდებულო)</label>
                        <textarea id="editDescription" rows="2" oninput="markEditModalChanged()" placeholder="პროექტის მოკლე არქიტექტურული აღწერა..."></textarea>
                    </div>
                </div>
                
                <div>
                    <div class="adm-photos-head">
                        <label style="font-weight: 600; color: var(--adm-ink); font-size: 13px;">
                            ფოტოები <span style="color: var(--adm-muted); font-weight: 400;">(გადაათრიეთ რიგის შესაცვლელად)</span>
                        </label>
                        <button type="button" class="adm-btn is-sm is-dark" onclick="addPhotosToProject(${projectId})">+ ფოტოების დამატება</button>
                    </div>
                    <div id="editGalleryPhotos" class="adm-photos-grid"></div>
                </div>
            </div>
            
            <div class="adm-modal-foot">
                <button type="button" class="adm-btn" onclick="closeEditModal()">გაუქმება</button>
                <button type="button" class="adm-btn is-primary" onclick="saveProjectUpdate(${projectId})">შენახვა</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // ყველა ველის მნიშვნელობის შევსება
    const editTitleInput = document.getElementById('editTitle');
    const editCategoryInput = document.getElementById('editCategory');
    const editAreaInput = document.getElementById('editArea');
    const editLocationInput = document.getElementById('editLocation');
    const editYearInput = document.getElementById('editYear');
    const editOrderInput = document.getElementById('editOrder');
    const editDescriptionInput = document.getElementById('editDescription');

    if (editTitleInput) editTitleInput.value = project.title || '';
    if (editCategoryInput) editCategoryInput.value = project.category || 'other';
    if (editAreaInput) editAreaInput.value = initialArea;
    if (editLocationInput) editLocationInput.value = project.location || '';
    if (editYearInput) editYearInput.value = project.year != null ? String(project.year) : '';
    if (editOrderInput) editOrderInput.value = project.display_order != null ? String(project.display_order) : String(project.id || 0);
    if (editDescriptionInput) editDescriptionInput.value = project.description || '';

    renderEditGalleryPhotos();
    
    setTimeout(() => {
        if (editTitleInput) editTitleInput.focus();
    }, 60);
}

// ცვლილების მარკირება
function markEditModalChanged() {
    editModalState.hasChanges = true;
}

// მოდალის დახურვა (გაფრთხილებით)
function closeEditModal() {
    // შევამოწმოთ არის თუ არა ცვლილება
    const areaInput = document.getElementById('editArea');
    const currentArea = areaInput ? areaInput.value : '';
    
    const hasAreaChange = currentArea !== editModalState.originalArea;
    const hasOrderChange = JSON.stringify(editModalState.currentPhotos) !== JSON.stringify(editModalState.originalPhotos);
    const hasMainChange = editModalState.mainPhotoIndex !== editModalState.originalMainIndex;
    
    if (hasAreaChange || hasOrderChange || hasMainChange || editModalState.hasChanges) {
        if (!confirm('გაქვთ შეუნახავი ცვლილებები. ნამდვილად გსურთ დახურვა?')) {
            return;
        }
    }
    
    const modal = document.getElementById('editModal');
    if (modal) {
        modal.remove();
    }
    
    // სტეიტის გასუფთავება
    editModalState = {
        projectId: null,
        originalPhotos: [],
        currentPhotos: [],
        mainPhotoIndex: 0,
        originalMainIndex: 0,
        originalArea: '',
        hasChanges: false,
        draggedItem: null
    };
}

// პროექტის განახლების შენახვა (ფართობი, ფოტოების რიგი, მთავარი ფოტო)
async function saveProjectUpdate(projectId) {
    const areaInput = document.getElementById('editArea');
    if (!areaInput) {
        showError('შეცდომა: input ველი ვერ მოიძებნა');
        return;
    }
    
    const newArea = areaInput.value.trim();
    if (!newArea) {
        showError('გთხოვთ შეიყვანოთ ფართობი');
        return;
    }
    
    try {
        const formData = new FormData();
        formData.append('area', newArea);
        formData.append('title', (document.getElementById('editTitle')?.value || '').trim());
        formData.append('category', document.getElementById('editCategory')?.value || 'other');
        formData.append('location', (document.getElementById('editLocation')?.value || '').trim());
        formData.append('year', (document.getElementById('editYear')?.value || '').trim());
        formData.append('display_order', (document.getElementById('editOrder')?.value || '').trim());
        formData.append('description', (document.getElementById('editDescription')?.value || '').trim());
        
        // ფოტოების რიგი და მთავარი ფოტო
        formData.append('photos_order', JSON.stringify(editModalState.currentPhotos));
        const mainPhotoUrl = editModalState.currentPhotos[editModalState.mainPhotoIndex] || '';
        formData.append('main_image_url', mainPhotoUrl);
        
        const response = await secureFetch(`${API_BASE_URL}/${projectId}`, { method: 'PUT', body: formData });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            const label = data.project?.title || data.project?.area || `#${projectId}`;
            showSuccess(`პროექტი „${label}“ წარმატებით განახლდა`);
            
            const modal = document.getElementById('editModal');
            if (modal) modal.remove();
            editModalState = {
                projectId: null,
                originalPhotos: [],
                currentPhotos: [],
                mainPhotoIndex: 0,
                originalMainIndex: 0,
                originalArea: '',
                hasChanges: false,
                draggedItem: null
            };
            
            await loadCardsFromAPI();
            loadAdminOverview();
            refreshMainPageIfOpen();
        } else {
            showError('შეცდომა პროექტის განახლებისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// ===== ფოტოების რენდერინგი drag & drop-ით =====
function renderEditGalleryPhotos() {
    const galleryContainer = document.getElementById('editGalleryPhotos');
    if (!galleryContainer) return;

    galleryContainer.replaceChildren();

    if (editModalState.currentPhotos.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.style.cssText = 'grid-column: 1 / -1; text-align: center; color: #888; padding: 40px 20px; font-size: 15px;';
        const icon = document.createElement('div');
        icon.style.cssText = 'font-size: 40px; margin-bottom: 10px;';
        icon.textContent = '📷';
        const message = document.createElement('div');
        message.textContent = 'ფოტოები არ არის დამატებული. დააჭირეთ „ფოტოების დამატება“ ღილაკს.';
        emptyState.append(icon, message);
        galleryContainer.appendChild(emptyState);
        return;
    }

    editModalState.currentPhotos.forEach((photoUrl, index) => {
        const photoDiv = document.createElement('div');
        const isMain = index === editModalState.mainPhotoIndex;
        photoDiv.className = 'photo-item' + (isMain ? ' is-main' : '');
        photoDiv.draggable = true;
        photoDiv.dataset.index = String(index);

        const safePhotoUrl = getSafeAdminUploadedImageUrl(photoUrl);
        const preview = document.createElement('div');
        preview.className = 'photo-item-preview';
        if (safePhotoUrl) {
            const image = createAdminUploadedImage(safePhotoUrl, `პროექტის ფოტო ${index + 1}`);
            preview.appendChild(image);
        } else {
            preview.appendChild(createAdminImagePlaceholder('არასწორი ფოტო'));
        }

        const controls = document.createElement('div');
        controls.className = 'photo-item-controls';

        const mainLabel = document.createElement('label');
        mainLabel.className = 'photo-item-main-label';
        const mainRadio = document.createElement('input');
        mainRadio.type = 'radio';
        mainRadio.name = 'mainPhoto';
        mainRadio.checked = isMain;
        mainRadio.addEventListener('change', () => setMainPhoto(index));
        const mainLabelText = document.createElement('span');
        mainLabelText.textContent = isMain ? 'მთავარი' : 'მთავარად';
        mainLabel.append(mainRadio, mainLabelText);

        const buttons = document.createElement('div');
        buttons.style.cssText = 'display: flex; gap: 5px;';
        const downloadButton = createAdminTextButton('⬇', 'adm-btn is-sm', () => {
            if (safePhotoUrl) downloadPhoto(safePhotoUrl, index);
        });
        downloadButton.title = 'ჩამოტვირთვა';
        downloadButton.disabled = !safePhotoUrl;
        downloadButton.style.cssText = 'width: 26px; height: 26px; padding: 0; font-size: 12px;';
        const removeButton = createAdminTextButton('×', 'adm-btn is-sm is-danger', () => removePhotoFromEdit(index));
        removeButton.title = 'წაშლა';
        removeButton.style.cssText = 'width: 26px; height: 26px; padding: 0; font-size: 15px;';
        buttons.append(downloadButton, removeButton);
        controls.append(mainLabel, buttons);
        photoDiv.append(preview, controls);

        if (isMain) {
            const badge = document.createElement('div');
            badge.className = 'photo-item-badge';
            badge.textContent = 'მთავარი';
            photoDiv.appendChild(badge);
        }

        photoDiv.addEventListener('dragstart', handleDragStart);
        photoDiv.addEventListener('dragend', handleDragEnd);
        photoDiv.addEventListener('dragover', handleDragOver);
        photoDiv.addEventListener('drop', handleDrop);
        photoDiv.addEventListener('dragenter', handleDragEnter);
        photoDiv.addEventListener('dragleave', handleDragLeave);

        galleryContainer.appendChild(photoDiv);
    });
}

// მთავარი ფოტოს დაყენება
function setMainPhoto(index) {
    editModalState.mainPhotoIndex = index;
    editModalState.hasChanges = true;
    renderEditGalleryPhotos();
}

// ფოტოს წაშლა (მოდალიდან)
async function removePhotoFromEdit(index) {
    if (!confirm('ნამდვილად გსურთ ამ ფოტოს წაშლა?')) return;
    
    const photoUrl = editModalState.currentPhotos[index];
    const removingMainPhoto = index === editModalState.mainPhotoIndex;
    
    try {
        const endpoint = removingMainPhoto
            ? `/api/projects/${editModalState.projectId}/main-image`
            : `/api/projects/${editModalState.projectId}/photos`;
        const requestOptions = { method: 'DELETE' };
        if (!removingMainPhoto) {
            const formData = new FormData();
            formData.append('photo_url', photoUrl);
            requestOptions.body = formData;
        }
        const response = await secureFetch(endpoint, requestOptions);
        
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            editModalState.currentPhotos = (
                Array.isArray(data.project?.photos) ? data.project.photos : []
            ).map(getSafeAdminUploadedImageUrl).filter(Boolean);
            const safeMainUrl = getSafeAdminUploadedImageUrl(
                data.project?.main_image_url
            );
            editModalState.mainPhotoIndex = safeMainUrl
                ? editModalState.currentPhotos.indexOf(safeMainUrl)
                : 0;
            if (editModalState.mainPhotoIndex < 0) {
                editModalState.mainPhotoIndex = 0;
            }
            
            editModalState.hasChanges = true;
            renderEditGalleryPhotos();
            showSuccess('ფოტო წაშლილია');
        } else {
            showError('შეცდომა ფოტოს წაშლისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// ფოტოს ჩამოტვირთვა
function downloadPhoto(photoUrl, index) {
    const safePhotoUrl = getSafeAdminUploadedImageUrl(photoUrl);
    if (!safePhotoUrl) return;
    const link = document.createElement('a');
    link.href = safePhotoUrl;
    link.download = `photo_${index + 1}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// ===== Drag & Drop ფუნქციები =====
function handleDragStart(e) {
    editModalState.draggedItem = this;
    this.style.opacity = '0.5';
    this.style.cursor = 'grabbing';
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', this.dataset.index);
}

function handleDragEnd(e) {
    this.style.opacity = '1';
    this.style.cursor = 'grab';
    
    // ყველა ელემენტიდან drag-over კლასის მოხსნა
    document.querySelectorAll('.photo-item').forEach(item => {
        item.style.transform = '';
        item.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
    });
}

function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}

function handleDragEnter(e) {
    e.preventDefault();
    if (this !== editModalState.draggedItem) {
        this.style.transform = 'scale(1.02)';
        this.style.boxShadow = '0 4px 15px rgba(0,0,0,0.2)';
    }
}

function handleDragLeave(e) {
    this.style.transform = '';
    this.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
}

function handleDrop(e) {
    e.preventDefault();
    
    if (this === editModalState.draggedItem) return;
    
    const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
    const toIndex = parseInt(this.dataset.index);
    
    // მასივში ელემენტების გადაადგილება
    const photos = editModalState.currentPhotos;
    const [movedPhoto] = photos.splice(fromIndex, 1);
    photos.splice(toIndex, 0, movedPhoto);
    
    // მთავარი ფოტოს ინდექსის კორექტირება
    if (editModalState.mainPhotoIndex === fromIndex) {
        editModalState.mainPhotoIndex = toIndex;
    } else if (fromIndex < editModalState.mainPhotoIndex && toIndex >= editModalState.mainPhotoIndex) {
        editModalState.mainPhotoIndex--;
    } else if (fromIndex > editModalState.mainPhotoIndex && toIndex <= editModalState.mainPhotoIndex) {
        editModalState.mainPhotoIndex++;
    }
    
    editModalState.hasChanges = true;
    renderEditGalleryPhotos();
}

// ფორმის გასუფთავება
function clearForm(inputs) {
    inputs.forEach(input => input.value = '');
}

// ქარდების ექსპორტი JSON ფაილად
function exportCards() {
    const dataStr = JSON.stringify(projectsCards, null, 2);
    const dataBlob = new Blob([dataStr], {type: 'application/json'});
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'projects-cards.json';
    link.click();
    URL.revokeObjectURL(url);
}

// ქარდების იმპორტი JSON ფაილიდან (ძველი ფუნქცია - ამჟამად არ არის API-ში)
function importCards() {
    alert('იმპორტის ფუნქცია ამჟამად არ არის ხელმისაწვდომი. გთხოვთ, გამოიყენოთ ფაილების ატვირთვის ფუნქცია.');
}

// გალერიის ფოტოების ჩვენება
function loadGalleryPhotosList() {
    const galleryContainer = document.getElementById('galleryPhotosContainer');
    if (!galleryContainer) return;
    
    galleryContainer.replaceChildren();
    
    if (galleryPhotos.length === 0) {
        const noPhotosMessage = document.createElement('div');
        noPhotosMessage.style.cssText = 'text-align: center; color: #666; padding: 20px; font-size: 16px;';
        noPhotosMessage.textContent = 'გალერიის ფოტოები არ არის დამატებული';
        galleryContainer.appendChild(noPhotosMessage);
        return;
    }
    
    galleryPhotos.forEach((photo, index) => {
        const photoDiv = document.createElement('div');
        photoDiv.className = 'gallery-photo-item';
        photoDiv.style.cssText = 'margin: 10px; display: inline-block; text-align: center;';

        const image = createAdminUploadedImage(photo?.url, 'გალერიის ფოტო');
        if (image) {
            image.style.cssText = 'width: 150px; height: 150px; object-fit: cover; border: 2px solid #ddd;';
            photoDiv.appendChild(image);
        } else {
            const placeholder = createAdminImagePlaceholder('არასწორი ფოტო');
            placeholder.style.cssText += 'width: 150px; height: 150px;';
            photoDiv.appendChild(placeholder);
        }

        const actions = document.createElement('div');
        actions.style.marginTop = '5px';
        const removeButton = createAdminTextButton('წაშლა', '', () => removeGalleryPhoto(index));
        removeButton.style.cssText = 'background: #dc3545; color: white; border: none; padding: 5px 10px; cursor: pointer; font-size: 12px;';
        actions.appendChild(removeButton);
        photoDiv.appendChild(actions);
        galleryContainer.appendChild(photoDiv);
    });
}

// გალერიის ფოტოს წაშლა
function removeGalleryPhoto(index) {
    if (confirm('ნამდვილად გსურთ ფოტოს წაშლა?')) {
        galleryPhotos.splice(index, 1);
        loadGalleryPhotosList();
    }
}

// გალერიის ფოტოების დამატება
function addGalleryPhotos() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = function(e) {
        const files = Array.from(e.target.files);
        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = function(e) {
                const photo = {
                    url: e.target.result,
                    name: file.name,
                    size: file.size
                };
                galleryPhotos.push(photo);
                loadGalleryPhotosList();
            };
            reader.readAsDataURL(file);
        });
    };
    input.click();
}

// ძველი ფუნქციები, რომლებიც ამჟამად არ გამოიყენება
function clearOldCards() {
    // ძველი ფუნქცია - ამჟამად არ გამოიყენება
}

// გვერდის ჩატვირთვისას
document.addEventListener('DOMContentLoaded', function() {
    loadCardsFromAPI();
    loadGalleryPhotosList();
});

// მთავარი გვერდის განახლება (თუ ის ღიაა)
function refreshMainPageIfOpen() {
    // ადმინისტრატორის გვერდი იგივე ფანჯარაში იხსნება
}

// მთავარ გვერდზე გადასვლა
function goToMainPage(event) {
    event.preventDefault();
    window.location.href = '/';
}

// ქარდის დამატების ღილაკის ფუნქცია — 1 კლიკით ქმნის და მაშინვე ხსნის რედაქტირების მოდალს
async function addNewCard() {
    try {
        const response = await secureFetch('/api/projects/empty', { method: 'POST' });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            await loadCardsFromAPI();
            loadAdminOverview();
            refreshMainPageIfOpen();
            const newId = getSafeNumericId(data.project?.id);
            if (newId) {
                editCard(newId);
            }
        } else {
            showError('შეცდომა ცარიელი პროექტის შექმნისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}


// პროექტში ფოტოების დამატება (ახალი - 1280x720 letterboxing-ით)
function addPhotosToProject(projectId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = async function(e) {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        
        // Loading ინდიკატორი
        const galleryContainer = document.getElementById('editGalleryPhotos');
        const loadingDiv = document.createElement('div');
        loadingDiv.id = 'uploadLoading';
        loadingDiv.style.cssText = `
            grid-column: 1 / -1;
            text-align: center;
            padding: 30px;
            color: #666;
        `;
        const loadingIcon = document.createElement('div');
        loadingIcon.style.cssText = 'font-size: 24px; margin-bottom: 10px;';
        loadingIcon.textContent = '⏳';
        const loadingMessage = document.createElement('div');
        loadingMessage.textContent = `იტვირთება ${files.length} ფოტო...`;
        const loadingDetails = document.createElement('div');
        loadingDetails.style.cssText = 'font-size: 12px; color: #888; margin-top: 5px;';
        loadingDetails.textContent = 'ზომის კორექტირება და კომპრესია';
        loadingDiv.append(loadingIcon, loadingMessage, loadingDetails);
        if (galleryContainer) galleryContainer.appendChild(loadingDiv);
        
        try {
            // დამუშავება: 1280x720 + ნაცრისფერი letterboxing
            const processedFiles = await processProjectImages(files);
            
            const formData = new FormData();
            processedFiles.forEach(file => formData.append('photos', file));
            
            const response = await secureFetch(`/api/projects/${projectId}/photos`, { method: 'POST', body: formData });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            
            const data = await response.json();
            
            // Loading-ის წაშლა
            const loading = document.getElementById('uploadLoading');
            if (loading) loading.remove();
            
            if (data.success) {
                showSuccess(`${files.length} ფოტო წარმატებით აიტვირთა`);
                
                // სტეიტის განახლება
                editModalState.currentPhotos = (Array.isArray(data.project?.photos) ? data.project.photos : [])
                    .map(getSafeAdminUploadedImageUrl)
                    .filter(Boolean);
                editModalState.hasChanges = true;
                
                // თუ მთავარი ფოტო არ იყო, პირველი გახდეს მთავარი
                if (editModalState.currentPhotos.length > 0 && editModalState.mainPhotoIndex >= editModalState.currentPhotos.length) {
                    editModalState.mainPhotoIndex = 0;
                }
                
                renderEditGalleryPhotos();
            } else {
                showError('შეცდომა ფოტოების დამატებისას: ' + data.error);
            }
        } catch (error) {
            const loading = document.getElementById('uploadLoading');
            if (loading) loading.remove();
            showError('შეცდომა API-თან კავშირისას: ' + error.message);
        }
    };
    input.click();
}

// პროექტიდან ფოტოს წაშლა (ძველი ფუნქცია - თავსებადობისთვის)
async function deletePhotoFromProject(projectId, photoIndex) {
    const project = projectsCards.find(p => p.id === projectId);
    if (!project?.photos || photoIndex >= project.photos.length) {
        showError('ფოტო ვერ მოიძებნა');
        return;
    }
    
    if (!confirm('ნამდვილად გსურთ ფოტოს წაშლა?')) return;
    
    try {
        const formData = new FormData();
        formData.append('photo_url', project.photos[photoIndex]);
        
        const response = await secureFetch(`/api/projects/${projectId}/photos`, { method: 'DELETE', body: formData });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            showSuccess('ფოტო წარმატებით წაიშალა');
            project.photos = data.project.photos;
            loadEditGalleryPhotos(project);
            await loadCardsFromAPI();
        } else {
            showError('შეცდომა ფოტოს წაშლისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// მთავარი ფოტოს შეცვლა
function changeMainImage(projectId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            // კომპრესია ატვირთვამდე
            const compressedFile = await compressImage(file);
            
            const formData = new FormData();
            formData.append('main_image', compressedFile);
            
            const response = await secureFetch(`/api/projects/${projectId}/main-image`, { method: 'PUT', body: formData });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            
            const data = await response.json();
            
            if (data.success) {
                showSuccess('მთავარი ფოტო წარმატებით განახლდა');
                const project = projectsCards.find(p => p.id === projectId);
                if (project) {
                    project.main_image_url = data.project.main_image_url;
                    updateMainImageDisplay(projectId, data.project.main_image_url);
                }
                await loadCardsFromAPI();
            } else {
                showError('შეცდომა მთავარი ფოტოს განახლებისას: ' + data.error);
            }
        } catch (error) {
            showError('შეცდომა API-თან კავშირისას: ' + error.message);
        }
    };
    input.click();
}

// მთავარი ფოტოს წაშლა
async function deleteMainImage(projectId) {
    if (!confirm('ნამდვილად გსურთ მთავარი ფოტოს წაშლა?')) return;
    
    try {
        const response = await secureFetch(`/api/projects/${projectId}/main-image`, { method: 'DELETE' });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            showSuccess('მთავარი ფოტო წარმატებით წაიშალა');
            const project = projectsCards.find(p => p.id === projectId);
            if (project) {
                project.main_image_url = data.project.main_image_url;
                updateMainImageDisplay(projectId, data.project.main_image_url);
            }
            await loadCardsFromAPI();
        } else {
            showError('შეცდომა მთავარი ფოტოს წაშლისას: ' + data.error);
        }
    } catch (error) {
        showError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// მთავარი ფოტოს ჩვენების განახლება რედაქტირების მოდალში
function updateMainImageDisplay(projectId, newImageUrl) {
    const mainImageContainer = document.getElementById('mainImageContainer');
    if (!mainImageContainer) return;

    const safeProjectId = getSafeNumericId(projectId);
    const project = projectsCards.find(p => p.id === safeProjectId);
    if (!project) return;

    const safeImageUrl = getSafeAdminUploadedImageUrl(newImageUrl);
    // განაახლოს პროექტის მონაცემები
    project.main_image_url = safeImageUrl || '';

    const wrapper = mainImageContainer.parentElement;
    if (!wrapper) return;
    wrapper.replaceChildren();

    const label = document.createElement('label');
    label.style.cssText = 'display: block; margin-bottom: 8px; font-weight: bold; color: #555;';
    label.textContent = 'მთავარი ფოტო:';

    const display = document.createElement('div');
    display.id = 'mainImageContainer';
    display.style.cssText = 'text-align: center; margin-bottom: 10px; position: relative; display: inline-block;';

    if (safeImageUrl) {
        const image = createAdminUploadedImage(safeImageUrl, 'მთავარი ფოტო');
        image.style.cssText = 'max-width: 200px; max-height: 150px; border: 2px solid #ddd;';
        display.appendChild(image);

        const deleteButton = createAdminTextButton('×', '', () => deleteMainImage(safeProjectId));
        deleteButton.title = 'მთავარი ფოტოს წაშლა';
        deleteButton.style.cssText = 'position: absolute; top: -5px; right: -5px; background: #dc3545; color: white; border: none; width: 25px; height: 25px; cursor: pointer; font-size: 16px; font-weight: bold; display: flex; align-items: center; justify-content: center;';
        display.appendChild(deleteButton);
    } else {
        const placeholder = createAdminImagePlaceholder('მთავარი ფოტო არ არის');
        placeholder.style.cssText += 'width: 200px; height: 150px;';
        display.appendChild(placeholder);
    }

    const actions = document.createElement('div');
    actions.style.textAlign = 'center';
    const changeButton = createAdminTextButton(
        safeImageUrl ? 'მთავარი ფოტოს შეცვლა' : 'მთავარი ფოტოს დამატება',
        '',
        () => changeMainImage(safeProjectId)
    );
    changeButton.style.cssText = 'background: #28a745; color: white; border: none; padding: 8px 16px; cursor: pointer; font-size: 16px;';
    actions.appendChild(changeButton);
    wrapper.append(label, display, actions);
}

// ===== კარუსელის მართვის ფუნქციები =====
let carouselImages = [];  // კარუსელის ფოტოების მასივი

// კარუსელის ფოტოების ჩატვირთვა API-დან
async function loadCarouselImages() {
    try {
        const response = await secureFetch('/api/carousel/all');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        if (data.success) {
            carouselImages = data.images || [];
            renderCarouselImages();
        } else {
            carouselImages = [];
            showCarouselError('შეცდომა კარუსელის ფოტოების ჩატვირთვისას: ' + data.error);
        }
    } catch (error) {
        carouselImages = [];
        showCarouselError('შეცდომა API-თან კავშირისას: ' + error.message);
    }
}

// კარუსელის ფოტოების რენდერი (სწორი პოზიციონირება + 1-კლიკიანი რიგითობა)
function renderCarouselImages() {
    const carouselGrid = document.getElementById('carouselGrid');
    if (!carouselGrid) return;

    const navCount = document.getElementById('navCountCarousel');
    if (navCount) navCount.textContent = String(carouselImages.length);

    carouselGrid.replaceChildren();
    if (carouselImages.length === 0) {
        carouselGrid.appendChild(createCarouselAddCard(true));
        return;
    }

    const sortedImages = [...carouselImages].sort(
        (a, b) => Number(a.order || 0) - Number(b.order || 0)
    );

    sortedImages.forEach(imageData => {
        const imageId = getSafeNumericId(imageData.id);
        if (!imageId) return;

        const card = document.createElement('div');
        card.className = 'carousel-card';
        card.dataset.imageId = String(imageId);

        const imgBox = document.createElement('div');
        imgBox.className = 'carousel-card-image';
        const image = createAdminUploadedImage(imageData.url, `ბანერი #${imageId}`);
        imgBox.appendChild(image || createAdminImagePlaceholder('არასწორი ფოტო'));

        const status = document.createElement('span');
        status.className = `carousel-card-status ${imageData.is_active ? 'active' : 'inactive'}`;
        status.textContent = imageData.is_active ? 'აქტიური' : 'გათიშული';
        imgBox.appendChild(status);

        const idTag = document.createElement('span');
        idTag.className = 'carousel-card-id';
        idTag.textContent = `#${imageId}`;
        imgBox.appendChild(idTag);

        const content = document.createElement('div');
        content.className = 'carousel-card-content';

        const orderRow = document.createElement('div');
        orderRow.className = 'carousel-order-row';
        const orderLabel = document.createElement('span');
        orderLabel.textContent = 'რიგითობა:';
        const orderControls = document.createElement('div');
        orderControls.className = 'carousel-order-controls';

        const orderInput = document.createElement('input');
        orderInput.type = 'number';
        orderInput.min = '0';
        orderInput.max = '10000';
        orderInput.className = 'carousel-order-input';
        orderInput.value = String(Number(imageData.order || 0));
        orderInput.setAttribute('aria-label', `ბანერი #${imageId} რიგითობა`);
        orderInput.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                saveCarouselImageOrder(imageId, orderInput.value);
            }
        });

        const orderSaveBtn = createAdminTextButton('✓', 'carousel-order-save', () => saveCarouselImageOrder(imageId, orderInput.value));
        orderSaveBtn.title = 'რიგითობის შენახვა';
        orderControls.append(orderInput, orderSaveBtn);
        orderRow.append(orderLabel, orderControls);

        const actions = document.createElement('div');
        actions.className = 'carousel-card-actions';
        actions.append(
            createAdminTextButton(
                imageData.is_active ? 'გათიშვა' : 'ჩართვა',
                'carousel-btn toggle',
                () => toggleCarouselImageStatus(imageId)
            ),
            createAdminTextButton('წაშლა', 'carousel-btn delete', () => deleteCarouselImage(imageId))
        );

        content.append(orderRow, actions);
        card.append(imgBox, content);
        carouselGrid.appendChild(card);
    });

    carouselGrid.appendChild(createCarouselAddCard(true));
}

// კარუსელის ფოტოს დამატება
async function addCarouselImage() {
    const form = document.getElementById('carouselUploadForm');
    const fileInput = form.querySelector('input[type="file"]');
    const file = fileInput?.files[0];
    
    if (!file) {
        showCarouselError('გთხოვთ აირჩიოთ ფოტო');
        return;
    }
    
    try {
        // კომპრესია ატვირთვამდე
        const compressedFile = await compressImage(file);
        
        const formData = new FormData();
        formData.append('image', compressedFile);
        
        // დავამატოთ სხვა ველებიც თუ არსებობს
        const orderInput = form.querySelector('input[name="order"]');
        if (orderInput) {
            formData.append('order', orderInput.value);
        }
        
        const response = await secureFetch('/api/carousel', { method: 'POST', body: formData });
        const data = await response.json();
        
        if (data.success) {
            showCarouselSuccess(data.message || 'ბანერი წარმატებით დაემატა');
            form.reset();
            loadCarouselImages();
            loadAdminOverview();
            closeCarouselUploadModal();
        } else {
            showCarouselError('შეცდომა ფოტოს დამატებისას: ' + data.error);
        }
    } catch (error) {
        showCarouselError('შეცდომა ფოტოს დამატებისას: ' + error.message);
    }
}

// კარუსელის ფოტოს რიგის რედაქტირება
function editCarouselImageOrder(imageId) {
    const safeImageId = getSafeNumericId(imageId);
    if (!safeImageId) return;
    const imageCard = Array.from(document.querySelectorAll('[data-image-id]'))
        .find(card => card.dataset.imageId === String(safeImageId));
    const actionsDiv = imageCard?.querySelector('.carousel-card-actions');
    if (!actionsDiv) return;
    
    const orderInput = document.createElement('input');
    orderInput.type = 'number';
    orderInput.className = 'carousel-order-input';
    orderInput.value = carouselImages.find(img => img.id === safeImageId)?.order || 0;
    orderInput.min = '0';
    
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'save-order-btn';
    saveBtn.textContent = '✓ შენახვა';
    saveBtn.onclick = () => saveCarouselImageOrder(safeImageId, orderInput.value);
    
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'cancel-order-btn';
    cancelBtn.textContent = '× გაუქმება';
    cancelBtn.onclick = () => loadCarouselImages();
    
    actionsDiv.replaceChildren(orderInput, saveBtn, cancelBtn);
}

// კარუსელის ფოტოს რიგის შენახვა
async function saveCarouselImageOrder(imageId, newOrder) {
    try {
        const response = await secureFetch(`/api/carousel/${imageId}/order`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: parseInt(newOrder) })
        });
        const data = await response.json();
        
        if (data.success) {
            showCarouselSuccess(data.message || 'ბანერის რიგითობა განახლდა');
            loadCarouselImages();
        } else {
            showCarouselError('შეცდომა რიგის განახლებისას: ' + data.error);
        }
    } catch (error) {
        showCarouselError('შეცდომა რიგის განახლებისას: ' + error.message);
    }
}

// კარუსელის ფოტოს სტატუსის შეცვლა
async function toggleCarouselImageStatus(imageId) {
    try {
        const response = await secureFetch(`/api/carousel/${imageId}/toggle`, { method: 'PUT' });
        const data = await response.json();
        
        if (data.success) {
            showCarouselSuccess(data.message || 'ბანერის სტატუსი განახლდა');
            loadCarouselImages();
            loadAdminOverview();
        } else {
            showCarouselError('შეცდომა სტატუსის შეცვლისას: ' + data.error);
        }
    } catch (error) {
        showCarouselError('შეცდომა სტატუსის შეცვლისას: ' + error.message);
    }
}

// კარუსელის ფოტოს წაშლა
async function deleteCarouselImage(imageId) {
    if (!confirm('ნამდვილად გსურთ ამ ბანერის წაშლა?')) return;
    
    try {
        const response = await secureFetch(`/api/carousel/${imageId}`, { method: 'DELETE' });
        const data = await response.json();
        
        if (data.success) {
            showCarouselSuccess(data.message || 'ბანერი წარმატებით წაიშალა');
            loadCarouselImages();
            loadAdminOverview();
        } else {
            showCarouselError('შეცდომა ფოტოს წაშლისას: ' + data.error);
        }
    } catch (error) {
        showCarouselError('შეცდომა ფოტოს წაშლისას: ' + error.message);
    }
}

function showCarouselError(message) {
    showError(message);
}

function showCarouselSuccess(message) {
    showSuccess(message);
}

// კარუსელის ფოტოს ატვირთვის CAD მოდალი
function showCarouselUploadModal() {
    closeCarouselUploadModal();
    const modal = document.createElement('div');
    modal.className = 'carousel-upload-modal adm-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.addEventListener('click', (evt) => {
        if (evt.target === modal) closeCarouselUploadModal();
    });
    
    modal.innerHTML = `
        <div class="adm-modal is-sm carousel-upload-modal-content">
            <div class="adm-modal-head">
                <h3>ახალი ბანერის დამატება</h3>
                <button type="button" class="adm-modal-close" onclick="closeCarouselUploadModal()" aria-label="დახურვა">×</button>
            </div>
            <form id="carouselUploadForm" enctype="multipart/form-data">
                <div class="adm-modal-body" style="display:flex;flex-direction:column;gap:14px;">
                    <div class="adm-field">
                        <label for="carouselImage">ბანერის ფოტო (პანორამული JPG / PNG / WEBP)</label>
                        <div class="adm-file-picker">
                            <input type="file" id="carouselImage" name="image" accept="image/*" required class="adm-file-native">
                            <label for="carouselImage" class="adm-file-trigger">ფოტოს არჩევა</label>
                            <span class="adm-file-name" id="carouselImageName">ფოტო არ არის არჩეული</span>
                        </div>
                    </div>
                    <div class="adm-field">
                        <label for="carouselOrder">რიგითობა (0 = პირველი)</label>
                        <input type="number" id="carouselOrder" name="order" value="${carouselImages.length + 1}" min="0" max="10000">
                    </div>
                </div>
                <div class="adm-modal-foot">
                    <button type="button" onclick="closeCarouselUploadModal()" class="adm-btn">გაუქმება</button>
                    <button type="submit" class="adm-btn is-primary">ატვირთვა</button>
                </div>
            </form>
        </div>
    `;
    
    document.body.appendChild(modal);
    const fileInput = modal.querySelector('#carouselImage');
    const fileLabel = modal.querySelector('#carouselImageName');
    fileInput?.addEventListener('change', () => {
        if (fileLabel) fileLabel.textContent = fileInput.files?.[0]?.name || 'ფოტო არ არის არჩეული';
    });
    
    const form = modal.querySelector('#carouselUploadForm');
    form.addEventListener('submit', function(e) {
        e.preventDefault();
        addCarouselImage();
    });
}

// კარუსელის ფოტოს ატვირთვის მოდალური ფანჯრის დახურვა
function closeCarouselUploadModal() {
    const modal = document.querySelector('.carousel-upload-modal');
    if (modal) {
        modal.remove();
    }
}

// ===== ADMIN STUDIO TABS, OVERVIEW, CRM, INBOX & KNOWLEDGE BASE =====
const ADMIN_TAB_META = {
    overview: 'ADMIN · 01 / მიმოხილვა',
    portfolio: 'ADMIN · 02 / პორტფოლიო',
    carousel: 'ADMIN · 03 / ბანერები',
    users: 'ADMIN · 04 / კლიენტები & CRM',
    contacts: 'ADMIN · 05 / მოთხოვნები',
    knowledge: 'ADMIN · 06 / AI დოკუმენტები',
    ai_architect: 'ADMIN · 07 / AI არქიტექტორი',
};

let adminUsersCache = [];
let adminContactsCache = [];
let activeContactsFilter = 'all';

function switchAdminTab(tabKey) {
    const target = ADMIN_TAB_META[tabKey] ? tabKey : 'overview';
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        const active = btn.dataset.adminTab === target;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.adminPanel !== target;
    });
    const codeEl = document.getElementById('adminActiveSectionCode');
    if (codeEl) codeEl.textContent = ADMIN_TAB_META[target];
    if (history.replaceState) {
        history.replaceState(null, '', '#' + target);
    }
}
window.switchAdminTab = switchAdminTab;

function formatAdminDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('ka-GE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatFileSize(bytes) {
    const num = Number(bytes || 0);
    if (num >= 1024 * 1024) return (num / (1024 * 1024)).toFixed(2) + ' MB';
    if (num >= 1024) return Math.round(num / 1024) + ' KB';
    return num + ' B';
}

function renderContactCard(sub, compact = false) {
    const card = document.createElement('div');
    card.className = 'inbox-card' + (sub.is_read ? '' : ' is-unread');

    const head = document.createElement('div');
    head.className = 'inbox-card-head';
    const left = document.createElement('div');
    left.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';
    const sender = document.createElement('span');
    sender.className = 'inbox-sender';
    sender.textContent = sub.sender_email;
    const statusPill = document.createElement('span');
    statusPill.className = 'role-pill' + (sub.is_read ? '' : ' is-alert');
    statusPill.textContent = sub.is_read ? 'წაკითხული' : 'ახალი';
    left.append(sender, statusPill);

    const dateEl = document.createElement('span');
    dateEl.className = 'inbox-date';
    dateEl.textContent = formatAdminDate(sub.timestamp);
    head.append(left, dateEl);

    const msg = document.createElement('div');
    msg.className = 'inbox-message';
    msg.textContent = sub.message;

    card.append(head, msg);

    if (compact) {
        if (!sub.is_read) {
            const quickBar = document.createElement('div');
            quickBar.className = 'inbox-actions';
            quickBar.appendChild(createAdminTextButton('✓ წაკითხულია', 'adm-btn is-sm', async () => {
                const res = await secureFetch(`/api/admin/contacts/${sub.id}/read`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ is_read: true }),
                });
                if (res.ok) { loadAdminContacts(); loadAdminOverview(); }
            }));
            card.appendChild(quickBar);
        }
    } else {
        const actions = document.createElement('div');
        actions.className = 'inbox-actions';
        const toggleBtn = createAdminTextButton(sub.is_read ? 'მონიშნე ახლად' : 'მონიშნე წაკითხულად', 'adm-btn is-sm', async () => {
            const res = await secureFetch(`/api/admin/contacts/${sub.id}/read`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_read: !sub.is_read }),
            });
            if (res.ok) { loadAdminContacts(); loadAdminOverview(); }
        });
        const mailLink = document.createElement('a');
        mailLink.className = 'adm-btn is-sm is-dark';
        mailLink.href = `mailto:${sub.sender_email}`;
        mailLink.textContent = 'პასუხი ელ-ფოსტით ↗';
        const delBtn = createAdminTextButton('წაშლა', 'adm-btn is-sm is-danger', async () => {
            if (!confirm('წავშალოთ ეს შეტყობინება?')) return;
            const res = await secureFetch(`/api/admin/contacts/${sub.id}`, { method: 'DELETE' });
            if (res.ok) { showSuccess('შეტყობინება წაიშალა'); loadAdminContacts(); loadAdminOverview(); }
        });
        actions.append(toggleBtn, mailLink, delBtn);
        card.appendChild(actions);
    }

    return card;
}

async function loadAdminOverview() {
    if (!document.getElementById('statProjects')) return;
    try {
        const res = await secureFetch('/api/admin/overview');
        if (!res.ok) return;
        const data = await res.json();
        if (!data.success) return;
        const s = data.stats || {};
        document.getElementById('statProjects').textContent = String(s.projects ?? 0);
        document.getElementById('statUsers').textContent = String(s.users ?? 0);
        document.getElementById('statAiTotal').textContent = String((s.consultations || 0) + (s.generated_projects || 0));
        document.getElementById('statAiSub').textContent = `${s.consultations || 0} კონსულტაცია · ${s.generated_projects || 0} სახლი`;
        document.getElementById('statUnread').textContent = String(s.unread_contacts ?? 0);
        document.getElementById('statPendingSub').textContent = `${s.pending_requests || 0} AI მოთხოვნა · ${s.knowledge_docs || 0} დოკუმენტი`;

        const setBadge = (id, val, isAlert = false) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = String(val ?? 0);
            el.classList.toggle('is-alert', isAlert && Number(val) > 0);
        };
        setBadge('navCountProjects', s.projects);
        setBadge('navCountCarousel', s.carousel);
        setBadge('navCountUsers', s.users);
        setBadge('navCountInbox', s.unread_contacts, true);
        setBadge('navCountDocs', s.knowledge_docs);
        const aiBadge = document.getElementById('navAiArchState');
        if (aiBadge && data.ai_architect) {
            aiBadge.textContent = data.ai_architect.is_enabled ? 'ON' : 'OFF';
            aiBadge.classList.toggle('is-alert', !data.ai_architect.has_api_key);
        }

        const recentBox = document.getElementById('overviewRecentContacts');
        if (recentBox) {
            recentBox.replaceChildren();
            const recents = data.recent_contacts || [];
            if (!recents.length) {
                const emp = document.createElement('div');
                emp.className = 'adm-empty';
                emp.textContent = 'შემოსული მოთხოვნები ჯერ არ არის.';
                recentBox.appendChild(emp);
            } else {
                recents.forEach((sub) => recentBox.appendChild(renderContactCard(sub, true)));
            }
        }
    } catch (err) {
        console.error('Overview error:', err);
    }
}

function renderAdminUsersTable() {
    const tbody = document.getElementById('adminUsersTableBody');
    if (!tbody) return;
    const term = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();
    const list = term
        ? adminUsersCache.filter((u) => (
            String(u.display_name || '').toLowerCase().includes(term) ||
            String(u.email || '').toLowerCase().includes(term) ||
            String(u.phone || '').toLowerCase().includes(term)
        ))
        : adminUsersCache;

    tbody.replaceChildren();
    if (!list.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 8;
        td.className = 'is-empty-cell';
        td.style.textAlign = 'center';
        td.style.padding = '28px';
        td.textContent = 'მომხმარებელი ვერ მოიძებნა';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    list.forEach((u) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td data-label="ID"><span class="num-pill">#${u.id}</span></td>
            <td data-label="კლიენტი"><strong></strong></td>
            <td data-label="კონტაქტი"><div></div><div style="font-size:14px;color:var(--adm-muted);"></div></td>
            <td data-label="სტატუსი"><span class="role-pill ${u.is_admin ? 'is-admin' : ''}">${u.is_admin ? 'ადმინი' : 'კლიენტი'}</span></td>
            <td data-label="AI კონს."><span class="num-pill">${u.consultations_count || 0}</span></td>
            <td data-label="სახლები"><span class="num-pill">${u.generated_count || 0}</span></td>
            <td data-label="შენახული"><span class="num-pill">${u.liked_count || 0}</span></td>
            <td data-label="მოქმედება"><div style="display:flex;gap:8px;flex-wrap:wrap;"></div></td>
        `;
        tr.children[1].querySelector('strong').textContent = u.display_name || u.username;
        tr.children[2].children[0].textContent = u.email;
        tr.children[2].children[1].textContent = u.phone || '—';

        const actWrap = tr.children[7].firstElementChild;
        const viewLink = document.createElement('a');
        viewLink.href = `/admin/user/${u.id}`;
        viewLink.className = 'adm-btn is-sm is-dark';
        viewLink.textContent = 'CRM ბარათი ↗';
        actWrap.appendChild(viewLink);

        if (!u.is_admin) {
            const delBtn = createAdminTextButton('წაშლა', 'adm-btn is-sm is-danger', async () => {
                if (!confirm(`წავშალოთ კლიენტი "${u.display_name || u.email}"?`)) return;
                const res = await secureFetch(`/api/admin/delete-user/${u.id}`, { method: 'DELETE' });
                const d = await res.json();
                if (res.ok && d.success) {
                    showSuccess(d.message || 'მომხმარებელი წაიშალა');
                    loadAdminUsers();
                    loadAdminOverview();
                } else {
                    showError(d.error || 'წაშლა ვერ მოხერხდა');
                }
            });
            actWrap.appendChild(delBtn);
        }
        tbody.appendChild(tr);
    });
}

async function loadAdminUsers() {
    if (!document.getElementById('adminUsersTableBody')) return;
    try {
        const res = await secureFetch('/api/admin/users');
        if (!res.ok) return;
        const data = await res.json();
        if (data.success) {
            adminUsersCache = data.users || [];
            renderAdminUsersTable();
        }
    } catch (err) {
        console.error('Users load error:', err);
    }
}

function renderAdminContactsList() {
    const listBox = document.getElementById('adminContactsList');
    if (!listBox) return;
    listBox.replaceChildren();
    const items = activeContactsFilter === 'unread'
        ? adminContactsCache.filter((c) => !c.is_read)
        : adminContactsCache;
    if (!items.length) {
        const emp = document.createElement('div');
        emp.className = 'adm-empty';
        emp.textContent = activeContactsFilter === 'unread'
            ? 'წაუკითხავი მოთხოვნები არ არის.'
            : 'შემოსული მოთხოვნები ჯერ არ არის.';
        listBox.appendChild(emp);
        return;
    }
    items.forEach((sub) => listBox.appendChild(renderContactCard(sub, false)));
}

async function loadAdminContacts() {
    const listBox = document.getElementById('adminContactsList');
    if (!listBox) return;
    try {
        const res = await secureFetch('/api/admin/contacts');
        if (!res.ok) return;
        const data = await res.json();
        adminContactsCache = (data.success && Array.isArray(data.contacts)) ? data.contacts : [];
        renderAdminContactsList();
    } catch (err) {
        console.error('Contacts load error:', err);
    }
}

async function loadKnowledgeDocs() {
    const tbody = document.getElementById('adminKnowledgeBody');
    if (!tbody) return;
    try {
        const res = await secureFetch('/api/admin/knowledge-docs');
        if (!res.ok) return;
        const data = await res.json();
        tbody.replaceChildren();
        const docs = (data.success && Array.isArray(data.documents)) ? data.documents : [];
        if (!docs.length) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 6;
            td.className = 'is-empty-cell';
            td.style.textAlign = 'center';
            td.style.padding = '28px';
            td.style.color = 'var(--adm-muted)';
            td.textContent = 'ნორმატიული დოკუმენტები ჯერ არ არის ატვირთული (№41, №732, №14-39, №261, კოდექსი).';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        docs.forEach((doc) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td data-label="კოდი"><span class="num-pill"></span></td>
                <td data-label="დოკუმენტი"><strong></strong><div style="font-size:14px;color:var(--adm-muted);"></div></td>
                <td data-label="ფაილი"></td>
                <td data-label="ზომა"></td>
                <td data-label="სტატუსი"><span class="role-pill ${doc.is_active ? 'is-active' : ''}">${doc.is_active ? 'აქტიური' : 'გამორთული'}</span></td>
                <td data-label="მოქმედება"><div style="display:flex;gap:8px;flex-wrap:wrap;"></div></td>
            `;
            tr.children[0].firstElementChild.textContent = doc.code;
            tr.children[1].children[0].textContent = doc.title;
            tr.children[1].children[1].textContent = doc.code_label || '';
            tr.children[2].textContent = doc.filename;
            tr.children[3].textContent = formatFileSize(doc.file_size);

            const act = tr.children[5].firstElementChild;
            act.appendChild(createAdminTextButton(doc.is_active ? 'გამორთვა' : 'ჩართვა', 'adm-btn is-sm', async () => {
                const r = await secureFetch(`/api/admin/knowledge-docs/${doc.id}/toggle`, { method: 'PUT' });
                if (r.ok) { loadKnowledgeDocs(); loadAdminOverview(); }
            }));
            act.appendChild(createAdminTextButton('წაშლა', 'adm-btn is-sm is-danger', async () => {
                if (!confirm(`წავშალოთ დოკუმენტი "${doc.title}"?`)) return;
                const r = await secureFetch(`/api/admin/knowledge-docs/${doc.id}`, { method: 'DELETE' });
                if (r.ok) { showSuccess('დოკუმენტი წაიშალა'); loadKnowledgeDocs(); loadAdminOverview(); }
            }));
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error('Knowledge docs error:', err);
    }
}

// ===== AI ARCHITECT ADMIN CONFIG CONTROLLER =====
let aiArchConfigCache = null;

function populateModelSelect(selectEl, models, currentValue, customInputEl) {
    if (!selectEl) return;
    selectEl.replaceChildren();
    const list = Array.isArray(models) ? models : [];
    const knownIds = new Set();
    list.forEach((m) => {
        knownIds.add(m.id);
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.label || m.id;
        selectEl.appendChild(opt);
    });

    if (currentValue && knownIds.has(currentValue)) {
        selectEl.value = currentValue;
        if (customInputEl) customInputEl.value = '';
    } else if (currentValue) {
        if (customInputEl) customInputEl.value = currentValue;
    }
}

async function loadAiArchitectConfig() {
    const form = document.getElementById('aiArchitectConfigForm');
    if (!form) return;
    try {
        const res = await secureFetch('/api/admin/ai/architect/config');
        if (!res.ok) return;
        const data = await res.json();
        if (!data.success || !data.config) return;

        const cfg = data.config;
        aiArchConfigCache = cfg;

        const keyBadge = document.getElementById('aiArchKeyBadge');
        const keyHint = document.getElementById('aiArchKeyHint');
        const keySt = cfg.api_key_status || {};
        if (keyBadge) {
            keyBadge.textContent = keySt.configured ? `დაკავშირებულია (${keySt.masked || 'OK'})` : 'არ არის მითითებული';
            keyBadge.className = 'role-pill ' + (keySt.configured ? 'is-active' : 'is-alert');
        }
        if (keyHint) {
            keyHint.textContent = keySt.configured
                ? 'უსაფრთხოდ წაკითხულია სერვერის გარემოდან'
                : 'დაამატეთ GEMINI_API_KEY=... სერვერის .env ფაილში';
        }

        const enabledEl = document.getElementById('aiArchEnabled');
        if (enabledEl) enabledEl.checked = Boolean(cfg.is_enabled);

        const navBadge = document.getElementById('navAiArchState');
        if (navBadge) {
            navBadge.textContent = cfg.is_enabled ? 'ON' : 'OFF';
            navBadge.classList.toggle('is-alert', !keySt.configured);
        }

        const nameEl = document.getElementById('aiArchDisplayName');
        if (nameEl) nameEl.value = cfg.display_name || 'AI არქიტექტორი';

        populateModelSelect(
            document.getElementById('aiArchChatModelSelect'),
            cfg.chat_models,
            cfg.chat_model,
            document.getElementById('aiArchChatModelCustom'),
        );
        populateModelSelect(
            document.getElementById('aiArchImageModelSelect'),
            cfg.image_models,
            cfg.image_model,
            document.getElementById('aiArchImageModelCustom'),
        );

        const tempEl = document.getElementById('aiArchTemperature');
        const tempVal = document.getElementById('aiArchTempValue');
        if (tempEl) tempEl.value = String(cfg.temperature ?? 0.5);
        if (tempVal) tempVal.textContent = String(cfg.temperature ?? 0.5);

        const tokEl = document.getElementById('aiArchMaxTokens');
        if (tokEl) tokEl.value = String(cfg.max_output_tokens ?? 2048);

        const ratioEl = document.getElementById('aiArchAspectRatio');
        if (ratioEl) ratioEl.value = cfg.image_aspect_ratio || '16:9';

        const sizeEl = document.getElementById('aiArchImageSize');
        if (sizeEl) sizeEl.value = cfg.image_size || '1K';

        const limEl = document.getElementById('aiArchDailyLimit');
        if (limEl) limEl.value = String(cfg.daily_limit ?? 5);

        const welcomeEl = document.getElementById('aiArchWelcomeMsg');
        if (welcomeEl) welcomeEl.value = cfg.welcome_message || '';

        const sysEl = document.getElementById('aiArchSystemPrompt');
        if (sysEl) sysEl.value = cfg.system_prompt || '';

        const styleEl = document.getElementById('aiArchRenderStylePrompt');
        if (styleEl) styleEl.value = cfg.render_style_prompt || '';

        const updEl = document.getElementById('aiArchUpdatedMeta');
        if (updEl) {
            updEl.textContent = cfg.updated_at ? `ბოლო განახლება: ${formatAdminDate(cfg.updated_at)}` : '';
        }
    } catch (err) {
        console.error('AI Architect config load error:', err);
    }
}

async function saveAiArchitectConfig() {
    const customChat = (document.getElementById('aiArchChatModelCustom')?.value || '').trim();
    const customImg = (document.getElementById('aiArchImageModelCustom')?.value || '').trim();
    const payload = {
        is_enabled: Boolean(document.getElementById('aiArchEnabled')?.checked),
        display_name: (document.getElementById('aiArchDisplayName')?.value || '').trim(),
        chat_model: customChat || (document.getElementById('aiArchChatModelSelect')?.value || ''),
        image_model: customImg || (document.getElementById('aiArchImageModelSelect')?.value || ''),
        temperature: Number(document.getElementById('aiArchTemperature')?.value ?? 0.5),
        max_output_tokens: Number(document.getElementById('aiArchMaxTokens')?.value ?? 2048),
        image_aspect_ratio: document.getElementById('aiArchAspectRatio')?.value || '16:9',
        image_size: document.getElementById('aiArchImageSize')?.value || '1K',
        daily_limit: Number(document.getElementById('aiArchDailyLimit')?.value ?? 5),
        welcome_message: document.getElementById('aiArchWelcomeMsg')?.value || '',
        system_prompt: document.getElementById('aiArchSystemPrompt')?.value || '',
        render_style_prompt: document.getElementById('aiArchRenderStylePrompt')?.value || '',
    };

    try {
        const res = await secureFetch('/api/admin/ai/architect/config', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.success) {
            showSuccess(data.message || 'AI არქიტექტორის პარამეტრები შენახულია');
            await loadAiArchitectConfig();
        } else {
            showError(data.error || 'შენახვა ვერ მოხერხდა');
        }
    } catch {
        showError('სერვერთან კავშირის შეცდომა');
    }
}

async function testAiArchitectConnection() {
    const btn = document.getElementById('aiArchTestBtn');
    const out = document.getElementById('aiArchTestOutput');
    if (btn) btn.disabled = true;
    if (out) {
        out.textContent = 'მოწმდება Gemini კავშირი...';
        out.style.color = 'var(--adm-muted)';
    }
    try {
        const res = await secureFetch('/api/admin/ai/architect/test', { method: 'POST' });
        const data = await res.json();
        if (res.ok && data.success) {
            if (out) {
                out.textContent = '✓ ' + (data.message || 'კავშირი წარმატებულია');
                out.style.color = 'var(--adm-green)';
            }
            showSuccess(data.message || 'Gemini კავშირი წარმატებულია');
        } else {
            if (out) {
                out.textContent = '✕ ' + (data.error || 'კავშირი ვერ დამყარდა');
                out.style.color = 'var(--adm-red)';
            }
            showError(data.error || 'კავშირი ვერ დამყარდა');
        }
    } catch {
        if (out) {
            out.textContent = '✕ სერვერთან კავშირის შეცდომა';
            out.style.color = 'var(--adm-red)';
        }
        showError('სერვერთან კავშირის შეცდომა');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function performAdminLogout() {
    if (!confirm('ნამდვილად გსურთ სისტემიდან გამოსვლა?')) return;
    try {
        const res = await secureFetch('/api/logout', { method: 'POST' });
        const data = await res.json();
        if (res.ok && data.success) window.location.href = '/';
        else showError('გამოსვლა ვერ მოხერხდა');
    } catch {
        showError('კავშირის შეცდომა');
    }
}
window.performAdminLogout = performAdminLogout;

function toggleAdminTheme() {
    const root = document.documentElement;
    const goDark = !root.classList.contains('cad-dark');
    root.classList.remove('cad-blueprint', 'cad-plain');
    root.classList.toggle('cad-dark', goDark);
    const mode = goDark ? 'dark' : 'cad';
    root.dataset.viewMode = mode;
    try {
        localStorage.setItem('archub_view_mode', mode);
        localStorage.setItem('archub_cad_theme', goDark ? 'dark' : 'light');
        sessionStorage.setItem('archub_cad_blueprint', 'false');
    } catch {}
}

// ადმინ სტუდიის სრული ინიციალიზაცია
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
    });
    const hashTab = (window.location.hash || '').replace('#', '').trim();
    if (ADMIN_TAB_META[hashTab]) {
        switchAdminTab(hashTab);
    }

    document.getElementById('adminLogoutBtn')?.addEventListener('click', performAdminLogout);
    document.getElementById('adminThemeToggle')?.addEventListener('click', toggleAdminTheme);
    document.getElementById('adminProjectSearch')?.addEventListener('input', loadCardsList);
    document.getElementById('adminUserSearch')?.addEventListener('input', renderAdminUsersTable);

    document.querySelectorAll('#contactsFilterGroup [data-contact-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeContactsFilter = btn.dataset.contactFilter || 'all';
            document.querySelectorAll('#contactsFilterGroup [data-contact-filter]').forEach((b) => {
                b.classList.toggle('is-dark', b === btn);
            });
            renderAdminContactsList();
        });
    });

    const kFileInput = document.getElementById('knowledgeFile');
    const kFileLabel = document.getElementById('knowledgeFileName');
    kFileInput?.addEventListener('change', () => {
        if (kFileLabel) kFileLabel.textContent = kFileInput.files?.[0]?.name || 'ფაილი არ არის არჩეული';
    });

    const kForm = document.getElementById('knowledgeUploadForm');
    kForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(kForm);
        try {
            const res = await secureFetch('/api/admin/knowledge-docs', { method: 'POST', body: fd });
            const data = await res.json();
            if (res.ok && data.success) {
                showSuccess(data.message || 'დოკუმენტი აიტვირთა');
                kForm.reset();
                if (kFileLabel) kFileLabel.textContent = 'ფაილი არ არის არჩეული';
                loadKnowledgeDocs();
                loadAdminOverview();
            } else {
                showError(data.error || 'ატვირთვა ვერ მოხერხდა');
            }
        } catch {
            showError('კავშირის შეცდომა');
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (document.getElementById('editModal')) closeEditModal();
            else if (document.querySelector('.carousel-upload-modal')) closeCarouselUploadModal();
        }
    });

    const aiForm = document.getElementById('aiArchitectConfigForm');
    aiForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        saveAiArchitectConfig();
    });
    document.getElementById('aiArchTopSaveBtn')?.addEventListener('click', () => saveAiArchitectConfig());
    document.getElementById('aiArchTestBtn')?.addEventListener('click', () => testAiArchitectConnection());
    document.getElementById('aiArchTemperature')?.addEventListener('input', (e) => {
        const tempVal = document.getElementById('aiArchTempValue');
        if (tempVal) tempVal.textContent = e.target.value;
    });
    document.getElementById('aiArchResetPromptsBtn')?.addEventListener('click', () => {
        const defs = aiArchConfigCache?.defaults;
        if (!defs) return;
        if (!confirm('დავაბრუნოთ მისალმება და პრომპტები სტანდარტულ ტექსტზე?')) return;
        const w = document.getElementById('aiArchWelcomeMsg');
        const s = document.getElementById('aiArchSystemPrompt');
        const r = document.getElementById('aiArchRenderStylePrompt');
        if (w) w.value = defs.welcome_message || '';
        if (s) s.value = defs.system_prompt || '';
        if (r) r.value = defs.render_style_prompt || '';
        showSuccess('სტანდარტული პრომპტები ჩაისვა — შესანახად დააჭირეთ „პარამეტრების შენახვა“');
    });

    loadCarouselImages();
    loadAdminOverview();
    loadAdminUsers();
    loadAdminContacts();
    loadKnowledgeDocs();
    loadAiArchitectConfig();
});
