// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export interface Schadenskategorien {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    kategoriename?: string;
    kategoriebeschreibung?: string;
    prioritaetsstufe?: LookupValue;
  };
}

export interface Schadensmeldung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    strasse?: string;
    hausnummer?: string;
    postleitzahl?: string;
    stadt?: string;
    schadenskategorie?: string; // applookup -> URL zu 'Schadenskategorien' Record
    schadensbeschreibung?: string;
    schadensgroesse?: string;
    fotos?: string;
    dringlichkeit?: LookupValue;
    melder_vorname?: string;
    melder_nachname?: string;
    melder_email?: string;
    melder_telefon?: string;
    meldedatum?: string; // Format: YYYY-MM-DD oder ISO String
    standort?: GeoLocation; // { lat, long, info }
  };
}

export interface Bearbeitungsstatus {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    schadensmeldung_referenz?: string; // applookup -> URL zu 'Schadensmeldung' Record
    aktueller_status?: LookupValue;
    bearbeitungsnotizen?: string;
    zustaendige_person_vorname?: string;
    zustaendige_person_nachname?: string;
    statusaenderungsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    voraussichtliches_behebungsdatum?: string; // Format: YYYY-MM-DD oder ISO String
  };
}

export const APP_IDS = {
  SCHADENSKATEGORIEN: '69a9a8c84a35bdb61eaab8fb',
  SCHADENSMELDUNG: '69a9a8cf6110b74de7f1ea29',
  BEARBEITUNGSSTATUS: '69a9a8d077ffdcc2bc7b50e5',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  schadenskategorien: {
    prioritaetsstufe: [{ key: "niedrig", label: "Niedrig" }, { key: "mittel", label: "Mittel" }, { key: "hoch", label: "Hoch" }, { key: "sehr_hoch", label: "Sehr hoch" }],
  },
  schadensmeldung: {
    dringlichkeit: [{ key: "niedrig", label: "Niedrig - kann warten" }, { key: "normal", label: "Normal - zeitnah beheben" }, { key: "hoch", label: "Hoch - schnelle Behebung erforderlich" }, { key: "sehr_hoch", label: "Sehr hoch - Gefahr im Verzug" }],
  },
  bearbeitungsstatus: {
    aktueller_status: [{ key: "in_pruefung", label: "In Prüfung" }, { key: "in_bearbeitung", label: "In Bearbeitung" }, { key: "behoben", label: "Behoben" }, { key: "abgeschlossen", label: "Abgeschlossen" }, { key: "abgelehnt", label: "Abgelehnt" }, { key: "gemeldet", label: "Gemeldet" }],
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateSchadenskategorien = StripLookup<Schadenskategorien['fields']>;
export type CreateSchadensmeldung = StripLookup<Schadensmeldung['fields']>;
export type CreateBearbeitungsstatus = StripLookup<Bearbeitungsstatus['fields']>;