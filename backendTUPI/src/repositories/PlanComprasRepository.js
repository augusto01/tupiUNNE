import db from '../config/db.js';

const formatearCodigoConvocatoria = (id) => String(id).padStart(8, '0');

class PlanComprasRepository {
  // 1. Obtener estado del plan
  async getEstadoPlan() {
    const query = `
      SELECT habilitado, mensaje 
      FROM configuracion_plan_compras 
      ORDER BY id DESC LIMIT 1
    `;
    const [rows] = await db.query(query);
    return rows;
  }

  // 🎯 Actualizado con precio_dolar
  async getTodosLosBienes() {
    const query = `
      SELECT 
        bien_id,
        descripcion,
        inciso,
        partida_principal,
        partida_parcial,
        trimestre,
        COALESCE(NULLIF(precio_unitario, 0), ROUND(1000 + (RAND() * 49000), 2)) AS precio_unitario,
        COALESCE(NULLIF(precio_dolar, 0), ROUND(10 + (RAND() * 200), 2)) AS precio_dolar,
        COALESCE(observacion, '') AS observacion
      FROM bienes
      ORDER BY descripcion ASC
    `;
    const [bienes] = await db.query(query);
    return bienes;
  }

  // 2. Actualizar configuración del plan
  async updateConfiguracionPlan(habilitado, mensaje) {
    const query = `
      INSERT INTO configuracion_plan_compras (habilitado, mensaje) 
      VALUES (?, ?)
    `;
    const [result] = await db.query(query, [habilitado ? 1 : 0, mensaje ?? '']);
    return result;
  }

  // 3. Obtener rubros
  async getRubros() {
    const query = `
      SELECT rubro_id, \`desc\` AS rubro_nombre 
      FROM rubro 
      ORDER BY \`desc\` ASC
    `;
    const [rows] = await db.query(query);
    return rows;
  }

  // 3b. Obtener áreas únicas por UOC / Dependencia (pasando por uoc)
  async getAreas({ uocId = null, dependenciaId = null } = {}) {
    let sql = `
      SELECT
        a.area_id AS id,
        a.area_id,
        a.nombre,
        a.uoc_id,
        u.nombre AS uoc_nombre,
        u.dependencia_id,
        d.nombre AS dependencia_nombre
      FROM areas a
      INNER JOIN uoc u ON u.id = a.uoc_id
      INNER JOIN dependencias d ON d.dependencia_id = u.dependencia_id
      WHERE 1 = 1
    `;
    const params = [];

    if (uocId) {
      sql += ' AND a.uoc_id = ?';
      params.push(uocId);
    } else if (dependenciaId) {
      sql += ' AND u.dependencia_id = ?';
      params.push(dependenciaId);
    }

    sql += ' ORDER BY a.nombre ASC';
    const [rows] = await db.query(sql, params);
    return rows;
  }

  // 4. Obtener bienes por rubro (Actualizado con precio_dolar)
  async getBienesPorRubro(rubro_id) {
    const query = `
      SELECT 
        bien_id,
        descripcion,
        inciso,
        partida_principal,
        partida_parcial,
        trimestre,
        COALESCE(NULLIF(precio_unitario, 0), ROUND(1000 + (RAND() * 49000), 2)) AS precio_unitario,
        COALESCE(NULLIF(precio_dolar, 0), ROUND(10 + (RAND() * 200), 2)) AS precio_dolar,
        COALESCE(observacion, '') AS observacion
      FROM bienes
      WHERE rubro_id = ?
      ORDER BY descripcion ASC
    `;
    const [bienes] = await db.query(query, [rubro_id ?? null]);
    return bienes;
  }

  // 5. Crear solicitud (nro_convocatoria = id incremental con 8 dígitos: 00000001)
// 5. Crear solicitud (nro_convocatoria = id incremental con 8 dígitos: 00000001)
  async crearSolicitud(paramsObj) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      let usuario_id, area_id, observaciones, estado, renglones;

      if (typeof paramsObj === 'object' && !Array.isArray(paramsObj) && paramsObj.usuario_id) {
        ({ usuario_id, area_id, observaciones, estado, renglones } = paramsObj);
      } else {
        usuario_id = arguments[0];
        area_id = arguments[1];
        estado = arguments[3];
        renglones = arguments[4];
        observaciones = arguments[5] || null;
      }

      const [result] = await connection.query(
        `INSERT INTO solicitudes (usuario_id, area_id, nro_convocatoria, observaciones, fecha_creacion, estado) 
         VALUES (?, ?, '00000000', ?, NOW(), ?)`,
        [usuario_id, area_id || null, observaciones || null, estado || 'PENDIENTE']
      );

      const solicitudId = result.insertId;
      const codigoConvocatoria = formatearCodigoConvocatoria(solicitudId);

      await connection.query(
        `UPDATE solicitudes SET nro_convocatoria = ? WHERE id = ?`,
        [codigoConvocatoria, solicitudId]
      );

      const items = renglones || [];

      for (const r of items) {
        await connection.query(
          `INSERT INTO solicitud_registros (id_solicitud, bien_id, cantidad, precio_unitario, trimestre, observacion)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            solicitudId,
            parseInt(r.bien_id || r.id, 10),
            parseInt(r.cantidad || r.cantidad_solicitada, 10) || 1,
            parseFloat(r.precio_unitario) || 0,
            r.trimestre ? String(r.trimestre).trim() : null,
            r.observacion ? String(r.observacion).trim() : null
          ]
        );
      }

      await connection.commit();
      return solicitudId;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // 6. Obtener solicitudes por usuario (Historial propio)
  async getSolicitudesPorUsuario(usuarioId) {
    const querySolicitudes = `
      SELECT 
        s.id, 
        s.usuario_id, 
        s.area_id,
        LPAD(s.id, 8, '0') AS nro_convocatoria, 
        s.observaciones,
        s.fecha_creacion, 
        s.estado, 
        s.fecha_solicitud,
        s.usuario_autorizante,
        s.motivo_rechazo,
        u.nombre AS usuario_nombre, 
        u.apellido AS usuario_apellido,
        a.nombre AS area_nombre,
        uc.id AS uoc_id,
        uc.nombre AS uoc_nombre,
        d.nombre AS dependencia_nombre,
        admin.nombre AS admin_nombre,
        admin.apellido AS admin_apellido
      FROM solicitudes s
      JOIN usuario u ON s.usuario_id = u.usuario_id
      LEFT JOIN areas a ON s.area_id = a.area_id
      LEFT JOIN uoc uc ON a.uoc_id = uc.id
      LEFT JOIN dependencias d ON d.dependencia_id = COALESCE(uc.dependencia_id, u.dependencia_id)
      LEFT JOIN usuario admin ON s.usuario_autorizante = admin.usuario_id
      WHERE s.usuario_id = ?
      ORDER BY s.id DESC
    `;

    const [solicitudes] = await db.query(querySolicitudes, [usuarioId]);
    if (!solicitudes || solicitudes.length === 0) return [];

    for (let sol of solicitudes) {
      const [registros] = await db.query(
        `SELECT 
           sr.*,
           COALESCE(NULLIF(sr.trimestre, ''), b.trimestre, '1ER TRIMESTRE') AS trimestre,
           b.descripcion AS bien_descripcion,
           b.inciso,
           b.partida_principal,
           b.partida_parcial,
           b.trimestre AS trimestre_base,
           r.desc AS rubro_nombre
         FROM solicitud_registros sr
         LEFT JOIN bienes b ON sr.bien_id = b.bien_id
         LEFT JOIN rubro r ON b.rubro_id = r.rubro_id
         WHERE sr.id_solicitud = ?`,
        [sol.id]
      );
      sol.renglones = registros;
    }

    return solicitudes;
  }

  // 7. Obtener todas las solicitudes pendientes
  async getSolicitudesPendientes() {
    const querySolicitudes = `
      SELECT 
        s.id, 
        LPAD(s.id, 8, '0') AS nro_convocatoria, 
        s.area_id,
        s.observaciones,
        s.fecha_creacion, 
        s.estado, 
        s.usuario_id,
        s.usuario_autorizante,
        s.motivo_rechazo,
        u.nombre AS usuario_nombre, 
        u.apellido AS usuario_apellido, 
        u.email AS usuario_email,
        a.nombre AS area_nombre,
        uc.id AS uoc_id,
        uc.nombre AS uoc_nombre,
        admin.nombre AS admin_nombre,
        admin.apellido AS admin_apellido,
        admin.email AS admin_email,
        d.nombre AS dependencia_nombre
      FROM solicitudes s
      JOIN usuario u ON s.usuario_id = u.usuario_id
      LEFT JOIN areas a ON s.area_id = a.area_id
      LEFT JOIN uoc uc ON a.uoc_id = uc.id
      LEFT JOIN dependencias d ON d.dependencia_id = COALESCE(uc.dependencia_id, u.dependencia_id)
      LEFT JOIN usuario admin ON s.usuario_autorizante = admin.usuario_id
      ORDER BY s.id DESC
    `;

    const [solicitudes] = await db.query(querySolicitudes);
    if (!solicitudes || solicitudes.length === 0) return [];

    for (let sol of solicitudes) {
      const [registros] = await db.query(
        `SELECT 
           sr.*,
           COALESCE(NULLIF(sr.trimestre, ''), b.trimestre, '1ER TRIMESTRE') AS trimestre,
           b.descripcion AS bien_descripcion,
           b.inciso,
           b.partida_principal,
           b.partida_parcial,
           b.trimestre AS trimestre_base,
           r.desc AS rubro_nombre
         FROM solicitud_registros sr
         LEFT JOIN bienes b ON sr.bien_id = b.bien_id
         LEFT JOIN rubro r ON b.rubro_id = r.rubro_id
         WHERE sr.id_solicitud = ?`,
        [sol.id]
      );
      sol.renglones = registros;
    }

    return solicitudes;
  }

  // 8. Obtener solicitudes por Dependencia (pasando por UOC del área origen)
  async getSolicitudesPorDependencia(dependenciaId) {
    const querySolicitudes = `
      SELECT 
        s.id, 
        LPAD(s.id, 8, '0') AS nro_convocatoria, 
        s.area_id,
        s.observaciones,
        s.fecha_creacion, 
        s.estado, 
        s.usuario_id,
        s.usuario_autorizante,
        s.motivo_rechazo,
        u.nombre AS usuario_nombre, 
        u.apellido AS usuario_apellido, 
        u.email AS usuario_email,
        a.nombre AS area_nombre,
        uc.id AS uoc_id,
        uc.nombre AS uoc_nombre,
        admin.nombre AS admin_nombre,
        admin.apellido AS admin_apellido,
        admin.email AS admin_email,
        d.nombre AS dependencia_nombre
      FROM solicitudes s
      JOIN usuario u ON s.usuario_id = u.usuario_id
      LEFT JOIN areas a ON s.area_id = a.area_id
      LEFT JOIN uoc uc ON a.uoc_id = uc.id
      LEFT JOIN dependencias d ON d.dependencia_id = COALESCE(uc.dependencia_id, u.dependencia_id)
      LEFT JOIN usuario admin ON s.usuario_autorizante = admin.usuario_id
      WHERE COALESCE(uc.dependencia_id, u.dependencia_id) = ?
      ORDER BY s.id DESC
    `;

    const [solicitudes] = await db.query(querySolicitudes, [dependenciaId]);
    if (!solicitudes || solicitudes.length === 0) return [];

    for (let sol of solicitudes) {
      const [registros] = await db.query(
        `SELECT 
           sr.*,
           COALESCE(NULLIF(sr.trimestre, ''), b.trimestre, '1ER TRIMESTRE') AS trimestre,
           b.descripcion AS bien_descripcion,
           b.inciso,
           b.partida_principal,
           b.partida_parcial,
           b.trimestre AS trimestre_base,
           r.desc AS rubro_nombre
         FROM solicitud_registros sr
         LEFT JOIN bienes b ON sr.bien_id = b.bien_id
         LEFT JOIN rubro r ON b.rubro_id = r.rubro_id
         WHERE sr.id_solicitud = ?`,
        [sol.id]
      );
      sol.renglones = registros;
    }

    return solicitudes;
  }

  // 9. Actualizar solicitud (mantiene nro_convocatoria formateado a 8 dígitos)
  async updateSolicitud(id, areaId, _nroConvocatoriaIgnorado, nuevoEstado, listaRenglones, observaciones = null) {
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      const codigoConvocatoria = formatearCodigoConvocatoria(id);

      await connection.query(
        `UPDATE solicitudes 
         SET area_id = ?,
             nro_convocatoria = ?, 
             observaciones = ?,
             estado = ?, 
             usuario_autorizante = NULL,
             motivo_rechazo = NULL, 
             fecha_creacion = NOW() 
         WHERE id = ?`,
        [areaId ?? null, codigoConvocatoria, observaciones ?? null, nuevoEstado, id]
      );

      await connection.query(
        `DELETE FROM solicitud_registros WHERE id_solicitud = ?`,
        [id]
      );

      for (const r of listaRenglones) {
        await connection.query(
          `INSERT INTO solicitud_registros (id_solicitud, bien_id, cantidad, precio_unitario, trimestre, observacion) 
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            parseInt(r.bien_id || r.id, 10),
            parseInt(r.cantidad || r.cantidad_solicitada, 10) || 1,
            parseFloat(r.precio_unitario) || 0,
            r.trimestre ? String(r.trimestre).trim() : null,
            r.observacion ? r.observacion.trim() : null
          ]
        );
      }

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // 10. Evaluar solicitud (Aprobar/Rechazar)
  async evaluarSolicitud(id, estado, adminId, motivoFinal) {
    const query = `
      UPDATE solicitudes 
      SET 
        estado = ?, 
        usuario_autorizante = ?,
        motivo_rechazo = ?
      WHERE id = ?
    `;
    const [result] = await db.query(query, [estado, adminId, motivoFinal, id]);
    return result;
  }

  // 11. Eliminar solicitud
  async deleteSolicitud(id) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(`DELETE FROM solicitud_registros WHERE id_solicitud = ?`, [id]);
      await connection.query(`DELETE FROM solicitudes WHERE id = ?`, [id]);

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // 12. Obtener detalle de solicitud para reportes individuales (PDF / Excel)
  async findSolicitudConDetalle(id) {
    const [solRows] = await db.query(
      `SELECT 
        s.id, LPAD(s.id, 8, '0') AS nro_convocatoria, s.observaciones, s.fecha_creacion, s.estado, s.area_id,
        u.nombre AS usuario_nombre, u.apellido AS usuario_apellido, u.email AS usuario_email,
        a.nombre AS area_nombre,
        uc.id AS uoc_id,
        uc.nombre AS uoc_nombre,
        admin.nombre AS admin_nombre, admin.apellido AS admin_apellido, admin.email AS admin_email,
        d.nombre AS dependencia_nombre
       FROM solicitudes s
       JOIN usuario u ON s.usuario_id = u.usuario_id
       LEFT JOIN areas a ON s.area_id = a.area_id
       LEFT JOIN uoc uc ON a.uoc_id = uc.id
       LEFT JOIN dependencias d ON d.dependencia_id = COALESCE(uc.dependencia_id, u.dependencia_id)
       LEFT JOIN usuario admin ON s.usuario_autorizante = admin.usuario_id
       WHERE s.id = ?`,
      [id]
    );

    if (!solRows || solRows.length === 0) {
      return null;
    }

    const [renglones] = await db.query(
      `SELECT 
         sr.cantidad, 
         sr.precio_unitario, 
         sr.observacion, 
         COALESCE(NULLIF(sr.trimestre, ''), b.trimestre, '1ER TRIMESTRE') AS trimestre,
         b.descripcion AS bien_descripcion,
         b.inciso,
         b.partida_principal,
         b.partida_parcial,
         r.desc AS rubro_nombre
       FROM solicitud_registros sr
       JOIN bienes b ON sr.bien_id = b.bien_id
       LEFT JOIN rubro r ON b.rubro_id = r.rubro_id
       WHERE sr.id_solicitud = ?`,
      [id]
    );

    return {
      solicitud: solRows[0],
      renglones
    };
  }

  // 🎯 13. Método para exportaciones masivas (Filtrado por Dependencia o Universidad Completa - Solo Aprobadas)
  async findAllSolicitudesAprobadasConDetalle(dependenciaId = null) {
    let querySolicitudes = `
      SELECT 
        s.id, LPAD(s.id, 8, '0') AS nro_convocatoria, s.observaciones, s.fecha_creacion, s.estado, s.area_id,
        u.nombre AS usuario_nombre, u.apellido AS usuario_apellido,
        a.nombre AS area_nombre,
        uc.id AS uoc_id,
        uc.nombre AS uoc_nombre,
        d.nombre AS dependencia_nombre,
        admin.nombre AS admin_nombre, admin.apellido AS admin_apellido
      FROM solicitudes s
      JOIN usuario u ON s.usuario_id = u.usuario_id
      LEFT JOIN areas a ON s.area_id = a.area_id
      LEFT JOIN uoc uc ON a.uoc_id = uc.id
      LEFT JOIN dependencias d ON d.dependencia_id = COALESCE(uc.dependencia_id, u.dependencia_id)
      LEFT JOIN usuario admin ON s.usuario_autorizante = admin.usuario_id
      WHERE s.estado = 'APROBADA'
    `;

    const queryParams = [];
    if (dependenciaId) {
      querySolicitudes += ` AND COALESCE(uc.dependencia_id, u.dependencia_id) = ? `;
      queryParams.push(dependenciaId);
    }

    querySolicitudes += ` ORDER BY s.id DESC `;

    const [solicitudes] = await db.query(querySolicitudes, queryParams);
    if (!solicitudes || solicitudes.length === 0) return [];

    const resultadoFinal = [];
    for (let sol of solicitudes) {
      const [renglones] = await db.query(
        `SELECT 
           sr.cantidad, 
           sr.precio_unitario, 
           sr.observacion, 
           COALESCE(NULLIF(sr.trimestre, ''), b.trimestre, '1ER TRIMESTRE') AS trimestre,
           b.descripcion AS bien_descripcion,
           b.inciso, 
           b.partida_principal, 
           b.partida_parcial,
           r.desc AS rubro_nombre
         FROM solicitud_registros sr
         JOIN bienes b ON sr.bien_id = b.bien_id
         LEFT JOIN rubro r ON b.rubro_id = r.rubro_id
         WHERE sr.id_solicitud = ?`,
        [sol.id]
      );
      resultadoFinal.push({ solicitud: sol, renglones });
    }

    return resultadoFinal;
  }

  // 14. Listar UOCs (todas o filtradas por dependencia)
  async getUocs(dependenciaId = null) {
    let sql = `
      SELECT
        u.id,
        u.nombre,
        u.descripcion,
        u.dependencia_id,
        d.nombre AS dependencia_nombre
      FROM uoc u
      INNER JOIN dependencias d ON d.dependencia_id = u.dependencia_id
      WHERE u.activo = 1
    `;
    const params = [];

    if (dependenciaId) {
      sql += ' AND u.dependencia_id = ?';
      params.push(dependenciaId);
    }

    sql += ' ORDER BY d.nombre ASC, u.nombre ASC';
    const [rows] = await db.query(sql, params);
    return rows;
  }
}

export default new PlanComprasRepository();