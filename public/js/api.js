/**
 * API Helper Module
 * Handles all HTTP requests to the backend
 */
(function() {
  const API = {
    async request(url, options = {}) {
      const token = localStorage.getItem('mc_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '请求失败');
      return data;
    },

    get(url) {
      return API.request(url);
    },

    post(url, body) {
      return API.request(url, { method: 'POST', body: JSON.stringify(body) });
    },

    put(url, body) {
      return API.request(url, { method: 'PUT', body: JSON.stringify(body) });
    },

    delete(url) {
      return API.request(url, { method: 'DELETE' });
    },

    async upload(file) {
      const token = localStorage.getItem('mc_token');
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '上传失败');
      return data;
    }
  };

  window.App = window.App || {};
  window.App.API = API;
})();
