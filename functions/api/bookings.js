function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB no configurado en Cloudflare Pages.' }, 500);
  }

  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');

  try {
    let stmt;
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      stmt = env.DB.prepare(
        `SELECT id, booking_date AS date, booking_time AS time, duration, service, client_name AS clientName, note, source, created_at AS createdAt
         FROM bookings
         WHERE booking_date = ?
         ORDER BY booking_time ASC`
      ).bind(dateParam);
    } else {
      stmt = env.DB.prepare(
        `SELECT id, booking_date AS date, booking_time AS time, duration, service, client_name AS clientName, note, source, created_at AS createdAt
         FROM bookings
         ORDER BY booking_date ASC, booking_time ASC`
      );
    }

    const { results } = await stmt.all();
    return jsonResponse({ bookings: results || [] });
  } catch (err) {
    return jsonResponse({ error: 'Error al consultar reservas en D1.', detail: err.message }, 500);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB no configurado en Cloudflare Pages.' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const date = String(body.date || '').trim();
  const time = String(body.time || '').trim();
  const service = String(body.service || '').trim();
  const clientName = String(body.clientName || '').trim();
  const note = String(body.note || '').trim();
  const source = body.source === 'admin' ? 'admin' : 'web';
  const duration = Number(body.duration) === 60 ? 60 : 45;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    return jsonResponse({ error: 'Fecha u hora con formato inválido.' }, 400);
  }
  if (!service || !clientName) {
    return jsonResponse({ error: 'El servicio y el nombre son obligatorios.' }, 400);
  }

  try {
    // Verificar solapamiento contra turnos ya guardados en D1 para esa fecha
    const { results: existing } = await env.DB.prepare(
      `SELECT booking_time, duration FROM bookings WHERE booking_date = ?`
    )
      .bind(date)
      .all();

    const reqStart = timeToMinutes(time);
    const reqEnd = reqStart + duration;

    const hasConflict = (existing || []).some((row) => {
      const bStart = timeToMinutes(row.booking_time);
      const bEnd = bStart + (Number(row.duration) || 45);
      return reqStart < bEnd && reqEnd > bStart;
    });

    if (hasConflict) {
      return jsonResponse(
        { error: 'Ese horario acaba de ser reservado por otra persona. Elegí otro turno disponible.' },
        409
      );
    }

    const id = crypto.randomUUID();
    const createdAt = Date.now();

    await env.DB.prepare(
      `INSERT INTO bookings (id, booking_date, booking_time, duration, service, client_name, note, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, date, time, duration, service, clientName, note, source, createdAt)
      .run();

    return jsonResponse(
      {
        booking: {
          id,
          date,
          time,
          duration,
          service,
          clientName,
          note,
          source,
          createdAt
        }
      },
      201
    );
  } catch (err) {
    return jsonResponse({ error: 'No se pudo guardar la reserva en D1.', detail: err.message }, 500);
  }
}