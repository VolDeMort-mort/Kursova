import type { Store } from '../store/store';
import { el } from './dom';

const W = 320;
const H = 150;
const HISTORY = 60;
const ACCENT = '#1f6fb0';

function chart(title: string, label: string) {
  const canvas = el('canvas', { width: W, height: H, role: 'img', 'aria-label': label });
  return { canvas, card: el('section', { class: 'analytics-card' }, el('h3', {}, title), canvas) };
}

export function createAnalytics(host: HTMLElement, store: Store): () => boolean {
  const activity = chart('Активні об’єкти', 'Кількість об’єктів за останні оновлення');
  const rose = chart('Троянда напрямків', 'Розподіл курсів за 12 секторами');
  const signal = chart('Спектрограма', 'Демонстраційна інтенсивність за частотою та часом');
  const history: number[] = [];
  let lastFrame = 0;
  let signalFrame = 0;
  const overview = el('div', { class: 'analytics-content' }, activity.card, rose.card);
  const signalView = el('div', { class: 'analytics-content', hidden: true },
    el('p', { class: 'analytics-note' }, 'Синтетичний сигнал'), signal.card);

  function render() {
    if (host.hidden) return;
    if (!signalView.hidden) {
      const ctx = signal.canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < 32; y++) {
        const offset = signalFrame - y;
        const sweep = 28 + 14 * Math.sin(offset / 15);
        for (let x = 0; x < 64; x++) {
          const strength = Math.max(Math.exp(-((x - 12) ** 2) / 3),
            Math.exp(-((x - sweep) ** 2) / 6));
          ctx.fillStyle = `hsl(${215 - strength * 175} 76% ${15 + strength * 45}%)`;
          ctx.fillRect(2 + x * 4, 2 + y * 4, 4, 4);
        }
      }
      ctx.fillStyle = '#374957';
      ctx.font = '11px system-ui';
      ctx.fillText('Частота →', 2, 145);
      ctx.fillText('Час ↓', 269, 18);
      return;
    }

    const line = activity.canvas.getContext('2d')!;
    line.clearRect(0, 0, W, H);
    line.font = '11px system-ui';
    line.strokeStyle = '#d6dad2';
    line.fillStyle = '#374957';
    const max = Math.max(1, ...history);
    line.fillText(String(max), 0, 14);
    line.fillText('0', 0, 125);
    line.fillText('Оновлення →', 234, 145);
    line.strokeRect(24, 12, W - 32, 110);
    line.strokeStyle = ACCENT;
    line.lineWidth = 2;
    line.beginPath();
    history.forEach((count, index) => {
      const x = 24 + index * (W - 32) / (HISTORY - 1);
      const y = 122 - count * 108 / max;
      if (index === 0) line.moveTo(x, y);
      else line.lineTo(x, y);
    });
    line.stroke();

    const bins = Array<number>(12).fill(0);
    for (const object of store.objects()) {
      if (object.spd_kmh > 0 && Number.isFinite(object.hdg_deg)) {
        const heading = ((object.hdg_deg + 15) % 360 + 360) % 360;
        bins[Math.floor(heading / 30)]++;
      }
    }
    const polar = rose.canvas.getContext('2d')!;
    polar.clearRect(0, 0, W, H);
    polar.save();
    polar.translate(W / 2, H / 2);
    polar.strokeStyle = '#d6dad2';
    for (const radius of [17, 34, 51]) {
      polar.beginPath();
      polar.arc(0, 0, radius, 0, 2 * Math.PI);
      polar.stroke();
    }
    polar.fillStyle = ACCENT;
    const peak = Math.max(1, ...bins);
    bins.forEach((count, index) => {
      if (!count) return;
      const angle = (index * 30 - 90) * Math.PI / 180;
      polar.beginPath();
      polar.moveTo(0, 0);
      polar.arc(0, 0, 51 * count / peak, angle - 0.21, angle + 0.21);
      polar.fill();
    });
    polar.fillStyle = '#374957';
    polar.font = '11px system-ui';
    polar.fillText('Пн', -7, -57);
    polar.fillText('Пд', -7, 66);
    polar.fillText('Зх', -73, 4);
    polar.fillText('Сх', 57, 4);
    polar.restore();
    rose.canvas.setAttribute('aria-label', `Кількість об’єктів за секторами від півночі: ${bins.join(', ')}`);
  }

  const tabs = (['Огляд', 'Сигнал'] as const).map((label, index) => el('button', {
    type: 'button',
    class: 'tool-btn',
    'aria-pressed': String(index === 0),
    onclick: () => select(index === 1),
  }, label));
  function select(showSignal: boolean) {
    overview.hidden = showSignal;
    signalView.hidden = !showSignal;
    tabs.forEach((button, index) => {
      const selected = index === Number(showSignal);
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    render();
  }
  host.append(el('header', { class: 'analytics-head' }, el('h2', {}, 'Аналітика'),
    el('div', { class: 'tool-group', role: 'group', 'aria-label': 'Режим аналітики' }, ...tabs)), overview, signalView);
  select(false);
  store.subscribe(({ snapshot }) => {
    const time = store.lastMessageTime();
    if (snapshot) history.length = 0;
    if (time && (snapshot || time !== lastFrame)) {
      lastFrame = time;
      signalFrame++;
      history.push(store.objects().length);
      if (history.length > HISTORY) history.shift();
    }
    render();
  });
  return () => {
    host.hidden = !host.hidden;
    render();
    return !host.hidden;
  };
}
