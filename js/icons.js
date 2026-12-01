// アプリ内のアイコン。すべて細い線(1.5px)・24pxの枠でそろえる。
const paths = {
  home: '<path d="M4 10.5 12 4l8 6.5"/><path d="M6 9v10.5h12V9"/><path d="M10 19.5v-5h4v5"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  note: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10.5h6M9 14h6M9 17.5h3.5"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M14.5 4.5 19.5 9.5"/><path d="M16.5 6.5 12 11l-4-1-2 2 6 6 2-2-1-4 4.5-4.5"/><path d="M9 15l-4.5 4.5"/>',
  place: '<path d="M12 20.5s6.5-5.8 6.5-11a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11 6.5 11z"/><circle cx="12" cy="9.5" r="2.25"/>',
  chevronL: '<path d="M14.5 6 8.5 12l6 6"/>',
  chevronR: '<path d="M9.5 6l6 6-6 6"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M7 11H5.5v9.5h13V11H17"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  chart: '<path d="M4 20h16"/><path d="M7 20v-6M12 20V8M17 20v-9"/>',
  // スタンプ用の観覧車(アプリのアイコンと同じ形を細い線で)
  ferris:
    '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="1"/>' +
    '<path d="M12 3v14M5 10h14M7.05 5.05l9.9 9.9M16.95 5.05l-9.9 9.9"/>' +
    '<path d="M12 10 8.5 21M12 10l3.5 11M6.5 21h11"/>',
};

export function icon(name, extraClass = '') {
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}
