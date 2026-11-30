import API from '../../../services/http';
import type { Meter, MeterReading } from '../types/meter';

interface MeterRecord extends Partial<Meter> {
  id: string;
  meterNumber: string;
  zoneId: string;
  ownerId?: string;
  userId?: string;
}

interface BillDayRecord {
  id: string;
  meterId: string;
  date: string;
  reading: number;
  units: number;
}

const normalizeMeter = (record: MeterRecord): Meter => ({
  id: record.id,
  meterNumber: record.meterNumber,
  customerId: record.customerId ?? record.ownerId ?? record.userId ?? '',
  ownerName: record.ownerName,
  address: record.address ?? '',
  zoneId: record.zoneId,
  status: record.status ?? 'Active',
  lastReading: Number(record.lastReading ?? 0),
  installedDate: record.installedDate ?? '',
  tariffCategory: record.tariffCategory ?? 'Residential',
});

const toReading = (record: BillDayRecord, zoneId: string): MeterReading => ({
  id: record.id,
  meterId: record.meterId,
  zoneId,
  date: record.date,
  reading: Number(record.reading),
  unitsConsumed: Number(record.units),
});

export const getMeters = () =>
  API.get<MeterRecord[]>('/meters').then((response) => ({
    ...response,
    data: response.data.map(normalizeMeter),
  }));

export const getMeterById = (id: string) =>
  API.get<MeterRecord>(`/meters/${id}`).then((response) => ({
    ...response,
    data: normalizeMeter(response.data),
  }));

export const getMetersByZone = (zoneId: string) =>
  API.get<MeterRecord[]>(`/meters?zoneId=${encodeURIComponent(zoneId)}`).then((response) => ({
    ...response,
    data: response.data.map(normalizeMeter),
  }));

// The shared table receives one page, filtered and sorted by JSON Server.
export const getMeterPageByZone = (zoneId: string, params: Record<string, string | number>) =>
  API.get<{ data: MeterRecord[]; items: number; pages: number }>('/meters', {
    params: { ...params, zoneId },
  }).then(({ data }) => ({ ...data, data: data.data.map(normalizeMeter) }));

export const getMetersByZoneAndStatus = (zoneId: string, status: string) =>
  API.get<MeterRecord[]>(
    `/meters?zoneId=${encodeURIComponent(zoneId)}&status=${encodeURIComponent(status)}`,
  ).then((response) => ({ ...response, data: response.data.map(normalizeMeter) }));

export const getMetersByCustomer = (customerId: string) =>
  API.get<MeterRecord[]>(`/meters?ownerId=${encodeURIComponent(customerId)}`).then((response) => ({
    ...response,
    data: response.data.map(normalizeMeter),
  }));

const getReadingsForMeter = (meter: Meter) =>
  API.get<BillDayRecord[]>(`/billDays?meterId=${encodeURIComponent(meter.id)}`).then(
    (response) => ({
      ...response,
      data: response.data.map((record) => toReading(record, meter.zoneId)),
    }),
  );

export const getMeterReadings = (meterId: string) =>
  getMeterById(meterId).then((meterResponse) => getReadingsForMeter(meterResponse.data));

export const getRecentMeterReadings = (meterId: string, limit = 10) =>
  getMeterReadings(meterId).then((response) => ({
    ...response,
    data: [...response.data].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit),
  }));

export const getMeterReadingsByZone = async (zoneId: string) => {
  const meterResponse = await getMetersByZone(zoneId);
  const readingResponses = await Promise.all(meterResponse.data.map(getReadingsForMeter));
  return { data: readingResponses.flatMap((response) => response.data) };
};
