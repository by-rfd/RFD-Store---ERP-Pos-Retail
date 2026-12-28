import {
  ArrowUpDown,
  Barcode,
  Eye,
  FileSpreadsheet,
  Filter,
  Grid3x3,
  PanelRight,
  Pencil,
  Pin,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Trash2,
  Type,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface SortOption {
  key: string;
  label: string;
}

export interface DataToolbarProps {
  addLabel?: string;
  addShortcut?: string;
  onAdd?: () => void;
  canEdit?: boolean;
  onEdit?: () => void;
  showCellEdit?: boolean;
  cellEdit?: boolean;
  onToggleCellEdit?: () => void;
  pinned?: boolean;
  onTogglePin?: () => void;
  canDelete?: boolean;
  onDelete?: () => void;
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filterActive?: boolean;
  onToggleFilter?: () => void;
  sortOptions?: SortOption[];
  sortBy?: string;
  onSortChange?: (key: string) => void;
  onToggleColumns?: () => void;
  showBarcodeAction?: boolean;
  onBarcode?: () => void;
  onExportExcel?: () => void;
  onImportExcel?: () => void;
  onDownloadTemplate?: () => void;
  deleteAllLabel?: string;
  onDeleteAll?: () => void;
  leftPanelOpen?: boolean;
  onToggleLeftPanel?: () => void;
}

export function DataToolbar({
  addLabel = 'Tambah',
  addShortcut = 'F3',
  onAdd,
  canEdit = false,
  onEdit,
  showCellEdit = false,
  cellEdit = false,
  onToggleCellEdit,
  pinned = false,
  onTogglePin,
  canDelete = false,
  onDelete,
  search = '',
  onSearchChange,
  searchPlaceholder = 'Cari data...',
  filterActive = false,
  onToggleFilter,
  sortOptions = [],
  sortBy = '',
  onSortChange,
  onToggleColumns,
  showBarcodeAction = false,
  onBarcode,
  onExportExcel,
  onImportExcel,
  onDownloadTemplate,
  deleteAllLabel = 'Hapus Semua Barang',
  onDeleteAll,
  leftPanelOpen = false,
  onToggleLeftPanel,
}: DataToolbarProps) {
  const [searchOpen, setSearchOpen] = useState(Boolean(search));
  const [sortOpen, setSortOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMoreOpen(false);
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F3' && onAdd) {
        e.preventDefault();
        onAdd();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [onAdd]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const hasMoreMenu = Boolean(
    onBarcode || onExportExcel || onImportExcel || onDownloadTemplate || onDeleteAll || onToggleLeftPanel,
  );

  return (
    <div className="flex flex-wrap items-center gap-2 py-2.5 px-3 bg-white border-b border-slate-200">
      {/* Primary blue + Tambah [F3] matching image_a9d57df1.png */}
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-[12.5px] font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] active:bg-[#1E40AF] rounded-lg shadow-xs transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{addLabel}</span>
          {addShortcut && (
            <span className="ml-1 px-1.5 py-0.5 text-[10px] font-semibold bg-white/20 border border-white/25 rounded leading-none">
              {addShortcut}
            </span>
          )}
        </button>
      )}

      {/* Edit */}
      {onEdit && (
        <button
          type="button"
          disabled={!canEdit}
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <Pencil className="w-3.5 h-3.5 text-slate-600" />
          <span>Edit</span>
        </button>
      )}

      {/* Cell Edit */}
      {showCellEdit && onToggleCellEdit && (
        <button
          type="button"
          onClick={onToggleCellEdit}
          className={`inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold border rounded-lg transition-colors whitespace-nowrap ${
            cellEdit
              ? 'bg-amber-50 border-amber-300 text-amber-800'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>Cell Edit</span>
        </button>
      )}

      {/* Pin */}
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          title={pinned ? 'Lepas sematan baris' : 'Sematkan baris terpilih'}
          className={`inline-flex items-center justify-center w-9 h-9 border rounded-lg transition-colors ${
            pinned
              ? 'bg-blue-50 border-[#126AB2] text-[#126AB2]'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Pin className="w-4 h-4" />
        </button>
      )}

      {/* Hapus */}
      {onDelete && (
        <button
          type="button"
          disabled={!canDelete}
          onClick={onDelete}
          className="inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-lg disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Hapus</span>
        </button>
      )}

      {/* Cari */}
      {onSearchChange && (
        searchOpen ? (
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 pl-8 pr-7 w-48 sm:w-56 text-xs bg-slate-50 border border-[#126AB2] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setSearchOpen(false);
              }}
              className="absolute right-2 text-slate-400 hover:text-slate-600"
              aria-label="Tutup pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5 text-slate-600" />
            <span>Cari</span>
          </button>
        )
      )}

      {/* Filter */}
      {onToggleFilter && (
        <button
          type="button"
          onClick={onToggleFilter}
          className={`inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold border rounded-lg transition-colors whitespace-nowrap ${
            filterActive
              ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2]'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Filter</span>
        </button>
      )}

      {/* Sort dropdown */}
      {sortOptions.length > 0 && onSortChange && (
        <div ref={sortRef} className="relative">
          <button
            type="button"
            onClick={() => setSortOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-[12.5px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-600" />
            <span>Sort</span>
          </button>
          {sortOpen && (
            <div className="absolute left-0 top-11 z-40 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 text-xs">
              {sortOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onSortChange(opt.key);
                    setSortOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between ${
                    sortBy === opt.key ? 'font-bold text-[#126AB2] bg-blue-50/50' : 'text-slate-700'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sortBy === opt.key && <span className="w-1.5 h-1.5 rounded-full bg-[#126AB2]" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grid / Columns toggle */}
      {onToggleColumns && (
        <button
          type="button"
          onClick={onToggleColumns}
          title="Atur kolom tabel"
          className="inline-flex items-center justify-center w-9 h-9 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
        >
          <Grid3x3 className="w-4 h-4" />
        </button>
      )}

      {/* More / Panel Dropdown matching image_a9d57df1.png */}
      {hasMoreMenu && (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            title="Aksi lainnya"
            className={`inline-flex items-center justify-center w-9 h-9 border rounded-lg transition-colors ${
              moreOpen
                ? 'bg-slate-100 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>

          {moreOpen && (
            <div className="absolute right-0 top-11 z-40 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-2 text-[12.5px] font-medium text-slate-700">
              {showBarcodeAction && onBarcode && (
                <button
                  type="button"
                  onClick={() => {
                    onBarcode();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 text-left"
                >
                  <Barcode className="w-4 h-4 text-slate-500" />
                  <span>Cetak Barcode</span>
                </button>
              )}
              {onExportExcel && (
                <button
                  type="button"
                  onClick={() => {
                    onExportExcel();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 text-left"
                >
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>Export ke Excel (.xlsx)</span>
                </button>
              )}
              {onDownloadTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    onDownloadTemplate();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 text-left"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#126AB2]" />
                  <span>Download Template Excel</span>
                </button>
              )}
              {onImportExcel && (
                <button
                  type="button"
                  onClick={() => {
                    onImportExcel();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 text-left"
                >
                  <Wrench className="w-4 h-4 text-slate-500" />
                  <span>Import dari Excel</span>
                </button>
              )}
              {onDeleteAll && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAll();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-red-50 hover:text-red-600 flex items-center gap-3 text-left"
                >
                  <Rocket className="w-4 h-4 text-slate-500" />
                  <span>{deleteAllLabel}</span>
                </button>
              )}
              {onToggleLeftPanel && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleLeftPanel();
                    setMoreOpen(false);
                  }}
                  className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center gap-3 text-left border-t border-slate-100 mt-1 pt-2.5"
                >
                  <Eye className="w-4 h-4 text-slate-500" />
                  <span>{leftPanelOpen ? 'Sembunyikan Panel Kiri' : 'Tampilkan Panel Kiri'}</span>
                </button>
              )}
              {!onExportExcel && !onImportExcel && !onDownloadTemplate && !onBarcode && !onDeleteAll && !onToggleLeftPanel && (
                <div className="px-4 py-2 text-xs text-slate-400 flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Tidak ada aksi tambahan
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
