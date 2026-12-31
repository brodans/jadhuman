import type { ComponentType } from 'react';
import type { ReportDef } from '../reports/model';
import ReportPage from '../reports/ReportPage';
import * as reports from '../reports/reports';

const page = (def: ReportDef): ComponentType => () => <ReportPage def={def} />;

export const RekapKehadiranAsn = page(reports.KEHADIRAN_ASN);
export const RekapProduktivitasAsn = page(reports.PRODUKTIVITAS_ASN);
export const RekapKehadiranInstansi = page(reports.KEHADIRAN_INSTANSI);
export const RekapKecurangan = page(reports.KECURANGAN);
export const RekapDetailWaktu = page(reports.DETAIL_WAKTU);
export const ProsentaseDisiplin = page(reports.PROSENTASE_DISIPLIN);
export const ProsentaseProduktivitas = page(reports.PROSENTASE_PRODUKTIVITAS);
export const PembayaranTpp = page(reports.PEMBAYARAN_TPP);
export const PembayaranSemua = page(reports.PEMBAYARAN_SEMUA);
