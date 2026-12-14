"use client";

// Clients (screen 8) and the unit page's owners: add by hand, remove, and
// (on the Clients screen) upload a sheet with Unit / Name / Email / Type.
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileSpreadsheet, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ClientRow } from "@/lib/import/clients-sheet";
import { addClient, deleteClient, importClients } from "../actions";

export type ClientView = {
  id: string;
  unitCode: string;
  name: string;
  email: string;
  role: "to" | "cc";
};

export function ClientsManager({
  clients,
  canEdit,
  unitCode,
}: {
  clients: ClientView[];
  canEdit: boolean;
  /** on a unit page: the unit is fixed and the sheet upload is hidden */
  unitCode?: string;
}) {
  const router = useRouter();
  const sheetInput = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [q, setQ] = useState("");
  const [form, setForm] = useState({
    unitCode: unitCode ?? "",
    name: "",
    email: "",
    role: "to" as "to" | "cc",
  });
  const [sheet, setSheet] = useState<{
    fileName: string;
    rows: ClientRow[];
    problems: string[];
  } | null>(null);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n
      ? clients.filter((c) => `${c.unitCode} ${c.name} ${c.email}`.toLowerCase().includes(n))
      : clients;
  }, [clients, q]);

  function add(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await addClient(form);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Client added.");
      setForm((f) => ({ ...f, name: "", email: "", unitCode: unitCode ?? f.unitCode }));
      router.refresh();
    });
  }

  function remove(c: ClientView) {
    if (!window.confirm(`Remove ${c.email} from ${c.unitCode}?`)) return;
    startTransition(async () => {
      const res = await deleteClient({ id: c.id });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  async function read(file: File) {
    try {
      const [{ readXlsx }, { readClientsSheet }] = await Promise.all([
        import("@/lib/import/xlsx"),
        import("@/lib/import/clients-sheet"),
      ]);
      const result = readClientsSheet(readXlsx(new Uint8Array(await file.arrayBuffer())));
      setSheet({ fileName: file.name, ...result });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The sheet could not be read.");
    }
  }

  function applySheet() {
    if (!sheet?.rows.length) return;
    startTransition(async () => {
      const res = await importClients({
        rows: sheet.rows.map((r) => ({
          unitCode: r.unitCode,
          name: r.name,
          email: r.email,
          role: r.role,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${res.data.added} client email(s) added${res.data.skipped ? `, ${res.data.skipped} were already there` : ""}.`,
      );
      setSheet(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {canEdit ? (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2" data-testid="add-client">
          {unitCode ? null : (
            <Input
              placeholder="Unit, e.g. GV-63"
              aria-label="Unit"
              value={form.unitCode}
              onChange={(e) => setForm({ ...form, unitCode: e.target.value })}
              className="w-36"
            />
          )}
          <Input
            placeholder="Name, e.g. Mr. Gasser Ibrahim"
            aria-label="Client name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-60"
          />
          <Input
            placeholder="Email"
            aria-label="Client email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-60"
          />
          <select
            aria-label="To or CC"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as "to" | "cc" })}
          >
            <option value="to">To</option>
            <option value="cc">CC</option>
          </select>
          <Button type="submit" disabled={isPending}>
            Add
          </Button>
          {unitCode ? null : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => sheetInput.current?.click()}
                disabled={isPending}
              >
                <FileSpreadsheet /> Upload a sheet
              </Button>
              <input
                ref={sheetInput}
                type="file"
                accept=".xlsx"
                className="hidden"
                data-testid="clients-sheet"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void read(f);
                  e.target.value = "";
                }}
              />
            </>
          )}
        </form>
      ) : null}

      {sheet ? (
        <div className="space-y-2 rounded-lg border p-4 text-sm" data-testid="sheet-preview">
          <p>
            <span className="font-medium">{sheet.fileName}</span>: {sheet.rows.length} client
            email(s) for {new Set(sheet.rows.map((r) => r.unitKey)).size} unit(s). Emails already on
            a unit are skipped.
          </p>
          {sheet.problems.length ? (
            <ul className="max-h-40 list-disc overflow-auto pl-5 text-amber-700 dark:text-amber-300">
              {sheet.problems.slice(0, 50).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={applySheet} disabled={isPending || !sheet.rows.length}>
              Add {sheet.rows.length} client email(s)
            </Button>
            <Button variant="ghost" onClick={() => setSheet(null)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {unitCode ? null : (
        <Input
          placeholder="Search unit, name or email…"
          aria-label="Search clients"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-72"
        />
      )}
      <Table data-testid="clients">
        <TableHeader>
          <TableRow>
            {unitCode ? null : <TableHead>Unit</TableHead>}
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>To / CC</TableHead>
            {canEdit ? <TableHead className="w-10" /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((c) => (
            <TableRow key={c.id}>
              {unitCode ? null : <TableCell className="font-medium">{c.unitCode}</TableCell>}
              <TableCell>{c.name}</TableCell>
              <TableCell>{c.email}</TableCell>
              <TableCell>{c.role === "to" ? "To" : "CC"}</TableCell>
              {canEdit ? (
                <TableCell>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove ${c.email}`}
                    onClick={() => remove(c)}
                    disabled={isPending}
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
          {!shown.length ? (
            <TableRow>
              <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                {unitCode ? "No client email yet — the Outlook draft needs one." : "No clients."}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}
