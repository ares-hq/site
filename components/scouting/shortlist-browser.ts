import { shortlistCsv, type ShortlistExportRow } from './shortlist';

type Scope = { eventCode: string; season: number };
const safeFilename = (code: string) => code.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'event';

export function downloadShortlist(rows: ShortlistExportRow[], scope: Scope) {
  if (typeof document === 'undefined') return false;
  const url = URL.createObjectURL(new Blob([shortlistCsv(rows, scope)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `ares-${scope.season}-${safeFilename(scope.eventCode)}-picks.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return true;
}

/** A local, print-friendly pick sheet. No HTML built from notes, network
 * requests, or third-party destinations. A browser can block the popup. */
export function openShortlistPrint(rows: ShortlistExportRow[], scope: Scope) {
  if (typeof window === 'undefined') return false;
  const view = window.open('about:blank', '_blank', 'popup,width=780,height=680');
  if (!view) return false;
  view.opener = null;
  const doc = view.document;
  doc.title = 'ARES alliance shortlist';
  const style = doc.createElement('style');
  style.textContent = `
    body{font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:#0f1729;margin:22px}
    h1{font-size:22px;margin:0 0 5px}
    p{margin:0 0 14px}
    button{font:inherit;padding:5px 11px;margin-bottom:14px;background:white;border:1px solid #ccd3db;border-radius:6px}
    table{border-collapse:collapse;width:100%;text-align:left}
    th,td{border-bottom:1px solid #d9dee5;padding:7px;vertical-align:top;overflow-wrap:anywhere}
    tr{break-inside:avoid}
    @media print{button{display:none}body{margin:0}}
  `;
  doc.head.append(style);
  const heading = doc.createElement('h1');
  heading.textContent = 'ARES alliance shortlist';
  const event = doc.createElement('p');
  event.textContent = `${scope.eventCode} · ${scope.season}`;
  const print = doc.createElement('button');
  print.type = 'button';
  print.textContent = 'Print';
  print.addEventListener('click', () => view.print());
  const table = doc.createElement('table');
  const head = table.createTHead().insertRow();
  for (const title of ['Pick', 'Team', 'Availability', 'Note']) {
    const th = doc.createElement('th');
    th.scope = 'col';
    th.textContent = title;
    head.append(th);
  }
  const body = table.createTBody();
  for (const [index, entry] of rows.entries()) {
    const row = body.insertRow();
    for (const item of [index + 1, [entry.teamNumber, entry.teamName].filter(Boolean).join(' · '),
      entry.unavailable ? 'Unavailable' : 'Available', entry.note]) row.insertCell().textContent = String(item);
  }
  doc.body.replaceChildren(heading, event, print, table);
  view.focus();
  return true;
}
