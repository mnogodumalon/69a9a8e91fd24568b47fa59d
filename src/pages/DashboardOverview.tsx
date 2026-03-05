import { useState, useMemo } from 'react';
import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichSchadensmeldung, enrichBearbeitungsstatus } from '@/lib/enrich';
import type { EnrichedSchadensmeldung, EnrichedBearbeitungsstatus } from '@/types/enriched';
import type { Schadensmeldung, Bearbeitungsstatus } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { AI_PHOTO_SCAN } from '@/config/ai-features';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, Plus, MapPin, Calendar, User, Tag, ChevronDown, X, AlertTriangle, Clock, CheckCircle2, XCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SchadensmeldungDialog } from '@/components/dialogs/SchadensmeldungDialog';
import { BearbeitungsstatusDialog } from '@/components/dialogs/BearbeitungsstatusDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatCard } from '@/components/StatCard';

const KANBAN_COLUMNS = [
  { key: 'gemeldet', label: 'Gemeldet', color: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  { key: 'in_pruefung', label: 'In Prüfung', color: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
  { key: 'in_bearbeitung', label: 'In Bearbeitung', color: 'bg-blue-50 text-blue-700', dot: 'bg-blue-400' },
  { key: 'behoben', label: 'Behoben', color: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-400' },
  { key: 'abgeschlossen', label: 'Abgeschlossen', color: 'bg-green-50 text-green-700', dot: 'bg-green-500' },
  { key: 'abgelehnt', label: 'Abgelehnt', color: 'bg-red-50 text-red-700', dot: 'bg-red-400' },
] as const;

type ColumnKey = typeof KANBAN_COLUMNS[number]['key'];

const URGENCY_CONFIG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  niedrig: { label: 'Niedrig', color: 'text-slate-500', icon: <Clock size={12} /> },
  normal: { label: 'Normal', color: 'text-blue-500', icon: <Clock size={12} /> },
  hoch: { label: 'Hoch', color: 'text-amber-500', icon: <AlertTriangle size={12} /> },
  sehr_hoch: { label: 'Sehr hoch', color: 'text-red-500', icon: <AlertTriangle size={12} /> },
};

export default function DashboardOverview() {
  const {
    schadenskategorien, schadensmeldung, bearbeitungsstatus,
    schadenskategorienMap, schadensmeldungMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedSchadensmeldung = useMemo(
    () => enrichSchadensmeldung(schadensmeldung, { schadenskategorienMap }),
    [schadensmeldung, schadenskategorienMap]
  );
  const enrichedBearbeitungsstatus = useMemo(
    () => enrichBearbeitungsstatus(bearbeitungsstatus, { schadensmeldungMap }),
    [bearbeitungsstatus, schadensmeldungMap]
  );

  const [newMeldungOpen, setNewMeldungOpen] = useState(false);
  const [editMeldung, setEditMeldung] = useState<EnrichedSchadensmeldung | null>(null);
  const [editStatus, setEditStatus] = useState<{ meldung: EnrichedSchadensmeldung; status: EnrichedBearbeitungsstatus | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'meldung' | 'status'; id: string } | null>(null);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Build a map from Schadensmeldung record_id -> latest Bearbeitungsstatus
  const statusByMeldung = useMemo(() => {
    const map = new Map<string, EnrichedBearbeitungsstatus>();
    for (const s of enrichedBearbeitungsstatus) {
      const meldungId = extractRecordId(s.fields.schadensmeldung_referenz);
      if (!meldungId) continue;
      const existing = map.get(meldungId);
      if (!existing || (s.fields.statusaenderungsdatum ?? '') > (existing.fields.statusaenderungsdatum ?? '')) {
        map.set(meldungId, s);
      }
    }
    return map;
  }, [enrichedBearbeitungsstatus]);

  // Filter & group Schadensmeldungen by kanban column
  const filteredMeldungen = useMemo(() => {
    return enrichedSchadensmeldung.filter(m => {
      const matchesSearch = !searchQuery || [
        m.fields.strasse, m.fields.hausnummer, m.fields.stadt,
        m.schadenskategorieName, m.fields.schadensbeschreibung,
        m.fields.melder_vorname, m.fields.melder_nachname,
      ].some(v => v?.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesCategory = filterCategory === 'all' || extractRecordId(m.fields.schadenskategorie) === filterCategory;
      return matchesSearch && matchesCategory;
    });
  }, [enrichedSchadensmeldung, searchQuery, filterCategory]);

  const columnData = useMemo(() => {
    const columns: Record<ColumnKey, EnrichedSchadensmeldung[]> = {
      gemeldet: [], in_pruefung: [], in_bearbeitung: [], behoben: [], abgeschlossen: [], abgelehnt: [],
    };
    for (const m of filteredMeldungen) {
      const status = statusByMeldung.get(m.record_id);
      const statusKey = (status?.fields.aktueller_status?.key ?? 'gemeldet') as ColumnKey;
      if (statusKey in columns) {
        columns[statusKey].push(m);
      } else {
        columns.gemeldet.push(m);
      }
    }
    return columns;
  }, [filteredMeldungen, statusByMeldung]);

  // Stats
  const totalMeldungen = schadensmeldung.length;
  const offene = (columnData.gemeldet.length + columnData.in_pruefung.length + columnData.in_bearbeitung.length);
  const kritische = enrichedSchadensmeldung.filter(m => {
    const key = m.fields.dringlichkeit?.key;
    return key === 'sehr_hoch' || key === 'hoch';
  }).length;
  const behobenCount = columnData.behoben.length + columnData.abgeschlossen.length;

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  async function handleCreateMeldung(fields: Schadensmeldung['fields']) {
    await LivingAppsService.createSchadensmeldungEntry(fields);
    fetchAll();
  }

  async function handleUpdateMeldung(fields: Schadensmeldung['fields']) {
    if (!editMeldung) return;
    await LivingAppsService.updateSchadensmeldungEntry(editMeldung.record_id, fields);
    fetchAll();
    setEditMeldung(null);
  }

  async function handleCreateStatus(fields: Bearbeitungsstatus['fields']) {
    await LivingAppsService.createBearbeitungsstatu(fields);
    fetchAll();
    setEditStatus(null);
  }

  async function handleUpdateStatus(fields: Bearbeitungsstatus['fields']) {
    if (!editStatus?.status) return;
    await LivingAppsService.updateBearbeitungsstatu(editStatus.status.record_id, fields);
    fetchAll();
    setEditStatus(null);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'meldung') {
      await LivingAppsService.deleteSchadensmeldungEntry(deleteTarget.id);
    } else {
      await LivingAppsService.deleteBearbeitungsstatu(deleteTarget.id);
    }
    fetchAll();
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Schadensmeldungen</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Überblick und Bearbeitung aller gemeldeten Straßenschäden</p>
        </div>
        <Button onClick={() => setNewMeldungOpen(true)} className="shrink-0 gap-2">
          <Plus size={16} />
          Schaden melden
        </Button>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Gesamt"
          value={String(totalMeldungen)}
          description="Schadensmeldungen"
          icon={<Tag size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Offen"
          value={String(offene)}
          description="In Bearbeitung"
          icon={<Clock size={18} className="text-amber-500" />}
        />
        <StatCard
          title="Kritisch"
          value={String(kritische)}
          description="Hoch / Sehr hoch"
          icon={<AlertTriangle size={18} className="text-red-500" />}
        />
        <StatCard
          title="Behoben"
          value={String(behobenCount)}
          description="Abgeschlossen"
          icon={<CheckCircle2 size={18} className="text-emerald-500" />}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Suchen nach Straße, Kategorie, Melder..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          )}
        </div>
        <select
          value={filterCategory}
          onChange={e => setFilterCategory(e.target.value)}
          className="px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 min-w-[180px]"
        >
          <option value="all">Alle Kategorien</option>
          {schadenskategorien.map(k => (
            <option key={k.record_id} value={k.record_id}>{k.fields.kategoriename}</option>
          ))}
        </select>
      </div>

      {/* Kanban Board */}
      <div className="overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-max">
          {KANBAN_COLUMNS.map(col => {
            const cards = columnData[col.key];
            return (
              <div key={col.key} className="w-72 flex flex-col gap-2">
                {/* Column header */}
                <div className={`flex items-center justify-between px-3 py-2 rounded-xl ${col.color}`}>
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <span className="text-xs font-semibold">{col.label}</span>
                  </div>
                  <span className="text-xs font-bold opacity-70">{cards.length}</span>
                </div>

                {/* Cards */}
                <div className="flex flex-col gap-2 min-h-[120px]">
                  {cards.map(m => {
                    const status = statusByMeldung.get(m.record_id);
                    const urgency = m.fields.dringlichkeit?.key;
                    const urgencyConf = urgency ? URGENCY_CONFIG[urgency] : null;
                    const isExpanded = expandedCard === m.record_id;

                    return (
                      <div
                        key={m.record_id}
                        className="bg-card border border-border rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow cursor-pointer group"
                        onClick={() => setExpandedCard(isExpanded ? null : m.record_id)}
                      >
                        {/* Card top row */}
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                              <MapPin size={11} className="shrink-0" />
                              <span className="truncate font-medium text-foreground">
                                {[m.fields.strasse, m.fields.hausnummer].filter(Boolean).join(' ') || '—'}
                              </span>
                            </div>
                            {m.fields.stadt && (
                              <p className="text-xs text-muted-foreground pl-4">{m.fields.postleitzahl} {m.fields.stadt}</p>
                            )}
                          </div>
                          <ChevronDown
                            size={14}
                            className={`shrink-0 text-muted-foreground transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </div>

                        {/* Category badge + urgency */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {m.schadenskategorieName && (
                            <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">
                              <Tag size={10} />
                              {m.schadenskategorieName}
                            </span>
                          )}
                          {urgencyConf && (
                            <span className={`inline-flex items-center gap-1 text-xs font-medium ${urgencyConf.color}`}>
                              {urgencyConf.icon}
                              {urgencyConf.label}
                            </span>
                          )}
                        </div>

                        {/* Expanded details */}
                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-border space-y-2" onClick={e => e.stopPropagation()}>
                            {m.fields.schadensbeschreibung && (
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{m.fields.schadensbeschreibung}</p>
                            )}
                            {m.fields.schadensgroesse && (
                              <div className="text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">Ausmaß:</span> {m.fields.schadensgroesse}
                              </div>
                            )}
                            {(m.fields.melder_vorname || m.fields.melder_nachname) && (
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <User size={11} />
                                <span>{[m.fields.melder_vorname, m.fields.melder_nachname].filter(Boolean).join(' ')}</span>
                                {m.fields.melder_email && (
                                  <a href={`mailto:${m.fields.melder_email}`} className="text-primary underline ml-1" onClick={e => e.stopPropagation()}>
                                    {m.fields.melder_email}
                                  </a>
                                )}
                              </div>
                            )}
                            {m.fields.meldedatum && (
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Calendar size={11} />
                                <span>Gemeldet: {formatDate(m.fields.meldedatum)}</span>
                              </div>
                            )}
                            {m.fields.fotos && (
                              <div className="rounded-lg overflow-hidden border border-border">
                                <img src={m.fields.fotos} alt="Schadensfoto" className="w-full h-24 object-cover" />
                              </div>
                            )}
                            {status && (
                              <div className="bg-muted/50 rounded-lg p-2 space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-medium text-foreground">Bearbeitung</span>
                                  {(status.fields.zustaendige_person_vorname || status.fields.zustaendige_person_nachname) && (
                                    <span className="text-xs text-muted-foreground">
                                      {[status.fields.zustaendige_person_vorname, status.fields.zustaendige_person_nachname].filter(Boolean).join(' ')}
                                    </span>
                                  )}
                                </div>
                                {status.fields.bearbeitungsnotizen && (
                                  <p className="text-xs text-muted-foreground line-clamp-2">{status.fields.bearbeitungsnotizen}</p>
                                )}
                                {status.fields.voraussichtliches_behebungsdatum && (
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Calendar size={10} />
                                    <span>Behebung bis: {formatDate(status.fields.voraussichtliches_behebungsdatum)}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Action buttons */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs px-2"
                                onClick={() => setEditMeldung(m)}
                              >
                                Meldung bearbeiten
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs px-2"
                                onClick={() => setEditStatus({ meldung: m, status: status ?? null })}
                              >
                                {status ? 'Status ändern' : 'Status setzen'}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs px-2 text-destructive hover:text-destructive"
                                onClick={() => setDeleteTarget({ type: 'meldung', id: m.record_id })}
                              >
                                <X size={12} className="mr-1" />
                                Löschen
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Empty column drop hint */}
                  {cards.length === 0 && (
                    <div className="border-2 border-dashed border-border rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                      <CheckCircle2 size={20} className="opacity-30" />
                      <span className="text-xs">Keine Meldungen</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dialogs */}
      <SchadensmeldungDialog
        open={newMeldungOpen}
        onClose={() => setNewMeldungOpen(false)}
        onSubmit={handleCreateMeldung}
        defaultValues={undefined}
        schadenskategorienList={schadenskategorien}
        enablePhotoScan={AI_PHOTO_SCAN['Schadensmeldung']}
      />

      {editMeldung && (
        <SchadensmeldungDialog
          open={!!editMeldung}
          onClose={() => setEditMeldung(null)}
          onSubmit={handleUpdateMeldung}
          defaultValues={editMeldung.fields}
          schadenskategorienList={schadenskategorien}
          enablePhotoScan={AI_PHOTO_SCAN['Schadensmeldung']}
        />
      )}

      {editStatus && (
        <BearbeitungsstatusDialog
          open={!!editStatus}
          onClose={() => setEditStatus(null)}
          onSubmit={editStatus.status ? handleUpdateStatus : handleCreateStatus}
          defaultValues={
            editStatus.status
              ? editStatus.status.fields
              : { schadensmeldung_referenz: createRecordUrl(APP_IDS.SCHADENSMELDUNG, editStatus.meldung.record_id) }
          }
          schadensmeldungList={schadensmeldung}
          enablePhotoScan={AI_PHOTO_SCAN['Bearbeitungsstatus']}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eintrag löschen"
        description="Soll dieser Eintrag wirklich gelöscht werden? Diese Aktion kann nicht rückgängig gemacht werden."
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="flex gap-4">
        {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-64 w-72 rounded-xl shrink-0" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <AlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">{error.message}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>Erneut versuchen</Button>
    </div>
  );
}
