// The manager's Settings, shared with every audience screen.
// With serve.py they go through /api/settings (works across devices);
// on any other static server they fall back to localStorage (tabs of one browser).
const KEY = 'panelmindmap.settings';

export class SettingsStore {
  constructor(defaults) {
    this.settings = structuredClone(defaults);
    this.listeners = [];
    this.mode = 'local';
    this.version = 0;
  }

  async init() {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (res.ok) {
        this.mode = 'server';
        const { settings, version } = await res.json();
        if (settings) this.settings = { ...this.settings, ...settings };
        this.version = version || 0;
      }
    } catch { /* static server: local mode */ }
    if (this.mode === 'local') {
      const saved = localStorage.getItem(KEY);
      if (saved) try { this.settings = { ...this.settings, ...JSON.parse(saved) }; } catch {}
      window.addEventListener('storage', e => {
        if (e.key !== KEY || !e.newValue) return;
        this.settings = { ...this.settings, ...JSON.parse(e.newValue) };
        this.emit();
      });
    } else {
      setInterval(() => this.poll(), 1500);
    }
    return this.settings;
  }

  async poll() {
    try {
      const res = await fetch('/api/settings?v=' + this.version, { cache: 'no-store' });
      if (!res.ok) return;
      const { settings, version } = await res.json();
      if (version !== this.version && settings) {
        this.version = version;
        this.settings = { ...this.settings, ...settings };
        this.emit();
      }
    } catch {}
  }

  get() { return this.settings; }

  async update(patch) {
    this.settings = { ...this.settings, ...patch };
    this.emit();
    if (this.mode === 'server') {
      try {
        const res = await fetch('/api/settings', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.settings),
        });
        if (res.ok) this.version = (await res.json()).version;
      } catch {}
    } else {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    }
  }

  onChange(cb) { this.listeners.push(cb); }
  emit() { this.listeners.forEach(cb => cb(this.settings)); }
}
