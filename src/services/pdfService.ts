import {
  PDFDocument,
  PDFName,
  PageSizes,
  rgb,
  StandardFonts,
  degrees,
  BlendMode,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  fill,
  setGraphicsState,
  setFillingRgbColor,
} from 'pdf-lib';
import { AppConfig, PageConfig } from '../types';

const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16) / 255,
        g: parseInt(result[2], 16) / 255,
        b: parseInt(result[3], 16) / 255,
      }
    : { r: 0, g: 0, b: 0 };
};

export const parsePageRanges = (rangeStr: string): number[] => {
  const pages = new Set<number>();
  if (!rangeStr.trim()) return [];
  const parts = rangeStr.split(',').map((p) => p.trim());
  for (const part of parts) {
    if (part.includes('-')) {
      const [start, end] = part.split('-').map((n) => parseInt(n, 10));
      if (!isNaN(start) && !isNaN(end)) {
        for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
          pages.add(i);
        }
      }
    } else {
      const num = parseInt(part, 10);
      if (!isNaN(num)) pages.add(num);
    }
  }
  return Array.from(pages);
};

export const getGridDimensions = (layout: AppConfig['layout'], orientation: AppConfig['orientation']) => {
  let cols = 1;
  let rows = 1;
  switch (layout) {
    case 2:
      cols = 1;
      rows = 2;
      if (orientation === 'landscape') {
        cols = 2;
        rows = 1;
      }
      break;
    case 3:
      cols = 1;
      rows = 3;
      if (orientation === 'landscape') {
        cols = 3;
        rows = 1;
      }
      break;
    case 4:
      cols = 2;
      rows = 2;
      break;
    case 6:
      cols = 2;
      rows = 3;
      if (orientation === 'landscape') {
        cols = 3;
        rows = 2;
      }
      break;
    case 8:
      cols = 2;
      rows = 4;
      if (orientation === 'landscape') {
        cols = 4;
        rows = 2;
      }
      break;
    default:
      cols = 1;
      rows = 1;
      break;
  }
  return { cols, rows };
};

export const generatePDF = async (
  sourceBytes: ArrayBuffer,
  config: AppConfig,
  pagesConfig: PageConfig[],
  onProgress?: (progress: number) => void,
  shouldCancel?: () => boolean
): Promise<Uint8Array> => {
  const includedConfigs = pagesConfig.filter((p) => p.included);
  const outPdf = await PDFDocument.create();
  if (includedConfigs.length === 0) return await outPdf.save();

  if (shouldCancel?.()) throw new Error('CANCELLED');
  onProgress?.(20);

  const sourcePdf = await PDFDocument.load(sourceBytes);
  if (shouldCancel?.()) throw new Error('CANCELLED');

  const includedPagesIndices = includedConfigs.map((p) => p.id);
  const embeddedPages = await outPdf.embedPdf(sourcePdf, includedPagesIndices);
  onProgress?.(50);

  if (shouldCancel?.()) throw new Error('CANCELLED');

  const { cols, rows } = getGridDimensions(config.layout, config.orientation);
  const cellsPerPage = cols * rows;
  const totalSheets = Math.ceil(embeddedPages.length / cellsPerPage);

  const font = await outPdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await outPdf.embedFont(StandardFonts.HelveticaBold);

  const isGrayscale = config.colorMode === 'grayscale';
  const needsTransparencyGroup = isGrayscale || config.invertColors;
  const grayGsRef = isGrayscale
    ? outPdf.context.register(outPdf.context.obj({ Type: 'ExtGState', BM: PDFName.of('Color') }))
    : null;
  const transparencyGroupObj = needsTransparencyGroup
    ? outPdf.context.obj({ Type: 'Group', S: 'Transparency', CS: 'DeviceRGB' })
    : null;

  let stdWidth = PageSizes.A4[0];
  let stdHeight = PageSizes.A4[1];

  if (config.paperSize === 'letter') {
    stdWidth = PageSizes.Letter[0];
    stdHeight = PageSizes.Letter[1];
  } else if (config.paperSize === 'legal') {
    stdWidth = PageSizes.Legal[0];
    stdHeight = PageSizes.Legal[1];
  }

  for (let sheetIdx = 0; sheetIdx < totalSheets; sheetIdx++) {
    if (shouldCancel?.()) throw new Error('CANCELLED');

    let sheetWidth = stdWidth;
    let sheetHeight = stdHeight;

    if (config.paperSize === 'original') {
      const firstPageOnSheetIndex = sheetIdx * cellsPerPage;
      if (firstPageOnSheetIndex < embeddedPages.length) {
        const firstPage = embeddedPages[firstPageOnSheetIndex];
        const originalConfig = includedConfigs[firstPageOnSheetIndex];
        const rot = originalConfig ? originalConfig.rotation : 0;
        const isRotatedSideways = rot === 90 || rot === 270;
        if (config.layout === 1 && isRotatedSideways) {
          sheetWidth = firstPage.height;
          sheetHeight = firstPage.width;
        } else {
          sheetWidth = firstPage.width;
          sheetHeight = firstPage.height;
        }
      }
    } else if (config.orientation === 'landscape') {
      const temp = sheetWidth;
      sheetWidth = sheetHeight;
      sheetHeight = temp;
    }

    const sheet = outPdf.addPage([sheetWidth, sheetHeight]);
    if (transparencyGroupObj) {
      sheet.node.set(PDFName.of('Group'), transparencyGroupObj);
    }
    const grayGsName = grayGsRef ? sheet.node.newExtGState('GrayGS', grayGsRef) : null;

    const isEven = (sheetIdx + 1) % 2 === 0;
    const gap = (config.innerPadding / 25.4) * 72;
    const marginTop = config.margins.auto ? gap : (config.margins.top / 25.4) * 72;
    const marginBottom = config.margins.auto ? gap : (config.margins.bottom / 25.4) * 72;
    let marginLeft = config.margins.auto ? gap : (config.margins.left / 25.4) * 72;
    let marginRight = config.margins.auto ? gap : (config.margins.right / 25.4) * 72;

    if (!config.margins.auto && config.margins.alternative && isEven) {
      const temp = marginLeft;
      marginLeft = marginRight;
      marginRight = temp;
    }

    const contentWidth = Math.max(1, sheetWidth - marginLeft - marginRight);
    const contentHeight = Math.max(1, sheetHeight - marginTop - marginBottom);

    const totalGapW = (cols - 1) * gap;
    const totalGapH = (rows - 1) * gap;

    const cellWidth = Math.max(1, (contentWidth - totalGapW) / cols);
    const cellHeight = Math.max(1, (contentHeight - totalGapH) / rows);

    const cellLayouts = [];
    for (let i = 0; i < cellsPerPage; i++) {
      const pageIndex = sheetIdx * cellsPerPage + i;
      if (pageIndex >= embeddedPages.length) break;

      const page = embeddedPages[pageIndex];
      const originalConfig = includedConfigs[pageIndex];
      const userRotation = originalConfig ? originalConfig.rotation : 0;
      let pdfRotation = 0;
      if (userRotation === 90) pdfRotation = -90;
      else if (userRotation === 180) pdfRotation = 180;
      else if (userRotation === 270) pdfRotation = 90;

      const { width: srcW, height: srcH } = page;
      const isSideways = Math.abs(pdfRotation) === 90;
      const occupiedW = isSideways ? srcH : srcW;
      const occupiedH = isSideways ? srcW : srcH;

      const scale = Math.min(cellWidth / occupiedW, cellHeight / occupiedH);
      const scaledW = srcW * scale;
      const scaledH = srcH * scale;
      const finalW = isSideways ? scaledH : scaledW;
      const finalH = isSideways ? scaledW : scaledH;

      cellLayouts.push({ i, page, pdfRotation, scaledW, scaledH, finalW, finalH });
    }

    let autoSlotW = cellWidth;
    let autoSlotH = cellHeight;
    let autoGapX = gap;
    let autoGapY = gap;
    if (config.margins.auto && cellLayouts.length > 0) {
      autoSlotW = Math.max(...cellLayouts.map((c) => c.finalW));
      autoSlotH = Math.max(...cellLayouts.map((c) => c.finalH));
      const totalFreeW = Math.max(0, sheetWidth - cols * autoSlotW);
      const totalFreeH = Math.max(0, sheetHeight - rows * autoSlotH);
      autoGapX = totalFreeW / (cols + 1);
      autoGapY = totalFreeH / (rows + 1);
    }

    for (const item of cellLayouts) {
      const { i, page, pdfRotation, scaledW, scaledH, finalW, finalH } = item;
      const col = i % cols;
      const row = Math.floor(i / cols);

      const slotW = config.margins.auto ? autoSlotW : cellWidth;
      const slotH = config.margins.auto ? autoSlotH : cellHeight;
      const cellX = config.margins.auto
        ? autoGapX + col * (autoSlotW + autoGapX)
        : marginLeft + col * (cellWidth + gap);
      const cellY = config.margins.auto
        ? sheetHeight - autoGapY - (row + 1) * autoSlotH - row * autoGapY
        : sheetHeight - marginTop - (row + 1) * cellHeight - row * gap;

      const centeredX = cellX + (slotW - finalW) / 2;
      const centeredY = cellY + (slotH - finalH) / 2;

      let drawX = centeredX;
      let drawY = centeredY;

      if (pdfRotation === -90) {
        drawX = centeredX;
        drawY = centeredY + scaledW;
      } else if (pdfRotation === 180) {
        drawX = centeredX + scaledW;
        drawY = centeredY + scaledH;
      } else if (pdfRotation === 90) {
        drawX = centeredX + scaledH;
        drawY = centeredY;
      }

      // Solid white backdrop guarantees clean grayscale/invert compositing over transparent page regions.
      if (needsTransparencyGroup) {
        sheet.drawRectangle({
          x: centeredX,
          y: centeredY,
          width: finalW,
          height: finalH,
          color: rgb(1, 1, 1),
        });
      }

      sheet.drawPage(page, {
        x: drawX,
        y: drawY,
        width: scaledW,
        height: scaledH,
        rotate: degrees(pdfRotation),
      });

      if (grayGsName) {
        sheet.pushOperators(
          pushGraphicsState(),
          setGraphicsState(grayGsName),
          setFillingRgbColor(0.5, 0.5, 0.5),
          rectangle(centeredX, centeredY, finalW, finalH),
          fill(),
          popGraphicsState()
        );
      }

      if (config.invertColors) {
        sheet.drawRectangle({
          x: centeredX,
          y: centeredY,
          width: finalW,
          height: finalH,
          color: rgb(1, 1, 1),
          blendMode: BlendMode.Difference,
        });
      }

      if (config.showBorder) {
        const bc = hexToRgb(config.borderColor);
        sheet.drawRectangle({
          x: centeredX,
          y: centeredY,
          width: finalW,
          height: finalH,
          borderColor: rgb(bc.r, bc.g, bc.b),
          borderWidth: config.borderWidth,
          color: undefined,
        });
      }
    }

    const drawHF = (
      text: string,
      align: 'left' | 'center' | 'right',
      isHeader: boolean,
      startPage: number,
      colorHex: string,
      yOffset: number
    ) => {
      if (!text) return;

      let currentBase = startPage;
      let processed = text;
      const xEqRegex = /\(x=(\d+)\)/gi;
      const match = xEqRegex.exec(text);
      if (match) {
        currentBase = parseInt(match[1], 10);
        processed = processed.replace(xEqRegex, '(x)');
      }

      const currentNum = sheetIdx + currentBase;
      processed = processed
        .replace(/\(x\)/gi, currentNum.toString())
        .replace(/\(y\)/gi, totalSheets.toString())
        .replace(/\(date\)/gi, new Date().toLocaleDateString());

      const textWidth = font.widthOfTextAtSize(processed, 10);
      let tx = marginLeft;
      const safeL = 10;
      const safeR = sheetWidth - 10;

      if (align === 'left') tx = Math.max(marginLeft, safeL);
      if (align === 'center') tx = (sheetWidth - textWidth) / 2;
      if (align === 'right') tx = Math.min(sheetWidth - marginRight - textWidth, safeR - textWidth);

      const ty = isHeader ? sheetHeight - yOffset : yOffset;

      const c = hexToRgb(colorHex);
      sheet.drawText(processed, { x: tx, y: ty, size: 10, font, color: rgb(c.r, c.g, c.b) });
    };

    if (config.header.enabled) {
      drawHF(config.header.textLeft, 'left', true, config.header.startPage, config.header.color, config.header.yOffset);
      drawHF(
        config.header.textCenter,
        'center',
        true,
        config.header.startPage,
        config.header.color,
        config.header.yOffset
      );
      drawHF(config.header.textRight, 'right', true, config.header.startPage, config.header.color, config.header.yOffset);
    }
    if (config.footer.enabled) {
      drawHF(config.footer.textLeft, 'left', false, config.footer.startPage, config.footer.color, config.footer.yOffset);
      drawHF(
        config.footer.textCenter,
        'center',
        false,
        config.footer.startPage,
        config.footer.color,
        config.footer.yOffset
      );
      drawHF(
        config.footer.textRight,
        'right',
        false,
        config.footer.startPage,
        config.footer.color,
        config.footer.yOffset
      );
    }

    if (config.customTexts && config.customTexts.length > 0) {
      for (const ct of config.customTexts) {
        const targetSheets = parsePageRanges(ct.targetPages);
        if (targetSheets.length > 0 && !targetSheets.includes(sheetIdx + 1)) continue;

        const cFont = ct.isBold ? fontBold : font;
        const cRgb = hexToRgb(ct.color);
        const textWidth = cFont.widthOfTextAtSize(ct.text, ct.fontSize);
        const textHeight = ct.fontSize;
        const m = 5.67;
        const availableWidth = sheetWidth - 2 * m - textWidth;
        const x = m + availableWidth * (ct.x / 100);
        const availableHeight = sheetHeight - 2 * m - textHeight;
        const y = m + availableHeight * (ct.y / 100);

        sheet.drawText(ct.text, {
          x,
          y,
          size: ct.fontSize,
          font: cFont,
          color: rgb(cRgb.r, cRgb.g, cRgb.b),
        });
      }
    }

    onProgress?.(50 + Math.round(((sheetIdx + 1) / totalSheets) * 45));
  }

  onProgress?.(98);
  return await outPdf.save();
};
