import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildPurchaseReport } from '../_shared/purchaseReportModel.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const client = createClient(
      Deno.env.get('SUPABASE_URL') || '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    );
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Sign in as an administrator' }, 401);
    const { data: auth, error } = await client.auth.getUser(token);
    const admins = String(Deno.env.get('ADMIN_EMAILS') || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (error || !auth.user?.email || !admins.includes(auth.user.email.toLowerCase()))
      return json({ error: 'Admin authorization required' }, 403);
    const payload = await req.json();

    // Admin 1-click duplicate-payment remedy: extend pass/subscription by +hours and notify buyer.
    if (payload?.action === 'extend_pass') {
      const hours = Math.min(720, Math.max(1, Number(payload.hours || 24)));
      const buyerName = String(payload.name || 'Learner').trim();
      const rawPhone = String(payload.phone || '').trim();
      const rawEmail = String(payload.email || '').trim();
      const reference = String(payload.reference || '').trim();
      const digits = rawPhone.replace(/\D/g, '');
      const last9 = digits.length >= 9 ? digits.slice(-9) : '';
      const normalizedPhone = last9 ? `254${last9}` : '';

      const now = new Date();
      let newExpiryIso: string | null = null;
      let profileUpdated = false;
      let paperOrderExtended = false;

      // 1. Extend matching profile subscription_expiry (via transaction reference, phone, or email)
      let targetUserId: string | null = null;
      if (reference) {
        const { data: txRow } = await client
          .from('transactions')
          .select('user_id')
          .eq('reference_code', reference)
          .maybeSingle();
        if (txRow?.user_id && /^[0-9a-f-]{36}$/i.test(String(txRow.user_id))) {
          targetUserId = String(txRow.user_id);
        }
      }
      if (!targetUserId && rawEmail) {
        const { data: profByEmail } = await client
          .from('profiles')
          .select('id')
          .ilike('email', rawEmail)
          .limit(1)
          .maybeSingle();
        if (profByEmail?.id) targetUserId = String(profByEmail.id);
      }
      if (!targetUserId && last9) {
        const { data: profByPhone } = await client
          .from('profiles')
          .select('id')
          .ilike('phone', `%${last9}`)
          .limit(1)
          .maybeSingle();
        if (profByPhone?.id) targetUserId = String(profByPhone.id);
      }

      if (targetUserId) {
        const { data: prof } = await client
          .from('profiles')
          .select('subscription_expiry,subscription_tier')
          .eq('id', targetUserId)
          .maybeSingle();
        const current = prof?.subscription_expiry ? new Date(prof.subscription_expiry) : null;
        const base = current && Number.isFinite(current.getTime()) && current > now ? current : now;
        const extended = new Date(base.getTime() + hours * 3600000);
        const { error: updErr } = await client
          .from('profiles')
          .update({
            subscription_expiry: extended.toISOString(),
            subscription_tier: prof?.subscription_tier && prof.subscription_tier !== 'FREE' ? prof.subscription_tier : 'DAILY',
          })
          .eq('id', targetUserId);
        if (!updErr) {
          profileUpdated = true;
          newExpiryIso = extended.toISOString();
        }
      }

      // 2. Extend exam paper 24h pass for phone buyers via pass_expires_at (without violating amount > 0 check)
      if (last9) {
        const { data: phoneOrders } = await client
          .from('exam_paper_orders')
          .select('id,exam_id,buyer_token,buyer_name,buyer_phone,buyer_email,paid_at,created_at,pass_expires_at')
          .eq('status', 'SUCCESS')
          .ilike('buyer_phone', `%${last9}`)
          .order('paid_at', { ascending: false });
        if (phoneOrders && phoneOrders.length > 0) {
          const latestOrder = phoneOrders[0];
          const chronological = [...phoneOrders].sort(
            (a, b) =>
              Date.parse(a.paid_at || a.created_at || '0') -
              Date.parse(b.paid_at || b.created_at || '0')
          );
          let currentPassMs = 0;
          for (const ord of chronological) {
            const paidMs = Date.parse(ord.paid_at || ord.created_at || '0');
            if (Number.isFinite(paidMs) && paidMs > 0) {
              currentPassMs = Math.max(currentPassMs, paidMs) + 24 * 3600000;
            }
            const explicitMs = ord.pass_expires_at ? Date.parse(ord.pass_expires_at) : 0;
            if (Number.isFinite(explicitMs) && explicitMs > currentPassMs) {
              currentPassMs = explicitMs;
            }
          }
          const extendedMs = Math.max(currentPassMs, now.getTime()) + hours * 3600000;
          const extendedIso = new Date(extendedMs).toISOString();
          const { error: updOrderErr } = await client
            .from('exam_paper_orders')
            .update({ pass_expires_at: extendedIso, updated_at: now.toISOString() })
            .eq('id', latestOrder.id);
          if (!updOrderErr) {
            paperOrderExtended = true;
            if (!newExpiryIso || extendedMs > Date.parse(newExpiryIso)) {
              newExpiryIso = extendedIso;
            }
          }
        }
      }

      const readableExpiry = newExpiryIso
        ? new Date(newExpiryIso).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })
        : `${hours} additional hours`;
      const message = `Hello ${buyerName}, we noticed a duplicate payment on your Soma AI account. So you do not lose any money, we have extended your study access by an extra ${hours} hours (now active until ${readableExpiry}). Continue learning at https://www.somaai.co.ke/learner or restore your pass at https://www.somaai.co.ke/exam-papers. Thank you for studying with Soma AI!`;

      // 3. Best-effort automatic notifications (Resend email + Africa's Talking SMS)
      let emailSent = false;
      let smsSent = false;
      const resendKey = Deno.env.get('RESEND_API_KEY');
      if (resendKey && rawEmail) {
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: Deno.env.get('NOTIFICATION_EMAIL_FROM') || 'SomaAI <noreply@somaai.co.ke>',
              to: [rawEmail],
              subject: `Your Soma AI access has been extended by +${hours} hours`,
              html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a"><h2>Soma AI Access Extended (+${hours} hrs)</h2><p>${message}</p></div>`,
            }),
          });
          emailSent = res.ok;
        } catch { /* non-blocking */ }
      }

      const atUser = Deno.env.get('AFRICASTALKING_USERNAME');
      const atKey = Deno.env.get('AFRICASTALKING_API_KEY');
      if (atUser && atKey && normalizedPhone) {
        try {
          const form = new URLSearchParams();
          form.set('username', atUser);
          form.set('to', `+${normalizedPhone}`);
          form.set('message', message.slice(0, 480));
          const res = await fetch('https://api.africastalking.com/version1/messaging', {
            method: 'POST',
            headers: { apiKey: atKey, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
            body: form,
          });
          smsSent = res.ok;
        } catch { /* non-blocking */ }
      }

      const whatsappUrl = normalizedPhone
        ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
        : null;

      return json({
        ok: true,
        profileUpdated,
        paperOrderExtended,
        extendedHours: hours,
        newExpiry: newExpiryIso,
        notifications: { emailSent, smsSent },
        message,
        whatsappUrl,
      });
    }

    const { days = 30 } = payload;
    if (![0, 7, 30, 90, 365].includes(days))
      return json({ error: 'Choose a valid reporting period' }, 400);
    const until = new Date().toISOString();
    const since = days === 0 ? new Date(0).toISOString() : new Date(Date.now() - days * 86400000).toISOString();
    // Read every page: Supabase's default row limit must not silently lower revenue totals.
    const read = async (table: string, columns: string) => {
      const rows: Record<string, any>[] = [];
      for (let offset = 0; offset <= 10000; offset += 500) {
        const result = await client
          .from(table)
          .select(columns)
          .gte('created_at', since)
          .lt('created_at', until)
          .order('created_at', { ascending: false })
          .order('id')
          .range(offset, offset + 499);
        if (result.error) throw new Error(`Could not load ${table}`);
        rows.push(...(result.data || []));
        if (rows.length > 10000)
          throw new Error('Choose a shorter reporting period (more than 10,000 orders)');
        if ((result.data || []).length < 500) return rows;
      }
      return rows;
    };
    const [transactions, orders] = await Promise.all([
      read('transactions', 'id,user_id,reference_code,type,description,amount,status,created_at'),
      read(
        'exam_paper_orders',
        'id,exam_id,buyer_name,buyer_phone,buyer_email,amount,status,reference_code,created_at'
      ),
    ]);
    const lookup = async (table: string, columns: string, ids: string[], key = 'id') => {
      const rows: Record<string, any>[] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const result = await client
          .from(table)
          .select(columns)
          .in(key, ids.slice(i, i + 100));
        if (result.error) throw new Error(`Could not load purchase details from ${table}`);
        rows.push(...(result.data || []));
      }
      return rows;
    };
    const [profiles, papers, contacts] = await Promise.all([
      lookup(
        'profiles',
        'id,full_name,student_id,phone,email,subscription_status,subscription_tier,subscription_expiry',
        [
          ...new Set(
            transactions
              .map((t) => t.user_id)
              .filter((id) =>
                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))
              )
          ),
        ]
      ),
      lookup('knowledge_base', 'id,title', [...new Set(orders.map((o) => String(o.exam_id)))]),
      lookup(
        'payment_receipt_contacts',
        'reference_code,payer_phone,payer_email',
        [...new Set(transactions.map((t) => t.reference_code).filter(Boolean))],
        'reference_code'
      ),
    ]);
    return json({
      purchases: buildPurchaseReport(transactions, orders, profiles, papers, contacts),
      since,
      until,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Purchase report unavailable' },
      500
    );
  }
});
