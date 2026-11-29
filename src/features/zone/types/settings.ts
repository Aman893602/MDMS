export interface ZoneSettings {
  id: string;
  zoneId: string;
  highConsumption: number;
  lowConsumption: number;
  abnormalFrequency: number;
  inactiveDuration: number;
  emailNotifications: boolean;
  smsNotifications: boolean;
  dashboardNotifications: boolean;
}
