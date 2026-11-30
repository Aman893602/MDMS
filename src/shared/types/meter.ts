export interface Meter {
  id: string;
  meterNumber: string;
  customerId: string;
  ownerName?: string;
  address: string;
  zoneId: string;
  zoneName?: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  lastReading: number;
  installedDate: string;
  tariffCategory: string;
}
export interface MeterReading {
  id: string;
  meterId: string;
  date: string;
  reading: number;
  unitsConsumed: number;
  zoneId: string;
}
export interface Consumption {
  id: string;
  date: string;
  units: number;
}
