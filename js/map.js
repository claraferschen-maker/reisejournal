// Karten mit Leaflet: Straßenkarte (CARTO/OpenStreetMap) und Satellit (Esri)
import { CATS, HOTEL_COLOR, ico } from './icons.js';
import { esc } from './util.js';

const L = window.L;

export function baseLayers() {
  return {
    Karte: L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 20, subdomains: 'abcd',
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>'
    }),
    Satellit: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: 'Bilder © Esri, Maxar, Earthstar Geographics'
    })
  };
}

export function makeMap(el, { center = [28.4, -14.0], zoom = 9, layers = true } = {}) {
  const m = L.map(el, { zoomControl: false, attributionControl: true, tap: true }).setView(center, zoom);
  const base = baseLayers();
  base.Karte.addTo(m);
  L.control.zoom({ position: 'topright' }).addTo(m);
  if (layers) m._rjLayers = L.control.layers(base, {}, { position: 'topright' }).addTo(m);
  m.attributionControl.setPrefix(false);
  return m;
}

export function pinIcon(cat, { wish = false, hotel = false, label = '' } = {}) {
  const color = hotel ? HOTEL_COLOR : (CATS[cat] || CATS.other).color;
  const icon = hotel ? 'bed' : (CATS[cat] ? cat : 'other');
  return L.divIcon({
    className: 'rj-pin-wrap',
    html: `<div class="rj-pin${wish ? ' wish' : ''}" style="--c:${color}"><span>${ico(icon)}</span></div>${label ? `<b class="rj-pin-label">${esc(label)}</b>` : ''}`,
    iconSize: [36, 44], iconAnchor: [18, 42], popupAnchor: [0, -38]
  });
}

export function photoIcon(url) {
  return L.divIcon({ className: 'rj-pin-wrap', html: `<div class="rj-photo-pin"><img src="${url}" alt=""></div>`, iconSize: [46, 46], iconAnchor: [23, 23] });
}

export function meIcon() {
  return L.divIcon({ className: 'rj-pin-wrap', html: '<div class="rj-me"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
}

export const ROUTE_COLORS = ['#ff5a36', '#0b79a8', '#d63384', '#e09a12', '#3f8f2a', '#7a4fc9'];
