import { useEffect, useRef, useState } from 'react';
import type { CurrencyCode, Settings as SettingsT } from '@/types';
import { appStore, clearAllData, exportPayload, flushPersistence, formatQuoteNumber, normalizeData, replaceAllData, resetToDemo, updateSettings, useAppData, useLoadStatus } from '@/store/appStore';
import { backups, type BackupEntry } from '@/services/storage';
import { useLocation } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { CURRENCIES, downloadBlob, formatDateTime, readFileAsDataURL, readFileAsText, resizeImage, todayISO } from '@/lib/utils';
import { email, hasErrors, nif, phone, url, validate, type Errors } from '@/lib/validation';
import { DEFAULT_TERMS } from '@/data/seed';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NumberInput, Select, Switch, Textarea } from '@/components/ui/form';
import { Tabs } from '@/components/ui/misc';
import { IconBackup, IconBuilding, IconDatabase, IconDownload, IconFile, IconHash, IconImage, IconPalette, IconRestore, IconSave, IconTrash, IconUpload, IconUser, IconWarning } from '@/components/icons';

type Tab = 'empresa' | 'marca' | 'orcamentos' | 'numeracao' | 'perfil' | 'dados';

const schema = {
  email: [email<SettingsT>()],
  phone: [phone<SettingsT>()],
  nif: [nif<SettingsT>()],
  website: [url<SettingsT>()],
};

export default function Settings() {
  const { query } = useLocation();
  const settings = useAppData((d) => d.settings);
  const [tab, setTab] = useState<Tab>((query.get('tab') as Tab) || 'empresa');
  const [form, setForm] = useState<SettingsT>(settings);
  const [errors, setErrors] = useState<Errors<SettingsT>>({});
  const dirty = JSON.stringify({ ...form, readNotifications: [] }) !== JSON.stringify({ ...settings, readNotifications: [] });

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  // Sincroniza com alterações externas (ex.: importação) sem perder edições em curso.
  useEffect(() => {
    if (!dirtyRef.current) setForm(settings);
  }, [settings]);

  const set = <K extends keyof SettingsT>(k: K, v: SettingsT[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    const e = validate(form, schema);
    if (!form.companyName.trim()) e.companyName = 'Indique o nome da empresa';
    if (form.vatRate < 0 || form.vatRate > 100) e.vatRate = 'Taxa inválida';
    if (!form.numbering.prefix.trim()) e.numbering = 'Indique um prefixo';
    setErrors(e);
    if (hasErrors(e)) {
      toast.error('Verifique os campos assinalados');
      return;
    }
    updateSettings({ ...form, readNotifications: settings.readNotifications });
    toast.success('Configurações guardadas');
  };

  return (
    <>
      <PageHeader
        title="Configurações"
        description="Personalize a empresa, a marca, os textos padrão e faça a gestão dos dados."
        actions={
          tab !== 'dados' && (
            <>
              {dirty && (
                <Button variant="ghost" onClick={() => setForm(settings)}>
                  Descartar
                </Button>
              )}
              <Button onClick={save} disabled={!dirty}>
                <IconSave /> Guardar alterações
              </Button>
            </>
          )
        }
      />
      <div className="mb-5">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'empresa', label: 'Empresa', icon: <IconBuilding /> },
            { value: 'marca', label: 'Marca e logótipo', icon: <IconPalette /> },
            { value: 'orcamentos', label: 'Textos e valores padrão', icon: <IconFile /> },
            { value: 'numeracao', label: 'Numeração', icon: <IconHash /> },
            { value: 'perfil', label: 'Perfil', icon: <IconUser /> },
            { value: 'dados', label: 'Dados e backup', icon: <IconDatabase /> },
          ]}
        />
      </div>

      {tab === 'empresa' && (
        <Card>
          <CardHeader title="Dados da empresa" description="Aparecem no cabeçalho e rodapé das propostas." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome da empresa" required error={errors.companyName}>
              {(id) => <Input id={id} value={form.companyName} invalid={!!errors.companyName} onChange={(e) => set('companyName', e.target.value)} />}
            </Field>
            <Field label="Slogan / descrição curta">{(id) => <Input id={id} value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />}</Field>
            <Field label="NIF" error={errors.nif}>
              {(id) => <Input id={id} value={form.nif} invalid={!!errors.nif} onChange={(e) => set('nif', e.target.value)} />}
            </Field>
            <Field label="Telefone" error={errors.phone}>
              {(id) => <Input id={id} value={form.phone} invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />}
            </Field>
            <Field label="E-mail" error={errors.email}>
              {(id) => <Input id={id} type="email" value={form.email} invalid={!!errors.email} onChange={(e) => set('email', e.target.value)} />}
            </Field>
            <Field label="Website" error={errors.website}>
              {(id) => <Input id={id} value={form.website} invalid={!!errors.website} onChange={(e) => set('website', e.target.value)} />}
            </Field>
            <Field label="Morada" className="sm:col-span-2">
              {(id) => <Input id={id} value={form.address} onChange={(e) => set('address', e.target.value)} />}
            </Field>
          </CardBody>
        </Card>
      )}

      {tab === 'marca' && <BrandTab form={form} set={set} />}

      {tab === 'orcamentos' && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title="Valores padrão" />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Field label="Moeda">
                {(id) => (
                  <Select id={id} value={form.currency} onChange={(e) => set('currency', e.target.value as CurrencyCode)}>
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Taxa de IVA padrão (%)" error={errors.vatRate}>
                {(id) => <NumberInput id={id} value={form.vatRate} min={0} max={100} step={0.5} onValueChange={(n) => set('vatRate', n)} />}
              </Field>
              <Field label="Validade padrão (dias)">{(id) => <NumberInput id={id} value={form.defaultValidityDays} min={1} max={365} onValueChange={(n) => set('defaultValidityDays', Math.max(1, Math.round(n)))} />}</Field>
              <Field label="Prazo de execução padrão">{(id) => <Input id={id} value={form.defaultExecutionTime} onChange={(e) => set('defaultExecutionTime', e.target.value)} />}</Field>
              <p className="text-xs text-slate-500 sm:col-span-2">A moeda e o IVA aplicam-se a novos orçamentos. Orçamentos existentes mantêm os valores com que foram criados.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Texto padrão da proposta" />
            <CardBody className="space-y-4">
              <Field label="Introdução / descrição do projeto">{(id) => <Textarea id={id} rows={4} value={form.defaultIntro} onChange={(e) => set('defaultIntro', e.target.value)} />}</Field>
              <Field label="Condições de pagamento">{(id) => <Textarea id={id} rows={3} value={form.defaultPaymentTerms} onChange={(e) => set('defaultPaymentTerms', e.target.value)} />}</Field>
              <Field label="Benefícios incluídos" hint="Um por linha.">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={4}
                    value={form.defaultBenefits.join('\n')}
                    onChange={(e) =>
                      set(
                        'defaultBenefits',
                        e.target.value.split('\n').map((s) => s.trimStart()),
                      )
                    }
                    onBlur={() => set('defaultBenefits', form.defaultBenefits.map((s) => s.trim()).filter(Boolean))}
                  />
                )}
              </Field>
            </CardBody>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader
              title="Termos e condições padrão"
              action={
                <Button size="sm" variant="ghost" onClick={() => set('defaultTerms', DEFAULT_TERMS)}>
                  <IconRestore /> Repor original
                </Button>
              }
            />
            <CardBody>
              <Textarea rows={9} value={form.defaultTerms} onChange={(e) => set('defaultTerms', e.target.value)} className="font-mono text-[12.5px]" aria-label="Termos e condições padrão" />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'numeracao' && (
        <Card>
          <CardHeader title="Numeração automática" description="Cada novo orçamento recebe o próximo número disponível." />
          <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Prefixo" error={errors.numbering as string | undefined}>
              {(id) => <Input id={id} value={form.numbering.prefix} maxLength={10} onChange={(e) => set('numbering', { ...form.numbering, prefix: e.target.value.toUpperCase().replace(/\s/g, '') })} />}
            </Field>
            <Field label="Dígitos">{(id) => <NumberInput id={id} value={form.numbering.padding} min={1} max={8} onValueChange={(n) => set('numbering', { ...form.numbering, padding: Math.round(n) })} />}</Field>
            <Field label="Próximo número">{(id) => <NumberInput id={id} value={form.numbering.nextNumber} min={1} onValueChange={(n) => set('numbering', { ...form.numbering, nextNumber: Math.max(1, Math.round(n)) })} />}</Field>
            <div className="flex items-end pb-2">
              <Switch checked={form.numbering.includeYear} onChange={(v) => set('numbering', { ...form.numbering, includeYear: v })} label="Incluir o ano" />
            </div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2 lg:col-span-4">
              <p className="text-xs text-slate-500">Pré-visualização do próximo número</p>
              <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{formatQuoteNumber(form, form.numbering.nextNumber)}</p>
              <p className="mt-1 text-xs text-slate-500">Se o número já existir, é usado automaticamente o seguinte livre.</p>
            </div>
          </CardBody>
        </Card>
      )}

      {tab === 'perfil' && (
        <Card>
          <CardHeader title="Perfil do utilizador" description="Usado na saudação do dashboard e na assinatura das mensagens." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome">{(id) => <Input id={id} value={form.userName} onChange={(e) => set('userName', e.target.value)} />}</Field>
            <Field label="Função">{(id) => <Input id={id} value={form.userRole} onChange={(e) => set('userRole', e.target.value)} />}</Field>
          </CardBody>
        </Card>
      )}

      {tab === 'dados' && <DataTab />}
    </>
  );
}

function BrandTab({ form, set }: { form: SettingsT; set: <K extends keyof SettingsT>(k: K, v: SettingsT[K]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const onFile = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|svg\+xml|webp)$/.test(file.type)) return toast.error('Formato não suportado', 'Use PNG, JPG, WEBP ou SVG.');
    if (file.size > 2 * 1024 * 1024) return toast.error('Ficheiro demasiado grande', 'Máximo 2 MB.');
    try {
      const url = await resizeImage(await readFileAsDataURL(file));
      set('logo', url);
      toast.info('Logótipo carregado', 'Clique em “Guardar alterações” para aplicar.');
    } catch {
      toast.error('Não foi possível ler a imagem');
    }
  };
  const presets = ['#4f46e5', '#2563eb', '#0f766e', '#059669', '#d946ef', '#e11d48', '#ea580c', '#0f172a'];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Logótipo" description="PNG, JPG, WEBP ou SVG até 2 MB. Guardado em IndexedDB." icon={<IconImage />} />
        <CardBody>
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-200 p-8 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void onFile(e.dataTransfer.files[0]);
            }}
          >
            {form.logo ? <img src={form.logo} alt="Logótipo" className="max-h-20 max-w-[240px] object-contain" /> : <div className="grid size-16 place-items-center rounded-2xl bg-slate-100 text-slate-400"><IconImage className="size-6" /></div>}
            <p className="text-xs text-slate-500">Arraste uma imagem para aqui ou</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <IconUpload /> Escolher ficheiro
              </Button>
              {form.logo && (
                <Button variant="destructive-ghost" size="sm" onClick={() => set('logo', null)}>
                  <IconTrash /> Remover
                </Button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Cores da marca" description="Aplicadas na interface e nas propostas em PDF." icon={<IconPalette />} />
        <CardBody className="space-y-5">
          <Field label="Cor principal">
            {() => (
              <div className="flex flex-wrap items-center gap-2">
                {presets.map((c) => (
                  <button key={c} type="button" onClick={() => set('primaryColor', c)} className={`size-8 rounded-full ring-offset-2 ${form.primaryColor === c ? 'ring-2 ring-slate-900' : ''}`} style={{ background: c }} aria-label={`Cor ${c}`} />
                ))}
                <label className="flex items-center gap-2 rounded-lg px-2 py-1 ring-1 ring-slate-200">
                  <input type="color" value={form.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} className="size-6 cursor-pointer border-0 bg-transparent p-0" aria-label="Cor principal personalizada" />
                  <span className="font-mono text-xs uppercase text-slate-600">{form.primaryColor}</span>
                </label>
              </div>
            )}
          </Field>
          <Field label="Cor secundária (títulos e totais)">
            {() => (
              <label className="inline-flex items-center gap-2 rounded-lg px-2 py-1 ring-1 ring-slate-200">
                <input type="color" value={form.accentColor} onChange={(e) => set('accentColor', e.target.value)} className="size-6 cursor-pointer border-0 bg-transparent p-0" aria-label="Cor secundária" />
                <span className="font-mono text-xs uppercase text-slate-600">{form.accentColor}</span>
              </label>
            )}
          </Field>
          <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${form.primaryColor}, ${form.accentColor})` }} />
            <div className="flex items-center justify-between p-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: form.primaryColor }}>
                  Proposta comercial
                </p>
                <p className="text-lg font-semibold" style={{ color: form.accentColor }}>
                  {form.companyName}
                </p>
              </div>
              <span className="rounded-lg px-3 py-1.5 text-xs font-medium text-white" style={{ background: form.primaryColor }}>
                Pré-visualização
              </span>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function DataTab() {
  const data = useAppData();
  const status = useLoadStatus();
  const importRef = useRef<HTMLInputElement>(null);
  const [list, setList] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [idbError, setIdbError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setList(await backups.list());
      setIdbError(null);
    } catch (e) {
      setIdbError(e instanceof Error ? e.message : 'IndexedDB indisponível');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const size = new Blob([JSON.stringify(data)]).size;

  const exportJson = async () => {
    await flushPersistence();
    const blob = new Blob([JSON.stringify(exportPayload(), null, 2)], { type: 'application/json' });
    downloadBlob(blob, `orcamentos-backup-${todayISO()}.json`);
    toast.success('Dados exportados', `${data.quotes.length} orçamentos, ${data.clients.length} clientes, ${data.services.length} serviços.`);
  };

  const importJson = async (file?: File) => {
    if (!file) return;
    try {
      const raw = JSON.parse(await readFileAsText(file));
      const parsed = normalizeData(raw);
      const ok = await confirmDialog({
        title: 'Importar dados?',
        description: `O ficheiro contém ${parsed.quotes.length} orçamentos, ${parsed.clients.length} clientes e ${parsed.services.length} serviços.\n\nOs dados atuais serão substituídos. É criado automaticamente um backup antes da importação.`,
        confirmLabel: 'Importar e substituir',
        variant: 'destructive',
      });
      if (!ok) return;
      await backups.create(appStore.get(), 'Automático antes de importar').catch(() => undefined);
      replaceAllData(raw);
      await refresh();
      toast.success('Dados importados com sucesso');
    } catch (e) {
      toast.error('Não foi possível importar', e instanceof SyntaxError ? 'O ficheiro não é JSON válido.' : e instanceof Error ? e.message : undefined);
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const createBackup = async () => {
    try {
      await flushPersistence();
      await toast.promise(backups.create(appStore.get(), 'Backup manual'), { loading: 'A criar backup…', success: 'Backup criado no navegador' });
      await refresh();
    } catch {
      /* toast já mostrado */
    }
  };

  const restore = async (b: BackupEntry) => {
    const ok = await confirmDialog({
      title: 'Restaurar este backup?',
      description: `${formatDateTime(b.createdAt)} — ${b.counts.quotes} orçamentos, ${b.counts.clients} clientes.\nOs dados atuais serão substituídos (é criado um backup automático antes).`,
      confirmLabel: 'Restaurar',
    });
    if (!ok) return;
    await backups.create(appStore.get(), 'Automático antes de restaurar').catch(() => undefined);
    replaceAllData(b.data);
    await refresh();
    toast.success('Backup restaurado');
  };

  const removeBackup = async (b: BackupEntry) => {
    if (!(await confirmDialog({ title: 'Eliminar backup?', description: formatDateTime(b.createdAt), confirmLabel: 'Eliminar', variant: 'destructive' }))) return;
    await backups.remove(b.id);
    await refresh();
    toast.success('Backup eliminado');
  };

  const clearAll = async () => {
    const ok = await confirmDialog({
      title: 'Limpar todos os dados?',
      description: 'Orçamentos, clientes, serviços, categorias e configurações serão eliminados deste navegador. Recomenda-se exportar primeiro.',
      confirmLabel: 'Eliminar tudo',
      variant: 'destructive',
      typeToConfirm: 'ELIMINAR',
    });
    if (!ok) return;
    await backups.create(appStore.get(), 'Automático antes de limpar').catch(() => undefined);
    await clearAllData();
    await refresh();
    toast.success('Todos os dados foram eliminados', 'Um backup automático ficou disponível nesta página.');
  };

  const reset = async () => {
    const ok = await confirmDialog({
      title: 'Repor dados de demonstração?',
      description: 'Os orçamentos, clientes e catálogo atuais serão substituídos pelos dados de exemplo. Os dados da empresa são mantidos. É criado um backup automático antes.',
      confirmLabel: 'Repor demonstração',
      variant: 'destructive',
    });
    if (!ok) return;
    await backups.create(appStore.get(), 'Automático antes de repor demo').catch(() => undefined);
    resetToDemo();
    await refresh();
    toast.success('Dados de demonstração repostos');
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title="Armazenamento local" description="Os dados ficam apenas neste navegador e dispositivo." icon={<IconDatabase />} />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Orçamentos', data.quotes.length],
              ['Clientes', data.clients.length],
              ['Serviços', data.services.length],
              ['Tamanho', `${(size / 1024).toFixed(0)} KB`],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">{l}</p>
                <p className="text-lg font-semibold text-slate-900 tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            LocalStorage (dados) + IndexedDB (logótipo e backups).
            {status.lastSaved && ` Última gravação: ${formatDateTime(status.lastSaved)}.`}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={exportJson}>
              <IconDownload /> Exportar tudo (JSON)
            </Button>
            <Button variant="secondary" onClick={() => importRef.current?.click()}>
              <IconUpload /> Importar JSON
            </Button>
          </div>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importJson(e.target.files?.[0])} data-testid="import-input" />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Backups no navegador"
          description="Pontos de restauro guardados em IndexedDB."
          icon={<IconBackup />}
          action={
            <Button size="sm" onClick={createBackup} disabled={!!idbError}>
              <IconBackup /> Criar backup
            </Button>
          }
        />
        {idbError ? (
          <p className="p-5 text-sm text-rose-600">{idbError}. Use a exportação JSON como alternativa.</p>
        ) : loading ? (
          <p className="p-5 text-sm text-slate-500">A carregar…</p>
        ) : list.length === 0 ? (
          <p className="p-5 text-center text-sm text-slate-500">Ainda não existem backups.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {list.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-slate-900">{b.label}</p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(b.createdAt)} · {b.counts.quotes} orçamentos · {(b.size / 1024).toFixed(0)} KB
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => restore(b)}>
                  <IconRestore /> Restaurar
                </Button>
                <Button size="icon-sm" variant="destructive-ghost" onClick={() => removeBackup(b)} aria-label="Eliminar backup">
                  <IconTrash />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="border-rose-200 xl:col-span-2">
        <CardHeader title="Zona de risco" icon={<IconWarning />} />
        <CardBody className="flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" onClick={reset}>
            <IconRestore /> Repor dados de demonstração
          </Button>
          <Button variant="destructive" onClick={clearAll}>
            <IconTrash /> Limpar todos os dados
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
