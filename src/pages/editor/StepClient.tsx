import { useMemo, useState } from 'react';
import type { ClientSnapshot } from '@/types';
import { useAppData } from '@/store/appStore';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input, Textarea, Checkbox } from '@/components/ui/form';
import { Dropdown } from '@/components/ui/dropdown';
import { Button } from '@/components/ui/button';
import { IconBuilding, IconChevronDown, IconSearch, IconUser, IconX } from '@/components/icons';
import { matches } from '@/lib/utils';
import type { Errors } from '@/lib/validation';

interface Props {
  client: ClientSnapshot;
  clientId: string | null;
  onChange: (patch: Partial<ClientSnapshot>) => void;
  onSelectClient: (id: string | null) => void;
  errors: Errors<ClientSnapshot>;
  saveToClients: boolean;
  onSaveToClients: (v: boolean) => void;
}

export function StepClient({ client, clientId, onChange, onSelectClient, errors, saveToClients, onSaveToClients }: Props) {
  const clients = useAppData((d) => d.clients);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => clients.filter((c) => matches(q, c.company, c.contact, c.email)).slice(0, 8), [clients, q]);
  const linked = clients.find((c) => c.id === clientId);

  const text = (key: keyof ClientSnapshot, label: string, opts: { required?: boolean; type?: string; placeholder?: string; hint?: string; autoComplete?: string } = {}) => (
    <Field label={label} required={opts.required} error={errors[key]} hint={opts.hint}>
      {(id) => (
        <Input
          id={id}
          type={opts.type ?? 'text'}
          value={client[key]}
          invalid={!!errors[key]}
          placeholder={opts.placeholder}
          autoComplete={opts.autoComplete}
          onChange={(e) => onChange({ [key]: e.target.value })}
        />
      )}
    </Field>
  );

  return (
    <Card>
      <CardHeader
        title="Informações do cliente"
        description="Escolha um cliente existente ou introduza os dados de um novo."
        icon={<IconUser />}
        action={
          <Dropdown
            width={340}
            align="end"
            trigger={(p) => (
              <Button {...p} variant="secondary" size="sm">
                <IconBuilding /> <span className="hidden sm:inline">Selecionar cliente</span>
                <IconChevronDown />
              </Button>
            )}
          >
            {(close) => (
              <div>
                <div className="p-1.5">
                  <Input autoFocus leading={<IconSearch />} placeholder="Pesquisar cliente…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                {filtered.length === 0 && <p className="px-3 py-4 text-center text-[13px] text-slate-500">Nenhum cliente encontrado.</p>}
                {filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectClient(c.id);
                      close();
                    }}
                    className="flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left hover:bg-slate-100"
                  >
                    <span className="text-[13px] font-medium text-slate-900">{c.company}</span>
                    <span className="text-xs text-slate-500">{[c.contact, c.email].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
            )}
          </Dropdown>
        }
      />
      <CardBody className="space-y-5">
        {linked && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-brand/[0.06] px-3.5 py-2.5 text-[13px] text-slate-700 ring-1 ring-inset ring-brand/15">
            <span>
              Associado ao cliente <strong className="font-semibold text-slate-900">{linked.company}</strong>. As alterações atualizam a ficha do cliente.
            </span>
            <button type="button" onClick={() => onSelectClient(null)} className="grid size-6 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white" aria-label="Desassociar cliente">
              <IconX className="size-3.5" />
            </button>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {text('company', 'Nome da empresa', { required: true, placeholder: 'Ex.: Clínica Sorriso, Lda.', autoComplete: 'organization' })}
          {text('contact', 'Nome do responsável', { required: true, placeholder: 'Ex.: Marta Fonseca', autoComplete: 'name' })}
          {text('email', 'E-mail', { required: true, type: 'email', placeholder: 'nome@empresa.pt', autoComplete: 'email' })}
          {text('phone', 'Telefone', { required: true, type: 'tel', placeholder: '+351 912 345 678', autoComplete: 'tel' })}
          {text('nif', 'NIF', { placeholder: 'Opcional', hint: 'NIF português validado automaticamente' })}
          {text('website', 'Website', { placeholder: 'Opcional — www.empresa.pt' })}
          <div className="sm:col-span-2">{text('address', 'Morada', { placeholder: 'Opcional', autoComplete: 'street-address' })}</div>
          <Field label="Observações" className="sm:col-span-2" hint="Notas internas sobre o cliente (não aparecem na proposta).">
            {(id) => <Textarea id={id} rows={3} value={client.notes} onChange={(e) => onChange({ notes: e.target.value })} />}
          </Field>
        </div>
        {!linked && <Checkbox checked={saveToClients} onChange={onSaveToClients} label="Guardar este cliente na lista de clientes ao guardar o orçamento" />}
      </CardBody>
    </Card>
  );
}
