const OWNER_PIN = '8399';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export async function onRequestDelete(context) {
  const { request, env, params } = context;

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB no configurado en Cloudflare Pages.' }, 500);
  }

  const pinHeader = request.headers.get('X-Admin-Pin');
  if (pinHeader !== OWNER_PIN) {
    return jsonResponse({ error: 'No autorizado.' }, 401);
  }

  const id = String(params.id || '').trim();
  if (!id) {
    return jsonResponse({ error: 'ID de turno requerido.' }, 400);
  }

  try {
    await env.DB.prepare(`DELETE FROM bookings WHERE id = ?`).bind(id).run();
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return jsonResponse({ error: 'Error al eliminar el turno en D1.', detail: err.message }, 500);
  }
}