// Strich-Icons (24×24), eigene Zeichnungen
const P = {
  plus: 'M12 5v14M5 12h14',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  back: 'M15 5l-7 7 7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  close: 'M6 6l12 12M18 6L6 18',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  home: 'M4 11l8-7 8 7M6 10v10h12V10',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  pin: 'M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21zM12 12.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h5',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  locate: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  rec: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  stop: 'M7 7h10v10H7z',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  upload: 'M12 4v12M7 9l5-5 5 5M4 20h16',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.7-3.6 3.3-5.5 6.5-5.5s5.8 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .7 3.2 2.5 3.5 5.2',
  wallet: 'M4 7h15v13H4zM4 7l11-3v3M15 13.5h4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  chat: 'M4 5h16v11H9l-5 4z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  heart: 'M12 20s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.2-8 11-8 11z',
  // Kategorien
  food: 'M7 3v8M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 11v10M17.5 3C15 4.5 15 8 15 12h2.5v9',
  cafe: 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M12 3.5v2.5',
  beach: 'M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 0 4 0M3 21h7',
  sight: 'M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2.5 10L12 4l9.5 6z',
  view: 'M2.5 20l6.5-11 4 6.5 2.5-3.5 6 8zM16 7.5a2 2 0 1 0 0-.01',
  shop: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  act: 'M5 21V4M5 4h12l-2.5 4.5L17 13H5',
  nature: 'M5 20c0-9 6-15 15-15 0 9-6 15-14 15M5 20l7.5-7.5',
  hotel: 'M3 19V6M3 15h18v4M21 15v-2.5a3 3 0 0 0-3-3h-7V15M7 12.5a2 2 0 1 0 0-.01',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8h2.5A1.5 1.5 0 0 1 18 9.5V17a1.5 1.5 0 0 0 3 0V8l-3-3',
  super: 'M3 4h2.5l2.2 10.5h10.6L20.5 7H6.6M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01',
  parking: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10 17V7h3.5a3 3 0 0 1 0 6H10',
  pharmacy: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  other: 'M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z',
  car: 'M5 17H3.5v-4.5L6 7h12l2.5 5.5V17H19M5 17v2h3v-2M16 17v2h3v-2M5 17h14M3.5 12.5h17M7.5 14.5h.01M16.5 14.5h.01',
  bed: 'M3 19V6M3 15h18v4M21 15v-2.5a3 3 0 0 0-3-3h-7V15M7 12.5a2 2 0 1 0 0-.01'
};

export const ico = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || P.pin}"/></svg>`;

export const CATS = {
  food: { label: 'Restaurant', color: '#e4572e' },
  cafe: { label: 'Café & Bar', color: '#b5651d' },
  beach: { label: 'Strand', color: '#1597c9' },
  sight: { label: 'Sehenswürdigkeit', color: '#7a4fc9' },
  view: { label: 'Aussichtspunkt', color: '#1f8a83' },
  nature: { label: 'Natur & Wandern', color: '#3f8f2a' },
  act: { label: 'Aktivität', color: '#e09a12' },
  shop: { label: 'Shopping', color: '#cc3f78' },
  super: { label: 'Supermarkt', color: '#6b7f12' },
  hotel: { label: 'Hotel & Unterkunft', color: '#0b4f6c' },
  fuel: { label: 'Tankstelle', color: '#374fb0' },
  parking: { label: 'Parkplatz', color: '#2563eb' },
  pharmacy: { label: 'Apotheke', color: '#16a34a' },
  other: { label: 'Sonstiges', color: '#5c6f7e' }
};
export const HOTEL_COLOR = '#0b4f6c';

export const EXP_CATS = {
  food: 'Essen & Trinken', stay: 'Unterkunft', travel: 'Anreise & Transport', act: 'Aktivitäten & Eintritt', shop: 'Einkäufe & Souvenirs', other: 'Sonstiges'
};
export const MOODS = ['', 'Mies', 'Geht so', 'Gut', 'Sehr gut', 'Traumhaft'];
