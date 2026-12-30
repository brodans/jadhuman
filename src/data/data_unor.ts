import { createStaticData, decodeRows } from '../lib/staticData';

export interface DataUnor { kode: string; nama: string; [key: string]: any; }

export const unorData = createStaticData('/data/unor.json', raw => decodeRows<DataUnor>(raw));
