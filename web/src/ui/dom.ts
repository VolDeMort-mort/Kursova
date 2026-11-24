type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | EventListener | undefined>;

/**
 * Мінімальний конструктор DOM. Ключі на `on` додають обробники, `class` задає className,
 * булеві значення вмикають атрибути. Текстові дочірні елементи вставляються як текст (ніколи як HTML).
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = String(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

/** Вбудована SVG-іконка з довіреної статичної розмітки (лише константи з цього файлу). */
export function icon(name: keyof typeof ICONS): SVGElement {
  const t = document.createElement('template');
  t.innerHTML = ICONS[name];
  return t.content.firstElementChild as SVGElement;
}

const svg = (body: string, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
  `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS = {
  search: svg('<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path>'),
  home: svg('<path d="M3 11l9-7 9 7"></path><path d="M5 10v10h14V10"></path>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"></path>', 16),
};

/** ГГ:ХХ:СС (UTC) з epoch ms або ISO-рядка. */
export function hhmmss(t: number | string): string {
  const ms = typeof t === 'number' ? t : Date.parse(t);
  if (!ms || Number.isNaN(ms)) return '--:--:--';
  return new Date(ms).toISOString().slice(11, 19);
}
