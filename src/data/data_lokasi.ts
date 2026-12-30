import { createStaticData, decodeRows } from '../lib/staticData';

export const lokasiData = createStaticData('/data/lokasi.json', raw => decodeRows(raw));
