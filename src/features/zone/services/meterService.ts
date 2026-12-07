import API from '../../../services/http';
import type { Meter, MeterReading } from '../types/meter';
import type { User } from '../types/user';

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

interface HourlyRecord extends BillDayRecord { hour: string }
export interface ZoneHourlyReading extends MeterReading { hour: string }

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

export async function getMeterById(id: string, zoneId: string) {
  const response = await API.get<MeterRecord[]>('/meters', {
    params: { id, zoneId },
  });
  const meter = response.data[0];
  if (!meter) throw new Error('This meter does not belong to your zone.');
  return { ...response, data: normalizeMeter(meter) };
}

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

export const getMetersForZoneExport = (zoneId: string, search: string, status: string) => {
  const where: Record<string, unknown> = { zoneId: { eq: zoneId } };
  if (status) where.status = { eq: status };
  if (search.trim()) {
    const term = search.trim();
    where.or = ['id', 'meterNumber', 'ownerName'].map((field) => ({ [field]: { contains: term } }));
  }
  return API.get<MeterRecord[]>('/meters', {
    params: { _where: JSON.stringify(where), _sort: 'id' },
  }).then((response) => ({ ...response, data: response.data.map(normalizeMeter) }));
};

export const getMetersByZoneAndStatus = (zoneId: string, status: string) =>
  API.get<MeterRecord[]>(
    `/meters?zoneId=${encodeURIComponent(zoneId)}&status=${encodeURIComponent(status)}`,
  ).then((response) => ({ ...response, data: response.data.map(normalizeMeter) }));

export const getMetersByCustomer = (customerId: string, zoneId: string) =>
  API.get<MeterRecord[]>('/meters', { params: { ownerId: customerId, zoneId } }).then((response) => ({
    ...response,
    data: response.data.map(normalizeMeter),
  }));

export type MeterInput = Pick<Meter, 'meterNumber' | 'customerId' | 'address' | 'status' | 'installedDate' | 'tariffCategory'>;

export async function saveZoneMeter(zoneId: string, input: MeterInput, meterId?: string) {
  const [zoneMetersResponse, duplicateResponse, customerResponse] = await Promise.all([
    API.get<MeterRecord[]>('/meters', { params: { zoneId } }),
    API.get<MeterRecord[]>('/meters', { params: { meterNumber: input.meterNumber.trim() } }),
    API.get<User[]>('/users', { params: { id: input.customerId, zoneId, role: 'Customer' } }),
  ]);
  if (duplicateResponse.data.some((record) => record.id !== meterId)) {
    throw new Error('That meter number is already registered.');
  }
  const customer = customerResponse.data[0];
  if (!customer) throw new Error('Choose a customer from your zone.');
  const existing = meterId ? zoneMetersResponse.data.find((record) => record.id === meterId) : undefined;
  if (meterId && !existing) throw new Error('This meter does not belong to your zone.');

  const payload: MeterRecord = {
    id: meterId ?? nextMeterId(zoneId, zoneMetersResponse.data),
    meterNumber: input.meterNumber.trim(),
    userId: customer.id,
    ownerId: customer.id,
    customerId: customer.id,
    ownerName: customer.name,
    address: input.address.trim(),
    zoneId,
    status: input.status,
    lastReading: Number(existing?.lastReading ?? 0),
    installedDate: input.installedDate,
    tariffCategory: input.tariffCategory,
  };
  return meterId
    ? API.patch<MeterRecord>(`/meters/${encodeURIComponent(meterId)}`, payload)
    : API.post<MeterRecord>('/meters', payload);
}

function nextMeterId(zoneId: string, records: MeterRecord[]) {
  const prefix = `M-${zoneId}-`;
  const max = records.reduce((highest, record) => {
    const match = record.id.startsWith(prefix) ? /^(\d+)$/.exec(record.id.slice(prefix.length)) : null;
    return Math.max(highest, match ? Number(match[1]) : 0);
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

export async function updateMeterStatus(zoneId: string, meterId: string, status: Meter['status']) {
  await getMeterById(meterId, zoneId);
  return API.patch<MeterRecord>(`/meters/${encodeURIComponent(meterId)}`, { status });
}

const getReadingsForMeter = (meter: Meter) =>
  API.get<BillDayRecord[]>(`/billDays?meterId=${encodeURIComponent(meter.id)}`).then(
    (response) => ({
      ...response,
      data: response.data.map((record) => toReading(record, meter.zoneId)),
    }),
  );

export const getMeterReadings = (meterId: string, zoneId: string) =>
  getMeterById(meterId, zoneId).then((meterResponse) => getReadingsForMeter(meterResponse.data));

export const getRecentMeterReadings = (meterId: string, zoneId: string, limit = 10) =>
  getMeterReadings(meterId, zoneId).then((response) => ({
    ...response,
    data: [...response.data].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit),
  }));

export const getMeterReadingsByZone = async (zoneId: string) => {
  const meterResponse = await getMetersByZone(zoneId);
  const meterIds = meterResponse.data.map((meter) => meter.id);
  if (!meterIds.length) return { data: [] as MeterReading[] };
  const response = await API.get<BillDayRecord[]>('/billDays', {
    params: { _where: JSON.stringify({ meterId: { in: meterIds } }) },
  });
  return { data: response.data.map((record) => toReading(record, zoneId)) };
};

export const getHourlyReadingsByZone = async (zoneId: string) => {
  const meters = await getMetersByZone(zoneId);
  const meterIds = meters.data.map((meter) => meter.id);
  if (!meterIds.length) return { data: [] as ZoneHourlyReading[] };
  const response = await API.get<HourlyRecord[]>('/hourlyReadings', {
    params: { _where: JSON.stringify({ meterId: { in: meterIds } }) },
  });
  const readings: ZoneHourlyReading[] = response.data.map((record) => ({
    id: record.id,
    meterId: record.meterId,
    zoneId,
    date: record.date,
    reading: Number(record.reading),
    unitsConsumed: Number(record.units),
    hour: record.hour,
  }));
  return { data: readings };
};
