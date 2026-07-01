/**
 * Mock API — Client-side backend simulation for static hosting
 * Intercepts all /api/* fetch calls and uses localStorage for persistence
 */
(function() {
  'use strict';

  const DB = {
    getUsers() { return JSON.parse(localStorage.getItem('mc_users') || '[]'); },
    saveUsers(u) { localStorage.setItem('mc_users', JSON.stringify(u)); },
    getCapsules() { return JSON.parse(localStorage.getItem('mc_capsules') || '[]'); },
    saveCapsules(c) { localStorage.setItem('mc_capsules', JSON.stringify(c)); },
    getShares() { return JSON.parse(localStorage.getItem('mc_shares') || '[]'); },
    saveShares(s) { localStorage.setItem('mc_shares', JSON.stringify(s)); },
    getNextId(items) { return items.length > 0 ? Math.max(...items.map(i => i.id || 0)) + 1 : 1; }
  };

  function genToken(userId) {
    return btoa(userId + ':' + Date.now() + ':' + Math.random().toString(36).slice(2));
  }

  function getUserFromToken(token) {
    if (!token) return null;
    try {
      const parts = atob(token).split(':');
      const userId = parseInt(parts[0]);
      return DB.getUsers().find(u => u.id === userId) || null;
    } catch { return null; }
  }

  function getCapsuleStatus(capsule) {
    if (capsule.status === 'opened') return 'opened';
    const openDate = new Date(capsule.open_date);
    const now = new Date();
    return now >= openDate ? 'ready' : 'sealed';
  }

  // AI visual: pick gradient colors based on emotion/content keywords
  const VISUAL_THEMES = [
    { theme: '温暖时光', color1: '#ff9a56', color2: '#ff6a88' },
    { theme: '星辰大海', color1: '#667eea', color2: '#764ba2' },
    { theme: '春日花开', color1: '#f093fb', color2: '#f5576c' },
    { theme: '晨曦微光', color1: '#f6d365', color2: '#fda085' },
    { theme: '碧波荡漾', color1: '#43e97b', color2: '#38f9d7' },
    { theme: '暮色苍茫', color1: '#fa709a', color2: '#fee140' },
    { theme: '极光之夜', color1: '#a18cd1', color2: '#fbc2eb' },
    { theme: '琥珀流光', color1: '#ffecd2', color2: '#fcb69f' },
  ];

  function generateVisual(title, content, emotion) {
    const text = (title + content + emotion).toLowerCase();
    let idx = text.charCodeAt(0) % VISUAL_THEMES.length;
    if (text.includes('爱') || text.includes('感动')) idx = 0;
    else if (text.includes('梦') || text.includes('星')) idx = 1;
    else if (text.includes('春') || text.includes('花')) idx = 2;
    else if (text.includes('早') || text.includes('晨')) idx = 3;
    else if (text.includes('海') || text.includes('水')) idx = 4;
    return VISUAL_THEMES[idx];
  }

  // Build response
  function ok(data) {
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function err(code, msg) {
    return new Response(JSON.stringify({ error: msg }), {
      status: code,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Main router
  async function handleApi(url, options) {
    const method = (options.method || 'GET').toUpperCase();
    const path = url.pathname;
    const body = options.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : {};
    const authHeader = (options.headers && options.headers.Authorization) || '';
    const token = authHeader.replace('Bearer ', '');
    const user = getUserFromToken(token);

    // ===== AUTH =====
    if (path === '/api/auth/register' && method === 'POST') {
      const { username, email, password } = body;
      const users = DB.getUsers();
      if (users.find(u => u.email === email)) return err(409, '该邮箱已被注册');
      const newUser = { id: DB.getNextId(users), username, email, password: btoa(password), avatar: '', created_at: new Date().toISOString() };
      users.push(newUser);
      DB.saveUsers(users);
      const t = genToken(newUser.id);
      return ok({ token: t, user: { id: newUser.id, username: newUser.username, email: newUser.email, avatar: newUser.avatar } });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const { email, password } = body;
      const users = DB.getUsers();
      const u = users.find(x => x.email === email && x.password === btoa(password));
      if (!u) return err(401, '邮箱或密码错误');
      const t = genToken(u.id);
      return ok({ token: t, user: { id: u.id, username: u.username, email: u.email, avatar: u.avatar } });
    }

    if (path === '/api/auth/me' && method === 'GET') {
      if (!user) return err(401, '未登录');
      return ok({ user: { id: user.id, username: user.username, email: user.email, avatar: user.avatar } });
    }

    if (path === '/api/auth/avatar' && method === 'PUT') {
      if (!user) return err(401, '未登录');
      user.avatar = body.avatar;
      const users = DB.getUsers();
      const idx = users.findIndex(u => u.id === user.id);
      users[idx] = user;
      DB.saveUsers(users);
      return ok({ success: true });
    }

    // ===== CAPSULES =====
    if (path === '/api/capsules' && method === 'POST') {
      if (!user) return err(401, '未登录');
      const capsules = DB.getCapsules();
      const c = {
        id: DB.getNextId(capsules),
        user_id: user.id,
        title: body.title,
        content: body.content,
        emotion: body.emotion,
        open_date: body.open_date,
        images: body.images || [],
        tags: body.tags || [],
        voice_url: body.voice_url || '',
        unlock_type: body.unlock_type || 'date',
        unlock_password: body.unlock_password ? btoa(body.unlock_password) : '',
        unlock_question: body.unlock_question || '',
        unlock_answer: body.unlock_answer ? btoa(body.unlock_answer) : '',
        ai_visual: body.ai_visual || '',
        is_public: false,
        status: 'sealed',
        created_at: new Date().toISOString()
      };
      capsules.push(c);
      DB.saveCapsules(capsules);
      return ok({ capsule: c });
    }

    if (path === '/api/capsules/stats' && method === 'GET') {
      if (!user) return err(401, '未登录');
      const all = DB.getCapsules().filter(c => c.user_id === user.id);
      const stats = { total: all.length, sealed: 0, ready: 0, opened: 0 };
      all.forEach(c => { stats[getCapsuleStatus(c)]++; });
      return ok(stats);
    }

    if (path === '/api/capsules' && method === 'GET') {
      if (!user) return err(401, '未登录');
      let all = DB.getCapsules().filter(c => c.user_id === user.id);
      const q = url.searchParams.get('q');
      const emotion = url.searchParams.get('emotion');
      const status = url.searchParams.get('status');
      if (q) all = all.filter(c => c.title.includes(q) || c.content.includes(q));
      if (emotion) all = all.filter(c => c.emotion === emotion);
      if (status) all = all.filter(c => getCapsuleStatus(c) === status);
      const page = parseInt(url.searchParams.get('page') || '1');
      const limit = parseInt(url.searchParams.get('limit') || '12');
      const start = (page - 1) * limit;
      const paged = all.slice(start, start + limit).map(c => ({ ...c, status: getCapsuleStatus(c) }));
      return ok({ capsules: paged, total: all.length, totalPages: Math.ceil(all.length / limit) });
    }

    const capMatch = path.match(/^\/api\/capsules\/(\d+)$/);
    if (capMatch) {
      const id = parseInt(capMatch[1]);
      const capsules = DB.getCapsules();
      const c = capsules.find(x => x.id === id);
      if (!c) return err(404, '胶囊不存在');

      if (method === 'GET') {
        if (!user || c.user_id !== user.id) return err(403, '无权访问');
        const status = getCapsuleStatus(c);
        const canOpen = status !== 'sealed';
        return ok({ capsule: { ...c, status, canOpen, unlock_password: c.unlock_password ? '••••••' : '', unlock_answer: c.unlock_answer ? '••••••' : '' } });
      }

      if (method === 'PUT') {
        if (!user || c.user_id !== user.id) return err(403, '无权操作');
        Object.assign(c, {
          title: body.title, content: body.content, emotion: body.emotion,
          open_date: body.open_date, images: body.images || [], tags: body.tags || [],
          voice_url: body.voice_url || '', ai_visual: body.ai_visual || '',
          unlock_type: body.unlock_type || 'date',
          unlock_password: body.unlock_password ? btoa(body.unlock_password) : c.unlock_password,
          unlock_question: body.unlock_question || c.unlock_question,
          unlock_answer: body.unlock_answer ? btoa(body.unlock_answer) : c.unlock_answer
        });
        DB.saveCapsules(capsules);
        return ok({ success: true });
      }

      if (method === 'DELETE') {
        if (!user || c.user_id !== user.id) return err(403, '无权操作');
        DB.saveCapsules(capsules.filter(x => x.id !== id));
        return ok({ success: true });
      }
    }

    const openMatch = path.match(/^\/api\/capsules\/(\d+)\/open$/);
    if (openMatch && method === 'POST') {
      if (!user) return err(401, '未登录');
      const id = parseInt(openMatch[1]);
      const capsules = DB.getCapsules();
      const c = capsules.find(x => x.id === id);
      if (!c) return err(404, '胶囊不存在');
      if (c.user_id !== user.id) return err(403, '无权操作');
      c.status = 'opened';
      DB.saveCapsules(capsules);
      return ok({ success: true });
    }

    const unlockMatch = path.match(/^\/api\/capsules\/(\d+)\/unlock$/);
    if (unlockMatch && method === 'POST') {
      if (!user) return err(401, '未登录');
      const id = parseInt(unlockMatch[1]);
      const capsules = DB.getCapsules();
      const c = capsules.find(x => x.id === id);
      if (!c) return err(404, '胶囊不存在');
      if (c.unlock_type === 'password') {
        if (btoa(body.password || '') !== c.unlock_password) return err(403, '密码错误');
      } else if (c.unlock_type === 'question') {
        if (btoa(body.answer || '').toLowerCase() !== (c.unlock_answer || '').toLowerCase()) return err(403, '回答错误');
      }
      c.status = 'opened';
      DB.saveCapsules(capsules);
      return ok({ success: true });
    }

    const pubMatch = path.match(/^\/api\/capsules\/(\d+)\/public$/);
    if (pubMatch && method === 'PUT') {
      if (!user) return err(401, '未登录');
      const id = parseInt(pubMatch[1]);
      const capsules = DB.getCapsules();
      const c = capsules.find(x => x.id === id);
      if (!c) return err(404, '胶囊不存在');
      if (c.user_id !== user.id) return err(403, '无权操作');
      c.is_public = body.is_public;
      DB.saveCapsules(capsules);
      return ok({ success: true });
    }

    const shareMatch = path.match(/^\/api\/capsules\/(\d+)\/share$/);
    if (shareMatch && method === 'POST') {
      if (!user) return err(401, '未登录');
      const id = parseInt(shareMatch[1]);
      const capsules = DB.getCapsules();
      const c = capsules.find(x => x.id === id);
      if (!c) return err(404, '胶囊不存在');
      if (c.user_id !== user.id) return err(403, '无权操作');
      const shares = DB.getShares();
      if (body.username) {
        const targetUser = DB.getUsers().find(u => u.username === body.username);
        if (!targetUser) return err(404, '用户不存在');
        const share = { id: DB.getNextId(shares), capsule_id: id, token: btoa(id + ':' + Date.now()), to_user_id: targetUser.id, from_user_id: user.id, message: body.message || '', created_at: new Date().toISOString() };
        shares.push(share);
        DB.saveShares(shares);
        return ok({ share });
      } else {
        const share = { id: DB.getNextId(shares), capsule_id: id, token: btoa(id + ':' + Date.now() + ':public'), to_user_id: null, from_user_id: user.id, message: '', created_at: new Date().toISOString() };
        shares.push(share);
        DB.saveShares(shares);
        return ok({ share });
      }
    }

    // ===== GALLERY =====
    if (path === '/api/gallery' && method === 'GET') {
      const all = DB.getCapsules().filter(c => c.is_public);
      const users = DB.getUsers();
      const result = all.map(c => {
        const u = users.find(x => x.id === c.user_id);
        return { title: c.title, content: c.content, open_date: c.open_date, emotion: c.emotion, status: getCapsuleStatus(c), shared_by_username: u ? u.username : '' };
      });
      return ok({ capsules: result });
    }

    // ===== SHARED =====
    const sharedMatch = path.match(/^\/api\/shared\/(.+)$/);
    if (sharedMatch && method === 'GET') {
      const token = sharedMatch[1];
      const shares = DB.getShares();
      const share = shares.find(s => s.token === token);
      if (!share) return err(404, '分享链接无效或已过期');
      const c = DB.getCapsules().find(x => x.id === share.capsule_id);
      if (!c) return err(404, '胶囊不存在');
      const u = DB.getUsers().find(x => x.id === c.user_id);
      const status = getCapsuleStatus(c);
      return ok({ capsule: { ...c, status, canOpen: status !== 'sealed', shared_by_username: u ? u.username : '' }, share });
    }

    // ===== UPLOAD =====
    if (path === '/api/upload' && method === 'POST') {
      if (!user) return err(401, '未登录');
      // FormData upload - convert file to data URL
      const formData = options.body;
      if (formData instanceof FormData) {
        const file = formData.get('file');
        if (file) {
          const dataUrl = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(file);
          });
          return ok({ url: dataUrl });
        }
      }
      return err(400, '未找到文件');
    }

    // ===== AI VISUAL =====
    if (path === '/api/ai/visual' && method === 'POST') {
      if (!user) return err(401, '未登录');
      const visual = generateVisual(body.title || '', body.content || '', body.emotion || '');
      return ok({ visual });
    }

    return err(404, 'API not found: ' + path);
  }

  // Override fetch
  const originalFetch = window.fetch;
  window.fetch = async function(input, options) {
    const url = new URL(input, window.location.origin);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(url, options || {});
      } catch (e) {
        console.error('[MockAPI] Error:', e);
        return err(500, e.message);
      }
    }
    return originalFetch.call(this, input, options);
  };

  console.log('[MockAPI] Client-side backend initialized (localStorage mode)');
})();
