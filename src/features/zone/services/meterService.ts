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

export const getMetersByCustomer = (customerId: string) =>
  API.get<MeterRecord[]>(`/meters?ownerId=${encodeURIComponent(customerId)}`).then((response) => ({
    ...response,
    data: response.data.map(normalizeMeter),
  }));

export type MeterInput = Pick<Meter, 'meterNumber' | 'customerId' | 'address' | 'status' | 'installedDate' | 'tariffCategory'>;

export async function saveZoneMeter(zoneId: string, input: MeterInput, meterId?: string) {
  const [metersResponse, customerResponse] = await Promise.all([
    API.get<MeterRecord[]>('/meters'),
    API.get<User>(`/users/${encodeURIComponent(input.customerId)}`),
  ]);
  const duplicateNumber = metersResponse.data.some((record) =>
    record.meterNumber.trim().toLowerCase() === input.meterNumber.trim().toLowerCase()
    && record.id !== meterId,
  );
  if (duplicateNumber) throw new Error('That meter number is already registered.');
  const customer = customerResponse.data;
  if (customer.role !== 'Customer' || customer.zoneId !== zoneId) {
    throw new Error('Choose a customer from the selected zone.');
  }
  const existing = meterId ? metersResponse.data.find((record) => record.id === meterId) : undefined;
  if (meterId && (!existing || existing.zoneId !== zoneId)) {
    throw new Error('This meter does not belong to the selected zone.');
  }

  const payload: MeterRecord = {
    id: meterId ?? await nextMeterId(metersResponse.data),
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

async function nextMeterId(records: MeterRecord[]) {
  const max = records.reduce((highest, record) => {
    const match = /^M(\d+)$/.exec(record.id);
    return Math.max(highest, match ? Number(match[1]) : 0);
  }, 0);
  return `M${String(max + 1).padStart(4, '0')}`;
}

export async function updateMeterStatus(zoneId: string, meterId: string, status: Meter['status']) {
  const meter = await getMeterById(meterId);
  if (meter.data.zoneId !== zoneId) throw new Error('This meter does not belong to the selected zone.');
  return API.patch<MeterRecord>(`/meters/${encodeURIComponent(meterId)}`, { status });
}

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
