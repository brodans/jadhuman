import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { listRows } from '../lib/api';
import { toastError } from '../lib/feedback';
import { fillPath, formatDate, isEmpty } from '../lib/format';
import { attachmentSources, fetchAttachment } from '../lib/lampiran';
import type { Row, RowMap } from '../types';
import Icon from './Icon';
import { Modal } from './ui';

type Props = { map: RowMap; row: Row | null; filters: Row; onClose: () => void };

const PIN = L.icon({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41] });
const LAYERS: [string, string, string][] = [
  ['OpenStreetMap', 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'],
  ['Satellite | ESRI', 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 'Tiles &copy; Esri'],
];
const validCoordinate = (value: unknown, limit: number) => !isEmpty(value) && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit;

function factTable(facts: [string, unknown][]) {
  const table = document.createElement('table');
  for (const [label, value] of facts) {
    const line = table.insertRow();
    const head = document.createElement('th');
    head.textContent = label;
    line.append(head);
    line.insertCell().textContent = isEmpty(value) ? '-' : String(value);
  }
  return table;
}

/** Isi popup dibuat dengan textContent agar data dari server tidak dibaca sebagai HTML. */
function popup(group: Row[], timeLabel: string, signal: AbortSignal) {
  const first = group[0];
  const box = document.createElement('div');
  box.className = 'peta-popup';
  const facts: [string, unknown][] = [['NIP', first.nip], ['Nama', first.namaPegawai], ['Instansi', first.instansi], ['Unit Kerja', first.unor], ['Lokasi', first.lokasi]];
  if ('alamat' in first) facts.push(['Alamat', first.alamat]);
  if (first.sumberKoordinat) facts.push(['Sumber Koordinat', first.sumberKoordinat === 'perangkat' ? 'GPS perangkat' : Number(first.radius) > 0 ? `Titik lokasi presensi (radius ${Number(first.radius)} m)` : 'Titik lokasi presensi']);
  facts.push(['Latitude', Number(first.latitude)], ['Longitude', Number(first.longitude)]);
  box.append(factTable(facts));
  for (const item of group) {
    const log = document.createElement('div');
    log.className = 'peta-log';
    const sources = attachmentSources(item.lampiran, true);
    if (sources.length) {
      const frame = document.createElement('div');
      frame.className = 'peta-foto';
      frame.textContent = 'Memuat foto...';
      log.append(frame);
      fetchAttachment(sources, signal).then(file => {
        const image = document.createElement('img');
        image.src = file.url;
        image.alt = String(item.namaPegawai || 'Foto');
        signal.addEventListener('abort', () => URL.revokeObjectURL(file.url));
        frame.replaceChildren(image);
      }, () => { frame.textContent = 'Foto tidak dapat dimuat'; });
    }
    log.append(factTable([[timeLabel, formatDate(item.tanggal, true)], ['Keterangan', item.keterangan]]));
    box.append(log);
  }
  return box;
}

export default function MapModal({ map, row, filters, onClose }: Props) {
  const title = row ? [map.title, row.namaPegawai ?? row.nama, formatDate(row.tanggal ?? row.tglMulai)].filter(Boolean).join(' · ') : map.title;
  return <Modal open={!!row} title={title} size="full" onClose={onClose}>{row && <MapBody map={map} row={row} filters={filters} onClose={onClose} />}</Modal>;
}

function MapBody({ map, row, filters, onClose }: Props & { row: Row }) {
  const [points, setPoints] = useState<Row[] | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    let active = true;
    const params = {
      ...Object.fromEntries(Object.entries(map.rowParams || {}).map(([param, key]) => [param, row[key] ?? ''])),
      ...Object.fromEntries((map.filterParams || []).map(key => [key, filters[key] ?? ''])),
    };
    listRows(fillPath(map.endpoint, row), params).then(
      result => { if (active) setPoints(result.items.filter(item => validCoordinate(item.latitude, 90) && validCoordinate(item.longitude, 180))); },
      error => { if (active) { toastError(error); closeRef.current(); } },
    );
    return () => { active = false; };
    // Peta memotret satu baris; penyaring tidak berubah selama jendela terbuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, row]);

  useEffect(() => {
    if (!points?.length || !boxRef.current) return;
    const controller = new AbortController();
    const view = L.map(boxRef.current, { zoomControl: true });
    const layers = LAYERS.map(([name, url, attribution]) => [name, L.tileLayer(url, { attribution, maxZoom: 19 })] as const);
    layers[0][1].addTo(view);
    L.control.layers(Object.fromEntries(layers)).addTo(view);
    const groups = new Map<string, Row[]>();
    for (const point of points) {
      const key = `${Number(point.latitude)},${Number(point.longitude)}`;
      groups.set(key, [...(groups.get(key) || []), point]);
    }
    const markers = [...groups.values()].map(group => {
      const first = group[0];
      const at: L.LatLngTuple = [Number(first.latitude), Number(first.longitude)];
      if (first.sumberKoordinat !== 'perangkat' && Number(first.radius) > 0) L.circle(at, { radius: Number(first.radius), color: '#2563eb', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(view);
      const tip = document.createElement('span');
      tip.textContent = [first.namaPegawai, group.map(item => String(item.tanggal || '').slice(11, 16)).filter(Boolean).join(', ')].filter(Boolean).join(' · ');
      return L.marker(at, { icon: PIN }).bindTooltip(tip).bindPopup(() => popup(group, map.timeLabel || 'Waktu Presensi', controller.signal), { maxWidth: 520, minWidth: 280, maxHeight: 420 }).addTo(view);
    });
    const bounds = L.latLngBounds(markers.map(marker => marker.getLatLng()));
    if (markers.length === 1) view.setView(bounds.getCenter(), 17);
    else view.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 });
    const timer = window.setTimeout(() => view.invalidateSize(), 250);
    return () => { window.clearTimeout(timer); controller.abort(); view.remove(); };
  }, [points, map.timeLabel]);

  if (!points) return <div className="flex h-[60vh] items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Icon name="loading" size="lg" /> Memuat peta...</div>;
  if (!points.length) return <div className="flex h-[40vh] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-slate-500 dark:text-slate-400"><Icon name="map-marker-off-outline" size="lg" /> {map.emptyText || 'Tidak ada log presensi berkoordinat pada tanggal ini'}</div>;
  return <div ref={boxRef} className="isolate h-[calc(100vh-11rem)] min-h-80 w-full overflow-hidden rounded-xl" />;
}
