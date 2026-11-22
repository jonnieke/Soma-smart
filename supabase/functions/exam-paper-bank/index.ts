import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const isSandbox = Deno.env.get('PESAPAL_IS_SANDBOX') === 'true';
const pesapalBase = isSandbox
  ? 'https://cybqa.pesapal.com/pesapalv3'
  : 'https://pay.pesapal.com/v3';
const paperPrice = 20;
const bundlePrice = 100;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const extractLast9Digits = (value: unknown): string | null => {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 9) return digits;
  if (digits.length === 10 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('254')) return digits.slice(3);
  if (digits.length === 13 && digits.startsWith('2540')) return digits.slice(4);
  if (digits.length > 9 && (digits.startsWith('254') || digits.startsWith('0'))) return digits.slice(-9);
  return null;
};

const cleanPhone = (value: unknown) => {
  const last9 = extractLast9Digits(value);
  if (last9) return `254${last9}`;
  return String(value || '').replace(/\D/g, '');
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  );
  const path = new URL(req.url).pathname.toLowerCase();

  const getToken = async () => {
    const response = await fetch(`${pesapalBase}/api/Auth/RequestToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        consumer_key: Deno.env.get('PESAPAL_CONSUMER_KEY'),
        consumer_secret: Deno.env.get('PESAPAL_CONSUMER_SECRET'),
      }),
    });
    if (!response.ok) throw new Error('Payment authentication failed');
    return (await response.json()).token as string;
  };

  const verifyOrder = async (order: Record<string, any>) => {
    if (order.status === 'SUCCESS') return true;
    if (!order.order_tracking_id) return false;
    const token = await getToken();
    const response = await fetch(
      `${pesapalBase}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(order.order_tracking_id)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok) return false;
    const status = await response.json();
    const completed = String(status.payment_status_description || '').toLowerCase() === 'completed';
    if (completed) {
      const nowIso = new Date().toISOString();
      await supabase.from('exam_paper_orders').update({
        status: 'SUCCESS',
        paid_at: nowIso,
        updated_at: nowIso,
      }).eq('order_tracking_id', order.order_tracking_id);
    }
    return completed;
  };

  try {
    if (path.endsWith('/restore-phone')) {
      const { phone } = await req.json();
      const last9 = extractLast9Digits(phone);
      if (!last9) {
        return json({ error: 'Please enter a valid Kenyan phone number (last 9 digits).' }, 400);
      }

      // Compute stacked 24h expiry chronologically across all SUCCESS orders so duplicate
      // payments or admin +24h extensions always stack instead of losing paid time.
      const { data: orders, error: ordersError } = await supabase
        .from('exam_paper_orders')
        .select('*')
        .eq('status', 'SUCCESS')
        .ilike('buyer_phone', `%${last9}`)
        .order('paid_at', { ascending: false });
      if (ordersError) throw ordersError;
      if (!orders || orders.length === 0) {
        return json({
          found: false,
          normalizedPhone: `254${last9}`,
          last9,
          paperIds: [],
          passActive: false,
          hoursRemaining: 0,
        });
      }
      const latest = orders[0];
      const latestPaidMs = Date.parse(latest.paid_at || latest.created_at || new Date().toISOString());
      const chronological = [...orders].sort(
        (a, b) =>
          Date.parse(a.paid_at || a.created_at || '0') -
          Date.parse(b.paid_at || b.created_at || '0')
      );
      let expiresAtMs = 0;
      for (const ord of chronological) {
        const paidMs = Date.parse(ord.paid_at || ord.created_at || '0');
        if (Number.isFinite(paidMs) && paidMs > 0) {
          expiresAtMs = Math.max(expiresAtMs, paidMs) + 24 * 60 * 60 * 1000;
        }
        const explicitMs = ord.pass_expires_at ? Date.parse(ord.pass_expires_at) : 0;
        if (Number.isFinite(explicitMs) && explicitMs > expiresAtMs) {
          expiresAtMs = explicitMs;
        }
      }
      const paperIds = Array.from(new Set(orders.map((o: any) => String(o.exam_id))));
      return json({
        found: true,
        buyerToken: latest.buyer_token,
        buyerName: latest.buyer_name,
        normalizedPhone: `254${last9}`,
        last9,
        paperIds,
        latestPaidAt: new Date(latestPaidMs).toISOString(),
        passExpiresAt: new Date(expiresAtMs).toISOString(),
        passActive: expiresAtMs > Date.now(),
        hoursRemaining: Math.max(0, Math.round(((expiresAtMs - Date.now()) / 3600000) * 10) / 10),
      });
    }

    if (path.endsWith('/initiate')) {
      const { examId, buyerToken, buyer, renewPass, bundleCode, bundlePaperIds } = await req.json();
      const name = String(buyer?.name || '').trim();
      const phone = cleanPhone(buyer?.phone);
      const email = String(buyer?.email || '').trim();
      if (!examId || !/^[0-9a-f-]{36}$/i.test(String(buyerToken || '')) || !name || phone.length < 12) {
        return json({ error: 'Valid paper, name and Kenyan phone number are required.' }, 400);
      }

      const isBundleOrder = Boolean(
        bundleCode &&
        Array.isArray(bundlePaperIds) &&
        bundlePaperIds.length >= 2 &&
        bundlePaperIds.length <= 7
      );
      const cleanBundlePaperIds = isBundleOrder
        ? Array.from(new Set([String(examId), ...bundlePaperIds.map((id: unknown) => String(id))])).slice(0, 7)
        : [String(examId)];

      const { data: exam, error: examError } = await supabase
        .from('knowledge_base')
        .select('id, title, type, review_status, file_url, file_path')
        .eq('id', examId)
        .eq('type', 'PAST_PAPER')
        .eq('review_status', 'PUBLISHED')
        .maybeSingle();
      if (examError || !exam || (!exam.file_url && !exam.file_path)) return json({ error: 'Paper is not available for sale.' }, 404);

      if (!renewPass && !isBundleOrder) {
        const last9 = extractLast9Digits(phone);
        const { data: existingByToken } = await supabase
          .from('exam_paper_orders')
          .select('*')
          .eq('exam_id', examId)
          .eq('buyer_token', buyerToken)
          .eq('status', 'SUCCESS')
          .order('paid_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existingByToken) return json({ already_paid: true, reference: existingByToken.reference_code });

        if (last9) {
          const { data: existingByPhone } = await supabase
            .from('exam_paper_orders')
            .select('*')
            .eq('exam_id', examId)
            .eq('status', 'SUCCESS')
            .ilike('buyer_phone', `%${last9}`)
            .order('paid_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (existingByPhone) {
            // Link this browser's buyerToken to the existing paid order so they open it without paying twice.
            await supabase
              .from('exam_paper_orders')
              .update({ buyer_token: buyerToken, updated_at: new Date().toISOString() })
              .eq('id', existingByPhone.id);
            return json({ already_paid: true, reference: existingByPhone.reference_code });
          }
        }
      }

      const orderAmount = isBundleOrder ? bundlePrice : paperPrice;
      const safeBundleSlug = isBundleOrder
        ? String(bundleCode).replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 14)
        : '';
      const shortUuid = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
      const reference = isBundleOrder
        ? `BDL_${safeBundleSlug}_${examId}_${shortUuid}`
        : `PAPER_${examId}_${shortUuid}`;
      const { data: order, error: orderError } = await supabase.from('exam_paper_orders').insert({
        exam_id: examId,
        buyer_token: buyerToken,
        buyer_name: name,
        buyer_phone: phone,
        buyer_email: email || null,
        amount: orderAmount,
        reference_code: reference,
      }).select('id').single();
      if (orderError) throw orderError;

      const token = await getToken();
      const origin = String(req.headers.get('origin') || 'https://www.somaai.co.ke').replace(/\/$/, '');
      const callback = `${origin}/exam-papers?status=verifying&paper=${encodeURIComponent(examId)}&ref=${encodeURIComponent(reference)}${isBundleOrder ? `&bundle=${encodeURIComponent(String(bundleCode))}` : ''}`;
      const description = isBundleOrder
        ? `SomaAI Exam Bundle ${String(bundleCode).slice(0, 24)} (${cleanBundlePaperIds.length} Subject Papers)`
        : `SomaAI Exam Paper: ${String(exam.title).slice(0, 70)}`;
      const response = await fetch(`${pesapalBase}/api/Transactions/SubmitOrderRequest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: reference,
          currency: 'KES',
          amount: orderAmount,
          description,
          callback_url: callback,
          notification_id: Deno.env.get('PESAPAL_IPN_ID'),
          billing_address: {
            email_address: email || 'papers@somaai.co.ke',
            phone_number: phone,
            first_name: name.split(/\s+/)[0] || 'SomaAI',
            last_name: name.split(/\s+/).slice(1).join(' ') || 'Buyer',
            country_code: 'KE',
          },
        }),
      });
      const payment = await response.json();
      if (!response.ok || !payment.order_tracking_id) {
        await supabase.from('exam_paper_orders').update({ status: 'FAILED' }).eq('id', order.id);
        return json({ error: 'Could not create checkout.' }, 400);
      }
      await supabase.from('exam_paper_orders').update({
        order_tracking_id: payment.order_tracking_id,
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);

      // For a bundle order, create companion order rows ONLY for the exact remaining papers in this bundle set
      if (isBundleOrder && cleanBundlePaperIds.length > 1) {
        const companionRows = cleanBundlePaperIds
          .filter((pid) => String(pid) !== String(examId))
          .map((pid) => ({
            exam_id: pid,
            buyer_token: buyerToken,
            buyer_name: name,
            buyer_phone: phone,
            buyer_email: email || null,
            amount: 0,
            reference_code: `${reference}_P${pid}`,
            order_tracking_id: payment.order_tracking_id,
          }));
        if (companionRows.length > 0) {
          await supabase.from('exam_paper_orders').insert(companionRows);
        }
      }

      return json({
        ...payment,
        reference,
        ...(isBundleOrder ? { bundleCode: String(bundleCode), bundlePaperIds: cleanBundlePaperIds } : {}),
      });
    }

    if (path.endsWith('/access')) {
      const { examId, buyerToken, reference } = await req.json();
      if (!examId || !/^[0-9a-f-]{36}$/i.test(String(buyerToken || ''))) return json({ paid: false }, 400);

      let query = supabase.from('exam_paper_orders').select('*')
        .eq('exam_id', examId).eq('buyer_token', buyerToken).order('created_at', { ascending: false }).limit(1);
      if (reference) query = query.eq('reference_code', reference);
      const { data: orders } = await query;
      const order = orders?.[0];
      if (!order || !(await verifyOrder(order))) return json({ paid: false, examId });

      const { data: exam } = await supabase.from('knowledge_base')
        .select('id, title, file_url, file_path, marking_scheme_url, marking_scheme_path')
        .eq('id', examId).eq('review_status', 'PUBLISHED').maybeSingle();
      if (!exam) return json({ paid: false, examId }, 404);

      const resolveDocument = (url: string | null, filePath: string | null) => {
        if (url) return url;
        if (!filePath) return null;
        if (/^https?:\/\//i.test(filePath)) return filePath;
        return `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/syllabus-docs/${filePath.split('/').map(encodeURIComponent).join('/')}`;
      };
      return json({
        paid: true,
        examId: exam.id,
        title: exam.title,
        paperUrl: resolveDocument(exam.file_url, exam.file_path),
        markingSchemeUrl: resolveDocument(exam.marking_scheme_url, exam.marking_scheme_path),
      });
    }

    return json({ error: 'Not found' }, 404);
  } catch (error) {
    console.error('Exam paper bank error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unexpected server error' }, 500);
  }
});
