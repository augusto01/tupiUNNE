import ExcelJS from 'exceljs';
import zlib from 'zlib';

const formatCurrency = (val) => parseFloat(val || 0);

/**
 * Generador nativo en Node.js (sin canvas) de PNG transparente con texto diagonal "BORRADOR"
 * con opacidad suave para no encandilar ni tapar datos.
 */
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

const crc32 = (buf) => {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
};

const generarWatermarkPngBuffer = (texto = 'BORRADOR') => {
  const width = 760;
  const height = 520;
  const rgba = Buffer.alloc(width * height * 4, 0);

  const upper = texto.toUpperCase();
  const scale = 9;
  const charW = 6 * scale;
  const textW = upper.length * charW;
  const textH = 7 * scale;

  const angle = (-30 * Math.PI) / 180;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const cx = width / 2;
  const cy = height / 2;

  for (let i = 0; i < upper.length; i++) {
    const glyph = FONT_5X7[upper[i]] || FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== '1') continue;

        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const lx = i * charW + gx * scale + sx - textW / 2;
            const ly = gy * scale + sy - textH / 2;

            const px = Math.round(cx + lx * cosA - ly * sinA);
            const py = Math.round(cy + lx * sinA + ly * cosA);

            if (px >= 0 && px < width && py >= 0 && py < height) {
              const idx = (py * width + px) * 4;
              // Rojo suave / pastel translúcido (~11% de opacidad)
              rgba[idx] = 220;
              rgba[idx + 1] = 88;
              rgba[idx + 2] = 88;
              rgba[idx + 3] = 28;
            }
          }
        }
      }
    }
  }

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw);

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

const aplicarMarcaDeAguaBorrador = (workbook, worksheets, texto = 'BORRADOR') => {
  const imageId = workbook.addImage({
    buffer: generarWatermarkPngBuffer(texto),
    extension: 'png',
  });
  worksheets.forEach((ws) => {
    ws.addBackgroundImage(imageId);
    // Color suave gris-rosado en encabezado/pie de impresión
    ws.headerFooter.oddHeader = `&C&KF87171&14 ${texto} — SIN VALIDEZ OFICIAL`;
    ws.headerFooter.oddFooter = `&C&KF87171&11 ${texto}`;
  });
};

/**
 * Inserta un banner suave en vista Normal de Excel cuando el reporte es BORRADOR.
 */
const insertarBannerBorrador = (worksheet, lastColLetter) => {
  const bannerRow = worksheet.addRow(['DOCUMENTO EN MODO BORRADOR — SIN VALIDEZ OFICIAL']);
  worksheet.mergeCells(`A${bannerRow.number}:${lastColLetter}${bannerRow.number}`);
  const cell = bannerRow.getCell(1);
  cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF9F1239' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } };
  cell.alignment = { horizontal: 'center', vertical: 'middle' };
  bannerRow.height = 22;
  worksheet.addRow([]);
};

/**
 * 1. Genera el Excel de una SOLA solicitud con subtotales por rubro, formato completo
 *    y marca de agua BORRADOR suave cuando corresponde.
 */
export const generarExcelSolicitud = async (res, solicitud, renglones, opciones = {}) => {
  const estadoActual = String(solicitud.estado || '').toUpperCase();
  const esBorrador =
    typeof opciones.esBorrador === 'boolean'
      ? opciones.esBorrador
      : estadoActual === 'BORRADOR';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema TUPI - UNNE';

  const worksheet = workbook.addWorksheet(`Solicitud #${solicitud.id}`);

  if (esBorrador) {
    aplicarMarcaDeAguaBorrador(workbook, [worksheet], 'BORRADOR');
  }

  // Título Principal
  worksheet.mergeCells('A1:J1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = esBorrador
    ? 'UNIVERSIDAD NACIONAL DEL NORDESTE - PLAN ANUAL DE COMPRAS [BORRADOR]'
    : 'UNIVERSIDAD NACIONAL DEL NORDESTE - PLAN ANUAL DE COMPRAS';
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 30;

  worksheet.addRow([]);

  if (esBorrador) {
    insertarBannerBorrador(worksheet, 'J');
  }

  // Bloque de metadatos con fondo amarillo institucional extendido de A hasta J
  const r1 = worksheet.addRow(['N° Solicitud:', solicitud.id, '', '', 'Fecha Emisión:', solicitud.fecha_creacion ? new Date(solicitud.fecha_creacion).toLocaleDateString('es-AR') : 'N/A', '', '', '', '']);
  const r2 = worksheet.addRow(['Solicitante:', `${solicitud.usuario_nombre || ''} ${solicitud.usuario_apellido || ''}`, '', '', 'Convocatoria:', solicitud.nro_convocatoria || 'CDC:2026/01', '', '', '', '']);
  const r3 = worksheet.addRow(['Área Origen:', solicitud.area_nombre || 'Sin Área Asignada', '', '', 'UOC / Dependencia:', solicitud.dependencia_nombre || 'Rectorado', '', '', '', '']);
  const r4 = worksheet.addRow(['Autorizado por:', solicitud.admin_nombre ? `${solicitud.admin_nombre} ${solicitud.admin_apellido}` : 'Pendiente / Sistema', '', '', 'Estado:', esBorrador ? `${solicitud.estado} (BORRADOR)` : solicitud.estado, '', '', '', '']);

  [r1, r2, r3, r4].forEach((row) => {
    row.getCell(1).font = { bold: true };
    row.getCell(5).font = { bold: true };
    for (let col = 1; col <= 10; col++) {
      row.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
    }
  });

  if (esBorrador) {
    r4.getCell(6).font = { bold: true, color: { argb: 'FF9F1239' } };
  }

  worksheet.addRow([]);

  const headerRow = worksheet.addRow([
    'Rubro', 'Inciso', 'Partida Principal', 'Partida Parcial',
    'Bien / Descripción', 'Trimestre', 'Cantidad', 'Precio Unit. ($)', 'Subtotal ($)', 'Observación'
  ]);

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  worksheet.autoFilter = `A${headerRow.number}:J${headerRow.number}`;

  const renglonesOrdenados = [...renglones].sort((a, b) => {
    const rubroA = (a.rubro_nombre || a.rubro || 'SIN RUBRO').localeCompare(b.rubro_nombre || b.rubro || 'SIN RUBRO');
    if (rubroA !== 0) return rubroA;
    const incisoA = (a.inciso || '').localeCompare(b.inciso || '');
    if (incisoA !== 0) return incisoA;
    const ppA = (a.partida_principal || '').localeCompare(b.partida_principal || '');
    if (ppA !== 0) return ppA;
    return (a.partida_parcial || '').localeCompare(b.partida_parcial || '');
  });

  let granTotal = 0;
  let rubroActual = null;
  let subtotalRubro = 0;

  const insertarSubtotalRubro = (nombreRubro, montoSubtotal) => {
    const subRow = worksheet.addRow(['', '', '', `SUBTOTAL ${nombreRubro}:`, '', '', '', '', montoSubtotal, '']);
    worksheet.mergeCells(`D${subRow.number}:H${subRow.number}`);

    subRow.getCell(4).font = { bold: true, color: { argb: 'FF0369A1' } };
    subRow.getCell(4).alignment = { horizontal: 'right' };
    subRow.getCell(9).font = { bold: true, color: { argb: 'FF0369A1' } };
    subRow.getCell(9).numFmt = '$#,##0.00';

    subRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    });
    worksheet.addRow();
  };

  renglonesOrdenados.forEach((item, index) => {
    const nombreRubro = item.rubro_nombre || item.rubro || 'SIN RUBRO';
    const cant = parseInt(item.cantidad, 10) || 1;
    const precio = formatCurrency(item.precio_unitario);
    const subtotal = cant * precio;

    if (rubroActual !== null && rubroActual !== nombreRubro) {
      insertarSubtotalRubro(rubroActual, subtotalRubro);
      subtotalRubro = 0;
    }

    rubroActual = nombreRubro;
    subtotalRubro += subtotal;
    granTotal += subtotal;

    const row = worksheet.addRow([
      nombreRubro,
      item.inciso || 'N/A',
      item.partida_principal || 'N/A',
      item.partida_parcial || 'N/A',
      item.bien_descripcion || item.descripcion,
      item.trimestre || '1ER TRIMESTRE',
      cant,
      precio,
      subtotal,
      item.observacion || ''
    ]);

    row.getCell(7).alignment = { horizontal: 'center' };
    row.getCell(8).numFmt = '$#,##0.00';
    row.getCell(9).numFmt = '$#,##0.00';

    if (index === renglonesOrdenados.length - 1) {
      insertarSubtotalRubro(rubroActual, subtotalRubro);
    }
  });

  worksheet.addRow([]);
  const filaTotal = worksheet.addRow(['', '', '', '', '', '', '', 'TOTAL GENERAL:', granTotal, '']);
  filaTotal.getCell(8).font = { bold: true, size: 11 };
  filaTotal.getCell(9).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  filaTotal.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  filaTotal.getCell(9).numFmt = '$#,##0.00';

  worksheet.columns = [
    { width: 25 }, { width: 22 }, { width: 25 }, { width: 28 }, { width: 35 },
    { width: 16 }, { width: 10 }, { width: 16 }, { width: 18 }, { width: 30 }
  ];

  const sufijoBorrador = esBorrador ? '_BORRADOR' : '';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Solicitud_${solicitud.id}${sufijoBorrador}.xlsx"`
  );
  await workbook.xlsx.write(res);
  res.end();
};

/**
 * 2. Genera el Excel CONSOLIDADO en 2 libros/hojas:
 *    - Hoja 1: "Por Solicitud" (Panel de filtros + detalle solicitud por solicitud)
 *    - Hoja 2: "Agrupado por Inciso" (Incluye columna "Área" y agrupa por Área + Inciso)
 */
export const generarExcelConsolidado = async (
  res,
  solicitudesConDetalle,
  tituloReporte = 'REPORTE CONSOLIDADO - PLAN ANUAL DE COMPRAS',
  opciones = {}
) => {
  const esBorrador =
    typeof opciones.esBorrador === 'boolean'
      ? opciones.esBorrador
      : solicitudesConDetalle.some(
          ({ solicitud }) => String(solicitud?.estado || '').toUpperCase() === 'BORRADOR'
        );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema TUPI - UNNE';

  // =========================================================================
  // HOJA 1: POR SOLICITUD (Plan Anual Consolidado)
  // =========================================================================
  const worksheet = workbook.addWorksheet('Por Solicitud');

  worksheet.mergeCells('A1:J1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = esBorrador
    ? `${tituloReporte.toUpperCase()} [BORRADOR]`
    : tituloReporte.toUpperCase();
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 30;

  worksheet.addRow([]);

  if (esBorrador) {
    insertarBannerBorrador(worksheet, 'J');
  }

  // PANEL DE FILTROS Y SELECCIÓN SUPERIOR CON DROPDOWNS
  const panelTitle = worksheet.addRow(['PANEL DE FILTRADO RÁPIDO Y SELECCIÓN']);
  worksheet.mergeCells(`A${panelTitle.number}:J${panelTitle.number}`);
  panelTitle.getCell(1).font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  panelTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
  panelTitle.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  const listaSolicitudes = [...new Set(solicitudesConDetalle.map(s => String(s.solicitud.id)))].join(',');
  const listaAreas = [...new Set(solicitudesConDetalle.map(s => s.solicitud.area_nombre || 'Sin Área'))].join(',');
  const listaAutorizantes = [...new Set(solicitudesConDetalle.map(s => s.solicitud.admin_nombre ? `${s.solicitud.admin_nombre} ${s.solicitud.admin_apellido}` : 'Sistema'))].join(',');

  const f1 = worksheet.addRow(['Filtrar N° Solicitud:', '', 'Filtrar Área:', '', 'Filtrar Autorizado por:', '', '', '', '', '']);
  const f2 = worksheet.addRow(['[Seleccione o escriba]', '', '[Seleccione o escriba]', '', '[Seleccione o escriba]', '', '', '', '', '']);

  [f1, f2].forEach((row) => {
    for (let c = 1; c <= 10; c++) {
      row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      row.getCell(c).border = { top: { style: 'thin', color: { argb: 'FFCBD5E1' } }, bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
    }
  });

  worksheet.dataValidations.add('B3', {
    type: 'list',
    allowBlank: true,
    formulae: [`"${listaSolicitudes}"`]
  });

  worksheet.dataValidations.add('D3', {
    type: 'list',
    allowBlank: true,
    formulae: [`"${listaAreas}"`]
  });

  worksheet.dataValidations.add('F3', {
    type: 'list',
    allowBlank: true,
    formulae: [`"${listaAutorizantes}"`]
  });

  worksheet.addRow([]);
  worksheet.addRow([]);

  let granTotalGeneral = 0;

  solicitudesConDetalle.forEach(({ solicitud, renglones }, solIndex) => {
    const r1 = worksheet.addRow(['N° Solicitud:', solicitud.id, '', '', 'Fecha Emisión:', solicitud.fecha_creacion ? new Date(solicitud.fecha_creacion).toLocaleDateString('es-AR') : 'N/A', '', '', '', '']);
    const r2 = worksheet.addRow(['Solicitante:', `${solicitud.usuario_nombre || ''} ${solicitud.usuario_apellido || ''}`, '', '', 'Convocatoria:', solicitud.nro_convocatoria || 'CDC:2026/01', '', '', '', '']);
    const r3 = worksheet.addRow(['Área Origen:', solicitud.area_nombre || 'Sin Área Asignada', '', '', 'UOC / Dependencia:', solicitud.dependencia_nombre || 'Rectorado', '', '', '', '']);
    const r4 = worksheet.addRow(['Autorizado por:', solicitud.admin_nombre ? `${solicitud.admin_nombre} ${solicitud.admin_apellido}` : 'Pendiente / Sistema', '', '', 'Estado:', esBorrador ? `${solicitud.estado} (BORRADOR)` : solicitud.estado, '', '', '', '']);

    [r1, r2, r3, r4].forEach((row) => {
      row.getCell(1).font = { bold: true };
      row.getCell(5).font = { bold: true };
      for (let col = 1; col <= 10; col++) {
        row.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
      }
    });

    if (esBorrador) {
      r4.getCell(6).font = { bold: true, color: { argb: 'FF9F1239' } };
    }

    worksheet.addRow([]);

    const headerRow = worksheet.addRow([
      'Rubro', 'Inciso', 'Partida Principal', 'Partida Parcial',
      'Bien / Descripción', 'Trimestre', 'Cantidad', 'Precio Unit. ($)', 'Subtotal ($)', 'Observación'
    ]);

    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    worksheet.autoFilter = `A${headerRow.number}:J${headerRow.number}`;

    const renglonesOrdenados = [...renglones].sort((a, b) => {
      const rubroA = (a.rubro_nombre || a.rubro || 'SIN RUBRO').localeCompare(b.rubro_nombre || b.rubro || 'SIN RUBRO');
      if (rubroA !== 0) return rubroA;
      const incisoA = (a.inciso || '').localeCompare(b.inciso || '');
      if (incisoA !== 0) return incisoA;
      const ppA = (a.partida_principal || '').localeCompare(b.partida_principal || '');
      if (ppA !== 0) return ppA;
      return (a.partida_parcial || '').localeCompare(b.partida_parcial || '');
    });

    let rubroActual = null;
    let subtotalRubro = 0;
    let totalSolicitud = 0;

    const insertarSubtotalRubroConsolidado = (nombreRubro, montoSubtotal) => {
      const subRow = worksheet.addRow(['', '', '', `SUBTOTAL ${nombreRubro}:`, '', '', '', '', montoSubtotal, '']);
      worksheet.mergeCells(`D${subRow.number}:H${subRow.number}`);

      subRow.getCell(4).font = { bold: true, color: { argb: 'FF0369A1' } };
      subRow.getCell(4).alignment = { horizontal: 'right' };
      subRow.getCell(9).font = { bold: true, color: { argb: 'FF0369A1' } };
      subRow.getCell(9).numFmt = '$#,##0.00';

      subRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
      });
      worksheet.addRow();
    };

    renglonesOrdenados.forEach((item, index) => {
      const nombreRubro = item.rubro_nombre || item.rubro || 'SIN RUBRO';
      const cant = parseInt(item.cantidad, 10) || 1;
      const precio = formatCurrency(item.precio_unitario);
      const subtotal = cant * precio;

      if (rubroActual !== null && rubroActual !== nombreRubro) {
        insertarSubtotalRubroConsolidado(rubroActual, subtotalRubro);
        subtotalRubro = 0;
      }

      rubroActual = nombreRubro;
      subtotalRubro += subtotal;
      totalSolicitud += subtotal;
      granTotalGeneral += subtotal;

      const row = worksheet.addRow([
        nombreRubro,
        item.inciso || 'N/A',
        item.partida_principal || 'N/A',
        item.partida_parcial || 'N/A',
        item.bien_descripcion || item.descripcion,
        item.trimestre || '1ER TRIMESTRE',
        cant,
        precio,
        subtotal,
        item.observacion || ''
      ]);

      row.getCell(7).alignment = { horizontal: 'center' };
      row.getCell(8).numFmt = '$#,##0.00';
      row.getCell(9).numFmt = '$#,##0.00';

      if (index === renglonesOrdenados.length - 1) {
        insertarSubtotalRubroConsolidado(rubroActual, subtotalRubro);
      }
    });

    const filaTotalSol = worksheet.addRow(['', '', '', '', '', '', '', `TOTAL SOLICITUD #${solicitud.id}:`, totalSolicitud, '']);
    filaTotalSol.getCell(8).font = { bold: true, size: 10 };
    filaTotalSol.getCell(9).font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    filaTotalSol.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
    filaTotalSol.getCell(9).numFmt = '$#,##0.00';

    if (solIndex < solicitudesConDetalle.length - 1) {
      worksheet.addRow([]);
      const separatorRow = worksheet.addRow([`--- FIN DE SOLICITUD #${solicitud.id} ---`]);
      worksheet.mergeCells(`A${separatorRow.number}:J${separatorRow.number}`);
      separatorRow.getCell(1).font = { italic: true, bold: true, size: 9, color: { argb: 'FF475569' } };
      separatorRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      separatorRow.getCell(1).alignment = { horizontal: 'center' };
    }
  });

  worksheet.addRow([]);
  worksheet.addRow([]);

  const filaGranTotal = worksheet.addRow(['', '', '', '', '', '', '', 'GRAN TOTAL GENERAL:', granTotalGeneral, '']);
  filaGranTotal.getCell(8).font = { bold: true, size: 11 };
  filaGranTotal.getCell(9).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  filaGranTotal.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  filaGranTotal.getCell(9).numFmt = '$#,##0.00';

  worksheet.columns = [
    { width: 25 }, { width: 22 }, { width: 25 }, { width: 28 }, { width: 35 },
    { width: 16 }, { width: 10 }, { width: 16 }, { width: 18 }, { width: 30 }
  ];

  // =========================================================================
  // HOJA 2: BIENES AGRUPADOS POR ÁREA E INCISO (CON COLUMNA "ÁREA")
  // =========================================================================
  const wsIncisos = workbook.addWorksheet('Agrupado por Inciso');

  wsIncisos.mergeCells('A1:I1');
  const titleIncisos = wsIncisos.getCell('A1');
  titleIncisos.value = esBorrador
    ? 'CONSOLIDADO DE BIENES POR ÁREA E INCISO [BORRADOR]'
    : 'CONSOLIDADO DE BIENES POR ÁREA E INCISO';
  titleIncisos.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleIncisos.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleIncisos.alignment = { horizontal: 'center', vertical: 'middle' };
  wsIncisos.getRow(1).height = 30;

  wsIncisos.addRow([]);

  if (esBorrador) {
    insertarBannerBorrador(wsIncisos, 'I');
  }

  const headerIncisos = wsIncisos.addRow([
    'Área',
    'Inciso',
    'Partida Principal',
    'Partida Parcial',
    'Rubro',
    'Bien / Descripción',
    'Cantidad Total',
    'Precio Unit. Ref. ($)',
    'Subtotal ($)',
  ]);

  headerIncisos.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  wsIncisos.autoFilter = `A${headerIncisos.number}:I${headerIncisos.number}`;

  // Agrupamos por Área -> Inciso -> Bien
  const mapaAreas = new Map();

  solicitudesConDetalle.forEach(({ solicitud, renglones }) => {
    const areaNombre = String(
      solicitud?.area_nombre || renglones?.[0]?.area_nombre || 'SIN ÁREA ASIGNADA'
    ).trim();

    if (!mapaAreas.has(areaNombre)) {
      mapaAreas.set(areaNombre, new Map());
    }
    const mapaIncisosArea = mapaAreas.get(areaNombre);

    renglones.forEach((item) => {
      const inciso = String(item.inciso || 'SIN INCISO').trim();
      const pp = String(item.partida_principal || 'N/A').trim();
      const pparcial = String(item.partida_parcial || 'N/A').trim();
      const rubro = String(item.rubro_nombre || item.rubro || 'SIN RUBRO').trim();
      const descripcion = String(item.bien_descripcion || item.descripcion || '').trim();
      const cant = parseInt(item.cantidad, 10) || 1;
      const precio = formatCurrency(item.precio_unitario);
      const subtotal = cant * precio;

      const claveBien = `${inciso}|${pp}|${pparcial}|${rubro}|${descripcion.toLowerCase()}`;

      if (!mapaIncisosArea.has(inciso)) {
        mapaIncisosArea.set(inciso, new Map());
      }
      const bienesDelInciso = mapaIncisosArea.get(inciso);

      if (!bienesDelInciso.has(claveBien)) {
        bienesDelInciso.set(claveBien, {
          area: areaNombre,
          inciso,
          partida_principal: pp,
          partida_parcial: pparcial,
          rubro,
          descripcion,
          cantidad: 0,
          precio_unitario: precio,
          subtotal: 0,
        });
      }

      const registro = bienesDelInciso.get(claveBien);
      registro.cantidad += cant;
      registro.subtotal += subtotal;
      registro.precio_unitario = registro.cantidad > 0 ? registro.subtotal / registro.cantidad : precio;
    });
  });

  const areasOrdenadas = Array.from(mapaAreas.keys()).sort((a, b) =>
    a.localeCompare(b, 'es', { numeric: true })
  );

  let granTotalIncisos = 0;

  areasOrdenadas.forEach((areaNombre) => {
    const mapaIncisosArea = mapaAreas.get(areaNombre);
    const incisosOrdenados = Array.from(mapaIncisosArea.keys()).sort((a, b) =>
      a.localeCompare(b, 'es', { numeric: true })
    );

    let subtotalArea = 0;

    incisosOrdenados.forEach((inciso) => {
      const bienes = Array.from(mapaIncisosArea.get(inciso).values()).sort((a, b) => {
        const cmpPP = a.partida_principal.localeCompare(b.partida_principal, 'es', { numeric: true });
        if (cmpPP !== 0) return cmpPP;
        const cmpPPar = a.partida_parcial.localeCompare(b.partida_parcial, 'es', { numeric: true });
        if (cmpPPar !== 0) return cmpPPar;
        return a.descripcion.localeCompare(b.descripcion, 'es');
      });

      let subtotalInciso = 0;

      bienes.forEach((b) => {
        subtotalInciso += b.subtotal;
        const row = wsIncisos.addRow([
          b.area,
          b.inciso,
          b.partida_principal,
          b.partida_parcial,
          b.rubro,
          b.descripcion,
          b.cantidad,
          b.precio_unitario,
          b.subtotal,
        ]);

        row.getCell(7).alignment = { horizontal: 'center' };
        row.getCell(8).numFmt = '$#,##0.00';
        row.getCell(9).numFmt = '$#,##0.00';
      });

      subtotalArea += subtotalInciso;

      const subIncisoRow = wsIncisos.addRow([
        areaNombre, '', '', '', '', `SUBTOTAL ${areaNombre} — INCISO ${inciso}:`, '', '', subtotalInciso,
      ]);
      wsIncisos.mergeCells(`F${subIncisoRow.number}:H${subIncisoRow.number}`);
      subIncisoRow.getCell(6).font = { bold: true, color: { argb: 'FF0369A1' } };
      subIncisoRow.getCell(6).alignment = { horizontal: 'right' };
      subIncisoRow.getCell(9).font = { bold: true, color: { argb: 'FF0369A1' } };
      subIncisoRow.getCell(9).numFmt = '$#,##0.00';
      subIncisoRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
      });
    });

    granTotalIncisos += subtotalArea;

    const subAreaRow = wsIncisos.addRow([
      '', '', '', '', '', `TOTAL ÁREA: ${areaNombre}`, '', '', subtotalArea,
    ]);
    wsIncisos.mergeCells(`F${subAreaRow.number}:H${subAreaRow.number}`);
    subAreaRow.getCell(6).font = { bold: true, color: { argb: 'FF0F172A' } };
    subAreaRow.getCell(6).alignment = { horizontal: 'right' };
    subAreaRow.getCell(9).font = { bold: true, color: { argb: 'FF0F172A' } };
    subAreaRow.getCell(9).numFmt = '$#,##0.00';
    subAreaRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
    });

    wsIncisos.addRow();
  });

  wsIncisos.addRow([]);
  const filaTotalIncisos = wsIncisos.addRow([
    '', '', '', '', '', '', '', 'GRAN TOTAL GENERAL:', granTotalIncisos,
  ]);
  filaTotalIncisos.getCell(8).font = { bold: true, size: 11 };
  filaTotalIncisos.getCell(9).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  filaTotalIncisos.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  filaTotalIncisos.getCell(9).numFmt = '$#,##0.00';

  wsIncisos.columns = [
    { width: 28 }, { width: 22 }, { width: 24 }, { width: 24 }, { width: 25 },
    { width: 42 }, { width: 15 }, { width: 20 }, { width: 20 },
  ];

  if (esBorrador) {
    aplicarMarcaDeAguaBorrador(workbook, [worksheet, wsIncisos], 'BORRADOR');
  }

  const sufijoBorrador = esBorrador ? '_BORRADOR' : '';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Plan_Anual_Compras_Consolidado${sufijoBorrador}.xlsx"`
  );
  await workbook.xlsx.write(res);
  res.end();
};