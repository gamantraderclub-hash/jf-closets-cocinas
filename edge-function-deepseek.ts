// =============================================================================
// JF Clósets y Cocinas — Edge Function para asistente IA (DeepSeek)
// =============================================================================
//
// Reemplaza el modal de "Configurar API key" del cliente.
// Todas las llamadas al modelo pasan por acá: la API key vive en Supabase
// secrets, no en el navegador de cada empleado.
//
// Provider: DeepSeek (API compatible con OpenAI ChatCompletions)
// Modelo por defecto: deepseek-v4-flash — $0.14/M input · $0.28/M output
//
// USO DESDE EL FRONTEND:
//   const { data, error } = await supabase.functions.invoke('chat-ia', {
//     body: { messages: [...], system: 'Eres un asistente...' }
//   });
//
// DEPLOY:
//   1. supabase functions new chat-ia
//   2. Pegar este archivo en supabase/functions/chat-ia/index.ts
//   3. supabase secrets set DEEPSEEK_API_KEY=sk-xxxxxxxx
//   4. supabase functions deploy chat-ia
//
// =============================================================================

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// -----------------------------------------------------------------------------
// CONFIGURACIÓN
// -----------------------------------------------------------------------------

// deepseek-v4-flash es la mejor relación calidad/costo para este caso.
// Subir a deepseek-v4-pro solo si necesitás razonamiento profundo.
// (Los alias deepseek-chat / deepseek-reasoner se retiran el 24-jul-2026.)
const MODEL_DEFAULT = Deno.env.get('DEEPSEEK_MODEL') ?? 'deepseek-v4-flash';
const MAX_TOKENS_DEFAULT = 1024;

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

// Límites por rol (consultas por día, contadas en ia_uso)
const LIMITS_PER_DAY: Record<string, number> = {
  owner: 999999,
  admin: 500,
  empleado: 100,
  lectura: 0,
};

// Precios DeepSeek V4-Flash (USD por millón de tokens, mayo 2026)
// Usados solo para tracking — el costo real lo cobra DeepSeek directo.
const PRICE_PER_MTOK_INPUT = 0.14;
const PRICE_PER_MTOK_OUTPUT = 0.28;

// -----------------------------------------------------------------------------
// HEADERS CORS
// -----------------------------------------------------------------------------

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// -----------------------------------------------------------------------------
// HANDLER
// -----------------------------------------------------------------------------

serve(async (req: Request) => {
  // Preflight CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // -------------------------------------------------------------------------
    // 1. Validar API key de DeepSeek configurada
    // -------------------------------------------------------------------------
    const deepseekKey = Deno.env.get('DEEPSEEK_API_KEY');
    if (!deepseekKey) {
      return jsonError('DEEPSEEK_API_KEY no configurada en el servidor', 500);
    }

    // -------------------------------------------------------------------------
    // 2. Autenticación: extraer JWT del header y verificar usuario
    // -------------------------------------------------------------------------
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonError('Falta header Authorization', 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return jsonError('Sesión inválida', 401);
    }

    // -------------------------------------------------------------------------
    // 3. Verificar rol y límite diario
    // -------------------------------------------------------------------------
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, activo')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return jsonError('Perfil no encontrado', 403);
    }

    if (!profile.activo) {
      return jsonError('Usuario desactivado', 403);
    }

    const limiteDiario = LIMITS_PER_DAY[profile.role] ?? 0;
    if (limiteDiario === 0) {
      return jsonError('Tu rol no tiene permisos para usar el asistente IA', 403);
    }

    // Contar uso de hoy
    const inicioDelDia = new Date();
    inicioDelDia.setHours(0, 0, 0, 0);

    const { count: usoHoy } = await supabase
      .from('ia_uso')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', inicioDelDia.toISOString());

    if ((usoHoy ?? 0) >= limiteDiario) {
      return jsonError(
        `Llegaste al límite diario de ${limiteDiario} consultas. Vuelve mañana o pide a un admin que ajuste tu cuota.`,
        429
      );
    }

    // -------------------------------------------------------------------------
    // 4. Parsear payload del cliente
    // -------------------------------------------------------------------------
    const body = await req.json();
    const {
      messages,
      system,
      model = MODEL_DEFAULT,
      max_tokens = MAX_TOKENS_DEFAULT,
      temperature = 0.7,
    } = body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return jsonError('Falta el campo `messages` (array)', 400);
    }

    // DeepSeek usa formato OpenAI: el system prompt va como primer mensaje
    // con role 'system', no como campo separado.
    const messagesParaApi = system
      ? [{ role: 'system', content: system }, ...messages]
      : messages;

    // -------------------------------------------------------------------------
    // 5. Llamar a la API de DeepSeek (formato OpenAI ChatCompletions)
    // -------------------------------------------------------------------------
    const deepseekResponse = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekKey}`,
      },
      body: JSON.stringify({
        model,
        messages: messagesParaApi,
        max_tokens,
        temperature,
        stream: false,
      }),
    });

    if (!deepseekResponse.ok) {
      const errText = await deepseekResponse.text();
      console.error('DeepSeek API error:', errText);
      return jsonError(
        `Error de DeepSeek: ${deepseekResponse.status} — ${errText.slice(0, 200)}`,
        deepseekResponse.status
      );
    }

    const result = await deepseekResponse.json();

    // -------------------------------------------------------------------------
    // 6. Normalizar respuesta a formato Anthropic-like
    //    (para minimizar cambios en el frontend si vino de la versión vieja)
    // -------------------------------------------------------------------------
    const contenidoRespuesta = result.choices?.[0]?.message?.content ?? '';
    const tokensIn = result.usage?.prompt_tokens ?? 0;
    const tokensOut = result.usage?.completion_tokens ?? 0;
    const costoUsd =
      (tokensIn / 1_000_000) * PRICE_PER_MTOK_INPUT +
      (tokensOut / 1_000_000) * PRICE_PER_MTOK_OUTPUT;

    // -------------------------------------------------------------------------
    // 7. Registrar uso (no bloqueante)
    // -------------------------------------------------------------------------
    supabase
      .from('ia_uso')
      .insert({
        user_id: user.id,
        modelo: model,
        tokens_input: tokensIn,
        tokens_output: tokensOut,
        costo_estimado_usd: costoUsd,
      })
      .then(({ error }) => {
        if (error) console.error('Error registrando uso:', error);
      });

    // -------------------------------------------------------------------------
    // 8. Responder al cliente
    // -------------------------------------------------------------------------
    return new Response(
      JSON.stringify({
        ok: true,
        // Shape similar al de Anthropic Messages para reducir cambios en frontend
        content: [{ type: 'text', text: contenidoRespuesta }],
        model: result.model,
        usage: {
          input_tokens: tokensIn,
          output_tokens: tokensOut,
        },
        // Respuesta cruda por si el cliente quiere el formato OpenAI nativo
        raw: result,
        _meta: {
          uso_hoy: (usoHoy ?? 0) + 1,
          limite_diario: limiteDiario,
          provider: 'deepseek',
          costo_estimado_usd: costoUsd,
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (err) {
    console.error('Edge function error:', err);
    return jsonError(`Error interno: ${err.message}`, 500);
  }
});

// -----------------------------------------------------------------------------
// HELPERS
// -----------------------------------------------------------------------------

function jsonError(message: string, status: number) {
  return new Response(
    JSON.stringify({ ok: false, error: message }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status,
    }
  );
}
