/**
 * Memory Capsule — Main Application
 * Handles all UI logic, routing, state management
 */
(function() {
  const { API, Router } = window.App;

  // ===== STATE =====
  let token = localStorage.getItem('mc_token');
  let currentUser = null;
  let selectedEmotion = '';
  let uploadedImages = [];
  let currentTags = [];
  let allUserTags = [];
  let editingCapsuleId = null;

  // Pagination state
  let currentPage = 1;
  const PAGE_SIZE = 12;

  // Filter state
  let searchQuery = '';
  let filterEmotion = '';
  let filterStatus = '';

  // Voice recording state
  let mediaRecorder = null;
  let recordedChunks = [];
  let isRecording = false;
  let recordedVoiceUrl = '';

  // Unlock settings for create/edit
  let unlockType = 'date';
  let unlockPassword = '';
  let unlockQuestion = '';
  let unlockAnswer = '';

  // AI-generated visual (gradient colors + theme word)
  let aiVisual = null;

  const router = new Router();

  // ===== INIT =====
  async function init() {
    if (token) {
      try {
        const { user } = await API.get('/api/auth/me');
        currentUser = user;
        updateNavForUser();
      } catch {
        token = null;
        localStorage.removeItem('mc_token');
      }
    }

    setupRoutes();
    router.start();
    setupScrollReveal();
    setupNavbar();
    loadGallery();

    // Set default date
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const dateInput = document.getElementById('newDate');
    if (dateInput) dateInput.value = nextYear.toISOString().split('T')[0];
  }

  // ===== ROUTER SETUP =====
  function setupRoutes() {
    router.on('/', () => {
      showPage('landingPage');
      window.scrollTo(0, 0);
    });

    router.on('/dashboard', () => {
      if (!token) return router.navigate('#/');
      showPage('dashboardPage');
      loadDashboard();
      window.scrollTo(0, 0);
    });

    router.on('/create', () => {
      if (!token) return router.navigate('#/');
      showPage('createPage');
      resetCreateForm();
      // Init dynamic UI after page is visible
      setTimeout(() => {
        renderTagInput();
        renderVoiceRecordArea();
        renderUnlockOptions();
      }, 0);
      window.scrollTo(0, 0);
    });
    router.on('/capsule/:id', (params) => {
      viewCapsule(parseInt(params.id));
    });

    router.on('/edit/:id', (params) => {
      loadEditForm(parseInt(params.id));
    });

    router.on('/shared/:token', (params) => {
      viewSharedCapsule(params.token);
    });

    router.otherwise(() => {
      showPage('landingPage');
    });
  }

  // ===== PAGE MANAGEMENT =====
  function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const page = document.getElementById(pageId);
    if (page) page.classList.add('active');
    // Re-init scroll reveal for newly visible elements
    setTimeout(setupScrollReveal, 50);
  }

  // ===== NAVIGATION =====
  function updateNavForUser() {
    const navLinks = document.getElementById('navLinks');
    const navUser = document.getElementById('navUser');
    if (currentUser) {
      navLinks.style.display = 'none';
      navUser.style.display = 'flex';
      document.getElementById('navUsername').textContent = currentUser.username;
      // Update avatar in navbar
      const avatarContainer = document.getElementById('navAvatarContainer');
      if (avatarContainer) {
        if (currentUser.avatar) {
          avatarContainer.innerHTML = `<img src="${currentUser.avatar}" class="nav-avatar" onclick="showProfileModal()" alt="头像">`;
        } else {
          avatarContainer.innerHTML = `<div class="nav-avatar-placeholder" onclick="showProfileModal()">${currentUser.username[0].toUpperCase()}</div>`;
        }
      }
    } else {
      navLinks.style.display = 'flex';
      navUser.style.display = 'none';
    }
  }

  // ===== AUTH =====
  function showAuth() {
    document.getElementById('authModal').classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  window.showAuth = showAuth;

  function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    // Clear error messages when switching tabs
    const loginErr = document.getElementById('loginError');
    const regErr = document.getElementById('registerError');
    if (loginErr) { loginErr.textContent = ''; loginErr.classList.remove('show'); }
    if (regErr) { regErr.textContent = ''; regErr.classList.remove('show'); }
    if (tab === 'login') {
      document.querySelectorAll('.auth-tab')[0].classList.add('active');
      document.getElementById('loginForm').classList.add('active');
    } else {
      document.querySelectorAll('.auth-tab')[1].classList.add('active');
      document.getElementById('registerForm').classList.add('active');
    }
  }
  window.switchAuthTab = switchAuthTab;

  // Simple email format check
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  async function login() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('loginError');
    const btn = document.querySelector('#loginForm .btn-primary');

    if (!email || !password) {
      errEl.textContent = '请填写邮箱和密码';
      errEl.classList.add('show');
      return;
    }
    if (!isValidEmail(email)) {
      errEl.textContent = '邮箱格式不正确';
      errEl.classList.add('show');
      return;
    }

    try {
      errEl.classList.remove('show');
      if (btn) btn.disabled = true;
      const data = await API.post('/api/auth/login', { email, password });
      token = data.token;
      currentUser = data.user;
      localStorage.setItem('mc_token', token);
      updateNavForUser();
      closeModal('authModal');
      toast('登录成功，欢迎回来！', 'success');
      router.navigate('#/dashboard');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  window.login = login;

  async function register() {
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const errEl = document.getElementById('registerError');
    const btn = document.querySelector('#registerForm .btn-primary');

    if (!username || !email || !password) {
      errEl.textContent = '请填写所有字段';
      errEl.classList.add('show');
      return;
    }
    if (!isValidEmail(email)) {
      errEl.textContent = '邮箱格式不正确';
      errEl.classList.add('show');
      return;
    }
    if (password.length < 6) {
      errEl.textContent = '密码至少6位';
      errEl.classList.add('show');
      return;
    }

    try {
      errEl.classList.remove('show');
      if (btn) btn.disabled = true;
      const data = await API.post('/api/auth/register', { username, email, password });
      token = data.token;
      currentUser = data.user;
      localStorage.setItem('mc_token', token);
      updateNavForUser();
      closeModal('authModal');
      toast('注册成功，欢迎！', 'success');
      router.navigate('#/dashboard');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  window.register = register;

  function logout() {
    token = null;
    currentUser = null;
    localStorage.removeItem('mc_token');
    updateNavForUser();
    router.navigate('#/');
    toast('已退出登录');
  }
  window.logout = logout;

  // ===== DASHBOARD =====
  async function loadDashboard(page) {
    if (page) currentPage = page;
    const list = document.getElementById('capsuleList');
    const stats = document.getElementById('dashboardStats');
    const searchFilterBar = document.getElementById('searchFilterBar');

    // Render search/filter bar
    if (searchFilterBar) searchFilterBar.innerHTML = renderSearchFilterBar();

    try {
      // Fetch stats and capsules in parallel
      const [statsData, data] = await Promise.all([
        API.get('/api/capsules/stats'),
        API.get(`/api/capsules?page=${currentPage}&limit=${PAGE_SIZE}${searchQuery ? '&q=' + encodeURIComponent(searchQuery) : ''}${filterEmotion ? '&emotion=' + encodeURIComponent(filterEmotion) : ''}${filterStatus ? '&status=' + filterStatus : ''}`)
      ]);
      const { capsules, total, totalPages } = data;

      // Stats from server (accurate global counts)
      stats.innerHTML = `
        <div class="stat-card">
          <div class="stat-number">${statsData.total}</div>
          <div class="stat-label">全部胶囊</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${statsData.sealed}</div>
          <div class="stat-label">封存中</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${statsData.ready}</div>
          <div class="stat-label">可开启</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">${statsData.opened}</div>
          <div class="stat-label">已开启</div>
        </div>
      `;

      if (capsules.length === 0 && !searchQuery && !filterEmotion && !filterStatus) {
        list.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">&#128138;</div>
            <h3>还没有记忆胶囊</h3>
            <p>创建你的第一个记忆胶囊，封存此刻的感动</p>
            <button class="btn btn-primary" style="margin-top: 1.5rem;" onclick="router.navigate('#/create')">
              <span>&#10024;</span> 创建胶囊
            </button>
          </div>
        `;
        return;
      }

      if (capsules.length === 0) {
        list.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">&#128269;</div>
            <h3>没有找到匹配的胶囊</h3>
            <p>尝试调整搜索条件或筛选器</p>
          </div>
        `;
        return;
      }

      list.innerHTML = `
        <div class="capsule-grid">${capsules.map(c => renderCapsuleCard(c)).join('')}</div>
        ${renderPagination(totalPages, total)}
      `;

      // Collect all user tags for autocomplete
      collectUserTags(capsules);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function renderCapsuleCard(c) {
    const tagsHtml = (c.tags && c.tags.length > 0)
      ? `<div class="capsule-tags">${c.tags.map(t => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';

    const statusText = c.status === 'sealed' ? '封存中' : c.status === 'ready' ? '可开启' : '已开启';
    const voiceIcon = c.voice_url ? ' &#127908;' : '';

    // AI-generated visual: inject a gradient banner + theme badge when present
    const visual = parseAiVisual(c.ai_visual);
    const visualBanner = visual
      ? `<div class="capsule-aivisual" style="${buildAiVisualStyle(visual)}">
           <span class="capsule-aivisual-theme">${escapeHtml(visual.theme || '专属记忆')}</span>
         </div>`
      : '';

    return `
      <div class="capsule-card ${visual ? 'has-aivisual' : ''}" onclick="router.navigate('#/capsule/${c.id}')">
        ${visualBanner}
        <div class="capsule-emoji">${c.emotion}${voiceIcon}</div>
        <h3>${escapeHtml(c.title)}</h3>
        <div class="capsule-date">开启日期：${c.open_date}</div>
        <div class="capsule-preview-text">${escapeHtml(c.content)}</div>
        ${tagsHtml}
        <span class="status ${c.status}">${statusText}</span>
        ${c.is_public ? '<span class="status opened" style="margin-left:0.25rem;">公开</span>' : ''}
        <div class="card-actions">
          ${c.status !== 'opened' ? `<button class="btn btn-sm btn-secondary" onclick="event.stopPropagation(); router.navigate('#/edit/${c.id}')">编辑</button>` : ''}
          <button class="btn btn-sm btn-secondary" onclick="event.stopPropagation(); deleteCapsule(${c.id})">删除</button>
        </div>
      </div>
    `;
  }

  function renderPagination(totalPages, total) {
    if (totalPages <= 1) return '';

    let buttons = '';
    buttons += `<button ${currentPage <= 1 ? 'disabled' : ''} onclick="loadDashboard(${currentPage - 1})">&#8592; 上一页</button>`;

    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        buttons += `<button class="${i === currentPage ? 'active' : ''}" onclick="loadDashboard(${i})">${i}</button>`;
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        buttons += `<span class="page-info">...</span>`;
      }
    }

    buttons += `<button ${currentPage >= totalPages ? 'disabled' : ''} onclick="loadDashboard(${currentPage + 1})">下一页 &#8594;</button>`;

    return `<div class="pagination">${buttons}</div>`;
  }
  window.loadDashboard = loadDashboard;

  function collectUserTags(capsules) {
    const tagSet = new Set();
    capsules.forEach(c => {
      if (c.tags) c.tags.forEach(t => tagSet.add(t));
    });
    allUserTags = [...tagSet];
  }

  // ===== SEARCH & FILTER =====
  function renderSearchFilterBar() {
    return `
      <div class="search-filter-bar">
        <div class="search-input-wrap">
          <span class="search-icon">&#128269;</span>
          <input type="text" id="searchInput" placeholder="搜索胶囊标题或内容..." value="${escapeHtml(searchQuery)}" oninput="handleSearch(this.value)">
        </div>
        <select class="filter-select" onchange="handleFilterEmotion(this.value)">
          <option value="" ${!filterEmotion ? 'selected' : ''}>全部情感</option>
          <option value="&#128522;" ${filterEmotion === '&#128522;' ? 'selected' : ''}>&#128522; 开心</option>
          <option value="&#10084;&#65039;" ${filterEmotion === '&#10084;&#65039;' ? 'selected' : ''}>&#10084;&#65039; 感动</option>
          <option value="&#127775;" ${filterEmotion === '&#127775;' ? 'selected' : ''}>&#127775; 期待</option>
          <option value="&#127881;" ${filterEmotion === '&#127881;' ? 'selected' : ''}>&#127881; 庆祝</option>
          <option value="&#128173;" ${filterEmotion === '&#128173;' ? 'selected' : ''}>&#128173; 思念</option>
          <option value="&#127752;" ${filterEmotion === '&#127752;' ? 'selected' : ''}>&#127752; 感恩</option>
        </select>
        <select class="filter-select" onchange="handleFilterStatus(this.value)">
          <option value="" ${!filterStatus ? 'selected' : ''}>全部状态</option>
          <option value="sealed" ${filterStatus === 'sealed' ? 'selected' : ''}>封存中</option>
          <option value="ready" ${filterStatus === 'ready' ? 'selected' : ''}>可开启</option>
          <option value="opened" ${filterStatus === 'opened' ? 'selected' : ''}>已开启</option>
        </select>
      </div>
    `;
  }

  let searchDebounce = null;
  function handleSearch(value) {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      searchQuery = value.trim();
      currentPage = 1;
      loadDashboard();
    }, 300);
  }
  window.handleSearch = handleSearch;

  function handleFilterEmotion(value) {
    filterEmotion = value;
    currentPage = 1;
    loadDashboard();
  }
  window.handleFilterEmotion = handleFilterEmotion;

  function handleFilterStatus(value) {
    filterStatus = value;
    currentPage = 1;
    loadDashboard();
  }
  window.handleFilterStatus = handleFilterStatus;

  // ===== CREATE CAPSULE =====
  function resetCreateForm() {
    editingCapsuleId = null;
    selectedEmotion = '';
    uploadedImages = [];
    currentTags = [];
    recordedVoiceUrl = '';
    unlockType = 'date';
    unlockPassword = '';
    unlockQuestion = '';
    unlockAnswer = '';
    aiVisual = null;

    // Reset page title and button
    const pageTitle = document.getElementById('createPageTitle');
    if (pageTitle) pageTitle.textContent = '创建记忆胶囊';
    const submitBtn = document.getElementById('submitCapsuleBtn');
    if (submitBtn) {
      submitBtn.innerHTML = '<span>&#10024;</span> 封存记忆';
      submitBtn.setAttribute('onclick', 'submitCapsule()');
    }

    const titleEl = document.getElementById('newTitle');
    const contentEl = document.getElementById('newContent');
    const dateEl = document.getElementById('newDate');
    if (titleEl) titleEl.value = '';
    if (contentEl) contentEl.value = '';
    if (dateEl) {
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      dateEl.value = nextYear.toISOString().split('T')[0];
    }

    document.querySelectorAll('.emotion-tag').forEach(t => t.classList.remove('active'));
    const preview = document.getElementById('uploadPreview');
    if (preview) preview.innerHTML = '';
    renderAiVisualPreview();
  }

  function selectEmotion(el) {
    document.querySelectorAll('.emotion-tag').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    selectedEmotion = el.dataset.emotion;
  }
  window.selectEmotion = selectEmotion;

  // ===== AI VISUAL (gradient + theme word) =====
  function parseAiVisual(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch (_) { return null; }
  }

  // Build inline styles for a capsule visual; returns '' when none.
  function buildAiVisualStyle(visual) {
    if (!visual || !visual.color1 || !visual.color2) return '';
    return `background: linear-gradient(135deg, ${visual.color1} 0%, ${visual.color2} 100%);`;
  }

  // Render the in-form preview of a generated visual.
  function renderAiVisualPreview() {
    const preview = document.getElementById('aiVisualPreview');
    if (!preview) return;

    if (!aiVisual) {
      preview.style.display = 'none';
      preview.innerHTML = '';
      return;
    }

    preview.style.display = 'block';
    const grad = buildAiVisualStyle(aiVisual);
    preview.innerHTML = `
      <div class="aivisual-swatch" style="${grad}">
        <span class="aivisual-theme">${escapeHtml(aiVisual.theme || '专属记忆')}</span>
      </div>
      <span class="aivisual-hint">已生成专属外观</span>
      <button type="button" class="btn btn-sm btn-secondary" onclick="generateAIVisual()">重新生成</button>
    `;
  }

  async function generateAIVisual() {
    const title = document.getElementById('newTitle')?.value || '';
    const content = document.getElementById('newContent')?.value || '';
    const emotion = selectedEmotion || '';

    if (!title && !content) {
      toast('请先填写标题或内容，AI 才能读懂你的记忆', 'error');
      return;
    }

    const btn = document.getElementById('generateAiVisualBtn');
    if (btn) {
      btn.disabled = true;
      btn.dataset.originalText = btn.innerHTML;
      btn.innerHTML = '<span>AI 创作中...</span>';
    }

    try {
      const { visual } = await API.post('/api/ai/visual', { title, content, emotion });
      aiVisual = visual;
      renderAiVisualPreview();
      toast('专属外观已生成', 'success');
    } catch (err) {
      toast(err.message || 'AI 生成失败，可重试', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = btn.dataset.originalText || '<span>&#10024;</span> AI 生成专属外观';
      }
    }
  }
  window.generateAIVisual = generateAIVisual;

  async function handleFileUpload(event) {
    const files = event.target.files;
    for (const file of files) {
      try {
        const result = await API.upload(file);
        if (result.url) {
          uploadedImages.push(result.url);
          const preview = document.getElementById('uploadPreview');
          const img = document.createElement('img');
          img.src = result.url;
          preview.appendChild(img);
        }
      } catch (err) {
        toast('图片上传失败', 'error');
      }
    }
  }
  window.handleFileUpload = handleFileUpload;

  async function submitCapsule() {
    const title = document.getElementById('newTitle').value;
    const content = document.getElementById('newContent').value;
    const open_date = document.getElementById('newDate').value;

    if (!title || !content || !open_date) {
      toast('请填写标题、内容和开启日期', 'error');
      return;
    }

    try {
      await API.post('/api/capsules', {
        title,
        content,
        emotion: selectedEmotion || '&#10024;',
        open_date,
        images: uploadedImages,
        tags: currentTags,
        voice_url: recordedVoiceUrl,
        unlock_type: unlockType,
        unlock_password: unlockPassword,
        unlock_question: unlockQuestion,
        unlock_answer: unlockAnswer,
        ai_visual: aiVisual ? JSON.stringify(aiVisual) : ''
      });
      toast('记忆胶囊创建成功！', 'success');
      router.navigate('#/dashboard');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.submitCapsule = submitCapsule;

  // ===== EDIT CAPSULE =====
  async function loadEditForm(id) {
    if (!token) return router.navigate('#/');

    try {
      const { capsule } = await API.get(`/api/capsules/${id}`);

      if (capsule.status === 'opened') {
        toast('已开启的胶囊不能编辑', 'error');
        return router.navigate('#/dashboard');
      }

      editingCapsuleId = id;
      showPage('createPage');

      // Update page title
      const pageTitle = document.getElementById('createPageTitle');
      if (pageTitle) pageTitle.textContent = '编辑记忆胶囊';

      // Fill form
      document.getElementById('newTitle').value = capsule.title;
      document.getElementById('newContent').value = capsule.content;
      document.getElementById('newDate').value = capsule.open_date;

      // Emotion
      selectedEmotion = capsule.emotion;
      document.querySelectorAll('.emotion-tag').forEach(t => {
        t.classList.toggle('active', t.dataset.emotion === selectedEmotion);
      });

      // Images
      uploadedImages = capsule.images || [];
      const preview = document.getElementById('uploadPreview');
      preview.innerHTML = uploadedImages.map(url => `<img src="${url}" alt="预览">`).join('');

      // Tags
      currentTags = capsule.tags || [];
      renderTagInput();

      // Voice
      recordedVoiceUrl = capsule.voice_url || '';
      renderVoiceRecordArea();

      // Unlock (server returns masked values, clear them for editing)
      unlockType = capsule.unlock_type || 'date';
      unlockPassword = (capsule.unlock_password && capsule.unlock_password !== '••••••') ? capsule.unlock_password : '';
      unlockQuestion = capsule.unlock_question || '';
      unlockAnswer = (capsule.unlock_answer && capsule.unlock_answer !== '••••••') ? capsule.unlock_answer : '';
      renderUnlockOptions();

      // AI visual
      aiVisual = parseAiVisual(capsule.ai_visual);
      renderAiVisualPreview();

      // Change submit button to update mode
      const submitBtn = document.getElementById('submitCapsuleBtn');
      submitBtn.innerHTML = '<span>&#9998;</span> 保存修改';
      submitBtn.setAttribute('onclick', 'updateCapsule()');

      window.scrollTo(0, 0);
    } catch (err) {
      toast(err.message, 'error');
      router.navigate('#/dashboard');
    }
  }

  async function updateCapsule() {
    if (!editingCapsuleId) return;

    const title = document.getElementById('newTitle').value;
    const content = document.getElementById('newContent').value;
    const open_date = document.getElementById('newDate').value;

    if (!title || !content || !open_date) {
      toast('请填写标题、内容和开启日期', 'error');
      return;
    }

    try {
      await API.put(`/api/capsules/${editingCapsuleId}`, {
        title,
        content,
        emotion: selectedEmotion || '&#10024;',
        open_date,
        images: uploadedImages,
        tags: currentTags,
        voice_url: recordedVoiceUrl,
        unlock_type: unlockType,
        unlock_password: unlockPassword,
        unlock_question: unlockQuestion,
        unlock_answer: unlockAnswer,
        ai_visual: aiVisual ? JSON.stringify(aiVisual) : ''
      });
      toast('胶囊已更新！', 'success');
      router.navigate(`#/capsule/${editingCapsuleId}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.updateCapsule = updateCapsule;

  // ===== TAG INPUT =====
  function renderTagInput() {
    const container = document.getElementById('tagInputContainer');
    if (!container) return;

    const tagsHtml = currentTags.map((tag, i) =>
      `<span class="tag-item">${escapeHtml(tag)}<span class="tag-remove" onclick="removeTag(${i})">&#10005;</span></span>`
    ).join('');

    container.innerHTML = `
      ${tagsHtml}
      <input type="text" id="tagInput" placeholder="${currentTags.length ? '' : '输入标签后按回车添加...'}" onkeydown="handleTagKeydown(event)" oninput="handleTagInput(this.value)">
      <div class="tag-autocomplete" id="tagAutocomplete"></div>
    `;
  }

  function handleTagKeydown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      const input = document.getElementById('tagInput');
      const value = input.value.trim();
      if (value && !currentTags.includes(value)) {
        currentTags.push(value);
        renderTagInput();
      }
    } else if (event.key === 'Backspace' && !event.target.value && currentTags.length > 0) {
      currentTags.pop();
      renderTagInput();
    }
  }
  window.handleTagKeydown = handleTagKeydown;

  function handleTagInput(value) {
    const ac = document.getElementById('tagAutocomplete');
    if (!ac) return;

    if (!value.trim()) {
      ac.classList.remove('show');
      return;
    }

    const matches = allUserTags.filter(t =>
      t.includes(value) && !currentTags.includes(t)
    );

    if (matches.length === 0) {
      ac.classList.remove('show');
      return;
    }

    ac.innerHTML = matches.slice(0, 5).map(t =>
      `<div class="tag-option" onclick="addTagFromAutocomplete('${escapeHtml(t)}')">${escapeHtml(t)}</div>`
    ).join('');
    ac.classList.add('show');
  }
  window.handleTagInput = handleTagInput;

  function addTagFromAutocomplete(tag) {
    if (!currentTags.includes(tag)) {
      currentTags.push(tag);
      renderTagInput();
    }
  }
  window.addTagFromAutocomplete = addTagFromAutocomplete;

  function removeTag(index) {
    currentTags.splice(index, 1);
    renderTagInput();
  }
  window.removeTag = removeTag;

  // ===== VOICE RECORDING =====
  function renderVoiceRecordArea() {
    const container = document.getElementById('voiceRecordContainer');
    if (!container) return;

    if (recordedVoiceUrl) {
      container.innerHTML = `
        <div class="voice-player">
          <audio controls src="${recordedVoiceUrl}"></audio>
          <button class="btn btn-sm btn-secondary" style="margin-top: 0.5rem;" onclick="removeVoice()">移除语音</button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="voice-record-area" id="voiceRecordArea">
          <button class="voice-record-btn" id="voiceRecordBtn" onclick="toggleVoiceRecording()">
            &#127908;
          </button>
          <div id="voiceRecordStatus">点击录制语音</div>
        </div>
      `;
    }
  }

  async function toggleVoiceRecording() {
    if (isRecording) {
      stopRecording();
    } else {
      await startRecording();
    }
  }
  window.toggleVoiceRecording = toggleVoiceRecording;

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      recordedChunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(recordedChunks, { type: 'audio/webm' });
        const file = new File([blob], 'voice.webm', { type: 'audio/webm' });
        try {
          const result = await API.upload(file);
          if (result.url) {
            recordedVoiceUrl = result.url;
            renderVoiceRecordArea();
            toast('语音已上传', 'success');
          }
        } catch {
          toast('语音上传失败', 'error');
        }
        stream.getTracks().forEach(t => t.stop());
      };

      mediaRecorder.start();
      isRecording = true;

      const area = document.getElementById('voiceRecordArea');
      const btn = document.getElementById('voiceRecordBtn');
      const status = document.getElementById('voiceRecordStatus');
      if (area) area.classList.add('recording');
      if (btn) btn.classList.add('recording');
      if (status) status.textContent = '录音中... 点击停止';
    } catch (err) {
      toast('无法访问麦克风: ' + err.message, 'error');
    }
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    isRecording = false;
    const area = document.getElementById('voiceRecordArea');
    const btn = document.getElementById('voiceRecordBtn');
    const status = document.getElementById('voiceRecordStatus');
    if (area) area.classList.remove('recording');
    if (btn) btn.classList.remove('recording');
    if (status) status.textContent = '处理中...';
  }

  function removeVoice() {
    recordedVoiceUrl = '';
    renderVoiceRecordArea();
  }
  window.removeVoice = removeVoice;

  // ===== UNLOCK CONDITIONS =====
  function renderUnlockOptions() {
    const container = document.getElementById('unlockOptionsContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="unlock-options">
        <span class="unlock-option ${unlockType === 'date' ? 'active' : ''}" onclick="setUnlockType('date')">&#128197; 仅日期</span>
        <span class="unlock-option ${unlockType === 'password' ? 'active' : ''}" onclick="setUnlockType('password')">&#128272; 密码解锁</span>
        <span class="unlock-option ${unlockType === 'question' ? 'active' : ''}" onclick="setUnlockType('question')">&#10067; 问答解锁</span>
      </div>
      <div class="unlock-fields ${unlockType === 'password' ? 'show' : ''}" id="passwordFields">
        <div class="form-group">
          <label>解锁密码</label>
          <input type="password" id="unlockPasswordInput" placeholder="设置开启密码" value="${escapeHtml(unlockPassword)}">
        </div>
      </div>
      <div class="unlock-fields ${unlockType === 'question' ? 'show' : ''}" id="questionFields">
        <div class="form-group">
          <label>自定义问题</label>
          <input type="text" id="unlockQuestionInput" placeholder="例如：我们第一次见面在哪里？" value="${escapeHtml(unlockQuestion)}">
        </div>
        <div class="form-group">
          <label>答案</label>
          <input type="text" id="unlockAnswerInput" placeholder="设置答案" value="${escapeHtml(unlockAnswer)}">
        </div>
      </div>
    `;
  }

  function setUnlockType(type) {
    unlockType = type;
    renderUnlockOptions();
  }
  window.setUnlockType = setUnlockType;

  function collectUnlockFields() {
    if (unlockType === 'password') {
      const input = document.getElementById('unlockPasswordInput');
      unlockPassword = input ? input.value : '';
    } else if (unlockType === 'question') {
      const qInput = document.getElementById('unlockQuestionInput');
      const aInput = document.getElementById('unlockAnswerInput');
      unlockQuestion = qInput ? qInput.value : '';
      unlockAnswer = aInput ? aInput.value : '';
    }
  }

  // Override submit to collect unlock fields first
  const originalSubmit = submitCapsule;
  window.submitCapsule = async function() {
    collectUnlockFields();
    await originalSubmit();
  };

  const originalUpdate = updateCapsule;
  window.updateCapsule = async function() {
    collectUnlockFields();
    await originalUpdate();
  };

  // ===== VIEW CAPSULE =====
  async function viewCapsule(id) {
    try {
      const { capsule } = await API.get(`/api/capsules/${id}`);
      const detail = document.getElementById('detailContent');

      if (!capsule.canOpen) {
        const openDate = new Date(capsule.open_date);
        const now = new Date();
        const days = Math.ceil((openDate - now) / (1000 * 60 * 60 * 24));

        detail.innerHTML = `
          <button class="btn btn-secondary" style="margin-bottom: 2rem;" onclick="router.navigate('#/dashboard')">&#8592; 返回</button>
          <div class="capsule-detail">
            <div class="sealed-message">
              <div class="lock-icon">&#128274;</div>
              <h3>${escapeHtml(capsule.title)}</h3>
              <p>这个胶囊还在封存中，耐心等待吧</p>
              <div class="countdown">距离开启还有 ${days} 天</div>
              <p style="margin-top: 1rem; color: var(--muted);">开启日期：${capsule.open_date}</p>
              ${capsule.unlock_type !== 'date' ? `<p style="margin-top: 0.5rem; color: var(--muted); font-size: 0.85rem;">&#128272; 需要${capsule.unlock_type === 'password' ? '密码' : '回答问题'}才能开启</p>` : ''}
            </div>
          </div>
        `;
      } else if (capsule.unlock_type !== 'date' && capsule.status !== 'opened') {
        // Show unlock challenge
        renderUnlockChallenge(capsule);
      } else {
        // Auto-open date-only capsules to update status in DB
        if (capsule.status !== 'opened' && capsule.unlock_type === 'date') {
          try {
            await API.post(`/api/capsules/${id}/open`, {});
            capsule.status = 'opened';
          } catch { /* ignore, just a status sync */ }
        }
        renderCapsuleDetail(capsule);
      }

      showPage('detailPage');
      window.scrollTo(0, 0);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function renderUnlockChallenge(capsule) {
    const detail = document.getElementById('detailContent');

    if (capsule.unlock_type === 'password') {
      detail.innerHTML = `
        <button class="btn btn-secondary" style="margin-bottom: 2rem;" onclick="router.navigate('#/dashboard')">&#8592; 返回</button>
        <div class="capsule-detail">
          <div class="unlock-challenge">
            <div class="challenge-icon">&#128272;</div>
            <h3>${escapeHtml(capsule.title)}</h3>
            <p style="color: var(--muted); margin-bottom: 1.5rem;">这个胶囊需要密码才能开启</p>
            <div class="form-group" style="max-width: 300px; margin: 0 auto;">
              <input type="password" id="unlockPasswordInput" placeholder="输入解锁密码">
            </div>
            <div style="display: flex; gap: 0.5rem; justify-content: center; margin-top: 1rem;">
              <button class="btn btn-primary" onclick="verifyUnlockPassword(${capsule.id})">验证并开启</button>
            </div>
          </div>
        </div>
      `;
    } else if (capsule.unlock_type === 'question') {
      detail.innerHTML = `
        <button class="btn btn-secondary" style="margin-bottom: 2rem;" onclick="router.navigate('#/dashboard')">&#8592; 返回</button>
        <div class="capsule-detail">
          <div class="unlock-challenge">
            <div class="challenge-icon">&#10067;</div>
            <h3>${escapeHtml(capsule.title)}</h3>
            <p class="challenge-question">"${escapeHtml(capsule.unlock_question)}"</p>
            <div class="form-group" style="max-width: 300px; margin: 0 auto;">
              <input type="text" id="unlockAnswerInput" placeholder="输入你的答案">
            </div>
            <div style="display: flex; gap: 0.5rem; justify-content: center; margin-top: 1rem;">
              <button class="btn btn-primary" onclick="verifyUnlockAnswer(${capsule.id})">验证并开启</button>
            </div>
          </div>
        </div>
      `;
    }
  }

  async function verifyUnlockPassword(id) {
    const input = document.getElementById('unlockPasswordInput');
    const password = input ? input.value : '';

    try {
      await API.post(`/api/capsules/${id}/unlock`, { password });
      toast('验证成功！', 'success');
      // Reload capsule view
      viewCapsule(id);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.verifyUnlockPassword = verifyUnlockPassword;

  async function verifyUnlockAnswer(id) {
    const input = document.getElementById('unlockAnswerInput');
    const answer = input ? input.value : '';

    try {
      await API.post(`/api/capsules/${id}/unlock`, { answer });
      toast('回答正确！', 'success');
      viewCapsule(id);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.verifyUnlockAnswer = verifyUnlockAnswer;

  function renderCapsuleDetail(capsule) {
    const detail = document.getElementById('detailContent');

    let imagesHtml = '';
    if (capsule.images && capsule.images.length > 0) {
      imagesHtml = `<div class="detail-images">${capsule.images.map(url => `<img src="${url}" alt="记忆图片">`).join('')}</div>`;
    }

    let voiceHtml = '';
    if (capsule.voice_url) {
      voiceHtml = `
        <div style="margin-bottom: 2rem;">
          <audio controls src="${capsule.voice_url}" style="width: 100%;"></audio>
        </div>
      `;
    }

    let tagsHtml = '';
    if (capsule.tags && capsule.tags.length > 0) {
      tagsHtml = `<div class="detail-tags">${capsule.tags.map(t => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}</div>`;
    }

    const isOwner = capsule.user_id === (currentUser ? currentUser.id : -1);

    const detailVisual = parseAiVisual(capsule.ai_visual);
    const detailVisualHtml = detailVisual
      ? `<div class="detail-aivisual" style="${buildAiVisualStyle(detailVisual)}">
           <span class="detail-aivisual-theme">${escapeHtml(detailVisual.theme || '专属记忆')}</span>
         </div>`
      : '';

    detail.innerHTML = `
      <button class="btn btn-secondary" style="margin-bottom: 2rem;" onclick="router.navigate('#/dashboard')">&#8592; 返回</button>
      <div class="capsule-detail">
        ${detailVisualHtml}
        <div class="detail-emoji">${capsule.emotion}</div>
        <h2>${escapeHtml(capsule.title)}</h2>
        <div class="detail-date">开启日期：${capsule.open_date}</div>
        ${tagsHtml}
        <div class="detail-content">${escapeHtml(capsule.content)}</div>
        ${voiceHtml}
        ${imagesHtml}
        <div class="detail-actions">
          ${isOwner ? `
            <button class="btn btn-secondary" onclick="toggleCapsulePublic(${capsule.id}, ${capsule.is_public ? 'true' : 'false'})">
              ${capsule.is_public ? '&#128274; 取消公开' : '&#127760; 公开到画廊'}
            </button>
            <button class="btn btn-secondary" onclick="showShareModal(${capsule.id})">&#128279; 分享</button>
            ${capsule.status !== 'opened' ? `<button class="btn btn-secondary" onclick="router.navigate('#/edit/${capsule.id}')">&#9998; 编辑</button>` : ''}
          ` : ''}
          <button class="btn btn-secondary" onclick="router.navigate('#/dashboard')">返回我的胶囊</button>
        </div>
      </div>
    `;
  }

  // ===== DELETE CAPSULE =====
  async function deleteCapsule(id) {
    if (!confirm('确定要删除这个胶囊吗？此操作不可恢复。')) return;
    try {
      await API.delete(`/api/capsules/${id}`);
      toast('胶囊已删除');
      if (window.location.hash.startsWith('#/capsule/')) {
        router.navigate('#/dashboard');
      } else {
        loadDashboard();
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.deleteCapsule = deleteCapsule;

  // ===== TOGGLE PUBLIC =====
  async function toggleCapsulePublic(id, currentlyPublic) {
    try {
      await API.put(`/api/capsules/${id}/public`, { is_public: !currentlyPublic });
      toast(currentlyPublic ? '已取消公开' : '已公开到画廊', 'success');
      viewCapsule(id);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.toggleCapsulePublic = toggleCapsulePublic;

  // ===== SHARE =====
  function showShareModal(id) {
    const modal = document.getElementById('shareModal');
    const shareUrl = `${window.location.origin}/#/shared/`;

    document.getElementById('shareCapsuleId').value = id;
    document.getElementById('shareLinkInput').value = shareUrl;

    // Generate share link
    generateShareLink(id);

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  window.showShareModal = showShareModal;

  async function generateShareLink(id) {
    try {
      const { share } = await API.post(`/api/capsules/${id}/share`, {});
      const shareUrl = `${window.location.origin}/#/shared/${share.token}`;
      document.getElementById('shareLinkInput').value = shareUrl;
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function copyShareLink() {
    const input = document.getElementById('shareLinkInput');
    input.select();
    navigator.clipboard.writeText(input.value).then(() => {
      toast('链接已复制到剪贴板', 'success');
    }).catch(() => {
      document.execCommand('copy');
      toast('链接已复制', 'success');
    });
  }
  window.copyShareLink = copyShareLink;

  async function shareWithUsername() {
    const id = document.getElementById('shareCapsuleId').value;
    const username = document.getElementById('shareUsernameInput').value.trim();
    const message = document.getElementById('shareMessageInput').value.trim();

    if (!username) {
      toast('请输入用户名', 'error');
      return;
    }

    try {
      await API.post(`/api/capsules/${id}/share`, { username, message });
      toast(`已分享给 @${username}`, 'success');
      document.getElementById('shareUsernameInput').value = '';
      document.getElementById('shareMessageInput').value = '';
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  window.shareWithUsername = shareWithUsername;

  // ===== VIEW SHARED CAPSULE =====
  async function viewSharedCapsule(shareToken) {
    try {
      const { capsule, share } = await API.get(`/api/shared/${shareToken}`);
      const detail = document.getElementById('detailContent');

      if (!capsule.canOpen) {
        const openDate = new Date(capsule.open_date);
        const now = new Date();
        const days = Math.ceil((openDate - now) / (1000 * 60 * 60 * 24));

        detail.innerHTML = `
          <div class="capsule-detail">
            <div class="sealed-message">
              <div class="lock-icon">&#128274;</div>
              <h3>${escapeHtml(capsule.title)}</h3>
              ${share && share.message ? `<p style="color: var(--accent); margin-bottom: 1rem;">留言：${escapeHtml(share.message)}</p>` : ''}
              <p>这个胶囊还在封存中，耐心等待吧</p>
              <div class="countdown">距离开启还有 ${days} 天</div>
              <p style="margin-top: 1rem; color: var(--muted);">开启日期：${capsule.open_date}</p>
            </div>
          </div>
        `;
      } else {
        let imagesHtml = '';
        if (capsule.images && capsule.images.length > 0) {
          imagesHtml = `<div class="detail-images">${capsule.images.map(url => `<img src="${url}" alt="记忆图片">`).join('')}</div>`;
        }

        let voiceHtml = '';
        if (capsule.voice_url) {
          voiceHtml = `<div style="margin-bottom: 2rem;"><audio controls src="${capsule.voice_url}" style="width: 100%;"></audio></div>`;
        }

        detail.innerHTML = `
          <div class="capsule-detail">
            <p style="color: var(--muted); margin-bottom: 1rem; font-size: 0.9rem;">来自 <strong style="color: var(--accent);">${escapeHtml(capsule.shared_by_username || '匿名')}</strong> 的分享</p>
            ${share && share.message ? `<p style="color: var(--accent); margin-bottom: 1.5rem; font-style: italic;">"${escapeHtml(share.message)}"</p>` : ''}
            <div class="detail-emoji">${capsule.emotion}</div>
            <h2>${escapeHtml(capsule.title)}</h2>
            <div class="detail-date">开启日期：${capsule.open_date}</div>
            <div class="detail-content">${escapeHtml(capsule.content)}</div>
            ${voiceHtml}
            ${imagesHtml}
          </div>
        `;
      }

      showPage('detailPage');
      window.scrollTo(0, 0);
    } catch (err) {
      toast(err.message || '分享链接无效或已过期', 'error');
      router.navigate('#/');
    }
  }

  // ===== GALLERY =====
  async function loadGallery() {
    try {
      const { capsules } = await API.get('/api/gallery');
      const grid = document.getElementById('galleryGrid');
      if (!grid) return;

      if (capsules.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1/-1;">
            <div class="empty-icon">&#127760;</div>
            <h3>还没有公开的胶囊</h3>
            <p>当用户公开胶囊后，它们会出现在这里</p>
          </div>
        `;
        return;
      }

      grid.innerHTML = capsules.map(c => `
        <div class="gallery-capsule reveal" onclick="openGalleryCapsule('${escapeHtml(c.title)}', '${escapeHtml(c.content)}', '${c.open_date}', '${c.emotion}', '${c.status}', '${escapeHtml(c.shared_by_username || '')}')">
          <div class="capsule-mini">${c.emotion}</div>
          <h4>${escapeHtml(c.title)}</h4>
          <div class="open-date">开启日期：${c.open_date}</div>
          ${c.shared_by_username ? `<div style="font-size: 0.8rem; color: var(--muted); margin-top: 0.25rem;">by ${escapeHtml(c.shared_by_username)}</div>` : ''}
          <span class="status ${c.status}">${c.status === 'sealed' ? '封存中' : c.status === 'ready' ? '可开启' : '已开启'}</span>
        </div>
      `).join('');
      setupScrollReveal();
    } catch {
      // Gallery is optional
    }
  }

  function openGalleryCapsule(title, content, date, emoji, status, username) {
    const modal = document.getElementById('capsuleModal');
    const content_el = document.getElementById('capsuleModalContent');

    if (status === 'sealed') {
      content_el.innerHTML = `
        <button class="modal-close" onclick="closeModal('capsuleModal')">&#10005;</button>
        <div style="font-size: 4rem; margin-bottom: 1rem;">&#128274;</div>
        <h3>${escapeHtml(title)}</h3>
        <p style="color: var(--muted); margin: 1rem 0;">这个胶囊还在封存中</p>
        <div style="color: var(--accent); margin-bottom: 1.5rem;">开启日期：${date}</div>
        <button class="btn btn-secondary" onclick="closeModal('capsuleModal')">关闭</button>
      `;
    } else {
      content_el.innerHTML = `
        <button class="modal-close" onclick="closeModal('capsuleModal')">&#10005;</button>
        <div style="font-size: 4rem; margin-bottom: 1rem;">${emoji}</div>
        <h3>${escapeHtml(title)}</h3>
        ${username ? `<p style="color: var(--muted); font-size: 0.85rem; margin-bottom: 0.5rem;">by ${escapeHtml(username)}</p>` : ''}
        <p style="color: var(--ink); margin: 1.5rem 0; line-height: 1.8; text-align: left; background: var(--surface); padding: 1.5rem; border-radius: 12px;">${escapeHtml(content)}</p>
        <div style="color: var(--accent); margin-bottom: 1.5rem;">开启日期：${date}</div>
        <button class="btn btn-primary" onclick="closeModal('capsuleModal')">关闭</button>
      `;
    }

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  window.openGalleryCapsule = openGalleryCapsule;

  // ===== PROFILE MODAL =====
  function showProfileModal() {
    const modal = document.getElementById('profileModal');
    const preview = document.getElementById('profileAvatarPreview');
    const usernameEl = document.getElementById('profileUsername');
    const emailEl = document.getElementById('profileEmail');

    if (currentUser.avatar) {
      preview.innerHTML = `<img src="${currentUser.avatar}" class="avatar-preview" alt="头像">`;
    } else {
      preview.innerHTML = `<div class="avatar-preview-placeholder">${currentUser.username[0].toUpperCase()}</div>`;
    }
    if (usernameEl) usernameEl.textContent = currentUser.username;
    if (emailEl) emailEl.textContent = currentUser.email || '';

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  window.showProfileModal = showProfileModal;

  async function uploadAvatar(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const result = await API.upload(file);
      if (result.url) {
        await API.put('/api/auth/avatar', { avatar: result.url });
        currentUser.avatar = result.url;
        updateNavForUser();
        showProfileModal();
        toast('头像已更新', 'success');
      }
    } catch (err) {
      toast('头像上传失败', 'error');
    }
  }
  window.uploadAvatar = uploadAvatar;

  // ===== MODALS =====
  function closeModal(id) {
    document.getElementById(id).classList.remove('active');
    document.body.style.overflow = '';
  }
  window.closeModal = closeModal;

  // Close modal on overlay click
  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-overlay') && e.target.classList.contains('active')) {
      e.target.classList.remove('active');
      document.body.style.overflow = '';
    }
  });

  // ===== TOAST =====
  function toast(message, type = '') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  // ===== UTILS =====
  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ===== SCROLL EFFECTS =====
  function setupScrollReveal() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) entry.target.classList.add('active');
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    document.querySelectorAll('.reveal:not(.active)').forEach(el => observer.observe(el));
  }

  function setupNavbar() {
    window.addEventListener('scroll', () => {
      document.getElementById('navbar').classList.toggle('scrolled', window.scrollY > 50);
    });
  }

  function scrollToSection(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }
  window.scrollToSection = scrollToSection;

  function handleCreateCapsule() {
    if (!token) {
      showAuth();
    } else {
      router.navigate('#/create');
    }
  }
  window.handleCreateCapsule = handleCreateCapsule;

  function goHome() {
    router.navigate('#/');
  }
  window.goHome = goHome;

  // Expose router globally for onclick handlers
  window.router = router;

  // ===== START =====
  init();
})();
