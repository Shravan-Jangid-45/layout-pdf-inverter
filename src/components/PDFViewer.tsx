import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { AppConfig, PageConfig } from '../types';
import { getGridDimensions, parsePageRanges } from '../services/pdfService';
import { clsx } from 'clsx';
import { Loader2, Layers } from 'lucide-react';

declare const pdfjsLib: any;

interface PDFViewerProps {
  pdfUrl: string;
  config: AppConfig;
  pagesConfig: PageConfig[];
}

const SheetPreview = ({
  sheetIndex,
  pdfDoc,
  activePages,
  pagesPerSheet,
  config,
  cols,
  rows,
  aspectRatio,
  sheetSizePt,
  sourceDimensions,
  totalSheets,
}: {
  sheetIndex: number;
  pdfDoc: any;
  activePages: PageConfig[];
  pagesPerSheet: number;
  config: AppConfig;
  cols: number;
  rows: number;
  aspectRatio: number;
  sheetSizePt: { w: number; h: number };
  sourceDimensions: { w: number; h: number } | null;
  totalSheets: number;
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<{ [key: number]: HTMLCanvasElement | null }>({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries[0].isIntersecting);
      },
      { rootMargin: '600px 0px 600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const renderCanvas = useCallback(
    async (pageData: PageConfig, canvas: HTMLCanvasElement) => {
      if (!pdfDoc) return;
      try {
        const page = await pdfDoc.getPage(pageData.id + 1);
        const totalRotation = (page.rotate + pageData.rotation) % 360;
        const viewport = page.getViewport({ scale: 2.0, rotation: totalRotation });
        const context = canvas.getContext('2d');
        if (!context) return;
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: context, viewport }).promise;
      } catch (e) {
        console.error('Failed to render preview page', e);
      }
    },
    [pdfDoc]
  );

  useEffect(() => {
    if (isVisible && pdfDoc) {
      const startIdx = sheetIndex * pagesPerSheet;
      for (let i = 0; i < pagesPerSheet; i++) {
        const globalIdx = startIdx + i;
        if (globalIdx < activePages.length) {
          const pageData = activePages[globalIdx];
          const canvas = canvasRefs.current[i];
          if (canvas) renderCanvas(pageData, canvas);
        }
      }
    }
  }, [isVisible, pdfDoc, sheetIndex, pagesPerSheet, activePages, renderCanvas]);

  const isEven = (sheetIndex + 1) % 2 === 0;
  const mt = config.margins.auto ? config.innerPadding : config.margins.top;
  const mb = config.margins.auto ? config.innerPadding : config.margins.bottom;
  let ml = config.margins.auto ? config.innerPadding : config.margins.left;
  let mr = config.margins.auto ? config.innerPadding : config.margins.right;
  if (!config.margins.auto && config.margins.alternative && isEven) {
    ml = config.margins.right;
    mr = config.margins.left;
  }

  let autoLayoutPct: {
    padXPct: number;
    padYPct: number;
    colGapPct: number;
    rowGapPct: number;
  } | null = null;

  if (config.margins.auto && sourceDimensions) {
    const gapPt = (config.innerPadding / 25.4) * 72;
    const contentW = Math.max(1, sheetSizePt.w - 2 * gapPt);
    const contentH = Math.max(1, sheetSizePt.h - 2 * gapPt);
    const cellW = Math.max(1, (contentW - (cols - 1) * gapPt) / cols);
    const cellH = Math.max(1, (contentH - (rows - 1) * gapPt) / rows);

    let maxFinalW = 0;
    let maxFinalH = 0;
    const startIdx = sheetIndex * pagesPerSheet;
    for (let i = 0; i < pagesPerSheet; i++) {
      const globalIdx = startIdx + i;
      if (globalIdx >= activePages.length) break;
      const rot = activePages[globalIdx].rotation;
      const isSideways = rot === 90 || rot === 270;
      const occW = isSideways ? sourceDimensions.h : sourceDimensions.w;
      const occH = isSideways ? sourceDimensions.w : sourceDimensions.h;
      const scale = Math.min(cellW / occW, cellH / occH);
      const finalW = occW * scale;
      const finalH = occH * scale;
      if (finalW > maxFinalW) maxFinalW = finalW;
      if (finalH > maxFinalH) maxFinalH = finalH;
    }
    if (maxFinalW > 0 && maxFinalH > 0) {
      const totalFreeW = Math.max(0, sheetSizePt.w - cols * maxFinalW);
      const totalFreeH = Math.max(0, sheetSizePt.h - rows * maxFinalH);
      const equalGapX = totalFreeW / (cols + 1);
      const equalGapY = totalFreeH / (rows + 1);
      autoLayoutPct = {
        padXPct: (equalGapX / sheetSizePt.w) * 100,
        // CSS padding-top / padding-bottom % is always relative to element width.
        padYPct: (equalGapY / sheetSizePt.w) * 100,
        colGapPct: (equalGapX / Math.max(1, sheetSizePt.w - 2 * equalGapX)) * 100,
        rowGapPct: (equalGapY / Math.max(1, sheetSizePt.h - 2 * equalGapY)) * 100,
      };
    }
  }

  const baseWidth = aspectRatio > 1 ? 640 : 480;

  const getProcessedTagText = (text: string, baseStart: number) => {
    let start = baseStart;
    let processed = text;
    const xEqRegex = /\(x=(\d+)\)/gi;
    const match = xEqRegex.exec(text);
    if (match) {
      start = parseInt(match[1], 10);
      processed = processed.replace(xEqRegex, '(x)');
    }
    return processed
      .replace(/\(x\)/gi, (sheetIndex + start).toString())
      .replace(/\(y\)/gi, totalSheets.toString())
      .replace(/\(date\)/gi, new Date().toLocaleDateString());
  };

  return (
    <div className="w-full flex flex-col items-center gap-2">
      <div
        ref={containerRef}
        className="relative transition-all duration-75 ease-out bg-white shadow-xl border border-gray-200/80"
        style={{ width: '100%', maxWidth: `${baseWidth}px`, aspectRatio: `${aspectRatio}` }}
      >
        <div
          className="absolute inset-0 flex flex-col overflow-hidden"
          style={{
            paddingTop: autoLayoutPct !== null ? `${autoLayoutPct.padYPct}%` : `${mt}mm`,
            paddingBottom: autoLayoutPct !== null ? `${autoLayoutPct.padYPct}%` : `${mb}mm`,
            paddingLeft: autoLayoutPct !== null ? `${autoLayoutPct.padXPct}%` : `${ml}mm`,
            paddingRight: autoLayoutPct !== null ? `${autoLayoutPct.padXPct}%` : `${mr}mm`,
          }}
        >
          <div
            className="w-full h-full grid"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              columnGap: autoLayoutPct !== null ? `${autoLayoutPct.colGapPct}%` : `${config.innerPadding}mm`,
              rowGap: autoLayoutPct !== null ? `${autoLayoutPct.rowGapPct}%` : `${config.innerPadding}mm`,
            }}
          >
            {Array.from({ length: pagesPerSheet }).map((_, cellIdx) => {
              const globalIdx = sheetIndex * pagesPerSheet + cellIdx;
              if (globalIdx >= activePages.length) return <div key={cellIdx} />;
              const pageData = activePages[globalIdx];
              return (
                <div key={cellIdx} className="flex items-center justify-center relative w-full h-full min-w-0 min-h-0">
                  {isVisible ? (
                    <div className="relative flex items-center justify-center max-w-full max-h-full">
                      <canvas
                        ref={(el) => {
                          if (el) canvasRefs.current[cellIdx] = el;
                        }}
                        className={clsx(
                          'object-contain block max-w-full max-h-full transition-all',
                          config.colorMode === 'grayscale' && 'grayscale',
                          config.invertColors && 'invert'
                        )}
                        style={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
                      />
                      {config.showBorder && (
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            borderStyle: 'solid',
                            borderWidth: `${config.borderWidth}px`,
                            borderColor: config.borderColor,
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full bg-gray-50 flex items-center justify-center text-gray-200">
                      <div className="w-6 h-6 rounded-full border-2 border-gray-200 animate-pulse" />
                    </div>
                  )}
                  <span
                    className="absolute bottom-1 right-1 font-bold bg-gray-900/10 text-gray-900 px-1 rounded-sm z-10 pointer-events-none"
                    style={{ fontSize: '8px' }}
                  >
                    {pageData.id + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags Overlay */}
        {isVisible && config.header.enabled && (
          <div
            className="absolute top-0 left-0 w-full flex justify-between px-4 pointer-events-none font-sans whitespace-nowrap overflow-hidden z-20"
            style={{
              paddingLeft: '8px',
              paddingRight: '8px',
              top: `${config.header.yOffset / 3.5}mm`,
              fontSize: '9px',
              color: config.header.color,
            }}
          >
            <span style={{ flex: 1, textAlign: 'left' }}>
              {getProcessedTagText(config.header.textLeft, config.header.startPage)}
            </span>
            <span style={{ flex: 1, textAlign: 'center' }}>
              {getProcessedTagText(config.header.textCenter, config.header.startPage)}
            </span>
            <span style={{ flex: 1, textAlign: 'right' }}>
              {getProcessedTagText(config.header.textRight, config.header.startPage)}
            </span>
          </div>
        )}
        {isVisible && config.footer.enabled && (
          <div
            className="absolute bottom-0 left-0 w-full flex justify-between px-4 pointer-events-none font-sans whitespace-nowrap overflow-hidden z-20"
            style={{
              paddingLeft: '8px',
              paddingRight: '8px',
              bottom: `${config.footer.yOffset / 3.5}mm`,
              fontSize: '9px',
              color: config.footer.color,
            }}
          >
            <span style={{ flex: 1, textAlign: 'left' }}>
              {getProcessedTagText(config.footer.textLeft, config.footer.startPage)}
            </span>
            <span style={{ flex: 1, textAlign: 'center' }}>
              {getProcessedTagText(config.footer.textCenter, config.footer.startPage)}
            </span>
            <span style={{ flex: 1, textAlign: 'right' }}>
              {getProcessedTagText(config.footer.textRight, config.footer.startPage)}
            </span>
          </div>
        )}

        {/* Annotations */}
        {isVisible &&
          config.customTexts.map((ct) => {
            const targetSheets = parsePageRanges(ct.targetPages);
            if (targetSheets.length > 0 && !targetSheets.includes(sheetIndex + 1)) return null;
            return (
              <div
                key={ct.id}
                className="absolute pointer-events-none whitespace-nowrap z-30"
                style={{
                  left: `calc(2mm + (100% - 4mm) * ${ct.x / 100})`,
                  transform: `translate(-${ct.x}%, ${ct.y}%)`,
                  bottom: `calc(2mm + (100% - 4mm) * ${ct.y / 100})`,
                  color: ct.color,
                  fontSize: `${ct.fontSize / 2.5}px`,
                  fontWeight: ct.isBold ? 'bold' : 'normal',
                }}
              >
                {ct.text}
              </div>
            );
          })}
      </div>
      <span className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">
        Sheet {sheetIndex + 1} of {totalSheets}
      </span>
    </div>
  );
};

export const PDFViewer: React.FC<PDFViewerProps> = ({ pdfUrl, config, pagesConfig }) => {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [sourceDimensions, setSourceDimensions] = useState<{ w: number; h: number } | null>(null);
  const activePages = useMemo(() => pagesConfig.filter((p) => p.included), [pagesConfig]);

  useEffect(() => {
    let cancelled = false;
    const loadPdf = async () => {
      try {
        setLoading(true);
        const pdfjs = (window as any)['pdfjs-dist/build/pdf'] || pdfjsLib;
        const loadingTask = pdfjs.getDocument(pdfUrl);
        const doc = await loadingTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        const p1 = await doc.getPage(1);
        const view = p1.getViewport({ scale: 1 });
        if (!cancelled) setSourceDimensions({ w: view.width, h: view.height });
      } catch (err) {
        console.error('Error loading PDF', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    if (pdfUrl) loadPdf();
    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  const { cols, rows } = getGridDimensions(config.layout, config.orientation);
  const pagesPerSheet = cols * rows;
  const totalSheets = Math.ceil(activePages.length / pagesPerSheet);
  const sheets = Array.from({ length: totalSheets }, (_, i) => i);

  const getSheetSizePt = (sheetIdx: number): { w: number; h: number } => {
    if (config.paperSize === 'original' && sourceDimensions) {
      const firstPageIdx = sheetIdx * pagesPerSheet;
      const pageData = activePages[firstPageIdx];
      let w = sourceDimensions.w;
      let h = sourceDimensions.h;
      if (config.layout === 1 && pageData) {
        const rot = pageData.rotation;
        if (rot === 90 || rot === 270) {
          w = sourceDimensions.h;
          h = sourceDimensions.w;
        }
      }
      return { w, h };
    }
    let w = 595.28;
    let h = 841.89;
    if (config.paperSize === 'letter') {
      w = 612;
      h = 792;
    } else if (config.paperSize === 'legal') {
      w = 612;
      h = 1008;
    }
    return config.orientation === 'landscape' ? { w: h, h: w } : { w, h };
  };

  return (
    <div className="w-full flex flex-col items-center gap-8 pb-24 lg:pb-8">
      {loading && (
        <div className="flex flex-col items-center gap-2 text-gray-500 text-sm mt-10">
          <Loader2 className="animate-spin text-blue-500" size={32} />
          <span>Rendering preview...</span>
        </div>
      )}
      {!loading && activePages.length === 0 && (
        <div className="flex flex-col items-center gap-2 text-gray-400 text-xs font-bold uppercase tracking-wider mt-16">
          <Layers size={32} strokeWidth={1.5} />
          <span>No pages selected — pick pages in the PAGES tab</span>
        </div>
      )}
      {!loading &&
        sheets.map((sheetIndex) => {
          const sheetSizePt = getSheetSizePt(sheetIndex);
          return (
            <SheetPreview
              key={sheetIndex}
              sheetIndex={sheetIndex}
              pdfDoc={pdfDoc}
              activePages={activePages}
              pagesPerSheet={pagesPerSheet}
              config={config}
              cols={cols}
              rows={rows}
              aspectRatio={sheetSizePt.w / sheetSizePt.h}
              sheetSizePt={sheetSizePt}
              sourceDimensions={sourceDimensions}
              totalSheets={totalSheets}
            />
          );
        })}
    </div>
  );
};
