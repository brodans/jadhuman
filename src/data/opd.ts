import { createStaticData, decodeRows } from '../lib/staticData';

export interface OPD { kode: string; nama: string; }

export const opdData = createStaticData('/data/opd.json', raw => decodeRows<OPD>(raw));
