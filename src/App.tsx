import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Layers,
  Type,
  Download,
  Grid,
  Sun,
  Moon,
  Check,
  X,
  RefreshCcw,
  Zap,
  Loader2,
  CheckCircle2,
  HardDrive,
  Plus,
  Trash2,
  Sliders,
  ChevronUp,
  RotateCcw,
  FileText,
} from 'lucide-react';
import { PDFViewer } from './components/PDFViewer';
import { AppConfig, DEFAULT_CONFIG, PageConfig, CustomText } from './types';
import { generatePDF, parsePageRanges } from './services/pdfService';
import { saveSessionConfig, saveSessionFile, loadProject, clearProject } from './services/storageService';
import { clsx } from 'clsx';

const getPdfjs = () => (window as any)['pdfjs-dist/build/pdf'];

const formatIdsToRangeString = (ids: Set<number>) => {
  const indices = Array.from(ids)
    .map((id) => id + 1)
    .sort((a, b) => a - b);
  if (indices.length === 0) return '';
  const ranges: string[] = [];
  let start = indices[0];
  let end = start;
  for (let i = 1; i < indices.length; i++) {
    if (indices[i] === end + 1) {
      end = indices[i];
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`);
      start = indices[i];
      end = start;
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`);
  return ranges.join(', ');
};

const parseSelectionRange = (input: string, totalPages: number): Set<number> => {
  const result = new Set<number>();
  for (const num of parsePageRanges(input)) {
    if (num >= 1 && num <= totalPages) result.add(num - 1);
  }
  return result;
};

const ThumbnailItem = ({
  pageIndex,
  pdfDoc,
  isIncluded,
  isSelected,
  filterMode,
  rotation,
  onClick,
}: {
  pageIndex: number;
  pdfDoc: any;
  isIncluded: boolean;
  isSelected: boolean;
  filterMode: 'keep' | 'remove';
  rotation: number;
  onClick: () => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setIsVisible(true);
      },
      { rootMargin: '120px' }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const renderThumbnail = async () => {
      if (!isVisible || !canvasRef.current || !pdfDoc) return;
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        const totalRotation = (page.rotate + rotation) % 360;
        const viewport = page.getViewport({ scale: 0.35, rotation: totalRotation });
        const context = canvasRef.current.getContext('2d');
        if (context && !cancelled) {
          canvasRef.current.height = viewport.height;
          canvasRef.current.width = viewport.width;
          await page.render({ canvasContext: context, viewport }).promise;
        }
      } catch (e) {
        console.error(e);
      }
    };
    renderThumbnail();
    return () => {
      cancelled = true;
    };
  }, [isVisible, pdfDoc, pageIndex, rotation]);

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={clsx(
        'relative rounded-lg overflow-hidden border-2 transition-all aspect-[1/1.4] bg-white shadow-sm cursor-pointer active:scale-95 select-none',
        isSelected && filterMode === 'keep'
          ? 'border-blue-600 ring-2 ring-blue-200'
          : isSelected && filterMode === 'remove'
          ? 'border-red-500 ring-2 ring-red-100 opacity-55'
          : isIncluded
          ? 'border-gray-200 hover:border-blue-300'
          : 'border-gray-200 opacity-50'
      )}
    >
      <canvas ref={canvasRef} className="w-full h-full object-contain" />
      <div className="absolute bottom-0 right-0 bg-black/65 text-white text-[9px] px-1.5 py-0.5 rounded-tl-lg font-bold">
        {pageIndex + 1}
      </div>
      {!isIncluded && (
        <div className="absolute inset-0 bg-red-50/35 flex flex-col items-center justify-center gap-1 backdrop-blur-[0.5px] pointer-events-none">
          <X size={18} className="text-red-600 bg-white rounded-full p-0.5 shadow-sm" />
          <span className="bg-red-600 text-white text-[7px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
            Removed
          </span>
        </div>
      )}
      <div
        className={clsx(
          'absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center shadow-sm border transition-all',
          isSelected
            ? filterMode === 'keep'
              ? 'bg-blue-600 border-blue-600 text-white'
              : 'bg-red-600 border-red-600 text-white'
            : 'bg-white/90 border-gray-300 text-transparent'
        )}
      >
        <Check size={10} strokeWidth={4} />
      </div>
    </div>
  );
};

const ThumbnailGrid = ({
  fileUrl,
  pages,
  selectedPageIds,
  filterMode,
  toggleSelectPage,
}: {
  fileUrl: string | null;
  pages: PageConfig[];
  selectedPageIds: Set<number>;
  filterMode: 'keep' | 'remove';
  toggleSelectPage: (id: number) => void;
}) => {
  const [doc, setDoc] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    if (fileUrl) {
      const pdfjs = getPdfjs();
      if (pdfjs) {
        const loadingTask = pdfjs.getDocument(fileUrl);
        loadingTask.promise
          .then((loadedDoc: any) => {
            if (!cancelled) setDoc(loadedDoc);
          })
          .catch((e: any) => console.error(e));
      }
    }
    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  if (!fileUrl) {
    return (
      <div className="p-8 text-center text-gray-400 font-bold text-[10px] uppercase tracking-wider">
        Upload a PDF to view pages
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="p-10 flex flex-col items-center gap-2 text-gray-400 font-bold text-[10px]">
        <Loader2 className="animate-spin text-blue-500" /> LOADING...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3 pb-6">
      {pages.map((p) => (
        <ThumbnailItem
          key={p.id}
          pageIndex={p.id}
          pdfDoc={doc}
          isIncluded={p.included}
          isSelected={selectedPageIds.has(p.id)}
          filterMode={filterMode}
          rotation={p.rotation}
          onClick={() => toggleSelectPage(p.id)}
        />
      ))}
    </div>
  );
};

type TabType = 'layout' | 'optimization' | 'text' | 'pages';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [arrayBuffer, setArrayBuffer] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<PageConfig[]>([]);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [activeTab, setActiveTab] = useState<TabType>('layout');
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);
  const [pageRangeInput, setPageRangeInput] = useState('');
  const [pageFilterMode, setPageFilterMode] = useState<'keep' | 'remove'>('remove');
  const [selectedPageIds, setSelectedPageIds] = useState<Set<number>>(new Set());
  const [newText, setNewText] = useState('');
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [showExportPrompt, setShowExportPrompt] = useState(false);
  const [exportFileName, setExportFileName] = useState('Layout_Doc');
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportSuccess, setExportSuccess] = useState(false);
  const cancelExportRef = useRef(false);
  const fileUrlRef = useRef<string | null>(null);

  useEffect(() => {
    fileUrlRef.current = fileUrl;
  }, [fileUrl]);

  useEffect(() => {
    return () => {
      if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (pages.length > 0) {
      saveSessionConfig(config, pages, pageFilterMode, Array.from(selectedPageIds));
    }
  }, [config, pages, pageFilterMode, selectedPageIds]);

  useEffect(() => {
    loadProject().then((saved) => {
      if (saved.file && saved.config && saved.pages) {
        setArrayBuffer(saved.file);
        const url = URL.createObjectURL(new Blob([saved.file], { type: 'application/pdf' }));
        setFileUrl(url);
        const restoredName = saved.fileName || 'restored.pdf';
        setFile(new File([saved.file], restoredName, { type: 'application/pdf' }));
        setConfig({
          ...DEFAULT_CONFIG,
          ...saved.config,
          margins: { ...DEFAULT_CONFIG.margins, ...saved.config.margins },
          header: { ...DEFAULT_CONFIG.header, ...saved.config.header },
          footer: { ...DEFAULT_CONFIG.footer, ...saved.config.footer },
        });
        const restoredMode = saved.pageFilterMode || 'remove';
        const restoredSelected = new Set<number>(saved.selectedPageIds || []);
        setPageFilterMode(restoredMode);
        setSelectedPageIds(restoredSelected);
        setPageRangeInput(formatIdsToRangeString(restoredSelected));
        setPages(saved.pages);
      }
    });
  }, []);

  const syncPagesWithSelection = (mode: 'keep' | 'remove', selected: Set<number>) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        included: mode === 'keep' ? selected.has(p.id) : !selected.has(p.id),
      }))
    );
  };

  const handleFilterModeChange = (mode: 'keep' | 'remove') => {
    setPageFilterMode(mode);
    syncPagesWithSelection(mode, selectedPageIds);
  };

  const toggleSelectPage = (id: number) => {
    const next = new Set(selectedPageIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedPageIds(next);
    setPageRangeInput(formatIdsToRangeString(next));
    syncPagesWithSelection(pageFilterMode, next);
  };

  const loadPdfFile = async (f: File) => {
    if (!f || (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf'))) {
      alert('Please select a valid PDF file.');
      return;
    }
    try {
      const buffer = await f.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
      const pdfjs = getPdfjs();
      const doc = await pdfjs.getDocument(url).promise;
      const initialPages: PageConfig[] = Array.from({ length: doc.numPages }, (_, i) => ({
        id: i,
        included: true,
        rotation: 0,
      }));
      if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
      setFile(f);
      setFileUrl(url);
      setArrayBuffer(buffer);
      setPages(initialPages);
      setPageFilterMode('remove');
      setSelectedPageIds(new Set());
      setPageRangeInput('');
      saveSessionFile(buffer, f.name);
    } catch (err: any) {
      alert('Could not open PDF: ' + (err?.message || 'Invalid file'));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) await loadPdfFile(f);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) await loadPdfFile(f);
  };

  const handleClearSession = async () => {
    if (fileUrlRef.current) URL.revokeObjectURL(fileUrlRef.current);
    setFile(null);
    setFileUrl(null);
    setArrayBuffer(null);
    setPages([]);
    setPageFilterMode('remove');
    setSelectedPageIds(new Set());
    setPageRangeInput('');
    setConfig(DEFAULT_CONFIG);
    await clearProject();
  };

  const openExportDialog = () => {
    if (!arrayBuffer) return;
    const baseName = file?.name ? file.name.replace(/\.pdf$/i, '') + '_layout' : 'Layout_Doc';
    setExportFileName(baseName);
    setShowExportPrompt(true);
  };

  const handleExport = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!arrayBuffer) return;
    setShowExportPrompt(false);

    const trimmed = exportFileName.trim() || 'Layout_Doc';
    const fullName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;

    cancelExportRef.current = false;
    setIsExporting(true);
    setExportSuccess(false);
    setExportProgress(10);

    try {
      const pdfBytes = await generatePDF(
        arrayBuffer,
        config,
        pages,
        (pct) => setExportProgress(pct),
        () => cancelExportRef.current
      );
      if (cancelExportRef.current) return;

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fullName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      setExportProgress(100);
      setExportSuccess(true);
      setTimeout(() => {
        setIsExporting(false);
        setExportSuccess(false);
      }, 1600);
    } catch (err: any) {
      if (err?.message === 'CANCELLED') {
        setIsExporting(false);
        return;
      }
      alert('Error: ' + (err?.message || 'Failed to generate PDF'));
      setIsExporting(false);
    }
  };

  const handleTabClick = (tab: TabType) => {
    if (activeTab === tab) setIsPanelExpanded(!isPanelExpanded);
    else {
      setActiveTab(tab);
      setIsPanelExpanded(true);
    }
  };

  const handleRangeInputChange = (val: string) => {
    setPageRangeInput(val);
    const parsed = parseSelectionRange(val, pages.length);
    setSelectedPageIds(parsed);
    syncPagesWithSelection(pageFilterMode, parsed);
  };

  const addCustomText = () => {
    if (!newText.trim()) return;
    const ct: CustomText = {
      id: Date.now().toString(),
      text: newText,
      x: 50,
      y: 50,
      fontSize: 14,
      isBold: false,
      color: '#000000',
      targetPages: '',
    };
    setConfig((prev) => ({ ...prev, customTexts: [...prev.customTexts, ct] }));
    setEditingTextId(ct.id);
    setNewText('');
  };

  const updateCustomText = (id: string, updates: Partial<CustomText>) => {
    setConfig((prev) => ({
      ...prev,
      customTexts: prev.customTexts.map((ct) => (ct.id === id ? { ...ct, ...updates } : ct)),
    }));
  };

  const handleToggleAutoMargin = (checked: boolean) => {
    setConfig((prev) => ({
      ...prev,
      margins: {
        ...prev.margins,
        alternative: checked ? false : prev.margins.alternative,
        auto: checked,
      },
    }));
  };

  const handleMarginChange = (key: 'top' | 'bottom' | 'left' | 'right', rawVal: number) => {
    const val = Math.max(0, rawVal || 0);
    setConfig((prev) => {
      if (prev.margins.auto) return prev;
      return {
        ...prev,
        margins: { ...prev.margins, [key]: val },
      };
    });
  };

  const anyPageRotated = pages.some((p) => p.rotation !== 0);
  const includedCount = pages.filter((p) => p.included).length;

  const renderControlContent = () => (
    <div className="space-y-8">
      {activeTab === 'layout' && (
        <div className="space-y-6 pt-2 animate-fadeIn">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">Paper Size</label>
              <select
                value={config.paperSize}
                onChange={(e) => setConfig({ ...config, paperSize: e.target.value as AppConfig['paperSize'] })}
                className="w-full bg-gray-50 p-3.5 rounded-xl border border-gray-100 font-semibold text-sm outline-none shadow-sm cursor-pointer"
              >
                <option value="original">Original</option>
                <option value="a4">A4</option>
                <option value="letter">Letter</option>
                <option value="legal">Legal</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">Orientation</label>
              <div className="flex bg-gray-100 p-1.5 rounded-xl h-[50px]">
                <button
                  onClick={() => setConfig({ ...config, orientation: 'portrait' })}
                  className={clsx(
                    'flex-1 rounded-lg text-[10px] font-bold transition-all',
                    config.orientation === 'portrait' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400'
                  )}
                >
                  PORTRAIT
                </button>
                <button
                  onClick={() => setConfig({ ...config, orientation: 'landscape' })}
                  className={clsx(
                    'flex-1 rounded-lg text-[10px] font-bold transition-all',
                    config.orientation === 'landscape' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400'
                  )}
                >
                  LANDSCAPE
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">
                Sheet Margins (mm)
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.margins.auto}
                  onChange={(e) => handleToggleAutoMargin(e.target.checked)}
                  className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                />
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Auto Margin</span>
              </label>
            </div>
            <div
              className={clsx(
                'p-4 bg-gray-50 rounded-2xl border border-gray-100 grid grid-cols-4 gap-2 transition-opacity',
                config.margins.auto && 'opacity-50 pointer-events-none select-none'
              )}
            >
              {(['top', 'bottom', 'left', 'right'] as const).map((m) => (
                <div key={m} className="bg-white p-2 rounded-xl text-center shadow-sm">
                  <span className="text-[8px] font-bold text-gray-400 uppercase block mb-1">{m}</span>
                  <input
                    type="number"
                    min={0}
                    disabled={config.margins.auto}
                    value={config.margins.auto ? config.innerPadding : config.margins[m]}
                    onChange={(e) => handleMarginChange(m, parseInt(e.target.value, 10))}
                    className="w-full text-center font-bold text-xs outline-none disabled:bg-transparent disabled:text-gray-400"
                  />
                </div>
              ))}
            </div>
            {config.margins.auto && (
              <p className="text-[10px] font-medium text-blue-600 px-1">
                Auto Margin active: Left/Right and Top/Bottom margins + gaps stay balanced equally.
              </p>
            )}
            <div
              onClick={() => {
                if (config.margins.auto) return;
                setConfig({ ...config, margins: { ...config.margins, alternative: !config.margins.alternative } });
              }}
              className={clsx(
                'flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100',
                config.margins.auto ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              )}
            >
              <span className="text-[10px] font-bold text-gray-700 uppercase">
                Alternative Margins (Double-Sided)
              </span>
              <div
                className={clsx(
                  'w-10 h-6 rounded-full p-1 transition-colors',
                  config.margins.alternative ? 'bg-blue-600' : 'bg-gray-200'
                )}
              >
                <div
                  className={clsx(
                    'w-4 h-4 bg-white rounded-full transition-transform shadow-sm',
                    config.margins.alternative && 'translate-x-4'
                  )}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">N-Up Layout</label>
            <div className="grid grid-cols-6 gap-2">
              {([1, 2, 3, 4, 6, 8] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => setConfig((prev) => ({ ...prev, layout: n }))}
                  className={clsx(
                    'aspect-square rounded-xl border-2 font-bold text-base transition-all',
                    config.layout === n
                      ? 'bg-blue-600 border-blue-600 text-white shadow-lg'
                      : 'bg-white border-gray-100 text-gray-400 hover:border-gray-200'
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">Gaps & Borders</label>
            <div className="p-5 bg-gray-50 rounded-2xl border border-gray-100 space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-[10px] font-bold text-gray-500">
                  <span>INNER SPACING</span>
                  <span className="text-blue-600">{config.innerPadding}mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={config.innerPadding}
                  onChange={(e) => setConfig({ ...config, innerPadding: parseInt(e.target.value, 10) })}
                  className="w-full"
                />
              </div>
              <div
                onClick={() => setConfig({ ...config, showBorder: !config.showBorder })}
                className="flex items-center justify-between cursor-pointer"
              >
                <span className="text-[10px] font-bold text-gray-700 uppercase">Show Borders</span>
                <div
                  className={clsx(
                    'w-10 h-6 rounded-full p-1 transition-colors',
                    config.showBorder ? 'bg-blue-600' : 'bg-gray-200'
                  )}
                >
                  <div
                    className={clsx(
                      'w-4 h-4 bg-white rounded-full transition-transform shadow-sm',
                      config.showBorder && 'translate-x-4'
                    )}
                  />
                </div>
              </div>
              {config.showBorder && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-200/70 animate-fadeIn">
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-gray-400 uppercase">Width (px)</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={config.borderWidth}
                      onChange={(e) =>
                        setConfig({ ...config, borderWidth: Math.max(1, parseInt(e.target.value, 10) || 1) })
                      }
                      className="w-full p-2.5 bg-white rounded-lg text-xs font-bold border border-gray-100 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-gray-400 uppercase">Border Color</span>
                    <input
                      type="color"
                      value={config.borderColor}
                      onChange={(e) => setConfig({ ...config, borderColor: e.target.value })}
                      className="w-full h-9 bg-white rounded-lg p-1 border border-gray-100 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'optimization' && (
        <div className="space-y-6 pt-2 animate-fadeIn">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">Processing</label>
            <div className="flex bg-gray-100 p-1.5 rounded-xl h-[56px]">
              <button
                onClick={() => setConfig({ ...config, colorMode: 'color' })}
                className={clsx(
                  'flex-1 rounded-lg flex items-center justify-center gap-2 text-[10px] font-bold transition-all',
                  config.colorMode === 'color' ? 'bg-white shadow text-blue-600' : 'text-gray-400'
                )}
              >
                <Sun size={14} /> ORIGINAL
              </button>
              <button
                onClick={() => setConfig({ ...config, colorMode: 'grayscale' })}
                className={clsx(
                  'flex-1 rounded-lg flex items-center justify-center gap-2 text-[10px] font-bold transition-all',
                  config.colorMode === 'grayscale' ? 'bg-white shadow text-gray-700' : 'text-gray-400'
                )}
              >
                <Moon size={14} /> MONO
              </button>
            </div>
          </div>

          <div
            onClick={() => setConfig({ ...config, invertColors: !config.invertColors })}
            className="flex items-center justify-between p-5 bg-gray-50 rounded-xl shadow-sm border border-gray-100 cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div
                className={clsx(
                  'w-11 h-11 rounded-full flex items-center justify-center shadow-sm',
                  config.invertColors ? 'bg-blue-600 text-white' : 'bg-white text-gray-400'
                )}
              >
                <Zap size={20} fill={config.invertColors ? 'currentColor' : 'none'} />
              </div>
              <div>
                <span className="font-bold text-gray-800 text-xs block">NEGATIVE MODE</span>
                <span className="text-[9px] font-bold text-gray-400">Invert all colors</span>
              </div>
            </div>
            <div
              className={clsx(
                'w-10 h-6 rounded-full p-1 transition-colors',
                config.invertColors ? 'bg-blue-600' : 'bg-gray-200'
              )}
            >
              <div
                className={clsx(
                  'w-4 h-4 bg-white rounded-full transition-transform shadow-sm',
                  config.invertColors && 'translate-x-4'
                )}
              />
            </div>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => setPages((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })))}
              className="w-full py-5 bg-gray-50 hover:bg-gray-100/80 active:scale-[0.99] transition rounded-2xl flex items-center justify-center gap-3 border border-gray-100 shadow-sm"
            >
              <RefreshCcw size={16} className="text-blue-600" />
              <span className="font-bold text-xs text-gray-700">ROTATE ALL SIDES</span>
            </button>
            {anyPageRotated && (
              <button
                onClick={() => setPages((prev) => prev.map((p) => ({ ...p, rotation: 0 })))}
                className="w-full py-3 bg-white hover:bg-gray-50 transition rounded-xl flex items-center justify-center gap-2 border border-gray-200 text-[10px] font-bold text-gray-500 uppercase"
              >
                <RotateCcw size={13} /> Reset Rotation
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'text' && (
        <div className="space-y-6 pt-2 animate-fadeIn">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">
                Header & Footer Tags
              </label>
              <span className="text-[9px] font-semibold text-gray-400">(x), (y), (date)</span>
            </div>
            {(['header', 'footer'] as const).map((key) => (
              <div key={key} className="p-5 bg-gray-50 rounded-2xl border border-gray-100 space-y-4">
                <div
                  onClick={() =>
                    setConfig({
                      ...config,
                      [key]: { ...config[key], enabled: !config[key].enabled },
                    })
                  }
                  className="flex justify-between items-center cursor-pointer"
                >
                  <span className="font-bold text-[10px] text-gray-800 uppercase">{key}</span>
                  <div
                    className={clsx(
                      'w-10 h-6 rounded-full p-1 transition-colors',
                      config[key].enabled ? 'bg-blue-600' : 'bg-gray-200'
                    )}
                  >
                    <div
                      className={clsx(
                        'w-4 h-4 bg-white rounded-full transition-transform shadow-sm',
                        config[key].enabled && 'translate-x-4'
                      )}
                    />
                  </div>
                </div>
                {config[key].enabled && (
                  <div className="space-y-4 animate-fadeIn">
                    <input
                      type="text"
                      placeholder="Center Text (e.g. Page (x) of (y))"
                      value={config[key].textCenter}
                      onChange={(e) =>
                        setConfig({ ...config, [key]: { ...config[key], textCenter: e.target.value } })
                      }
                      className="w-full bg-white p-3.5 rounded-xl border border-gray-100 font-semibold text-xs outline-none"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Left"
                        value={config[key].textLeft}
                        onChange={(e) =>
                          setConfig({ ...config, [key]: { ...config[key], textLeft: e.target.value } })
                        }
                        className="bg-white p-3 rounded-xl border border-gray-100 font-semibold text-xs outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Right"
                        value={config[key].textRight}
                        onChange={(e) =>
                          setConfig({ ...config, [key]: { ...config[key], textRight: e.target.value } })
                        }
                        className="bg-white p-3 rounded-xl border border-gray-100 font-semibold text-xs outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[9px] font-bold text-gray-400 uppercase">Start Page (x)</span>
                        <input
                          type="number"
                          min={1}
                          value={config[key].startPage}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              [key]: { ...config[key], startPage: parseInt(e.target.value, 10) || 1 },
                            })
                          }
                          className="w-full bg-white p-2.5 rounded-xl border border-gray-100 font-bold text-xs outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[9px] font-bold text-gray-400 uppercase">Color</span>
                        <input
                          type="color"
                          value={config[key].color}
                          onChange={(e) =>
                            setConfig({ ...config, [key]: { ...config[key], color: e.target.value } })
                          }
                          className="w-full h-9 bg-white rounded-xl p-1 border border-gray-100 cursor-pointer"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-[9px] font-bold text-gray-400">
                        <span>VERTICAL OFFSET</span>
                        <span className="text-blue-600">{config[key].yOffset}pt</span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="60"
                        value={config[key].yOffset}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            [key]: { ...config[key], yOffset: parseInt(e.target.value, 10) },
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-4 pt-2">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">
              Global Annotations
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Content..."
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addCustomText();
                }}
                className="flex-1 bg-gray-50 p-4 rounded-xl border border-gray-100 font-semibold text-xs shadow-inner outline-none"
              />
              <button
                onClick={addCustomText}
                className="bg-blue-600 text-white p-4 rounded-xl active:scale-90 transition-all shadow-md"
              >
                <Plus size={20} />
              </button>
            </div>
            {config.customTexts.map((ct) => (
              <div key={ct.id} className="flex flex-col p-4 bg-white border border-gray-100 rounded-2xl shadow-sm gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-gray-700 truncate">{ct.text}</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => setEditingTextId(editingTextId === ct.id ? null : ct.id)}
                      className={clsx(
                        'p-2 rounded-lg transition-colors',
                        editingTextId === ct.id ? 'bg-blue-50 text-blue-600' : 'text-gray-400'
                      )}
                    >
                      {editingTextId === ct.id ? <ChevronUp size={18} /> : <Sliders size={18} />}
                    </button>
                    <button
                      onClick={() =>
                        setConfig({ ...config, customTexts: config.customTexts.filter((x) => x.id !== ct.id) })
                      }
                      className="text-red-400 p-2 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
                {editingTextId === ct.id && (
                  <div className="space-y-5 animate-fadeIn border-t pt-5">
                    <div className="space-y-2">
                      <div className="flex justify-between text-[9px] font-bold text-gray-400">
                        <span>TARGET SHEETS</span>
                        <span className="text-blue-600">e.g. 1, 3-5</span>
                      </div>
                      <input
                        type="text"
                        placeholder="Leave empty for all sheets"
                        value={ct.targetPages}
                        onChange={(e) => updateCustomText(ct.id, { targetPages: e.target.value })}
                        className="w-full p-3 bg-gray-50 rounded-xl text-xs font-mono outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="flex justify-between text-[9px] font-bold text-gray-400 uppercase">
                          <span>Horizontal (X)</span>
                          <span className="text-blue-600">{ct.x}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={ct.x}
                          onChange={(e) => updateCustomText(ct.id, { x: parseInt(e.target.value, 10) })}
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[9px] font-bold text-gray-400 uppercase">
                          <span>Vertical (Y)</span>
                          <span className="text-blue-600">{ct.y}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={ct.y}
                          onChange={(e) => updateCustomText(ct.id, { y: parseInt(e.target.value, 10) })}
                          className="w-full"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3 items-end">
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-bold text-gray-400 uppercase">Size (pt)</span>
                        <input
                          type="number"
                          min={1}
                          value={ct.fontSize}
                          onChange={(e) =>
                            updateCustomText(ct.id, { fontSize: Math.max(1, parseInt(e.target.value, 10) || 1) })
                          }
                          className="w-full p-2.5 bg-gray-50 rounded-lg text-xs font-bold outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-bold text-gray-400 uppercase">Color</span>
                        <input
                          type="color"
                          value={ct.color}
                          onChange={(e) => updateCustomText(ct.id, { color: e.target.value })}
                          className="w-full h-10 bg-gray-50 rounded-lg p-1 cursor-pointer"
                        />
                      </div>
                      <button
                        onClick={() => updateCustomText(ct.id, { isBold: !ct.isBold })}
                        className={clsx(
                          'h-10 rounded-lg text-xs font-bold border transition-all',
                          ct.isBold
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-gray-50 text-gray-500 border-gray-200'
                        )}
                      >
                        BOLD
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'pages' && (
        <div className="pt-2 space-y-5 animate-fadeIn">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">
                Page Mode ({selectedPageIds.size} selected)
              </label>
              <span className="text-[10px] font-bold text-blue-600 uppercase">
                In PDF: {includedCount}/{pages.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1.5 rounded-2xl">
              <button
                onClick={() => handleFilterModeChange('keep')}
                className={clsx(
                  'py-2.5 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 transition-all',
                  pageFilterMode === 'keep'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <Check size={14} strokeWidth={3} />
                Keep Selected
              </button>
              <button
                onClick={() => handleFilterModeChange('remove')}
                className={clsx(
                  'py-2.5 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 transition-all',
                  pageFilterMode === 'remove'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <Trash2 size={14} />
                Remove Selected
              </button>
            </div>

            <p className="text-[10px] font-medium text-gray-500 px-1">
              {pageFilterMode === 'keep'
                ? 'Only selected pages stay in the PDF — unselected pages are removed live.'
                : 'Selected pages are removed live — all other pages stay in the PDF.'}
            </p>

            <input
              type="text"
              placeholder="Enter pages (e.g. 1-3, 5, 8) or tap below"
              value={pageRangeInput}
              onChange={(e) => handleRangeInputChange(e.target.value)}
              className="w-full bg-gray-50 border border-gray-100 p-4 rounded-2xl font-mono text-sm outline-none shadow-inner"
            />

            {pages.length > 0 && (
              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={() => {
                    const all = new Set(pages.map((p) => p.id));
                    setSelectedPageIds(all);
                    setPageRangeInput(formatIdsToRangeString(all));
                    syncPagesWithSelection(pageFilterMode, all);
                  }}
                  className="text-[10px] font-bold text-blue-600 uppercase hover:underline"
                >
                  Select All
                </button>
                {selectedPageIds.size > 0 && (
                  <button
                    onClick={() => {
                      const empty = new Set<number>();
                      setSelectedPageIds(empty);
                      setPageRangeInput('');
                      syncPagesWithSelection(pageFilterMode, empty);
                    }}
                    className="text-[10px] font-bold text-gray-400 uppercase hover:underline"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            )}
          </div>

          <ThumbnailGrid
            fileUrl={fileUrl}
            pages={pages}
            selectedPageIds={selectedPageIds}
            filterMode={pageFilterMode}
            toggleSelectPage={toggleSelectPage}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-slate-50 overflow-hidden relative">
      {/* Filename Modal */}
      {showExportPrompt && (
        <div className="fixed inset-0 z-[190] bg-black/50 backdrop-blur-sm flex items-center justify-center p-6 animate-fadeIn">
          <form
            onSubmit={handleExport}
            className="bg-white rounded-[1.5rem] shadow-2xl w-full max-w-sm p-6 flex flex-col gap-5 animate-scaleIn border border-gray-100"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-800">Export PDF</h2>
              <button
                type="button"
                onClick={() => setShowExportPrompt(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">File Name</label>
              <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl px-3">
                <input
                  type="text"
                  autoFocus
                  value={exportFileName}
                  onChange={(e) => setExportFileName(e.target.value)}
                  className="w-full py-3 bg-transparent text-sm font-semibold text-gray-800 outline-none"
                  placeholder="Layout_Doc"
                />
                <span className="text-xs font-bold text-gray-400">.pdf</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowExportPrompt(false)}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-100 transition"
              >
                Download
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Export Progress Modal */}
      {isExporting && (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-md flex items-center justify-center p-8 animate-fadeIn">
          <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-sm p-8 flex flex-col items-center gap-6 animate-scaleIn border border-white/20">
            <div className="relative flex items-center justify-center">
              {exportSuccess ? (
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center animate-bounce">
                  <CheckCircle2 size={44} />
                </div>
              ) : (
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <Loader2 className="animate-spin text-blue-600 absolute inset-0" size={72} strokeWidth={1} />
                  <span className="font-bold text-lg text-blue-700">{exportProgress}%</span>
                </div>
              )}
            </div>
            <div className="text-center">
              <h2 className="text-lg font-bold text-gray-800">{exportSuccess ? 'Complete!' : 'Exporting...'}</h2>
            </div>
            {!exportSuccess && (
              <button
                onClick={() => {
                  cancelExportRef.current = true;
                  setIsExporting(false);
                }}
                className="w-full py-3.5 text-[11px] font-bold text-red-500 bg-red-50 rounded-xl uppercase tracking-widest"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <header className="pt-safe bg-white border-b border-gray-100 px-4 sm:px-6 h-20 flex items-center justify-between z-50 shadow-sm shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex flex-col shrink-0">
            <h1 className="text-2xl font-bold text-blue-600 italic tracking-tighter leading-none uppercase">
              LAYOUT
              <span className="sr-only"> — Invert PDF Online &amp; Layout PDF Inverter</span>
            </h1>
            <div className="h-1.5 w-8 bg-blue-600 rounded-full mt-1.5" />
          </div>
          {file && (
            <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full max-w-[260px]">
              <FileText size={14} className="text-blue-600 shrink-0" />
              <span className="text-xs font-semibold text-gray-700 truncate">{file.name}</span>
              <button
                onClick={handleClearSession}
                title="Close PDF"
                className="text-gray-400 hover:text-red-500 transition shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          {file && (
            <button
              onClick={handleClearSession}
              title="Close PDF"
              aria-label="Close PDF"
              className="sm:hidden p-2.5 bg-red-50 text-red-500 rounded-full active:scale-90 transition hover:bg-red-100 border border-red-100"
            >
              <X size={18} />
            </button>
          )}
          <label
            title="Upload PDF"
            className="p-2.5 sm:p-3 bg-gray-50 text-gray-600 rounded-full active:scale-90 transition cursor-pointer hover:bg-gray-100 border border-gray-100"
          >
            <Upload size={19} />
            <input type="file" accept=".pdf,application/pdf" onChange={handleFileChange} className="hidden" />
          </label>
          <button
            onClick={openExportDialog}
            disabled={!file || isExporting || includedCount === 0}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 sm:px-8 py-2.5 sm:py-3 rounded-full text-[12px] font-bold tracking-wide shadow-lg shadow-blue-100 active:scale-95 transition disabled:opacity-30 flex items-center gap-2"
          >
            <Download size={16} />
            SAVE
          </button>
        </div>
      </header>

      {/* Main Content Area: Preview + Desktop Sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        <main
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={clsx(
            'flex-1 overflow-auto bg-slate-100/70 p-4 sm:p-8 scroll-smooth transition-colors',
            isDragging && 'bg-blue-50/80 ring-4 ring-inset ring-blue-300'
          )}
        >
          {file ? (
            <div className="flex justify-center max-w-4xl mx-auto">
              <PDFViewer pdfUrl={fileUrl!} config={config} pagesConfig={pages} />
            </div>
          ) : (
            <div className="max-w-3xl mx-auto flex flex-col gap-6 pb-24 lg:pb-6">
              <label className="min-h-[260px] flex flex-col items-center justify-center text-gray-400 cursor-pointer border-2 border-dashed border-gray-200 rounded-3xl bg-white/70 hover:bg-white transition p-8 text-center shadow-sm">
                <HardDrive size={60} strokeWidth={1.25} className="mb-4 text-blue-500/60" />
                <h2 className="font-bold text-sm sm:text-base tracking-[0.12em] uppercase text-gray-700">
                  Invert PDF Online — Layout PDF Inverter
                </h2>
                <p className="text-xs text-gray-500 mt-2 max-w-lg leading-relaxed">
                  Upload or drop a PDF to invert PDF colors (Negative / Dark Mode), convert to crisp vector Mono
                  grayscale, arrange 1–8 N-Up layouts, balance Auto Margins, and filter pages 100% locally in your
                  browser.
                </p>
                <span className="mt-4 inline-flex items-center gap-2 bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wider px-5 py-2.5 rounded-full shadow-md shadow-blue-100">
                  <Upload size={14} /> Select PDF File
                </span>
                <span className="mt-3 text-[10px] font-semibold text-gray-400 tracking-wide">
                  Updated December 2026 • 2026–2027 Edition • 100% Free &amp; Private in Browser
                </span>
                <input type="file" accept=".pdf,application/pdf" onChange={handleFileChange} className="hidden" />
              </label>

              <section aria-label="PDF Inverter and Layout Features" className="grid sm:grid-cols-2 gap-3">
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                    Invert PDF Colors (Negative Mode)
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                    Instantly invert PDF pages from white background to dark mode for night reading or reverse-color
                    printing without losing vector clarity.
                  </p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                    Vector Mono Grayscale &amp; Rotate
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                    Convert colored PDFs to sharp black-and-white Mono grayscale in milliseconds and rotate all pages by
                    90°, 180°, or 270°.
                  </p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                    N-Up Grid (1–8) &amp; Auto Margin
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                    Combine 1, 2, 3, 4, 6, or 8 pages per sheet on A4, Letter, Legal, or Original size with balanced
                    Top/Bottom and Left/Right Auto Margins.
                  </p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                    Live Keep/Remove Pages &amp; Tags
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                    Keep only selected pages or remove unwanted pages live, and add page-numbered headers, footers, and
                    custom annotations.
                  </p>
                </div>
              </section>

              <section
                aria-label="How Layout PDF Inverter Works"
                className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-2"
              >
                <h2 className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                  How to Invert PDF Colors &amp; Arrange N-Up Sheets
                </h2>
                <ol className="list-decimal list-inside text-[11px] text-gray-500 space-y-1 leading-relaxed">
                  <li>Upload or drop any PDF file directly into your browser (files never leave your device).</li>
                  <li>
                    Open the <strong>FX</strong> tab to enable <strong>Negative Mode</strong> (Invert PDF) or{' '}
                    <strong>Mono</strong> vector grayscale, or rotate pages.
                  </li>
                  <li>
                    Open the <strong>GRID</strong> tab to pick 1–8 pages per sheet, set paper size, and enable{' '}
                    <strong>Auto Margin</strong>.
                  </li>
                  <li>
                    Use <strong>TAGS</strong> for headers/footers and <strong>PAGES</strong> to keep or remove pages
                    live, then click <strong>SAVE</strong> to download.
                  </li>
                </ol>
              </section>

              <section
                aria-label="Frequently Asked Questions"
                className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-3"
              >
                <h2 className="text-xs font-bold text-gray-800 uppercase tracking-wide">Frequently Asked Questions</h2>
                <div>
                  <h3 className="text-[11px] font-bold text-gray-700">How do I invert PDF colors online for free?</h3>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    Upload your PDF, open the FX tab, turn on Negative Mode to invert all colors live, and click SAVE to
                    download.
                  </p>
                </div>
                <div>
                  <h3 className="text-[11px] font-bold text-gray-700">
                    Can I convert a PDF to Mono grayscale without losing sharpness?
                  </h3>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    Yes. Selecting MONO converts the PDF using native vector PDF grayscale for crisp text and fast
                    export.
                  </p>
                </div>
                <div>
                  <h3 className="text-[11px] font-bold text-gray-700">Are my PDF files uploaded to any server?</h3>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    No. Everything runs 100% locally inside your browser using PDF.js and pdf-lib.
                  </p>
                </div>
              </section>

              <footer className="text-center text-[11px] text-gray-400 pt-1">
                Built by{' '}
                <a
                  href="https://www.linkedin.com/in/shravan-kumar-j4570/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Shravan Jangid
                </a>{' '}
                • Runs 100% locally in your browser (PDF.js + pdf-lib)
              </footer>
            </div>
          )}
        </main>

        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-[410px] xl:w-[440px] bg-white border-l border-gray-200/80 flex-col shrink-0 z-30">
          <div className="grid grid-cols-4 border-b border-gray-100 px-3 py-2 gap-1 bg-white">
            <NavButton active={activeTab === 'layout'} label="GRID" icon={Grid} onClick={() => setActiveTab('layout')} />
            <NavButton
              active={activeTab === 'optimization'}
              label="FX"
              icon={Zap}
              onClick={() => setActiveTab('optimization')}
            />
            <NavButton active={activeTab === 'text'} label="TAGS" icon={Type} onClick={() => setActiveTab('text')} />
            <NavButton
              active={activeTab === 'pages'}
              label="PAGES"
              icon={Layers}
              onClick={() => setActiveTab('pages')}
            />
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-4">{renderControlContent()}</div>
        </aside>
      </div>

      {/* Mobile Collapsible Bottom Drawer */}
      <div
        className={clsx(
          'lg:hidden absolute bottom-0 left-0 right-0 z-40 transition-transform duration-500',
          isPanelExpanded ? 'translate-y-0' : 'translate-y-[calc(100%-80px)]'
        )}
      >
        <div
          className="bg-white/95 backdrop-blur-3xl rounded-t-[1.25rem] shadow-[0_-12px_48px_rgba(0,0,0,0.06)] border-t border-gray-100 flex flex-col"
          style={{ height: '60dvh' }}
        >
          <div onClick={() => setIsPanelExpanded(!isPanelExpanded)} className="h-12 flex items-center justify-center cursor-pointer">
            <div className="w-10 h-1 bg-gray-200 rounded-full" />
          </div>
          <div className="flex-1 overflow-y-auto px-6 pb-28 no-scrollbar">{renderControlContent()}</div>
        </div>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden h-20 bg-white border-t border-gray-100 flex items-center justify-around z-50 px-6 pb-2 shrink-0">
        <NavButton active={activeTab === 'layout'} label="GRID" icon={Grid} onClick={() => handleTabClick('layout')} />
        <NavButton
          active={activeTab === 'optimization'}
          label="FX"
          icon={Zap}
          onClick={() => handleTabClick('optimization')}
        />
        <NavButton active={activeTab === 'text'} label="TAGS" icon={Type} onClick={() => handleTabClick('text')} />
        <NavButton active={activeTab === 'pages'} label="PAGES" icon={Layers} onClick={() => handleTabClick('pages')} />
      </nav>
    </div>
  );
}

const NavButton = ({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    className={clsx(
      'flex flex-col items-center justify-center gap-1 transition-all py-2 px-3 rounded-xl',
      active ? 'text-blue-600 bg-blue-50/70' : 'text-gray-400 hover:text-gray-600'
    )}
  >
    <Icon size={20} strokeWidth={active ? 2.5 : 2} />
    <span className="text-[9px] font-bold tracking-widest uppercase">{label}</span>
  </button>
);
