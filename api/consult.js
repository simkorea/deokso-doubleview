module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  const { name, phone, unit_type, message, channel, visit_date, privacy_consent, attribution } = req.body || {};
  if (!name || !phone) return res.status(400).json({ error: '이름과 연락처는 필수입니다.' });
  if (privacy_consent !== true) return res.status(400).json({ error: '개인정보 수집·이용 동의를 확인해 주세요.' });
  /* 공통 form.js 는 utm_* 를 attribution 에 담아 보낸다 */
  const a = attribution && typeof attribution === 'object' ? attribution : {};
  const utm = { source: a.utm_source, medium: a.utm_medium, campaign: a.utm_campaign };
  const visitLine = visit_date ? `[방문 희망일] ${String(visit_date).slice(0, 40)}` : '';
  const note = [visitLine, typeof message === 'string' ? message.slice(0, 2000) : ''].filter(Boolean).join('\n') || null;

  /* 광고 유입 구분. 허용 값만 받는다(임의 문자열이 source 로 들어가지 않게). */
  const fromToss = channel === 'toss';
  const SOURCE = fromToss ? '토스-덕소역더블뷰한강' : '덕소역더블뷰한강';

  /* ── 유입 경로(UTM) ──
     consultations 테이블에는 utm 전용 컬럼이 없어, 비워두지 않고
     message 끝에 한 줄로 붙여 저장한다(스키마를 건드리지 않기 위해).
     값은 화이트리스트 문자만 남기고 길이를 제한해 임의 문자열이 들어가지 않게 한다. */
  const cleanUtm = (v) => String(v == null ? '' : v).replace(/[^A-Za-z0-9._~%\-]/g, '').slice(0, 60);
  const utmLine = (() => {
    if (!utm || typeof utm !== 'object') return '';
    return [['utm_source', 'source'], ['utm_medium', 'medium'], ['utm_campaign', 'campaign']]
      .map(([key, field]) => {
        const v = cleanUtm(utm[field]);
        return v ? `${key}=${v}` : '';
      })
      .filter(Boolean)
      .join(' / ');
  })();
  /* 네이버 검색광고 자동 추적값: 어떤 키워드로 온 손님인지 접수에 남긴다 */
  const cleanKw = (v) => String(v == null ? '' : v).replace(/[^0-9A-Za-z가-힣 .\-]/g, '').slice(0, 60);
  const kwLine = [['키워드', 'n_keyword'], ['검색어', 'n_query']]
    .map(([t, k]) => { const v = cleanKw(a[k]); return v ? `${t}=${v}` : ''; }).filter(Boolean).join(' / ');
  const storedMessage = [note, utmLine ? `[유입경로] ${utmLine}` : '', kwLine ? `[검색광고] ${kwLine}` : ''].filter(Boolean).join('\n') || null;

  /* ── 1. Supabase 저장 ── */
  const SUPABASE_URL = 'https://tctilpuhknxucrlnhlky.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjdGlscHVoa254dWNybG5obGt5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxMzE3NjQsImV4cCI6MjA5MTcwNzc2NH0._mS10zf3ayR7nbdFxQJHfZS57_tzOakGm-WkyQB8bxU';

  const sbRes = await fetch(`${SUPABASE_URL}/rest/v1/consultations`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify({
      name,
      phone,
      unit_type: unit_type || null,
      message: storedMessage,
      source: SOURCE
    })
  });

  if (!sbRes.ok) {
    const err = await sbRes.text();
    console.error('Supabase error:', err);
    return res.status(500).json({ error: err });
  }

  /* ── 2. Resend 이메일 알림 ── */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  /* 메일이 조용히 실패하면 리드를 놓친다. 응답 상태를 로그에 남긴다 —
     Vercel Logs 에서 /api/consult 호출을 열면 바로 보인다. */
  try {
    if (!process.env.RESEND_API_KEY) {
      console.error('Resend: RESEND_API_KEY 환경변수가 없습니다 (저장은 완료)');
      return res.status(200).json({ success: true, mail: 'no-key' });
    }
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'onboarding@resend.dev',
        to: ['xinkorea@naver.com'],
        subject: `[덕소역 더블뷰 한강${fromToss ? ' · 토스 광고' : ''}] 새 방문예약 — ${name}`,
        html: `
          <div style="font-family:'Apple SD Gothic Neo',sans-serif;max-width:520px;margin:0 auto;">
            <h2 style="color:#14455F;border-bottom:2px solid #3E8FC0;padding-bottom:10px;margin-bottom:16px;">
              덕소역 더블뷰 한강 · 새 방문예약이 접수되었습니다
            </h2>
            <table style="width:100%;border-collapse:collapse;">
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;width:30%;border:1px solid #CBDDE8;color:#14455F;">현장</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;"><strong style="color:#3E8FC0;">덕소역 더블뷰 한강</strong></td>
              </tr>
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;border:1px solid #CBDDE8;color:#14455F;">이름</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;">${esc(name)}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;border:1px solid #CBDDE8;color:#14455F;">연락처</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;">
                  <a href="tel:${esc(phone)}" style="color:#3E8FC0;font-weight:700;">${esc(phone)}</a>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;border:1px solid #CBDDE8;color:#14455F;">관심 타입</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;">${esc(unit_type) || '미선택'}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;border:1px solid #CBDDE8;color:#14455F;">유입 경로</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;font-family:monospace;font-size:12.5px;">${esc([utmLine, kwLine].filter(Boolean).join(' / ')) || '직접 방문'}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;background:#F2F5F6;font-weight:700;border:1px solid #CBDDE8;color:#14455F;">문의 내용</td>
                <td style="padding:10px 14px;border:1px solid #CBDDE8;white-space:pre-wrap;">${esc(note) || '없음'}</td>
              </tr>
            </table>
            <p style="margin-top:20px;color:#6E655C;font-size:12px;">
              덕소역 더블뷰 한강 안내 ·
              <a href="https://deokso.timeszip.com" style="color:#3E8FC0;">홈페이지 바로가기</a>
            </p>
          </div>
        `
      })
    });
    if (!mailRes.ok) {
      console.error('Resend 발송 실패:', mailRes.status, await mailRes.text());
    }
  } catch (e) {
    console.error('Resend 호출 예외:', e && e.message);
  }

  return res.status(200).json({ success: true });
};
