import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgccColorThemeService } from '../ngcc-color-theme/ngcc-color-theme.service';
import { NgccTable, NgccTableExpandedRowDirective } from './ngcc-table';
import type {
  NgccTableColumn,
  NgccTableConfig,
  NgccTableQuery,
  NgccTableRowActionEvent,
} from './ngcc-table.types';
import { NgccTableToolbar } from './ngcc-table-toolbar';
import { NgccTableSkeleton } from './ngcc-table-skeleton';

const meta: Meta<NgccTable> = {
  title: 'Components/Table',
  component: NgccTable,
  tags: ['autodocs'],
  decorators: [
    moduleMetadata({
      imports: [
        CommonModule,
        NgccTable,
        NgccTableExpandedRowDirective,
        NgccTableToolbar,
        NgccTableSkeleton,
      ],
    }),
  ],
  argTypes: {
    loading: { control: 'boolean' },
    // columns/rows are complex objects; keep them editable as JSON
    columns: { control: 'object' },
    rows: { control: 'object' },
    config: { control: 'object' },
  },
};
export default meta;

type Story = StoryObj<NgccTable>;

/* ---------------------
Shared sample data
--------------------- */
const sampleColumns: NgccTableColumn[] = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'role', header: 'Role', sortable: true },
  { key: 'location', header: 'Location' },
];

const sampleRows = [
  { name: 'Ava', role: 'Engineer', location: 'Berlin' },
  { name: 'Kai', role: 'Designer', location: 'Toronto' },
  { name: 'Ravi', role: 'Product', location: 'Bengaluru' },
  { name: 'Maya', role: 'Data', location: 'London' },
];

/* --- 1. Default table --- */
export const Default: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: { pagination: false, pageSize: 10, rowSelection: 'none' },
  },
  render: (args) => ({
    props: args,
    template: `       <div style="padding: 20px; max-width: 900px;">         <ngcc-table           [columns]="columns"           [rows]="rows"           [loading]="loading"           [config]="config"         ></ngcc-table>       </div>
    `,
  }),
};

/* --- 2. Sortable (click headers to sort) --- */
export const Sortable: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: { pagination: false, pageSize: 10, rowSelection: 'none' },
  },
  render: (args) => ({
    props: args,
    template: `       <div style="padding: 20px;">         <p style="margin-bottom:8px;">Click the column headers (Name / Role) to toggle sorting.</p>         <ngcc-table           [columns]="columns"           [rows]="rows"           [loading]="loading"           [config]="config"         ></ngcc-table>       </div>
    `,
  }),
};

/* --- 3. Selectable rows (checkbox + multi-select) --- */
export const Selectable: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: { pagination: false, pageSize: 10, rowSelection: 'multiple' },
  },
  render: (args) => ({
    props: {
      ...args,
      onRowSelect: (selected: any[]) => {
        console.log('selected', selected);
      },
    },
    template: `
      <div style="padding: 20px;">
        <p style="margin-bottom:8px;">Row selection enabled (click row or checkbox).</p>
        <ngcc-table
          [columns]="columns"
          [rows]="rows"
          [loading]="loading"
          [config]="config"
          (rowSelect)="onRowSelect($event)"
        ></ngcc-table>
      </div>
    `,
  }),
};

export const Toolbar: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: { pagination: false, pageSize: 10, rowSelection: 'multiple' },
  },
  render: (args) => ({
    props: {
      ...args,
      onSearch: (query: string) => {
        console.log('Search triggered:', query);
      },
    },
    template: `
      <div style="padding: 20px;">
        <ngcc-table [columns]="columns" [rows]="rows">
          <ngcc-table-toolbar
            [totalRows]="rows.length"
            (searchChanged)="onSearch($event)"
          ></ngcc-table-toolbar>
        </ngcc-table>

        <br><br>

        <ngcc-table-toolbar
          [totalRows]="rows.length"
          (searchChanged)="onSearch($event)"
        ></ngcc-table-toolbar>

        <ngcc-table [columns]="columns" [rows]="rows"></ngcc-table>
      </div>
    `,
  }),
};

/* --- 4. Loading / Skeleton state --- */
export const SkeletonStates: Story = {
  args: {
    columns: sampleColumns,
    rows: [],
    loading: true,
    config: { pagination: false, pageSize: 5, rowSelection: 'none' },
  },
  render: (args) => ({
    props: args,
    template: `
      <div style="padding: 20px;">
      Full Table:
  <br>
  <br>
         <ngcc-table-skeleton
    [columns]="columns.length || 3"
    [rows]="config?.pageSize || 5"
    mode="full"
  ></ngcc-table-skeleton>
   </div>
    `,
  }),
};

/* --- 5. Pagination (client-side) --- */
export const Pagination: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: { pagination: true, pageSize: 2, rowSelection: 'multiple' },
  },
  render: (args) => ({
    props: args,
    template: `       <div style="padding: 20px;">         <p style="margin-bottom:8px;">Pagination enabled — page size 2.</p>         <ngcc-table           [columns]="columns"           [rows]="rows"           [loading]="loading"           [config]="config"         ></ngcc-table>       </div>
    `,
  }),
};

/* --- 6. Static search --- */
export const StaticSearch: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: {
      pagination: false,
      pageSize: 10,
      rowSelection: 'none',
      search: { enabled: true, mode: 'static' },
    },
  },
  render: (args) => ({
    props: {
      ...args,
      onSearch: (term: string) => {
        console.log('Static search term:', term);
      },
    },
    template: `
      <div style="padding: 20px;">
        <ngcc-table-toolbar
          [totalRows]="rows.length"
          searchMode="local"
          (searchChanged)="onSearch($event)"
        ></ngcc-table-toolbar>

        <ngcc-table [columns]="columns" [rows]="rows"></ngcc-table>
      </div>
    `,
  }),
};

/* --- 7. Dynamic search --- */
export const DynamicSearch: Story = {
  args: {
    columns: sampleColumns,
    rows: sampleRows,
    loading: false,
    config: {
      pagination: false,
      pageSize: 10,
      rowSelection: 'none',
      search: { enabled: true, mode: 'dynamic' },
    },
  },
  render: (args) => ({
    props: {
      ...args,
      onSearchChange: (term: string) => {
        console.log('Dynamic search triggered:', term);
      },
    },
    template: `
      <div style="padding: 20px;">
        <p>Dynamic search emits query string to parent (console logs it).</p>

        <ngcc-table-toolbar
  [totalRows]="rows.length"
  searchMode="remote"
  (searchChanged)="onSearchChange($event)"
>
  <button ngcc-toolbar-actions class="cds--btn cds--btn--primary">Add User</button>
</ngcc-table-toolbar>

<ngcc-table
   [columns]="columns"
           [rows]="rows"
           [loading]="loading"
           [config]="config"
></ngcc-table>

      </div>
    `,
  }),
};

/* --- Invoice table: status cell, expandable rows, selection --- */
const invoiceColumns: NgccTableColumn[] = [
  { key: 'id', header: 'Invoice', sortable: true },
  { key: 'client', header: 'Client', sortable: true },
  { key: 'amount', header: 'Amount ($)', sortable: true, align: 'end' },
  {
    key: 'status',
    header: 'Status',
    sortable: true,
    cell: 'status',
    statusMap: { Paid: 'green', Overdue: 'red', Draft: 'gray', Sent: 'blue' },
  },
];

const invoiceRows = [
  { id: 'INV-1042', client: 'Acme Corp', amount: 1240, status: 'Paid', due: '2026-10-01' },
  { id: 'INV-1043', client: 'Globex', amount: 3410, status: 'Overdue', due: '2026-09-15' },
  { id: 'INV-1044', client: 'Initech', amount: 900, status: 'Sent', due: '2026-11-02' },
  { id: 'INV-1045', client: 'Umbrella', amount: 2100, status: 'Draft', due: '2026-11-20' },
];

export const ExpandableRow: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Status cells (`cell: "status"` + `statusMap`), expandable rows (`<ng-template ngccTableExpandedRow>`), sortable columns and row selection. Selection and expansion follow the row, so they survive sorting.',
      },
    },
  },
  render: () => ({
    props: {
      columns: invoiceColumns,
      rows: invoiceRows,
      config: { pagination: false, rowSelection: 'multiple' },
    },
    template: `
      <ngcc-table [columns]="columns" [rows]="rows" [config]="config">
        <ng-template ngccTableExpandedRow let-row>
          <strong>{{ row.id }}</strong> for {{ row.client }}: due {{ row.due }}.
        </ng-template>
      </ngcc-table>`,
  }),
};

/** Inline editors per row, with cell validation, a row-level rule and a custom cell template. */
export const Editable: Story = {
  render: () => ({
    props: {
      columns: [
        {
          key: 'name',
          header: 'Volume',
          editor: 'text',
          validate: (v: unknown) => (String(v).trim() ? null : 'Name is required'),
        },
        {
          key: 'size',
          header: 'Size (GB)',
          editor: 'number',
          min: 1,
          validate: (v: unknown) => (typeof v === 'number' && v >= 1 ? null : 'At least 1 GB'),
        },
        {
          key: 'tier',
          header: 'Tier',
          editor: 'select',
          options: [
            { value: 'hot', label: 'Hot' },
            { value: 'cold', label: 'Cold' },
          ],
        },
      ],
      rows: [
        { name: 'data-a', size: 10, tier: 'hot' },
        { name: 'data-b', size: 80, tier: 'cold' },
      ],
      config: { pagination: false, rowSelection: 'none' },
      rowValidator: (r: { tier: string; size: number }) =>
        r.tier === 'cold' && r.size > 50 ? 'Cold storage is limited to 50 GB' : null,
    },
    template: `<ngcc-table #t [columns]="columns" [rows]="rows" [config]="config" [rowValidator]="rowValidator" />
      <button type="button" class="cds--btn cds--btn--secondary" (click)="t.validate()">Validate all</button>`,
  }),
};

/* --- Server-driven table with row actions, a filter and a color-theme preset --- */
interface ServerUser {
  id: number;
  name: string;
  role: string;
  status: string;
}

const ROLES = ['Engineer', 'Designer', 'Product', 'Data'];
const STATUSES = ['Running', 'Pending', 'Stopped', 'Error'];
const SERVER_DATA: ServerUser[] = Array.from({ length: 87 }, (_, i) => ({
  id: i + 1,
  name: `User ${String(i + 1).padStart(2, '0')}`,
  role: ROLES[i % ROLES.length],
  status: STATUSES[i % STATUSES.length],
}));

@Component({
  selector: 'ngcc-table-server-demo',
  standalone: true,
  imports: [NgccTable, NgccTableToolbar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div style="padding: 20px">
      <ngcc-table
        [columns]="columns"
        [rows]="rows()"
        [loading]="loading()"
        [config]="config()"
        (queryChange)="fetch($event)"
        (rowAction)="last.set($event.action.label + ' → ' + $event.row.name)"
      >
        <ngcc-table-toolbar searchMode="remote" placeholder="Search users">
          <select
            ngcc-toolbar-actions
            class="cds--select-input"
            aria-label="Filter by role"
            (change)="role.set($any($event.target).value); fetch(lastQuery)"
          >
            <option value="">All roles</option>
            @for (r of roles; track r) {
              <option [value]="r">{{ r }}</option>
            }
          </select>
        </ngcc-table-toolbar>
      </ngcc-table>
      <p>Last action: {{ last() }}</p>
    </div>
  `,
})
class TableServerDemo {
  /** Color-theme preset to apply on top of the toolbar's base theme. */
  readonly preset = input<'none' | 'ocean' | 'royal' | 'ember'>('none');
  private readonly color = inject(NgccColorThemeService);
  protected readonly roles = ROLES;
  protected readonly role = signal('');
  protected readonly rows = signal<ServerUser[]>([]);
  protected readonly loading = signal(false);
  protected readonly last = signal('none');
  protected lastQuery: NgccTableQuery = { page: 0, pageSize: 10, sort: null, search: '' };
  private total = SERVER_DATA.length;
  protected readonly config = signal<NgccTableConfig>({
    serverSide: true,
    pagination: true,
    pageSize: 10,
    totalItems: SERVER_DATA.length,
    rowSelection: 'multiple',
    rowActions: [
      { id: 'edit', label: 'Edit' },
      { id: 'restart', label: 'Restart', disabled: (r) => (r as ServerUser).status === 'Stopped' },
      { id: 'delete', label: 'Delete', danger: true, divider: true },
    ],
  });
  protected readonly columns: NgccTableColumn<ServerUser>[] = [
    { key: 'id', header: 'ID', sortable: true, width: 80 },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'role', header: 'Role', sortable: true },
    { key: 'status', header: 'Status', sortable: true, cell: 'status' },
  ];
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.color.resetOverrides();
    });
    queueMicrotask(() => {
      if (this.preset() !== 'none') this.color.applyPreset(this.preset() as 'ocean');
      this.fetch(this.lastQuery);
    });
  }

  /** Stands in for an HTTP call: filter, sort and slice on the "server", then answer later. */
  protected fetch(q: NgccTableQuery): void {
    this.lastQuery = q;
    this.loading.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      let data = SERVER_DATA.filter(
        (u) =>
          (!this.role() || u.role === this.role()) &&
          (!q.search || u.name.toLowerCase().includes(q.search.toLowerCase())),
      );
      if (q.sort) {
        const { key, dir } = q.sort;
        data = [...data].sort((a, b) => {
          const av = a[key as keyof ServerUser];
          const bv = b[key as keyof ServerUser];
          const c =
            typeof av === 'number' ? av - (bv as number) : String(av).localeCompare(String(bv));
          return dir === 'asc' ? c : -c;
        });
      }
      this.total = data.length;
      this.config.update((c) => ({ ...c, totalItems: this.total }));
      this.rows.set(data.slice(q.page * q.pageSize, (q.page + 1) * q.pageSize));
      this.loading.set(false);
    }, 600);
  }
}

export const ServerSide: StoryObj<TableServerDemo> = {
  name: 'Server-side + row actions',
  decorators: [moduleMetadata({ imports: [TableServerDemo] })],
  argTypes: {
    preset: {
      control: 'select',
      options: ['none', 'ocean', 'royal', 'ember'],
      type: { name: 'string' },
    },
  },
  args: { preset: 'none' },
  render: (args) => ({
    props: args,
    template: `<ngcc-table-server-demo [preset]="preset" />`,
  }),
};
