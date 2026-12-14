(() => {
  const formatTime = (value) => new Date(value).toISOString().slice(11, 19);
  const clamp = (value) => Math.max(0, Math.min(1, value));

  class SeaDemoFeed {
    constructor(onChange) {
      this.onChange = onChange;
      this.tracks = new Map();
      this.events = [];
      this.btr = [];
      this.surfaceHistory = [];
      this.frameHistory = [];
      this.signal = [];
      this.charts = new Map();
      this.status = 'Підключення до симулятора…';
      this.paused = false;
      this.ready = false;
      const url = new URL('/ws/sea?seed=7&speed=10', location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      this.socket = new WebSocket(url);
      this.socket.addEventListener('message', ({ data }) => {
        let message;
        try {
          message = JSON.parse(data);
        } catch {
          return;
        }
        if (message && typeof message === 'object') this.receive(message);
      });
      this.socket.addEventListener('close', () => {
        this.status = 'Симулятор від’єднано';
        this.onChange();
      });
    }

    receive(message) {
      const now = performance.now();
      switch (message.type) {
        case 'hello':
          this.settings = message;
          break;
        case 'snapshot':
        case 'delta': {
          const snapshot = message.type === 'snapshot';
          if (snapshot) this.frameHistory = [];
          if (snapshot) {
            this.tracks.clear();
            this.events = [];
            this.threat = undefined;
          }
          const tracks = snapshot ? message.tracks : message.upsert;
          for (const track of tracks) {
            const previous = this.tracks.get(track.id);
            this.tracks.set(track.id, {
              track,
              from: previous ? this.position(previous, now) : track,
              started: now,
              received: now,
              history: previous ? [previous.track, ...previous.history].slice(0, 10) : [],
            });
          }
          for (const id of message.remove ?? []) this.tracks.delete(id);
          this.time = message.t;
          this.frameHistory = [...this.frameHistory, {
            time: Date.parse(message.t),
            count: this.tracks.size,
            interval: this.lastReceived === undefined || snapshot ? null : (now - this.lastReceived) / 1000,
          }].slice(-120);
          this.lastReceived = now;
          this.surfaceHistory = [...(snapshot ? [] : this.surfaceHistory), [...this.tracks.values()]
            .map(({ track }) => track)
            .filter((track) => track.layer === 'surface')
            .map(({ bearing_deg, aff }) => ({ bearing_deg, aff }))].slice(-120);
          this.ready = true;
          this.status = 'Серверний симулятор';
          break;
        }
        case 'event': {
          const event = {
            t: formatTime(message.t), kind: message.kind, obj: message.obj,
            sub: message.layer === 'subsurface', text: message.text,
          };
          this.events = [event, ...this.events].slice(0, 300);
          if (event.kind === 'threat') this.threat = { ...event, expires: now + 8000 };
          break;
        }
        case 'status':
          if (message.paused && !this.paused) this.pausedAt = now;
          if (!message.paused && this.paused && this.pausedAt !== undefined) {
            for (const sample of this.tracks.values()) sample.started += now - this.pausedAt;
            this.pausedAt = undefined;
            this.lastReceived = undefined;
          }
          this.paused = message.paused;
          break;
        case 'btr':
          this.btr = [...this.btr, ...message.rows].slice(-120);
          break;
        case 'doppler':
        case 'lofar':
          if (message.id !== this.selectedId) return;
          this.signalType = message.type;
          this.signal = [...(message.history ? [] : this.signal), ...(message.cols ?? message.rows)].slice(-120);
          break;
        default:
          return;
      }
      this.charts.clear();
      this.onChange();
    }

    position({ track, from, started }, now) {
      const progress = clamp((now - started) / 900);
      const arc = ((track.bearing_deg - from.bearing_deg + 540) % 360) - 180;
      return {
        bearing_deg: (from.bearing_deg + arc * progress + 360) % 360,
        range_km: from.range_km + (track.range_km - from.range_km) * progress,
      };
    }

    objects() {
      const now = this.pausedAt ?? performance.now();
      return [...this.tracks.values()].map((sample) => {
        const { track } = sample;
        const position = this.position(sample, now);
        const age = (Date.parse(this.time) - Date.parse(track.first_seen)) / 1000;
        return {
          id: track.id,
          aff: track.aff,
          type: track.kind_label,
          fr: track.layer === 'subsurface' ? 'sub' : 'surface',
          az: position.bearing_deg,
          km: position.range_km,
          hdg: track.hdg_deg,
          kn: track.spd_kn,
          ais: track.ais,
          depth: track.depth_m ? `${track.depth_m.join('–')} м` : undefined,
          label: `${track.id} · ${track.kind_label}`,
          mark: age >= 0 && age < 60 ? 'new' : undefined,
          history: sample.history,
          span: track.range_span_km,
          depthRange: track.depth_m,
          analysis: track.analysis,
        };
      });
    }

    togglePause() {
      if (this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: this.paused ? 'resume' : 'pause' }));
      }
    }

    select(id) {
      if (id === this.selectedId) return;
      this.selectedId = id;
      this.signal = [];
      this.signalType = undefined;
      this.charts.clear();
      if (this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'select', id }));
      }
    }

    close() {
      this.socket.close();
    }

    chart(tab) {
      if (tab === 'freshness') {
        const second = Math.floor(performance.now() / 1000);
        if (this.freshnessSecond !== second) {
          this.charts.delete(tab);
          this.freshnessSecond = second;
        }
      }
      if (!this.charts.has(tab)) this.charts.set(tab, window.renderSeaChart(this, tab));
      return this.charts.get(tab);
    }
  }

  window.SeaDemoFeed = SeaDemoFeed;
})();
