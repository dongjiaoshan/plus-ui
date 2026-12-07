export interface FarmTraceFilters {
  cropName?: string;
  zoneId?: string;
  plotCode?: string;
  plotName?: string;
  startDateBegin?: string;
  startDateEnd?: string;
  endDateBegin?: string;
  endDateEnd?: string;
}

export interface FarmTraceQuery extends FarmTraceFilters, PageQuery {}

export interface FarmTraceRow {
  cycleId: string;
  zoneName: string;
  plotCode: string;
  plotName: string;
  cropName: string;
  startDate: string;
  endDate?: string | null;
}

export interface FarmTraceRecord {
  id: string;
  farmDate: string;
  farmType: string;
  remark?: string | null;
  teamNames: string[];
}

export interface FarmTraceDetail extends FarmTraceRow {
  records: FarmTraceRecord[];
}
