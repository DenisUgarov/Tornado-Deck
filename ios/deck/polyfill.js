/* Недостающее в браузере Kindle (Chromium 80 урезан): Tornado Deck пользуется этим. ES5. */
(function () {
  if (!Promise.allSettled) Promise.allSettled = function (a) {
    return Promise.all([].slice.call(a).map(function (p) {
      return Promise.resolve(p).then(function (v) { return { status: 'fulfilled', value: v }; }, function (e) { return { status: 'rejected', reason: e }; });
    }));
  };
  if (!Promise.any) Promise.any = function (a) {
    return new Promise(function (ok, no) { var n = 0, L = [].slice.call(a); if (!L.length) no(new Error('все отклонены'));
      L.forEach(function (p) { Promise.resolve(p).then(ok, function () { if (++n === L.length) no(new Error('все отклонены')); }); }); });
  };
  if (!Object.fromEntries) Object.fromEntries = function (it) { var o = {}; Array.from(it).forEach(function (kv) { o[kv[0]] = kv[1]; }); return o; };
  if (!String.prototype.replaceAll) String.prototype.replaceAll = function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(typeof b === 'function' ? b(a) : b); };
  function at(i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; }
  if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { value: at, configurable: true, writable: true });
  if (!String.prototype.at) Object.defineProperty(String.prototype, 'at', { value: at, configurable: true, writable: true });
  if (!Array.prototype.flat) Object.defineProperty(Array.prototype, 'flat', { configurable: true, writable: true, value: function (d) {
    d = d === undefined ? 1 : d; return d < 1 ? this.slice() : this.reduce(function (r, x) { return r.concat(Array.isArray(x) ? x.flat(d - 1) : x); }, []); } });
  if (!Array.prototype.flatMap) Object.defineProperty(Array.prototype, 'flatMap', { configurable: true, writable: true, value: function (f, t) { return this.map(f, t).flat(1); } });
  if (!Object.hasOwn) Object.hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  if (typeof globalThis === 'undefined') window.globalThis = window;
})();
