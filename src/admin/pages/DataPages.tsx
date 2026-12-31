import { lazy, type ComponentType } from 'react';
import DataPage from '../components/DataPage';
import * as defs from '../data/definitions';
import type { PageDef } from '../types';
import { PEGAWAI_IMPORT } from '../data/pegawaiImport';
import { SkorHukumanPage, SkorSkpPage } from './ScoreBoard';

const page = (def: PageDef): ComponentType => () => <DataPage def={def} />;

const evidence = () => import('../forms/EvidenceForm');
const DELETE_NOTE = 'Catatannya dihapus dari server dan tidak lagi dihitung dalam presensi.';

export const MasterPegawai = page({
  ...defs.MASTER_PEGAWAI,
  sheetImport: PEGAWAI_IMPORT,
  toolbarLinks: [{ key: 'approve-foto', label: 'Approve Foto Profil', icon: 'account-check', permission: 'APPROVE_PROFILE', badge: { endpoint: '/pegawai-foto/approval/ringkasan', key: 'menunggu', title: '{v} menunggu' }, View: lazy(() => import('./ApproveFoto')) }],
});
export const MasterInstansi = page(defs.MASTER_INSTANSI);
export const LogPresensiAsn = page(defs.LOG_PRESENSI);

export const IzinPenugasanCuti = page({ ...defs.IZIN_CUTI, FormView: lazy(() => import('../forms/IzinForm')) });
export const KehadiranKegiatan = page({ ...defs.KEHADIRAN_KEGIATAN, FormView: lazy(() => evidence().then(module => ({ default: module.KegiatanForm }))) });
export const KendalaTeknis = page({ ...defs.KENDALA_TEKNIS, FormView: lazy(() => evidence().then(module => ({ default: module.KendalaForm }))) });
export const KendalaProduktivitas = page({ ...defs.KENDALA_PRODUKTIVITAS, FormView: lazy(() => import('../forms/AktivitasForm')) });

// Server hanya menyediakan pembacaan dan penghapusan untuk kedua daftar ini; tidak ada status setuju atau tolak.
export const PersetujuanKegiatan = page({
  ...defs.PERSETUJUAN_KEGIATAN,
  rowDetail: defs.KEHADIRAN_KEGIATAN.rowDetail,
  rowActions: [{ key: 'batalkan', label: 'Batalkan', icon: 'cancel', color: 'red', permission: 'DELETE', endpoint: '/absensi/kehadiran-kegiatan/$id', method: 'DELETE', confirm: `Batalkan kehadiran kegiatan ini? ${DELETE_NOTE}`, success: 'Kehadiran kegiatan dibatalkan' }],
});
export const DaftarKendala = page({
  ...defs.DAFTAR_KENDALA,
  rowDetail: defs.KENDALA_TEKNIS.rowDetail,
  rowActions: [{ key: 'batalkan', label: 'Batalkan', icon: 'cancel', color: 'red', permission: 'DELETE', endpoint: '/absensi/dispensasi/$id', method: 'DELETE', confirm: `Batalkan kendala teknis ini? ${DELETE_NOTE}`, success: 'Kendala teknis dibatalkan' }],
});

export const VerifikasiKinerja = page(defs.VERIFIKASI_KINERJA);
export const SettingTupoksi = page({ ...defs.SETTING_TUPOKSI, FormView: lazy(() => import('../forms/TupoksiForm')) });
export const SkorSkp: ComponentType = () => <SkorSkpPage />;
export const SkorHukuman: ComponentType = () => <SkorHukumanPage />;

export const JenisShift = page(defs.JENIS_SHIFT);
export const RoleJamKerja = page({ ...defs.ROLE_JAM_KERJA, FormView: lazy(() => import('../forms/RoleJamKerjaForm')) });
export const UserAdmin = page(defs.USER);
export const RoleAdmin = page(defs.ROLE);
export const LogAktivitas = page(defs.LOG_AKTIVITAS);
export const SettingAplikasi = page({ ...defs.SETTING_APLIKASI, FormView: lazy(() => import('../forms/SettingAplikasiForm')) });
export const SettingTpp = page(defs.SETTING_TPP);
export const SettingPajak = page(defs.SETTING_PAJAK);
export const HariLibur = page(defs.HARI_LIBUR);
