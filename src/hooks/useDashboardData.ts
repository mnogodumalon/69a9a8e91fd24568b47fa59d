import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Schadenskategorien, Schadensmeldung, Bearbeitungsstatus } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [schadenskategorien, setSchadenskategorien] = useState<Schadenskategorien[]>([]);
  const [schadensmeldung, setSchadensmeldung] = useState<Schadensmeldung[]>([]);
  const [bearbeitungsstatus, setBearbeitungsstatus] = useState<Bearbeitungsstatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [schadenskategorienData, schadensmeldungData, bearbeitungsstatusData] = await Promise.all([
        LivingAppsService.getSchadenskategorien(),
        LivingAppsService.getSchadensmeldung(),
        LivingAppsService.getBearbeitungsstatus(),
      ]);
      setSchadenskategorien(schadenskategorienData);
      setSchadensmeldung(schadensmeldungData);
      setBearbeitungsstatus(bearbeitungsstatusData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const schadenskategorienMap = useMemo(() => {
    const m = new Map<string, Schadenskategorien>();
    schadenskategorien.forEach(r => m.set(r.record_id, r));
    return m;
  }, [schadenskategorien]);

  const schadensmeldungMap = useMemo(() => {
    const m = new Map<string, Schadensmeldung>();
    schadensmeldung.forEach(r => m.set(r.record_id, r));
    return m;
  }, [schadensmeldung]);

  return { schadenskategorien, setSchadenskategorien, schadensmeldung, setSchadensmeldung, bearbeitungsstatus, setBearbeitungsstatus, loading, error, fetchAll, schadenskategorienMap, schadensmeldungMap };
}