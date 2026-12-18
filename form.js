/* 공통 상담폼 스크립트 — _starter 공통판. 현장 폴더에서 직접 고치지 않는다.
   현장 값은 index.html 의 window.SITE (new-site.mjs 가 site.config.json 에서 채움).
   폼 표시: <form data-consult> 안에 data-check="name|phone|birth|unit|visit|message|agree|marketing|submit|error"
   완료 화면: data-check="done" (폼 바깥 어디든). */
(function () {
  var S = window.SITE || {};
  var TRACK = ['channel', 'n_keyword', 'n_query', 'n_campaign', 'n_ad_group', 'n_ad', 'n_media', 'n_rank', 'n_keyword_id',
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  /* 광고 유입값: 첫 방문 주소에서 읽어 세션 동안 기억 */
  var attr = {};
  try {
    var q = new URLSearchParams(location.search);
    attr = JSON.parse(sessionStorage.getItem('site_attr') || '{}');
    TRACK.forEach(function (k) { var v = q.get(k); if (v) attr[k] = v.slice(0, 200); });
    sessionStorage.setItem('site_attr', JSON.stringify(attr));
  } catch (_) {}

  function firePixels() {
    var evId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'LEAD-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    try {
      if (S.tossId && typeof window.TossPixel === 'function') {
        TossPixel(S.tossId).lead({ event_id: evId, lead_type: 'Consultation', custom_param1: S.sourceLabel });
      }
    } catch (e) { console.warn('[TossPixel] 전환 전송 실패', e); }
    try {
      if (window.NAVER_WA && window.wcs && typeof wcs.trans === 'function') wcs.trans({ type: 'lead' });
    } catch (e) { console.warn('[NAVER] 전환 전송 실패', e); }
    try { if (typeof window.fbq === 'function') fbq('track', 'Lead', { event_id: evId }); } catch (e) {}
  }

  document.querySelectorAll('form[data-consult]').forEach(function (form) {
    var $ = function (k) { return form.querySelector('[data-check="' + k + '"]'); };
    var val = function (k) { var el = $(k); return el ? String(el.value || '').trim() : ''; };
    var btn = $('submit'), errEl = $('error'), btnText = btn ? btn.textContent : '';
    var birthEl = $('birth');
    if (birthEl) birthEl.addEventListener('input', function () {
      var v = birthEl.value.replace(/\D/g, '').slice(0, 8);
      birthEl.value = v.length > 6 ? v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6) : v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
    });

    function fail(m) { if (errEl) { errEl.textContent = m; errEl.focus && errEl.focus(); } }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (errEl) errEl.textContent = '';
      var name = val('name'), phone = val('phone'), birth = val('birth');
      if (!name) return fail('성함을 입력해 주세요.');
      if (!/^0\d{8,10}$/.test(phone.replace(/\D/g, ''))) return fail('연락처를 정확히 입력해 주세요.');
      if (birthEl && birthEl.required && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return fail('생년월일 8자리를 입력해 주세요.');
      var agree = $('agree');
      if (!agree || !agree.checked) return fail('개인정보 수집·이용에 동의해 주셔야 접수가 가능합니다.');
      var mk = $('marketing');

      if (btn) { btn.disabled = true; btn.textContent = '접수 중…'; }
      try {
        var res = await fetch('/api/consult', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name, phone: phone, birth: birth || null,
            unit_type: val('unit') || null, visit_date: val('visit') || null, message: val('message') || null,
            channel: attr.channel || '', attribution: attr,
            privacy_consent: true, marketing_consent: mk ? !!mk.checked : undefined
          })
        });
        var data = {};
        try { data = await res.json(); } catch (_) {}
        if (!res.ok || !data.success) throw new Error(data.error || ('HTTP ' + res.status));
        firePixels(); // 저장이 성공한 이 지점에서만 전환을 보낸다
        form.style.display = 'none';
        var done = document.querySelector('[data-check="done"]');
        if (done) { done.hidden = false; done.focus && done.focus(); }
      } catch (ex) {
        if (btn) { btn.disabled = false; btn.textContent = btnText; }
        fail('접수에 실패했습니다. 잠시 후 다시 시도하시거나 ' + (S.phone || '대표번호') + '로 연락해 주세요.');
      }
    });
  });
})();
