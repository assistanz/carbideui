// projects/carbon-angular/src/lib/ngcc-table/ngcc-table.component.ts
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  computed,
  effect,
  signal,
  OnInit,
  runInInjectionContext,
  inject,
  Injector,
  Directive,
  TemplateRef,
  contentChild,
  contentChildren,
  input,
} from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import {
  NgccTableCellEdit,
  NgccTableColumn,
  NgccTableConfig,
  NgccTableQuery,
  NgccTableRowAction,
  NgccTableRowActionEvent,
} from './ngcc-table.types';
import { NgccTableToolbar } from './ngcc-table-toolbar';
import { NgccOverflowMenu, NgccOverflowMenuItem } from '../ngcc-overflow-menu/ngcc-overflow-menu';
import { NgccTableService } from './ngcc-table.service';
import { NgccCheckbox } from '../ngcc-checkbox/ngcc-checkbox';
import { NgccIcon } from '../ngcc-icons/ngcc-icon';
import { NgccTableSearchService } from './ngcc-table-search.service';
import { NgccPagination } from '../ngcc-pagination/ngcc-pagination';
import { NgccSkeleton } from '../ngcc-skeleton/ngcc-skeleton';
import { NgccIconNameType } from '../ngcc-icons/icons';
import { NGCC_STATUS_TAG, NgccTag, NgccTagType } from '../ngcc-tag/ngcc-tag';

/**
 * Marks the template shown under an expanded row:
 * `<ng-template ngccTableExpandedRow let-row let-index="index">...</ng-template>`
 */
@Directive({ selector: 'ng-template[ngccTableExpandedRow]', standalone: true })
export class NgccTableExpandedRowDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/**
 * Custom content for one column's cells:
 * `<ng-template ngccTableCell="owner" let-row let-value="value" let-index="index">...</ng-template>`
 * Use it for inputs, selects, tags or anything the built-in cell types do not cover.
 */
@Directive({ selector: 'ng-template[ngccTableCell]', standalone: true })
export class NgccTableCellDirective {
  /** Column `key` this template renders. */
  readonly key = input.required<string>({ alias: 'ngccTableCell' });
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

let nextTableId = 0;

@Component({
  selector: 'ngcc-table',
  standalone: true,
  imports: [
    CommonModule,
    NgTemplateOutlet,
    NgccCheckbox,
    NgccIcon,
    NgccOverflowMenu,
    NgccPagination,
    NgccSkeleton,
    NgccTag,
  ],
  templateUrl: './ngcc-table.html',
  styleUrls: ['./ngcc-table.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cds--data-table-wrapper' },
})
export class NgccTable<T = unknown> implements OnInit, OnChanges {
  private readonly searchService = inject(NgccTableSearchService<T>);

  // @Input properties
  @Input() columns: NgccTableColumn<T>[] = [];
  @Input() rows: T[] = [];
  @Input() loading = false;
  @Input() config: NgccTableConfig = { pagination: true, pageSize: 10, rowSelection: 'multiple' };

  // Two-way binding for sortState (model)
  @Input() set sortState(val: { key: string; dir: 'asc' | 'desc' } | null) {
    this._sortState.set(val);
  }
  get sortState(): { key: string; dir: 'asc' | 'desc' } | null {
    return this._sortState();
  }
  @Output() sortStateChange = new EventEmitter<{ key: string; dir: 'asc' | 'desc' } | null>();

  // @Output events
  @Output() rowSelect = new EventEmitter<T[]>();
  @Output() searchChange = new EventEmitter<string>();
  /**
   * Server-side mode (`config.serverSide`): emits whenever the page, page size, sort or search
   * changes, so the app can fetch the matching rows.
   */
  @Output() queryChange = new EventEmitter<NgccTableQuery>();
  /** A row action menu item was chosen. */
  @Output() rowAction = new EventEmitter<NgccTableRowActionEvent<T>>();
  /** Emits when a row is expanded or collapsed. */
  @Output() rowExpand = new EventEmitter<{ row: T; expanded: boolean }>();

  /** Row-level check, run after every cell edit and by `validate()`. Return a message or `null`. */
  @Input() rowValidator: ((row: T) => string | null) | undefined = undefined;
  /** A built-in editor changed a cell. */
  @Output() cellEdit = new EventEmitter<NgccTableCellEdit<T>>();
  /** All rows became valid, or at least one became invalid (after an edit or `validate()`). */
  @Output() validityChange = new EventEmitter<boolean>();

  /** Custom cell templates, by column key. */
  protected readonly cellTemplates = contentChildren(NgccTableCellDirective);
  private readonly cellTemplateMap = computed(
    () => new Map(this.cellTemplates().map((d) => [d.key(), d.template])),
  );
  protected readonly tableId = `ngcc-table-${nextTableId++}`;

  // Validation messages by row object, so they survive sorting and paging.
  private readonly cellErrors = new WeakMap<object, Record<string, string>>();
  private readonly invalidRows = new Set<object>();
  private readonly errorsVersion = signal(0);

  /** Template for the content under an expanded row. Its presence turns on the expand column. */
  protected readonly expandedTemplate = contentChild(NgccTableExpandedRowDirective);
  protected readonly expanded = signal<Set<number>>(new Set());

  // Internal state
  private readonly _sortState = signal<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  private readonly _columns = signal<NgccTableColumn<T>[]>([]);
  private readonly _rows = signal<T[]>([]);
  private readonly _loading = signal(false);
  private readonly _config = signal<NgccTableConfig>({
    pagination: true,
    pageSize: 10,
    rowSelection: 'multiple',
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['columns']) this._columns.set(changes['columns'].currentValue ?? []);
    if (changes['rows']) {
      this._rows.set(changes['rows'].currentValue ?? []);
      // selection and expansion are keyed by row position, which a new array invalidates
      if (!changes['rows'].firstChange) {
        this.selected.set(new Set());
        this.expanded.set(new Set());
      }
    }
    if (changes['loading']) this._loading.set(changes['loading'].currentValue ?? false);
    if (changes['config'])
      this._config.set(
        changes['config'].currentValue ?? {
          pagination: true,
          pageSize: 10,
          rowSelection: 'multiple',
        },
      );
    if (changes['sortState']) this._sortState.set(changes['sortState'].currentValue ?? null);
  }

  // Template accessor methods
  getColumns(): NgccTableColumn<T>[] {
    return this._columns();
  }
  getRows(): T[] {
    return this._rows();
  }
  getLoading(): boolean {
    return this._loading();
  }
  getConfig(): NgccTableConfig {
    return this._config();
  }
  getSortStateValue(): { key: string; dir: 'asc' | 'desc' } | null {
    return this._sortState();
  }
  allowSelection(): boolean {
    const cfg = this.getConfig();
    return cfg.rowSelection !== 'none';
  }

  hoveredCol: string | null = null;

  private readonly injector = inject(Injector);
  private readonly service = inject(NgccTableService<T>);
  protected readonly searchExpanded = signal(false);

  protected readonly currentPage = signal(0);
  protected readonly searchQuery = signal('');
  protected readonly selected = signal<Set<number>>(new Set());

  // derived computed view of rows (sorting + filtering + pagination)
  protected readonly processedRows = computed(() => {
    // Server-side: the app already filtered, sorted and sliced; show exactly what it gave us.
    if (this.isServerSide()) return this.getRows() || [];
    const rows = (this.getRows() || []).slice();
    const sort = this.getSortStateValue();
    const q = this.searchService.query().trim().toLowerCase();

    let filtered = rows;
    if (q) {
      const keys = (this.getColumns() || []).map((c) => c.key);
      filtered = this.searchService.filterLocal(rows, keys);
    }
    // sorting
    if (sort) {
      filtered.sort((a, b) => {
        const av = (a as Record<string, unknown>)[sort.key];
        const bv = (b as Record<string, unknown>)[sort.key];
        if (av === null || av === undefined) {
          return bv === null || bv === undefined ? 0 : -1;
        }
        if (bv === null || bv === undefined) return 1;
        // numeric vs string fallback
        const aNum = Number(av);
        const bNum = Number(bv);
        const cmp =
          !isNaN(aNum) && !isNaN(bNum) ? aNum - bNum : String(av).localeCompare(String(bv));
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    // pagination
    const cfg = this.getConfig();
    if (cfg?.pagination) {
      const pageSize = this.pageSize();
      const page = Math.max(0, this.currentPage());
      const start = page * pageSize;
      return filtered.slice(start, start + pageSize);
    }
    return filtered;
  });

  // expose total pages
  protected readonly totalPages = computed(() => {
    const cfg = this.getConfig();
    if (!cfg?.pagination) return 1;
    return Math.max(1, Math.ceil(this.totalCount() / this.pageSize()));
  });

  protected isServerSide(): boolean {
    return this.getConfig().serverSide === true;
  }

  /** Page size chosen in the pagination control; falls back to `config.pageSize`. */
  private readonly pageSizeOverride = signal<number | null>(null);
  protected readonly pageSize = computed(
    () => this.pageSizeOverride() ?? this._config().pageSize ?? 10,
  );

  /** Rows the pager counts: the server's total, or everything after local search. */
  protected readonly totalCount = computed(() => {
    const cfg = this._config();
    if (cfg.serverSide) return Math.max(cfg.totalItems ?? 0, (this._rows() || []).length);
    const q = this.searchService.query().trim();
    const rows = this._rows() || [];
    return q
      ? this.searchService.filterLocal(
          rows,
          this._columns().map((c) => c.key),
        ).length
      : rows.length;
  });

  /** Toolbar placed inside the table; in server-side mode its search drives `queryChange`. */
  private readonly toolbar = contentChild(NgccTableToolbar);

  constructor() {
    effect((onCleanup) => {
      const toolbar = this.toolbar();
      if (!toolbar || !this.isServerSide()) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const sub = toolbar.searchChanged.subscribe((value) => {
        clearTimeout(timer);
        const wait = this.getConfig().search?.debounceMs ?? 300;
        timer = setTimeout(() => this.handleSearchInput(value), wait);
      });
      onCleanup(() => {
        clearTimeout(timer);
        sub.unsubscribe();
      });
    });
    effect(() => {
      this.service.setColumns(this.getColumns());
      this.service.setRows(this.getRows());
    });
  }

  ngOnInit(): void {
    runInInjectionContext(this.injector, () => {
      effect(() => {
        // reset pagination when rows change
        this.currentPage.set(0);
      });
    });
  }

  /** Position of a row in the original `rows` input (selection and expansion key on this). */
  private readonly rowIndexMap = computed(() => {
    const map = new Map<T, number>();
    (this.getRows() || []).forEach((r, i) => map.set(r, i));
    return map;
  });

  protected absIndex(row: T): number {
    return this.rowIndexMap().get(row) ?? -1;
  }

  protected isSelected(row: T): boolean {
    return this.selected().has(this.absIndex(row));
  }

  protected isExpandable(): boolean {
    return !!this.expandedTemplate() && this.getConfig().expandable !== false;
  }

  protected isExpanded(row: T): boolean {
    return this.expanded().has(this.absIndex(row));
  }

  protected toggleExpand(row: T): void {
    const idx = this.absIndex(row);
    const next = new Set(this.expanded());
    const open = !next.has(idx);
    if (open) next.add(idx);
    else next.delete(idx);
    this.expanded.set(next);
    this.rowExpand.emit({ row, expanded: open });
  }

  /** Columns the body spans: data + selection + expand. */
  protected columnCount(): number {
    return (
      this.getColumns().length +
      (this.allowSelection() ? 1 : 0) +
      (this.isExpandable() ? 1 : 0) +
      (this.hasRowActions() ? 1 : 0)
    );
  }

  protected hasRowActions(): boolean {
    return (this.getConfig().rowActions?.length ?? 0) > 0;
  }

  /** Menu items for one row: hidden actions dropped, `disabled` resolved. */
  protected actionItems(row: T): NgccOverflowMenuItem[] {
    return (this.getConfig().rowActions ?? [])
      .filter((a) => !a.visible || a.visible(row))
      .map((a) => ({
        id: a.id,
        label: a.label,
        danger: a.danger,
        divider: a.divider,
        disabled: typeof a.disabled === 'function' ? a.disabled(row) : a.disabled,
      }));
  }

  protected onActionSelected(row: T, item: NgccOverflowMenuItem): void {
    const action = (this.getConfig().rowActions ?? []).find((a) => a.id === item.id);
    if (action)
      this.rowAction.emit({
        action: action as NgccTableRowAction<T>,
        row,
        rowIndex: this.absIndex(row),
      });
  }

  protected statusType(col: NgccTableColumn<T>, value: unknown): NgccTagType {
    const key = String(value ?? '');
    const mapped = col.statusMap?.[key];
    if (mapped) return mapped;
    const builtin = (NGCC_STATUS_TAG as Record<string, NgccTagType>)[key.toLowerCase()];
    return builtin ?? 'gray';
  }

  protected cellTemplate(key: string): TemplateRef<unknown> | null {
    return this.cellTemplateMap().get(key) ?? null;
  }

  protected cellError(row: T, key: string): string {
    this.errorsVersion();
    return this.cellErrors.get(row as object)?.[key] ?? '';
  }

  /** Message for the row as a whole (key `''`). */
  protected rowError(row: T): string {
    return this.cellError(row, '');
  }

  protected errorId(row: T, key: string): string {
    return `${this.tableId}-error-${this.absIndex(row)}-${key || 'row'}`;
  }

  protected selectValue(col: NgccTableColumn<T>, row: T): string {
    return this.stringify((row as Record<string, unknown>)[col.key]);
  }

  /** Writes an edit into the row, validates it and reports it. */
  protected commit(row: T, col: NgccTableColumn<T>, raw: string): void {
    const record = row as Record<string, unknown>;
    let value: unknown = raw;
    if (col.editor === 'number') value = raw.trim() === '' ? null : Number(raw);
    if (col.editor === 'select') {
      value = col.options?.find((o) => String(o.value) === raw)?.value ?? raw;
    }
    const previous = record[col.key];
    record[col.key] = value;
    const wasValid = this.invalidRows.size === 0;
    this.validateRow(row);
    this.errorsVersion.update((v) => v + 1);
    this.cellEdit.emit({
      row,
      rowIndex: this.absIndex(row),
      key: col.key,
      value,
      previous,
      error: this.cellErrors.get(row as object)?.[col.key] ?? null,
    });
    if (wasValid !== (this.invalidRows.size === 0)) this.validityChange.emit(!wasValid);
  }

  /**
   * Validates every row (all pages, not only the visible one) and shows the messages.
   * Returns `true` when everything is valid. Call it before saving.
   */
  validate(): boolean {
    const wasValid = this.invalidRows.size === 0;
    for (const row of this.getRows() || []) this.validateRow(row);
    this.errorsVersion.update((v) => v + 1);
    const valid = this.invalidRows.size === 0;
    if (wasValid !== valid) this.validityChange.emit(valid);
    return valid;
  }

  private validateRow(row: T): void {
    const errors: Record<string, string> = {};
    for (const col of this.getColumns()) {
      const msg = col.validate?.((row as Record<string, unknown>)[col.key], row);
      if (msg) errors[col.key] = msg;
    }
    const rowMsg = this.rowValidator?.(row);
    if (rowMsg) errors[''] = rowMsg;
    if (Object.keys(errors).length) {
      this.cellErrors.set(row as object, errors);
      this.invalidRows.add(row as object);
    } else {
      this.cellErrors.delete(row as object);
      this.invalidRows.delete(row as object);
    }
  }

  /** A click on the row selects it, unless it landed on a control inside the row. */
  protected onRowClick(event: Event, row: T): void {
    if (!this.allowSelection()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, button, a, label, ngcc-checkbox')) return;
    this.toggleRowSelect(row);
  }

  protected toggleRowSelect(row: T): void {
    const idx = this.absIndex(row);
    if (idx < 0) return;
    const single = this.getConfig().rowSelection === 'single';
    const next = single ? new Set<number>() : new Set(this.selected());
    if (this.selected().has(idx)) next.delete(idx);
    else next.add(idx);
    this.selected.set(next);
    const all = this.getRows() || [];
    this.rowSelect.emit(
      Array.from(next)
        .sort((a, b) => a - b)
        .map((i) => all[i]),
    );
  }

  protected isAllSelected(): boolean {
    const visible = this.processedRows();
    return visible.length > 0 && visible.every((r) => this.isSelected(r));
  }

  protected toggleAllRowsSelected(): void {
    const visible = this.processedRows();
    const next = new Set(this.selected());
    if (this.isAllSelected()) visible.forEach((r) => next.delete(this.absIndex(r)));
    else visible.forEach((r) => next.add(this.absIndex(r)));
    this.selected.set(next);
    const all = this.getRows() || [];
    this.rowSelect.emit(
      Array.from(next)
        .sort((a, b) => a - b)
        .map((i) => all[i]),
    );
  }

  protected readonly isIndeterminate = computed(() => {
    const visible = this.processedRows();
    const count = visible.filter((r) => this.selected().has(this.absIndex(r))).length;
    return count > 0 && count < visible.length;
  });

  protected goToPage(idx: number): void {
    const pages = this.totalPages();
    const next = Math.max(0, Math.min(idx, pages - 1));
    if (next === this.currentPage()) return;
    this.currentPage.set(next);
    this.emitQuery();
  }

  protected onPageSizeChange(size: number): void {
    this.pageSizeOverride.set(size);
    this.currentPage.set(0);
    this.emitQuery();
  }

  /** Server-side mode only: tells the app what to fetch. */
  private emitQuery(): void {
    if (!this.isServerSide()) return;
    this.queryChange.emit({
      page: this.currentPage(),
      pageSize: this.pageSize(),
      sort: this.getSortStateValue(),
      search: this.searchQuery(),
    });
  }
  protected getSortIcon(colKey: string): NgccIconNameType {
    const cur = this.getSortStateValue();
    if (!cur || cur.key !== colKey) return 'sort_icon';
    return cur.dir === 'asc' ? 'arrow_up' : 'arrow_down';
  }

  getSortAria(colKey: string): 'ascending' | 'descending' | 'none' {
    if (this.getSortStateValue()?.key !== colKey) return 'none';
    return this.getSortStateValue()?.dir === 'asc' ? 'ascending' : 'descending';
  }

  getSortAriaLabel(colKey: string): string {
    const current = this.getSortStateValue();
    if (current?.key === colKey) {
      return current.dir === 'asc'
        ? `Sorted ascending by ${colKey}`
        : `Sorted descending by ${colKey}`;
    }
    return `Sort by ${colKey}`;
  }
  protected toggleSort(colKey: string, sortable?: boolean): void {
    if (!sortable) return;
    const cur = this.getSortStateValue();
    let newSort: { key: string; dir: 'asc' | 'desc' } | null;
    if (!cur || cur.key !== colKey) {
      newSort = { key: colKey, dir: 'asc' };
    } else if (cur.dir === 'asc') {
      newSort = { key: colKey, dir: 'desc' };
    } else {
      newSort = null;
    }
    this.sortState = newSort;
    this.sortStateChange.emit(newSort);
    if (this.isServerSide()) {
      this.currentPage.set(0);
      this.emitQuery();
    }
  }
  protected toggleSearchExpand(): void {
    this.searchExpanded.update((s) => !s);
  }
  protected handleSearchInput(value: string): void {
    const cfg = this.getConfig();
    if (cfg.serverSide) {
      this.searchQuery.set(value);
      this.searchChange.emit(value);
      this.currentPage.set(0);
      this.emitQuery();
    } else if (cfg.search?.mode === 'dynamic') {
      this.searchChange.emit(value);
    } else {
      this.searchService.query.set(value);
    }
  }
  protected stringify(value: unknown): string {
    return value === null || value === undefined ? '' : String(value);
  }

  get loadingRows(): unknown[] {
    return Array(this.pageSize() || 0);
  }

  get columnPlaceholders(): unknown[] {
    return Array(this.columnCount() || 0);
  }

  getColumnWidth(col: { width?: number | string }): string | null {
    if (!col.width) return null;

    if (typeof col.width === 'number') {
      return `${col.width}px`;
    }

    return col.width;
  }
}
