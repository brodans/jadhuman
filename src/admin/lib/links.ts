import { useCallback, type MouseEvent } from 'react';
import { useAppContext } from '../../context/AppContext';
import { ADMIN_PAGES, type AdminTab } from '../data/menu';

/** Alamat halaman di web admin Jathilan dan padanannya di JADHUMAN. */
const SOURCES: Record<string, AdminTab> = {
  '/dashboard': 'tabDashboardAdmin',
  '/master/pegawai': 'tabMasterPegawai',
  '/master/instansi': 'tabMasterInstansi',
  '/absensi/log-unor': 'tabLogPresensiAsn',
  '/absensi/ijin-cuti-pegawai': 'tabIzinPenugasanAdmin',
  '/absensi/manual': 'tabKehadiranKegiatan',
  '/absensi/daftar-absen-manual': 'tabPersetujuanKegiatan',
  '/absensi/dispensasi-presensi': 'tabKendalaPresensi',
  '/absensi/daftar-absen-dispensasi': 'tabDaftarKendala',
  '/absensi/tukin-pegawai': 'tabKendalaProduktivitas',
  '/absensi/daftar-tukin-pegawai': 'tabVerifikasiKinerja',
  '/system/setting-tupoksi': 'tabSettingTupoksi',
  '/absensi/skor-skp': 'tabSkorSkp',
  '/absensi/skor-hukuman': 'tabSkorHukumanDisiplin',
  '/absensi/jenis-roster': 'tabJenisShift',
  '/absensi/roster': 'tabRoster',
  '/absensi/role-jam-kerja': 'tabRoleJamKerja',
  '/absensi/setting-hari-libur': 'tabHariLibur',
  '/absensi/posting': 'tabPosting',
  '/report/rekap-kehadiran-per-asn': 'tabRekapKehadiranAsn',
  '/report/tukin-perpegawai': 'tabRekapProduktivitasAsn',
  '/report/rekap-kehadiran-instansi': 'tabRekapKehadiranInstansi',
  '/report/rekap-kecurangan': 'tabRekapKecurangan',
  '/report/detail-waktu': 'tabRekapDetailWaktu',
  '/report/prosentase-disiplin-kerja': 'tabProsentaseDisiplin',
  '/report/prosentase-produktivitas': 'tabProsentaseProduktivitas',
  '/report/laporan-pembayaran-tpp': 'tabPembayaranTpp',
  '/report/laporan-pembayaran-tpp-all': 'tabPembayaranSemua',
};

export type AdminLink = { href: string; onClick: (event: MouseEvent) => void };

export function openPath(href: string) {
  window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** Ubah alamat dari server menjadi tautan JADHUMAN; null bila halamannya tidak ada atau tidak diizinkan. */
export function useAdminLink(): (source?: string) => AdminLink | null {
  const { userRole, tabPermissions } = useAppContext();
  return useCallback(source => {
    if (!source) return null;
    const url = new URL(source, window.location.origin);
    const path = url.pathname.replace(/^\/web-new(?=\/)/, '').replace(/\/+$/, '');
    const form = path.endsWith('/form');
    const tab = SOURCES[form ? path.slice(0, -5) : path];
    if (!tab || !(userRole === 'admin' || tabPermissions[tab] === true)) return null;
    if (form) url.searchParams.set('form', '1');
    const query = url.searchParams.toString();
    const href = ADMIN_PAGES[tab].path + (query ? `?${query}` : '');
    return {
      href,
      onClick: event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
        event.preventDefault();
        openPath(href);
      },
    };
  }, [userRole, tabPermissions]);
}
