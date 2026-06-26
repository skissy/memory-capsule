/**
 * Hash Router Module
 * Simple hash-based SPA router with pattern matching
 */
(function() {
  class Router {
    constructor() {
      this.routes = [];
      this.fallback = null;
      window.addEventListener('hashchange', () => this._resolve());
    }

    /**
     * Register a route
     * @param {string} pattern - Route pattern like '/capsule/:id'
     * @param {Function} handler - Callback function(params, queryParams)
     */
    on(pattern, handler) {
      this.routes.push({ pattern, handler });
      return this;
    }

    /**
     * Set fallback handler for unmatched routes
     */
    otherwise(handler) {
      this.fallback = handler;
      return this;
    }

    /**
     * Navigate to a new hash
     */
    navigate(hash) {
      if (hash && !hash.startsWith('#')) hash = '#' + hash;
      window.location.hash = hash || '#';
    }

    /**
     * Get current route info
     */
    current() {
      const hash = window.location.hash.slice(1) || '/';
      return this._matchRoute(hash);
    }

    /**
     * Start listening and resolve initial route
     */
    start() {
      this._resolve();
    }

    _resolve() {
      const hash = window.location.hash.slice(1) || '/';
      const matched = this._matchRoute(hash);

      if (matched) {
        matched.handler(matched.params, matched.query);
      } else if (this.fallback) {
        this.fallback(hash);
      }
    }

    _matchRoute(path) {
      const [pathname, querystring] = path.split('?');
      const query = {};
      if (querystring) {
        querystring.split('&').forEach(pair => {
          const [key, value] = pair.split('=');
          query[decodeURIComponent(key)] = decodeURIComponent(value || '');
        });
      }

      for (const route of this.routes) {
        const params = this._match(route.pattern, pathname);
        if (params !== null) {
          return { handler: route.handler, params, query };
        }
      }
      return null;
    }

    _match(pattern, path) {
      // Handle optional trailing slash
      const normalizedPath = path.endsWith('/') && path.length > 1
        ? path.slice(0, -1)
        : path;
      const normalizedPattern = pattern.endsWith('/') && pattern.length > 1
        ? pattern.slice(0, -1)
        : pattern;

      const patternParts = normalizedPattern.split('/');
      const pathParts = normalizedPath.split('/');

      if (patternParts.length !== pathParts.length) return null;

      const params = {};
      for (let i = 0; i < patternParts.length; i++) {
        if (patternParts[i].startsWith(':')) {
          params[patternParts[i].slice(1)] = pathParts[i];
        } else if (patternParts[i] !== pathParts[i]) {
          return null;
        }
      }
      return params;
    }
  }

  window.App = window.App || {};
  window.App.Router = Router;
})();
